// Browser-local Chinese/English AI TTS Web Worker
// Uses @uzen/kokoro-js (Transformers.js + ONNX Runtime Web) with Kokoro-82M-v1.1-zh-ONNX
// and vendored OpenCC Traditional->Simplified normalization for accurate Taiwan Mandarin tones.
//
// IMPORTANT: Kokoro-82M ONNX in fp16 on WebGPU overflows in iSTFT/ConvTranspose and produces NaN/silence.
// Therefore WebGPU MUST use fp32 (matching @uzen/kokoro-js's official default), while WASM safely uses fp16.
// Every generated audio chunk is also validated for NaN/silence with automatic fallback to WASM if needed.

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.1-zh-ONNX';
const SAMPLE_RATE = 24000;
const MAX_CHUNK_LENGTH = 90;
const VOICE_PATH = new URL('./resource/kokoro/voices', self.location.href).href.replace(/\/+$/, '');

const KOKORO_CDNS = [
  'https://cdn.jsdelivr.net/npm/@uzen/kokoro-js@1.2.4/dist/kokoro.web.js',
  'https://unpkg.com/@uzen/kokoro-js@1.2.4/dist/kokoro.web.js',
];

let kokoroMod = null;
let tts = null;
let loadedDevice = null;
let loadedDtype = null;
let toSimplified = null;
let loadingPromise = null;
let activeRequestId = 0;

async function ensureKokoroModule() {
  if (kokoroMod) return kokoroMod;
  let lastErr = null;
  for (const url of KOKORO_CDNS) {
    try {
      kokoroMod = await import(url);
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!kokoroMod) throw lastErr || new Error('無法載入 Kokoro AI 語音程式庫');
  if (kokoroMod?.env) {
    kokoroMod.env.allowLocalModels = false;
  }
  return kokoroMod;
}

async function ensureConverter() {
  if (toSimplified) return toSimplified;
  try {
    const mod = await import('./vendor/kokoro/opencc-t2cn.js');
    toSimplified = mod.Converter({ from: 'tw', to: 'cn' });
  } catch {
    toSimplified = (s) => s;
  }
  return toSimplified;
}

function makeProgressReporter() {
  const fileTotals = new Map();
  const fileLoaded = new Map();
  let lastEmit = 0;

  return (info) => {
    if (!info || !info.file) return;
    const key = info.file;
    if (Number.isFinite(info.total) && info.total > 0) {
      fileTotals.set(key, info.total);
    }
    if (Number.isFinite(info.loaded)) {
      fileLoaded.set(key, info.loaded);
    } else if (info.status === 'done' && fileTotals.has(key)) {
      fileLoaded.set(key, fileTotals.get(key));
    }

    const now = performance.now();
    if (info.status !== 'done' && now - lastEmit < 140) return;
    lastEmit = now;

    let total = 0;
    let loaded = 0;
    for (const [k, t] of fileTotals.entries()) {
      total += t;
      loaded += Math.min(t, fileLoaded.get(k) || 0);
    }

    const progress = total > 0 ? Math.min(100, (loaded / total) * 100) : (info.progress || 0);
    self.postMessage({
      status: 'progress',
      file: key,
      progress,
      loaded,
      total,
    });
  };
}

/** Validate waveform chunk for NaN/Infinity/silence and safely normalize volume. */
function inspectAndCleanAudio(raw) {
  const len = raw?.length || 0;
  if (!len) return { ok: false, reason: 'empty', samples: null, peak: 0, rms: 0 };

  let badCount = 0;
  let peak = 0;
  let sumSq = 0;
  const out = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const v = raw[i];
    if (!Number.isFinite(v)) {
      badCount++;
      out[i] = 0;
    } else {
      const av = Math.abs(v);
      if (av > peak) peak = av;
      sumSq += v * v;
      out[i] = v;
    }
  }

  const rms = Math.sqrt(sumSq / len);
  if (badCount > len * 0.05 || peak < 1e-4) {
    return {
      ok: false,
      reason: badCount > 0 ? `nan(${badCount}/${len})` : `silent(peak=${peak.toExponential(1)})`,
      samples: null,
      peak,
      rms,
    };
  }

  // Gentle loudness normalization so playback is consistently clear without clipping
  const gain = peak < 0.55 ? Math.min(2.4, 0.78 / peak) : peak > 0.98 ? 0.95 / peak : 1.0;
  if (gain !== 1.0) {
    for (let i = 0; i < len; i++) {
      out[i] = Math.max(-0.98, Math.min(0.98, out[i] * gain));
    }
    peak = Math.min(0.98, peak * gain);
  }

  return { ok: true, samples: out, peak, rms: rms * gain };
}

async function loadSpecific(device, dtype) {
  const { KokoroTTS } = await ensureKokoroModule();
  self.postMessage({
    status: 'loading',
    message: `正在載入 Kokoro 中文 AI 模型（${device.toUpperCase()} / ${dtype}）…`,
    device,
    dtype,
  });
  const progress_callback = makeProgressReporter();
  const instance = await KokoroTTS.from_pretrained(MODEL_ID, {
    dtype,
    device,
    voicePath: VOICE_PATH,
    progress_callback,
  });
  tts = instance;
  loadedDevice = device;
  loadedDtype = dtype;
  self.postMessage({ status: 'ready', device: loadedDevice, dtype: loadedDtype });
  return instance;
}

