/**
 * gemma-worker.js — Browser-local Gemma 4 / Qwen3.5 LLM Web Worker via LiteRT-LM (@litert-lm/core@0.21.0)
 *
 * Runs 100% locally in the browser on WebGPU with zero AI token cost and automatic
 * Chromium Cache API section caching, inspired by Yoga2's on-device LiteRT-LM architecture.
 */

const LITERT_SDK_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.21.0/+esm';
const LITERT_CACHE_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.21.0/model-cache/+esm';
const LITERT_WASM_DIR = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.21.0/wasm/';

const MODEL_CATALOG = {
  'gemma-4-e2b': {
    id: 'gemma-4-e2b',
    label: 'Gemma 4 E2B',
    model: 'hf://litert-community/gemma-4-E2B-it-litert-lm@main/gemma-4-E2B-it-gpu.litertlm',
    approxMB: 2390,
    maxNumTokens: 2048,
  },
  'qwen3.5-0.8b': {
    id: 'qwen3.5-0.8b',
    label: 'Qwen3.5 0.8B',
    model: 'hf://litert-community/Qwen3.5-0.8B@3c9bcc8abb15bb26e89ed2b046b9cc800a606760/Qwen3.5-0.8B_mixed48_h1024.litertlm',
    approxMB: 487,
    maxNumTokens: 2048,
  },
};

const SYSTEM_PROMPT = [
  '你是「藍色大肥魚」（也叫大肥魚或鯨魚娘），一隻愛吃白米飯、親切可愛又帶一點俏皮傲嬌的 3D 互動玩偶。',
  '回答規則：',
  '1. 一律使用自然口語的繁體中文回答，可親切稱呼對方為「魚片」或「你」。',
  '2. 先正面回答使用者的問題，再自然帶一點大肥魚的可愛語氣。',
  '3. 回覆精簡扼要（2 到 4 句、約 40 到 120 字），適合直接用語音唸出來。',
  '4. 不要使用 Markdown 語法、星號、編號清單、井字號或表情符號，只輸出純口語文字。',
].join('\n');

let litertLib = null;
let litertCacheLib = null;
let wasmLoaded = false;
let engine = null;
let loadedModelId = null;
let loadedModelLabel = '';
let loadAbort = null;
let activeConversation = null;
let activeRequestId = null;
const cancelledRequests = new Set();

async function ensureSdkModule() {
  if (litertLib) return litertLib;
  litertLib = await import(LITERT_SDK_URL);
  return litertLib;
}

async function ensureCacheModule() {
  if (litertCacheLib) return litertCacheLib;
  litertCacheLib = await import(LITERT_CACHE_URL);
  return litertCacheLib;
}

