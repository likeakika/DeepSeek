import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createCharacterAnimator,
  createDaFeiYuMouth,
  detectGestureFromText,
  tokenizeSyllables,
} from './lip-sync.js?v=8';

// DOM references
const studioEl = document.getElementById('studio');
const canvas = document.getElementById('stage-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingLabel = document.getElementById('loading-label');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const visemeNow = document.getElementById('viseme-now');
const speechBubble = document.getElementById('speech-bubble');
const speechBubbleText = document.getElementById('speech-bubble-text');

const aiBadge = document.getElementById('ai-badge');
const aiDetail = document.getElementById('ai-detail');
const aiProgressTrack = document.getElementById('ai-progress-track');
const aiProgressFill = document.getElementById('ai-progress-fill');
const aiVoiceSelect = document.getElementById('ai-voice-select');
const speedRange = document.getElementById('speed-range');
const speedOutput = document.getElementById('speed-output');

const speechInput = document.getElementById('speech-input');
const charCount = document.getElementById('char-count');
const speakBtn = document.getElementById('speak-btn');
const speakBtnLabel = document.getElementById('speak-btn-label');
const stopBtn = document.getElementById('stop-btn');
const speechHint = document.getElementById('speech-hint');

const bgmToggle = document.getElementById('bgm-toggle');
const viewButtons = [...document.querySelectorAll('.view-tools button')];
const quickChips = [...document.querySelectorAll('.quick-chip')];
const clipButtons = [...document.querySelectorAll('.clip-btn')];
const gestureButtons = [...document.querySelectorAll('.gesture-btn')];
const audioUpload = document.getElementById('audio-upload');

// ---------------------------------------------------------------------------
// 1. Three.js Studio Scene
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
const glCtx = renderer.getContext();
const dbgInfo = glCtx.getExtension('WEBGL_debug_renderer_info');
const gpuName = dbgInfo ? String(glCtx.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
const isSoftwareGpu = /swiftshader|llvmpipe|software|mesa/i.test(gpuName);

renderer.setPixelRatio(isSoftwareGpu ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = !isSoftwareGpu;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

try {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.34;
  pmrem.dispose();
} catch {
  // Fallback safely if PMREM is unavailable
}

const hemiLight = new THREE.HemisphereLight(0xfdfbf5, 0x8b95a5, 0.25);
const keyLight = new THREE.DirectionalLight(0xfff8f2, 4.6);
keyLight.position.set(-0.6, 5.0, 1.8);
keyLight.castShadow = !isSoftwareGpu;
keyLight.shadow.mapSize.set(1024, 1024);
Object.assign(keyLight.shadow.camera, {
  left: -2.2,
  right: 2.2,
  top: 2.8,
  bottom: -2.2,
  near: 0.5,
  far: 14,
});
keyLight.shadow.radius = 4;
keyLight.shadow.normalBias = 0.03;
keyLight.shadow.bias = -0.0004;

const fillLight = new THREE.DirectionalLight(0xdbe9ff, 0.45);
fillLight.position.set(3.0, 1.8, 3.0);

const rimLight = new THREE.DirectionalLight(0xfff8ee, 2.6);
rimLight.position.set(1.2, 3.2, -4.0);

scene.add(hemiLight, keyLight, fillLight, rimLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.ShadowMaterial({ opacity: 0.22 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.004;
floor.receiveShadow = true;
scene.add(floor);

const ringMesh = new THREE.Mesh(
  new THREE.RingGeometry(0.42, 0.45, 64),
  new THREE.MeshBasicMaterial({
    color: 0x9bb8d8,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  })
);
ringMesh.rotation.x = -Math.PI / 2;
ringMesh.position.y = 0.001;
scene.add(ringMesh);

const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);

const VIEW_PRESETS = {
  front: { azimuth: 0, polar: 1.52, distance: 3.15, targetY: 0.88 },
  closeup: { azimuth: 0.04, polar: 1.52, distance: 1.05, targetY: 1.38 },
  side: { azimuth: Math.PI / 2.2, polar: 1.50, distance: 3.05, targetY: 0.88 },
  back: { azimuth: Math.PI, polar: 1.50, distance: 3.15, targetY: 0.88 },
};

const camState = { ...VIEW_PRESETS.front };
const camGoal = { ...VIEW_PRESETS.front };
const camTarget = new THREE.Vector3(0, camState.targetY, 0);

function applyCamera(dt) {
  const k = 1 - Math.exp(-dt * 9);
  camState.azimuth += (camGoal.azimuth - camState.azimuth) * k;
  camState.polar += (camGoal.polar - camState.polar) * k;
  camState.distance += (camGoal.distance - camState.distance) * k;
  camState.targetY += (camGoal.targetY - camState.targetY) * k;

  camTarget.set(0, camState.targetY, 0);
  const sinP = Math.sin(camState.polar);
  camera.position.set(
    camTarget.x + camState.distance * sinP * Math.sin(camState.azimuth),
    camTarget.y + camState.distance * Math.cos(camState.polar),
    camTarget.z + camState.distance * sinP * Math.cos(camState.azimuth)
  );
  camera.lookAt(camTarget);
}

function setViewPreset(name) {
  const preset = VIEW_PRESETS[name];
  if (!preset) return;
  Object.assign(camGoal, preset);
  for (const btn of viewButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.view === name));
  }
}

for (const btn of viewButtons) {
  btn.addEventListener('click', () => setViewPreset(btn.dataset.view));
}

let dragging = false;
let lastX = 0;
let lastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  camGoal.azimuth -= dx * 0.008;
  camGoal.polar = Math.max(0.75, Math.min(2.1, camGoal.polar - dy * 0.006));
  for (const btn of viewButtons) btn.setAttribute('aria-pressed', 'false');
});

canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camGoal.distance = Math.max(0.65, Math.min(4.2, camGoal.distance + e.deltaY * 0.0018));
}, { passive: false });