async function initModel({ forceWasm = false } = {}) {
  if (tts && (!forceWasm || loadedDevice === 'wasm')) {
    self.postMessage({ status: 'ready', device: loadedDevice, dtype: loadedDtype });
    return;
  }
  if (loadingPromise && !forceWasm) return loadingPromise;

  loadingPromise = (async () => {
    try {
      self.postMessage({ status: 'loading', message: '正在初始化繁簡轉換與瀏覽器 AI 引擎…' });
      await Promise.all([ensureKokoroModule(), ensureConverter()]);

      let hasWebGPU = false;
      if (!forceWasm) {
        try {
          if (self.navigator?.gpu) {
            const adapter = await self.navigator.gpu.requestAdapter();
            if (adapter) hasWebGPU = true;
          }
        } catch {
          hasWebGPU = false;
        }
      }

      // WebGPU MUST use fp32 (fp16 overflows iSTFT on WebGPU causing NaN/silence).
      // WASM safely runs compact fp16 (~156 MB) with fp32 fallback.
      const attempts = [];
      if (hasWebGPU) {
        attempts.push({ device: 'webgpu', dtype: 'fp32' });
      }
      attempts.push({ device: 'wasm', dtype: 'fp16' });
      attempts.push({ device: 'wasm', dtype: 'fp32' });

      let lastErr = null;
      for (const attempt of attempts) {
        try {
          await loadSpecific(attempt.device, attempt.dtype);
          return;
        } catch (err) {
          lastErr = err;
          console.warn(`[kokoro-worker] Failed with ${attempt.device}/${attempt.dtype}:`, err);
        }
      }

      throw lastErr || new Error('無法載入任何可用的模型推論後端');
    } catch (err) {
      tts = null;
      loadingPromise = null;
      self.postMessage({
        status: 'error',
        error: `AI 語音模型載入失敗：${err?.message || String(err)}`,
      });
    }
  })();

  return loadingPromise;
}

async function runGeneration(requestId, simplified, fallbackText, voice, speed, allowWasmRetry) {
  const startedAt = performance.now();
  let chunkIndex = 0;

  for await (const chunk of tts.stream(simplified, {
    voice,
    speed: Math.max(0.65, Math.min(1.5, Number(speed) || 1.0)),
    maxChunkLength: MAX_CHUNK_LENGTH,
  })) {
    if (requestId !== activeRequestId) return;
    const raw = chunk?.audio?.audio;
    if (!raw || raw.length === 0) continue;

    const checked = inspectAndCleanAudio(raw);
    if (!checked.ok) {
      console.warn(`[kokoro-worker] Invalid audio on ${loadedDevice}/${loadedDtype}: ${checked.reason}`);
      if (allowWasmRetry && loadedDevice === 'webgpu') {
        self.postMessage({
          status: 'loading',
          message: '偵測到 WebGPU 音訊異常，自動切換至相容模式（WASM）重試…',
        });
        tts = null;
        loadingPromise = null;
        await initModel({ forceWasm: true });
        if (!tts || requestId !== activeRequestId) return;
        await runGeneration(requestId, simplified, fallbackText, voice, speed, false);
        return;
      }
      throw new Error(`語音波形異常（${checked.reason}），請嘗試切換音色或重新整理頁面`);
    }

    const sampleRate = chunk?.audio?.sampling_rate || SAMPLE_RATE;
    self.postMessage(
      {
        status: 'chunk',
        requestId,
        chunkIndex: chunkIndex++,
        text: chunk.text || fallbackText,
        samples: checked.samples.buffer,
        sampleRate,
        peak: +checked.peak.toFixed(3),
        rms: +checked.rms.toFixed(3),
        durationSec: +(checked.samples.length / sampleRate).toFixed(2),
        elapsedMs: Math.round(performance.now() - startedAt),
      },
      [checked.samples.buffer]
    );
  }

  if (requestId !== activeRequestId) return;
  if (chunkIndex === 0) {
    throw new Error('模型未產生有效語音片段，請嘗試輸入中文或英文句子');
  }
  self.postMessage({
    status: 'complete',
    requestId,
    inferenceMs: Math.round(performance.now() - startedAt),
  });
}

self.addEventListener('message', async (e) => {
  const msg = e.data || {};

  if (msg.type === 'init') {
    await initModel();
    return;
  }

  if (msg.type === 'stop') {
    if (!msg.requestId || msg.requestId === activeRequestId) {
      activeRequestId += 1;
    }
    return;
  }

  if (msg.type === 'generate') {
    const { requestId, text, voice = 'zf_001', speed = 1.0 } = msg;
    activeRequestId = requestId;

    if (!tts) {
      await initModel();
      if (!tts || requestId !== activeRequestId) return;
    }

    const convert = await ensureConverter();
    const cleaned = String(text || '').trim();
    if (!cleaned) {
      self.postMessage({ status: 'complete', requestId });
      return;
    }
    const simplified = convert(cleaned);

    try {
      await runGeneration(requestId, simplified, cleaned, voice, speed, true);
    } catch (err) {
      if (requestId !== activeRequestId) return;
      self.postMessage({
        status: 'error',
        requestId,
        error: `語音合成失敗：${err?.message || String(err)}`,
      });
    }
  }
});