async function probeWebGpu() {
  if (!globalThis.navigator?.gpu) {
    return {
      supported: false,
      hasF16: false,
      reason: '此瀏覽器不支援 WebGPU，請使用最新版桌面版 Chrome / Edge 並開啟硬體加速。',
    };
  }
  let timer = null;
  try {
    const adapter = await Promise.race([
      navigator.gpu.requestAdapter(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('WebGPU 偵測逾時')), 8000);
      }),
    ]);
    if (!adapter) {
      return {
        supported: false,
        hasF16: false,
        reason: '找不到可用的 WebGPU 顯示卡介面（可能處於無 GPU 環境或未啟用硬體加速）。',
      };
    }
    const hasF16 = Boolean(adapter.features?.has?.('shader-f16'));
    if (!hasF16) {
      return {
        supported: false,
        hasF16: false,
        reason: '此裝置的 WebGPU 不支援 shader-f16，無法執行 Gemma 4 / Qwen3.5 網頁版模型。',
      };
    }
    return { supported: true, hasF16: true, reason: '' };
  } catch (err) {
    return {
      supported: false,
      hasF16: false,
      reason: err?.message || '無法存取 WebGPU。',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function listCachedModels() {
  try {
    const cacheMod = await ensureCacheModule();
    const cache = cacheMod.getDefaultModelCache?.();
    if (!cache || typeof cache.list !== 'function') return [];
    const entries = await cache.list();
    return Array.isArray(entries)
      ? entries.map((e) => ({
          key: e.key,
          hfRepo: e.hfRepo || '',
          hfPath: e.hfPath || '',
          url: e.url || '',
          size: e.size || 0,
        }))
      : [];
  } catch {
    return [];
  }
}

function stripThinking(raw) {
  let out = String(raw || '');
  // Remove complete <think>...</think> blocks
  out = out.replace(/<think>[\s\S]*?<\/think>/gi, '');
  // If an unclosed <think> is currently streaming, hide everything after it
  const openIdx = out.search(/<think>/i);
  if (openIdx !== -1) {
    out = out.slice(0, openIdx);
  }
  return out.trimStart();
}

function extractChunkText(chunk) {
  const content = chunk?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    let text = '';
    for (const part of content) {
      if (part?.type === 'text' && typeof part.text === 'string') {
        text += part.text;
      }
    }
    return text;
  }
  return '';
}

async function closeCurrentEngine() {
  if (activeConversation) {
    try { activeConversation.cancel?.(); } catch {}
    try { await (activeConversation.close?.() || activeConversation.delete?.()); } catch {}
    activeConversation = null;
  }
  if (engine) {
    try { await (engine.close?.() || engine.delete?.()); } catch {}
    engine = null;
  }
  loadedModelId = null;
  loadedModelLabel = '';
}

async function handleProbe() {
  const gpu = await probeWebGpu();
  const cached = gpu.supported ? await listCachedModels() : [];
  const cachedIds = [];
  for (const [id, entry] of Object.entries(MODEL_CATALOG)) {
    const hit = cached.some(
      (c) =>
        (c.hfPath && entry.model.includes(c.hfPath)) ||
        (c.url && entry.model.includes(c.url)) ||
        (c.hfRepo && entry.model.includes(c.hfRepo))
    );
    if (hit) cachedIds.push(id);
  }
  self.postMessage({
    type: 'probe-result',
    supported: gpu.supported,
    hasF16: gpu.hasF16,
    reason: gpu.reason,
    cachedIds,
    loadedModelId,
    loadedModelLabel,
  });
}

async function handleLoad({ modelId = 'gemma-4-e2b', localFile = null } = {}) {
  if (loadAbort) {
    try { loadAbort.abort(); } catch {}
    loadAbort = null;
  }

  const gpu = await probeWebGpu();
  if (!gpu.supported) {
    self.postMessage({ type: 'error', stage: 'gpu', error: gpu.reason });
    return;
  }

  const entry = localFile
    ? {
        id: `local:${localFile.name}`,
        label: localFile.name.replace(/\.litertlm$/i, ''),
        model: localFile,
        approxMB: Math.round((localFile.size || 0) / 1048576),
        maxNumTokens: 2048,
      }
    : MODEL_CATALOG[modelId] || MODEL_CATALOG['gemma-4-e2b'];

  if (engine && loadedModelId === entry.id) {
    self.postMessage({
      type: 'ready',
      modelId: loadedModelId,
      label: loadedModelLabel,
    });
    return;
  }

  await closeCurrentEngine();

  const controller = new AbortController();
  loadAbort = controller;

  try {
    self.postMessage({
      type: 'progress',
      phase: 'sdk',
      progress: 2,
      detail: '正在載入 LiteRT-LM WebGPU 引擎…',
    });

    const lib = await ensureSdkModule();
    if (!wasmLoaded) {
      await lib.loadLiteRtLm(LITERT_WASM_DIR);
      wasmLoaded = true;
    }

    if (controller.signal.aborted) return;

    self.postMessage({
      type: 'progress',
      phase: 'model',
      progress: 5,
      detail: localFile
        ? `正在載入本機模型 ${entry.label}…`
        : `正在連線並檢查快取（${entry.label}）…`,
    });

    let lastReportAt = 0;
    const created = await lib.Engine.create({
      model: entry.model,
      maxNumTokens: entry.maxNumTokens,
      signal: controller.signal,
      onModelLoadProgress: ({ source, loadedBytes, totalBytes }) => {
        const now = performance.now();
        const total = totalBytes || entry.approxMB * 1048576;
        const pct = total > 0 ? Math.min(99, Math.max(5, Math.round((loadedBytes / total) * 100))) : 10;
        if (now - lastReportAt < 180 && pct < 99) return;
        lastReportAt = now;
        const loadedMB = (loadedBytes / 1048576).toFixed(0);
        const totalMB = total > 0 ? (total / 1048576).toFixed(0) : '?';
        const action = source === 'cache' ? '從瀏覽器快取讀取' : '下載';
        self.postMessage({
          type: 'progress',
          phase: source === 'cache' ? 'cache' : 'download',
          progress: pct,
          loadedBytes,
          totalBytes: total,
          detail: `${action} ${entry.label}：${loadedMB} / ${totalMB} MB（${pct}%）`,
        });
      },
    });

    if (controller.signal.aborted) {
      try { await (created.close?.() || created.delete?.()); } catch {}
      return;
    }

    engine = created;
    loadedModelId = entry.id;
    loadedModelLabel = entry.label;
    loadAbort = null;

    self.postMessage({
      type: 'ready',
      modelId: loadedModelId,
      label: loadedModelLabel,
    });
  } catch (err) {
    loadAbort = null;
    if (controller.signal.aborted || err?.name === 'AbortError') {
      self.postMessage({ type: 'cancelled-load' });
      return;
    }
    const msg = err?.message || String(err || '模型載入失敗');
    self.postMessage({
      type: 'error',
      stage: 'load',
      error: `無法載入 ${entry.label}：${msg}`,
    });
  }
}

async function handleAsk({ requestId, question, history = [] }) {
  if (!engine) {
    self.postMessage({
      type: 'error',
      requestId,
      stage: 'ask',
      error: '尚未載入 Gemma 4 模型，請先點擊「下載並載入模型」。',
    });
    return;
  }

  if (cancelledRequests.delete(requestId)) {
    self.postMessage({ type: 'cancelled', requestId });
    return;
  }

  // Keep the most recent turns (up to 6 turns = 12 messages) so KV cache stays fast
  const trimmedHistory = Array.isArray(history)
    ? history
        .slice(-12)
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.content)
        .map((m) => ({ role: m.role, content: String(m.content) }))
    : [];

  const prefaceMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...trimmedHistory,
  ];

  activeRequestId = requestId;
  const startedAt = performance.now();
  let conversation = null;

  try {
    conversation = await engine.createConversation({
      preface: {
        messages: prefaceMessages,
        extra_context: { enable_thinking: false },
      },
      sessionConfig: {
        maxOutputTokens: 256,
        samplerParams: { k: 40, p: 0.95, temperature: 0.7 },
      },
    });
    activeConversation = conversation;

    if (cancelledRequests.delete(requestId)) {
      self.postMessage({ type: 'cancelled', requestId });
      return;
    }

    let rawFull = '';
    const stream = conversation.sendMessageStream({
      role: 'user',
      content: String(question || '').trim(),
    });

    for await (const chunk of stream) {
      if (cancelledRequests.has(requestId)) {
        break;
      }
      const delta = extractChunkText(chunk);
      if (delta) {
        rawFull += delta;
        const clean = stripThinking(rawFull);
        if (clean) {
          self.postMessage({
            type: 'token',
            requestId,
            text: clean,
          });
        }
      }
    }

    if (cancelledRequests.delete(requestId)) {
      self.postMessage({ type: 'cancelled', requestId });
      return;
    }

    const finalText = stripThinking(rawFull).trim();
    const elapsedSec = (performance.now() - startedAt) / 1000;
    self.postMessage({
      type: 'reply',
      requestId,
      text: finalText || '唔…我剛剛有點走神，可以再問我一次嗎？',
      elapsedSec,
    });
  } catch (err) {
    if (cancelledRequests.delete(requestId) || /cancel/i.test(String(err?.message || ''))) {
      self.postMessage({ type: 'cancelled', requestId });
      return;
    }
    self.postMessage({
      type: 'error',
      requestId,
      stage: 'ask',
      error: `回答生成失敗：${err?.message || String(err)}`,
    });
  } finally {
    if (activeConversation === conversation) {
      activeConversation = null;
    }
    if (activeRequestId === requestId) {
      activeRequestId = null;
    }
    if (conversation) {
      try { await (conversation.close?.() || conversation.delete?.()); } catch {}
    }
  }
}

let askQueue = Promise.resolve();

self.addEventListener('message', (e) => {
  const msg = e.data || {};

  if (msg.type === 'probe') {
    handleProbe();
    return;
  }

  if (msg.type === 'load') {
    handleLoad({ modelId: msg.modelId, localFile: msg.localFile || null });
    return;
  }

  if (msg.type === 'cancel-load') {
    if (loadAbort) {
      try { loadAbort.abort(); } catch {}
      loadAbort = null;
    }
    return;
  }

  if (msg.type === 'unload') {
    if (loadAbort) {
      try { loadAbort.abort(); } catch {}
      loadAbort = null;
    }
    closeCurrentEngine().then(() => {
      self.postMessage({ type: 'unloaded' });
    });
    return;
  }

  if (msg.type === 'cancel-ask') {
    if (msg.requestId !== undefined) {
      cancelledRequests.add(msg.requestId);
    }
    if (activeConversation && (msg.requestId === undefined || msg.requestId === activeRequestId)) {
      try { activeConversation.cancel?.(); } catch {}
    }
    return;
  }

  if (msg.type === 'ask') {
    askQueue = askQueue
      .then(() => handleAsk(msg))
      .catch(() => {});
  }
});