function resize() {
  const rect = studioEl.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
// 2. Load da-fei-yu.glb & Lower Arms Immediately
// ---------------------------------------------------------------------------
let mouthCtrl = null;
let lifeCtrl = null;
let modelReady = false;
let previewGesture = 'idle';

function setStatus(state, text) {
  statusText.textContent = text;
  statusDot.classList.remove('ready', 'speaking');
  if (state === 'ready') statusDot.classList.add('ready');
  if (state === 'speaking') statusDot.classList.add('speaking');
}

function updateGestureButtons(activeName) {
  for (const btn of gestureButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.gesture === activeName));
  }
}

const loader = new GLTFLoader();
loader.load(
  './resource/da-fei-yu.glb',
  (gltf) => {
    const model = gltf.scene;
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const hips = model.getObjectByName('Hips');
    const center = hips
      ? hips.getWorldPosition(new THREE.Vector3())
      : box.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;

    scene.add(model);

    const groundedBox = new THREE.Box3().setFromObject(model);
    const height = groundedBox.max.y - groundedBox.min.y;
    const headObj = model.getObjectByName('Head');
    let headY = height * 0.84;
    if (headObj) {
      model.updateMatrixWorld(true);
      headY = headObj.getWorldPosition(new THREE.Vector3()).y + 0.06;
    }
    VIEW_PRESETS.front.targetY = height * 0.51;
    VIEW_PRESETS.side.targetY = height * 0.51;
    VIEW_PRESETS.back.targetY = height * 0.51;
    VIEW_PRESETS.closeup.targetY = headY;
    Object.assign(camGoal, VIEW_PRESETS.front);
    Object.assign(camState, VIEW_PRESETS.front);

    mouthCtrl = createDaFeiYuMouth(model);
    lifeCtrl = createCharacterAnimator(model, THREE);
    lifeCtrl.update(performance.now() / 1000, 10.0, false, 0, 0);
    modelReady = true;

    loadingOverlay.classList.add('hidden');
    speakBtn.disabled = false;
    setStatus('ready', '藍色大肥魚已就緒，輸入任何文字就能用 AI 語音說出來');
    maybeAutoWarmCachedModel();
  },
  (xhr) => {
    if (xhr.total > 0) {
      const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
      loadingLabel.textContent = `正在載入 da-fei-yu.glb… ${pct}%`;
    }
  },
  (err) => {
    console.error('Failed to load da-fei-yu.glb:', err);
    loadingLabel.textContent = '模型載入失敗，請重新整理頁面。';
    setStatus('idle', '模型載入失敗');
  }
);

// ---------------------------------------------------------------------------
// 3. Browser-Local AI TTS Engine (Kokoro-82M v1.1-zh ONNX via Web Worker)
// ---------------------------------------------------------------------------
let audioCtx = null;
let analyser = null;
let analyserData = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.connect(audioCtx.destination);
    analyserData = new Uint8Array(analyser.fftSize);
  }
  return audioCtx;
}

