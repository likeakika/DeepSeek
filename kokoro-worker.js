// Browser-local Chinese/English AI TTS Web Worker
// Uses vendored @uzen/kokoro-js (Transformers.js + ONNX Runtime Web) with Kokoro-82M-v1.1-zh-ONNX
// and vendored OpenCC Traditional->Simplified normalization for accurate Taiwan Mandarin tones.

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.1-zh-ONNX';
const SAMPLE_RATE = 24000;
const MAX_CHUNK_LENGTH = 90;
const VOICE_PATH = new URL('./resource/kokoro/voices', self.location.href).href.replace(/\/+$/, '');

let kokoroMod = null;
let tts = null;
let loadedDevice = null;
let loadedDtype = null;
let toSimplified = null;
let loadingPromise = null;
let activeRequestId = 0;

const KOKORO_CDNS = [
  'https://cdn.jsdelivr.net/npm/@uzen/kokoro-js@1.2.4/dist/kokoro.web.js',
  'https://unpkg.com/@uzen/kokoro-js@1.2.4/dist/kokoro.web.js',
];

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

async function initModel() {
  if (tts) {
    self.postMessage({ status: 'ready', device: loadedDevice, dtype: loadedDtype });
    return;
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      self.postMessage({ status: 'loading', message: '正在初始化繁簡轉換與瀏覽器 AI 引擎…' });
      const [{ KokoroTTS }] = await Promise.all([ensureKokoroModule(), ensureConverter()]);

      // Detect WebGPU + shader-f16 capability
      let hasWebGPU = false;
      let hasF16 = false;
      try {
        if (self.navigator?.gpu) {
          const adapter = await self.navigator.gpu.requestAdapter();
          if (adapter) {
            hasWebGPU = true;
            hasF16 = Boolean(adapter.features?.has('shader-f16'));
          }
        }
      } catch {
        hasWebGPU = false;
      }

      // Build ordered fallback attempts prioritizing compact fp16 (~163 MB) and reliable execution
      const attempts = [];
      if (hasWebGPU && hasF16) {
        attempts.push({ device: 'webgpu', dtype: 'fp16' });
        attempts.push({ device: 'wasm', dtype: 'fp16' });
        attempts.push({ device: 'wasm', dtype: 'fp32' });
      } else if (hasWebGPU) {
        attempts.push({ device: 'webgpu', dtype: 'fp32' });
        attempts.push({ device: 'wasm', dtype: 'fp16' });
        attempts.push({ device: 'wasm', dtype: 'fp32' });
      } else {
        attempts.push({ device: 'wasm', dtype: 'fp16' });
        attempts.push({ device: 'wasm', dtype: 'fp32' });
      }

      let lastErr = null;
      for (const attempt of attempts) {
        try {
          self.postMessage({
            status: 'loading',
            message: `正在載入 Kokoro 中文 AI 模型（${attempt.device.toUpperCase()} / ${attempt.dtype}）…`,
            device: attempt.device,
            dtype: attempt.dtype,
          });
          const progress_callback = makeProgressReporter();
          tts = await KokoroTTS.from_pretrained(MODEL_ID, {
            dtype: attempt.dtype,
            device: attempt.device,
            voicePath: VOICE_PATH,
            progress_callback,
          });
          loadedDevice = attempt.device;
          loadedDtype = attempt.dtype;
          self.postMessage({ status: 'ready', device: loadedDevice, dtype: loadedDtype });
          return;
        } catch (err) {
          lastErr = err;
          console.warn(`[kokoro-worker] Failed with ${attempt.device}/${attempt.dtype}:`, err);
        }
      }

      throw lastErr || new Error('無法載入任何可用的模型推論後端');
    } catch (err) {
      loadingPromise = null;
      self.postMessage({
        status: 'error',
        error: `AI 語音模型載入失敗：${err?.message || String(err)}`,
      });
    }
  })();

  return loadingPromise;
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
    const startedAt = performance.now();
    let chunkIndex = 0;

    try {
      for await (const chunk of tts.stream(simplified, {
        voice,
        speed: Math.max(0.65, Math.min(1.5, Number(speed) || 1.0)),
        maxChunkLength: MAX_CHUNK_LENGTH,
      })) {
        if (requestId !== activeRequestId) return;
        const raw = chunk?.audio?.audio;
        if (!raw || raw.length === 0) continue;
        const copy = new Float32Array(raw);
        self.postMessage(
          {
            status: 'chunk',
            requestId,
            chunkIndex: chunkIndex++,
            text: chunk.text || cleaned,
            samples: copy.buffer,
            sampleRate: chunk?.audio?.sampling_rate || SAMPLE_RATE,
            elapsedMs: Math.round(performance.now() - startedAt),
          },
          [copy.buffer]
        );
      }
      if (requestId !== activeRequestId) return;
      self.postMessage({
        status: 'complete',
        requestId,
        inferenceMs: Math.round(performance.now() - startedAt),
      });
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