/** Synchronously unlock Web Audio inside a user click gesture (Chrome/Edge/Safari). */
function unlockAudioContext() {
  const ctx = ensureAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  try {
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore unlock failures
  }
  return ctx;
}

/** Encode mono Float32Array PCM samples to a playable WAV Blob (fallback when AudioContext is blocked). */
function encodeWavBlob(samples, sampleRate) {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

const speechState = {
  mode: 'idle', // 'idle' | 'ai-loading' | 'ai-playing' | 'clip'
  startedAt: 0,
  chunkStartedAt: 0,
  chunkDuration: 0,
  chunkCues: [],
  clipAudio: null,
  clipSource: null,
  aiSource: null,
  aiFallbackAudio: null,
  aiFallbackUrl: null,
  aiQueue: [],
  aiDoneGenerating: false,
  aiFullText: '',
  requestId: 0,
};

let kokoroWorker = null;
let kokoroStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'

function setAiBadge(kind, badgeText, detailText, progressPct = null) {
  aiBadge.textContent = badgeText;
  aiBadge.classList.remove('loading', 'ready', 'error');
  if (kind) aiBadge.classList.add(kind);
  if (detailText) aiDetail.textContent = detailText;
  if (progressPct === null) {
    aiProgressTrack.hidden = true;
  } else {
    aiProgressTrack.hidden = false;
    aiProgressFill.style.width = `${Math.max(2, Math.min(100, progressPct))}%`;
  }
}

function showBubble(text) {
  speechBubbleText.textContent = text;
  speechBubble.hidden = false;
}

function hideBubble() {
  speechBubble.hidden = true;
}

function clearActiveClipButtons() {
  for (const btn of clipButtons) btn.classList.remove('active');
}

function stopSpeaking() {
  speechState.requestId += 1;
  if (kokoroWorker) {
    kokoroWorker.postMessage({ type: 'stop', requestId: speechState.requestId });
  }
  if (speechState.aiSource) {
    try {
      speechState.aiSource.onended = null;
      speechState.aiSource.stop();
    } catch {}
    speechState.aiSource = null;
  }
  if (speechState.aiFallbackAudio) {
    speechState.aiFallbackAudio.pause();
    speechState.aiFallbackAudio = null;
  }
  if (speechState.aiFallbackUrl) {
    URL.revokeObjectURL(speechState.aiFallbackUrl);
    speechState.aiFallbackUrl = null;
  }
  speechState.aiQueue.length = 0;
  speechState.aiDoneGenerating = true;

  if (speechState.clipAudio) {
    speechState.clipAudio.pause();
    speechState.clipAudio.currentTime = 0;
    speechState.clipAudio = null;
  }
  clearActiveClipButtons();
  speechState.mode = 'idle';
  speechState.chunkCues = [];
  hideBubble();
  stopBtn.disabled = true;
  speakBtnLabel.textContent = '讓大肥魚說';
  updateGestureButtons(previewGesture);
  if (modelReady) setStatus('ready', '藍色大肥魚已就緒，輸入任何文字就能用 AI 語音說出來');
}

async function playNextAiChunk() {
  if (speechState.aiSource || speechState.aiFallbackAudio) return;
  if (speechState.aiQueue.length === 0) {
    if (speechState.aiDoneGenerating && (speechState.mode === 'ai-playing' || speechState.mode === 'ai-loading')) {
      stopSpeaking();
    }
    return;
  }

  const reqId = speechState.requestId;
  const entry = speechState.aiQueue.shift();
  const ctx = ensureAudioContext();

  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Fall through to check ctx.state
    }
  }
  if (reqId !== speechState.requestId) return;

  speechState.mode = 'ai-playing';
  speechState.chunkStartedAt = performance.now() / 1000;
  speechState.chunkDuration = entry.samples.length / entry.sampleRate;
  speechState.chunkCues = tokenizeSyllables(entry.text || speechState.aiFullText);
  if (!speechState.startedAt) speechState.startedAt = speechState.chunkStartedAt;

  showBubble(speechState.aiFullText);
  setStatus('speaking', '大肥魚正在用本地 AI 語音說話…');
  if (Number.isFinite(entry.peak)) {
    speechHint.textContent = `已合成 ${speechState.chunkDuration.toFixed(1)} 秒中文語音（音量峰值 ${Math.round(entry.peak * 100)}%）`;
  }

  if (ctx && ctx.state === 'running') {
    const audioBuffer = ctx.createBuffer(1, entry.samples.length, entry.sampleRate);
    audioBuffer.getChannelData(0).set(entry.samples);

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(analyser || ctx.destination);

    speechState.aiSource = src;
    src.onended = () => {
      if (speechState.aiSource !== src) return;
      speechState.aiSource = null;
      playNextAiChunk();
    };
    src.start(0);
    return;
  }

  // Direct HTMLAudioElement WAV fallback if AudioContext could not resume
  const wavBlob = encodeWavBlob(entry.samples, entry.sampleRate);
  const url = URL.createObjectURL(wavBlob);
  const audio = new Audio(url);
  speechState.aiFallbackUrl = url;
  speechState.aiFallbackAudio = audio;
  const cleanup = () => {
    if (speechState.aiFallbackAudio !== audio) return;
    speechState.aiFallbackAudio = null;
    if (speechState.aiFallbackUrl === url) {
      URL.revokeObjectURL(url);
      speechState.aiFallbackUrl = null;
    }
    playNextAiChunk();
  };
  audio.addEventListener('ended', cleanup);
  audio.addEventListener('error', cleanup);
  audio.play().catch(() => {
    speechHint.textContent = '瀏覽器暫時阻擋聲音輸出，請再點一次「讓大肥魚說」。';
    cleanup();
  });
}

function ensureKokoroWorker() {
  if (kokoroWorker) return kokoroWorker;
  kokoroWorker = new Worker('./kokoro-worker.js?v=8', { type: 'module' });
  kokoroWorker.addEventListener('message', (e) => {
    const msg = e.data || {};

    if (msg.status === 'loading') {
      kokoroStatus = 'loading';
      setAiBadge('loading', '載入中', msg.message || '正在載入 Kokoro AI 模型…', 5);
      return;
    }

    if (msg.status === 'progress') {
      kokoroStatus = 'loading';
      const pct = Math.round(msg.progress || 0);
      const mbStr =
        msg.total > 1024 * 1024
          ? ` (${(msg.loaded / 1048576).toFixed(1)} / ${(msg.total / 1048576).toFixed(1)} MB)`
          : '';
      setAiBadge('loading', `下載 ${pct}%`, `首次載入 Kokoro 模型${mbStr}，完成後會快取於瀏覽器`, pct);
      if (speechState.mode === 'ai-loading') {
        setStatus('speaking', `正在下載本地 AI 語音模型… ${pct}%`);
      }
      return;
    }

    if (msg.status === 'ready') {
      kokoroStatus = 'ready';
      const tag = `${String(msg.device || 'wasm').toUpperCase()} · ${msg.dtype || 'fp16'}`;
      setAiBadge('ready', 'AI 就緒', `Kokoro 中文語音已就緒（${tag}，完全免費）`, null);
      speechHint.textContent = `本地 AI 語音引擎已就緒（${tag}），輸入任何句子都能即時合成發音。`;
      return;
    }

    if (msg.status === 'chunk') {
      if (msg.requestId !== speechState.requestId) return;
      speechState.aiQueue.push({
        samples: new Float32Array(msg.samples),
        sampleRate: msg.sampleRate || 24000,
        text: msg.text || speechState.aiFullText,
        peak: msg.peak,
        rms: msg.rms,
      });
      playNextAiChunk();
      return;
    }

    if (msg.status === 'complete') {
      if (msg.requestId !== speechState.requestId) return;
      speechState.aiDoneGenerating = true;
      if (!speechState.aiSource && !speechState.aiFallbackAudio && speechState.aiQueue.length === 0) {
        stopSpeaking();
      }
      return;
    }

    if (msg.status === 'error') {
      if (msg.requestId && msg.requestId !== speechState.requestId) return;
      kokoroStatus = 'error';
      setAiBadge('error', '載入失敗', msg.error || 'AI 語音引擎錯誤', null);
      speechHint.textContent = msg.error || '本地 AI 語音合成失敗，請再試一次或改播預錄原聲。';
      stopSpeaking();
    }
  });

  kokoroWorker.addEventListener('error', (err) => {
    kokoroStatus = 'error';
    const detail = err?.message || err?.filename || 'Worker 載入或執行失敗';
    console.error('[kokoro-worker] error event:', err);
    setAiBadge('error', '引擎錯誤', detail, null);
    speechHint.textContent = detail;
    stopSpeaking();
  });

  return kokoroWorker;
}

// If model is already cached in browser Cache Storage from a prior visit, auto-warm silently!
async function maybeAutoWarmCachedModel() {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open('transformers-cache');
    const keys = await cache.keys();
    const hasKokoro = keys.some((req) => req.url.includes('Kokoro-82M-v1.1-zh-ONNX'));
    if (hasKokoro) {
      const worker = ensureKokoroWorker();
      worker.postMessage({ type: 'init' });
    }
  } catch {
    // Ignore cache inspection errors
  }
}

function speakWithLocalAi(rawText) {
  const text = String(rawText || '').trim();
  if (!text || !modelReady) return;

  unlockAudioContext();
  stopSpeaking();

  const reqId = ++speechState.requestId;
  speechState.mode = 'ai-loading';
  speechState.aiFullText = text;
  speechState.aiDoneGenerating = false;
  speechState.startedAt = 0;

  const gesture = detectGestureFromText(text);
  if (lifeCtrl) lifeCtrl.setGesture(gesture);
  updateGestureButtons(gesture);

  showBubble(text);
  stopBtn.disabled = false;
  speakBtnLabel.textContent = '重新生成';
  setStatus(
    'speaking',
    kokoroStatus === 'ready' ? '正在以本地 AI 合成語音…' : '首次啟動：正在下載本地 AI 中文語音模型…'
  );

  const worker = ensureKokoroWorker();
  worker.postMessage({
    type: 'generate',
    requestId: reqId,
    text,
    voice: aiVoiceSelect.value || 'zf_001',
    speed: parseFloat(speedRange.value) || 1.05,
  });
}

// Pre-recorded 鯨魚娘 clips or uploaded audio files
let uploadedObjectUrl = null;

async function playAudioClip(src, bubbleText, btnEl = null, gesture = 'explain', statusLabel = null) {
  if (!modelReady) return;
  unlockAudioContext();
  stopSpeaking();
  const reqId = ++speechState.requestId;

  const ctx = ensureAudioContext();
  if (ctx && ctx.state === 'suspended') {
    try { await ctx.resume(); } catch {}
  }
  if (reqId !== speechState.requestId) return;

  const audio = new Audio(src);
  audio.crossOrigin = 'anonymous';
  speechState.clipAudio = audio;
  speechState.clipSource = null;
  speechState.mode = 'clip';
  speechState.startedAt = performance.now() / 1000;
  speechState.chunkCues = tokenizeSyllables(bubbleText);

  const activeGesture = gesture || detectGestureFromText(bubbleText);
  if (lifeCtrl) lifeCtrl.setGesture(activeGesture);
  updateGestureButtons(activeGesture);

  if (ctx && analyser && ctx.state === 'running') {
    try {
      const source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      speechState.clipSource = source;
    } catch {
      // Fallback: play audio directly without Web Audio routing
    }
  }

  if (btnEl) btnEl.classList.add('active');
  showBubble(bubbleText);
  stopBtn.disabled = false;
  setStatus('speaking', statusLabel || '正在播放預錄語音…');

  audio.addEventListener('ended', () => {
    if (speechState.clipAudio === audio) stopSpeaking();
  });
  audio.addEventListener('error', () => {
    if (speechState.clipAudio === audio) stopSpeaking();
  });
  audio.play().catch(() => {
    speechHint.textContent = '瀏覽器阻擋了音訊播放，請再點一次按鈕。';
    stopSpeaking();
  });
}

// Background Music Toggle
const bgmAudio = new Audio('./resource/audio/bgm/dafeiyu.mp3');
bgmAudio.loop = true;
bgmAudio.volume = 0.22;

bgmToggle.addEventListener('click', () => {
  const on = bgmToggle.getAttribute('aria-pressed') === 'true';
  if (on) {
    bgmAudio.pause();
    bgmToggle.setAttribute('aria-pressed', 'false');
  } else {
    bgmAudio.play().then(() => {
      bgmToggle.setAttribute('aria-pressed', 'true');
    }).catch(() => {});
  }
});

// ---------------------------------------------------------------------------
// 4. UI Event Wiring
// ---------------------------------------------------------------------------
function updateCharCount() {
  charCount.textContent = `${speechInput.value.length} 字`;
}
speechInput.addEventListener('input', updateCharCount);
updateCharCount();

speakBtn.addEventListener('click', () => speakWithLocalAi(speechInput.value));
stopBtn.addEventListener('click', stopSpeaking);

speechInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    speakWithLocalAi(speechInput.value);
  }
});

speedRange.addEventListener('input', () => {
  speedOutput.textContent = `${parseFloat(speedRange.value).toFixed(2).replace(/0$/, '')}×`;
});

for (const chip of quickChips) {
  chip.addEventListener('click', () => {
    speechInput.value = chip.dataset.text || '';
    updateCharCount();
    speakWithLocalAi(speechInput.value);
  });
}

for (const btn of clipButtons) {
  btn.addEventListener('click', () => {
    playAudioClip(
      btn.dataset.src,
      btn.dataset.label,
      btn,
      btn.dataset.gesture || 'explain',
      `正在播放：${btn.textContent.trim()}`
    );
  });
}

for (const btn of gestureButtons) {
  btn.addEventListener('click', () => {
    const g = btn.dataset.gesture || 'idle';
    previewGesture = g;
    updateGestureButtons(g);
    if (lifeCtrl && g !== 'idle') {
      lifeCtrl.setGesture(g);
    }
  });
}

if (audioUpload) {
  audioUpload.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedObjectUrl) URL.revokeObjectURL(uploadedObjectUrl);
    uploadedObjectUrl = URL.createObjectURL(file);
    playAudioClip(uploadedObjectUrl, `🎵 ${file.name}`, null, 'explain', `正在播放：${file.name}`);
    audioUpload.value = '';
  });
}

// ---------------------------------------------------------------------------
// 5. Animation Loop
// ---------------------------------------------------------------------------
let lastFrameTime = performance.now() / 1000;
let lastRenderMs = 0;

function readAudioRms() {
  if (!analyser || !analyserData) return 0;
  analyser.getByteTimeDomainData(analyserData);
  let sum = 0;
  for (let i = 0; i < analyserData.length; i++) {
    const n = (analyserData[i] - 128) / 128;
    sum += n * n;
  }
  return Math.sqrt(sum / analyserData.length);
}

function animate(tsMs = performance.now()) {
  requestAnimationFrame(animate);
  if (isSoftwareGpu && tsMs - lastRenderMs < 50) return;
  lastRenderMs = tsMs;

  const now = tsMs / 1000;
  const dt = Math.min(0.08, Math.max(0.001, now - lastFrameTime));
  lastFrameTime = now;

  applyCamera(dt);

  const isAudioPlaying = speechState.mode === 'ai-playing' || speechState.mode === 'clip';
  const elapsed = isAudioPlaying ? Math.max(0, now - speechState.startedAt) : now;
  let audioRms = 0;

  if (mouthCtrl) {
    if (speechState.mode === 'ai-playing') {
      const chunkElapsed = Math.max(0, now - speechState.chunkStartedAt);
      if (speechState.aiFallbackAudio) {
        mouthCtrl.updateFromText(true, chunkElapsed, speechState.chunkCues, parseFloat(speedRange.value) || 1.05, dt);
      } else {
        audioRms = readAudioRms();
        mouthCtrl.updateFromAudioAndText(
          true,
          audioRms,
          chunkElapsed,
          speechState.chunkDuration,
          speechState.chunkCues,
          dt
        );
      }
    } else if (speechState.mode === 'clip') {
      if (speechState.clipSource) {
        audioRms = readAudioRms();
        mouthCtrl.updateFromAudioLevel(true, audioRms, elapsed, dt);
      } else {
        mouthCtrl.updateFromText(true, elapsed, speechState.chunkCues, 1.0, dt);
      }
    } else {
      mouthCtrl.updateFromAudioLevel(false, 0, 0, dt);
    }
    if (visemeNow.textContent !== mouthCtrl.label) {
      visemeNow.textContent = mouthCtrl.label;
    }
  }

  if (lifeCtrl) {
    const showGesture = isAudioPlaying || previewGesture !== 'idle';
    const energy = isAudioPlaying ? Math.min(1, audioRms * 5.4 + 0.4) : 0.78;
    lifeCtrl.update(now, dt, showGesture, elapsed, energy);
  }

  renderer.render(scene, camera);
}

animate();
