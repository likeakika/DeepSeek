import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createCharacterAnimator,
  createDaFeiYuMouth,
  detectGestureFromText,
  tokenizeSyllables,
} from './lip-sync.js?v=12';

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

const modeTabTts = document.getElementById('mode-tab-tts');
const modeTabQa = document.getElementById('mode-tab-qa');
const modeTtsView = document.getElementById('mode-tts-view');
const modeQaView = document.getElementById('mode-qa-view');

const tabBreeze = document.getElementById('tab-breeze');
const tabNative = document.getElementById('tab-native');
const tabKokoro = document.getElementById('tab-kokoro');
const engineBreezePanel = document.getElementById('engine-breeze-panel');
const engineNativePanel = document.getElementById('engine-native-panel');
const engineKokoroPanel = document.getElementById('engine-kokoro-panel');
const kokoroVoiceControls = document.getElementById('kokoro-voice-controls');

const nativeBadge = document.getElementById('native-badge');
const nativeDetail = document.getElementById('native-detail');
const nativeVoiceSelect = document.getElementById('native-voice-select');
const nativeRateRange = document.getElementById('native-rate-range');
const nativeRateOutput = document.getElementById('native-rate-output');
const nativePitchRange = document.getElementById('native-pitch-range');
const nativePitchOutput = document.getElementById('native-pitch-output');

const breezeBadge = document.getElementById('breeze-badge');
const breezeDetail = document.getElementById('breeze-detail');
const breezeUrlInput = document.getElementById('breeze-url');
const breezeCheckBtn = document.getElementById('breeze-check-btn');
const breezeVoiceSelect = document.getElementById('breeze-voice-select');
const breezeStyleSelect = document.getElementById('breeze-style-select');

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

const gemmaBadge = document.getElementById('gemma-badge');
const gemmaDetail = document.getElementById('gemma-detail');
const gemmaProgressTrack = document.getElementById('gemma-progress-track');
const gemmaProgressFill = document.getElementById('gemma-progress-fill');
const gemmaModelSelect = document.getElementById('gemma-model-select');
const gemmaLoadBtn = document.getElementById('gemma-load-btn');
const gemmaUnloadBtn = document.getElementById('gemma-unload-btn');
const gemmaFileInput = document.getElementById('gemma-file-input');
const gemmaAutospeak = document.getElementById('gemma-autospeak');
const qaVoiceSelect = document.getElementById('qa-voice-select');
const qaMessages = document.getElementById('qa-messages');
const qaClearBtn = document.getElementById('qa-clear-btn');
const qaQuickChips = [...document.querySelectorAll('#mode-qa-view .qa-quick-chip')];
const qaInput = document.getElementById('qa-input');
const qaMicBtn = document.getElementById('qa-mic-btn');
const qaMicLabel = document.getElementById('qa-mic-label');
const qaAskBtn = document.getElementById('qa-ask-btn');
const qaAskLabel = document.getElementById('qa-ask-label');
const qaStopBtn = document.getElementById('qa-stop-btn');
const qaHint = document.getElementById('qa-hint');

const bgmToggle = document.getElementById('bgm-toggle');
const viewButtons = [...document.querySelectorAll('.view-tools button')];
const quickChips = [...document.querySelectorAll('#mode-tts-view .quick-chip')];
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
let activeMode = 'tts'; // 'tts' | 'qa'
let activeEngine = 'breeze'; // 'breeze' | 'native' | 'kokoro'
let breezeConnected = false;
let breezeProbed = false;
let kokoroStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'

const nativeTtsSupported =
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  typeof window.SpeechSynthesisUtterance === 'function';
let nativeVoices = [];
let nativeLastStoppedAt = 0;

let gemmaWorker = null;
let gemmaStatus = 'idle'; // 'idle' | 'probing' | 'unsupported' | 'loading' | 'ready' | 'error'
let gemmaWebGpuSupported = null;
let gemmaCachedIds = [];
let gemmaLoadedModelId = null;
let gemmaLoadedLabel = '';
let gemmaGenerating = false;
let gemmaAskReqId = 0;
let gemmaHistory = [];
let activeQaBotMsg = null;
let speechRec = null;
let micListening = false;
const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition || null;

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

function canSpeakWithActiveVoice() {
  if (!modelReady) return false;
  if (activeEngine === 'breeze') return breezeConnected;
  if (activeEngine === 'native') return nativeTtsSupported;
  return true;
}

function getReadyStatusText() {
  if (activeMode === 'qa') {
    if (gemmaStatus === 'ready') {
      return `藍色大肥魚已就緒（${gemmaLoadedLabel || 'Gemma 4'} 本地問答模式）`;
    }
    if (gemmaStatus === 'unsupported') {
      return '模型已就緒（此環境不支援 WebGPU，無法載入 Gemma 4）';
    }
    return '模型已就緒（請載入 Gemma 4 開始本地問答）';
  }
  if (activeEngine === 'breeze' && !breezeConnected) {
    return '模型已就緒（尚未偵測到本機語音，發音按鍵已停用）';
  }
  if (activeEngine === 'native' && !nativeTtsSupported) {
    return '模型已就緒（此瀏覽器不支援系統原生 TTS）';
  }
  return '藍色大肥魚已就緒，輸入任何文字就能說話';
}

function syncSpeakControlsState() {
  breezeVoiceSelect.disabled = !breezeConnected;
  breezeStyleSelect.disabled = !breezeConnected;
  nativeVoiceSelect.disabled = !nativeTtsSupported;
  nativeRateRange.disabled = !nativeTtsSupported;
  nativePitchRange.disabled = !nativeTtsSupported;

  const canSpeak = canSpeakWithActiveVoice();
  speakBtn.disabled = !canSpeak;
  for (const chip of quickChips) {
    chip.disabled = !canSpeak;
  }

  if (speechState.mode === 'idle') {
    if (modelReady && !gemmaGenerating) {
      setStatus('ready', getReadyStatusText());
    }
    if (activeEngine === 'breeze') {
      if (!breezeProbed) {
        speechHint.textContent = '正在偵測本機 Breeze 大肥魚語音服務；未偵測到時會暫時停用發音按鍵。';
      } else if (breezeConnected) {
        speechHint.textContent = '已連線本機 Breeze 大肥魚語音服務，輸入任何文字就能用大肥魚原聲發音！';
      } else {
        speechHint.textContent = '未偵測到本機 Breeze 語音服務，發音按鍵已停用。請先啟動本機腳本後點「偵測連線」，或切換至「🔊 系統原生 TTS」／「🌐 Kokoro AI」。';
      }
    } else if (activeEngine === 'native') {
      speechHint.textContent = nativeTtsSupported
        ? '系統原生 TTS（零下載、零延遲、零 Token）：直接呼叫裝置內建中文語音發聲，並同步驅動 3D 嘴型與手勢。'
        : '此瀏覽器不支援系統原生 SpeechSynthesis 語音引擎，請切換至其他語音引擎。';
    } else {
      speechHint.textContent =
        kokoroStatus === 'ready'
          ? '瀏覽器本地 AI 語音（Kokoro）已就緒，輸入任何句子都能即時合成發音。'
          : '已切換至瀏覽器 AI (Kokoro)：首次發音會下載本地中文語音模型並快取，免安裝、零 Token。';
    }
  }

  syncQaVoiceBar();
  syncQaControlsState();
}

function setActiveEngine(engine) {
  activeEngine = engine === 'breeze' || engine === 'native' || engine === 'kokoro' ? engine : 'breeze';
  tabBreeze.setAttribute('aria-selected', String(activeEngine === 'breeze'));
  tabNative.setAttribute('aria-selected', String(activeEngine === 'native'));
  tabKokoro.setAttribute('aria-selected', String(activeEngine === 'kokoro'));
  engineBreezePanel.hidden = activeEngine !== 'breeze';
  engineNativePanel.hidden = activeEngine !== 'native';
  engineKokoroPanel.hidden = activeEngine !== 'kokoro';
  kokoroVoiceControls.hidden = activeEngine !== 'kokoro';
  if (qaVoiceSelect) qaVoiceSelect.value = activeEngine;
  if (activeEngine === 'native') refreshNativeVoices();
  syncSpeakControlsState();
}

tabBreeze.addEventListener('click', () => {
  setActiveEngine('breeze');
  checkBreezeHealth({ autoSwitch: false, silent: false });
});
tabNative.addEventListener('click', () => setActiveEngine('native'));
tabKokoro.addEventListener('click', () => setActiveEngine('kokoro'));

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
    syncSpeakControlsState();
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
// 3. Shared Web Audio Engine (Unlock + Analyser + WAV Fallback)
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
  mode: 'idle', // 'idle' | 'ai-loading' | 'ai-playing' | 'clip' | 'native'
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
  breezeAbort: null,
  nativeUtterance: null,
  nativeTimer: null,
  nativeKeepAlive: null,
  nativeRate: 1.05,
  requestId: 0,
};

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

function clearNativeTtsTimers() {
  if (speechState.nativeTimer) {
    clearTimeout(speechState.nativeTimer);
    speechState.nativeTimer = null;
  }
  if (speechState.nativeKeepAlive) {
    clearInterval(speechState.nativeKeepAlive);
    speechState.nativeKeepAlive = null;
  }
}

function stopSpeaking() {
  speechState.requestId += 1;
  if (kokoroWorker) {
    kokoroWorker.postMessage({ type: 'stop', requestId: speechState.requestId });
  }
  if (speechState.breezeAbort) {
    try { speechState.breezeAbort.abort(); } catch {}
    speechState.breezeAbort = null;
  }
  clearNativeTtsTimers();
  if (speechState.nativeUtterance) {
    try {
      speechState.nativeUtterance.onstart = null;
      speechState.nativeUtterance.onend = null;
      speechState.nativeUtterance.onerror = null;
      speechState.nativeUtterance.onboundary = null;
    } catch {}
    speechState.nativeUtterance = null;
  }
  if (nativeTtsSupported) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
        nativeLastStoppedAt = performance.now();
      }
    } catch {}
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
  if (!gemmaGenerating) {
    hideBubble();
    updateGestureButtons(previewGesture);
    if (modelReady) setStatus('ready', getReadyStatusText());
  }
  stopBtn.disabled = true;
  speakBtnLabel.textContent = '讓大肥魚說';
  syncQaControlsState();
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
    try { await ctx.resume(); } catch {}
  }
  if (reqId !== speechState.requestId) return;

  speechState.mode = 'ai-playing';
  speechState.chunkStartedAt = performance.now() / 1000;
  speechState.chunkDuration = entry.samples.length / entry.sampleRate;
  speechState.chunkCues = tokenizeSyllables(entry.text || speechState.aiFullText);
  if (!speechState.startedAt) speechState.startedAt = speechState.chunkStartedAt;

  showBubble(speechState.aiFullText);
  setStatus(
    'speaking',
    entry.engine === 'breeze' ? '大肥魚正在用本機 Breeze 原聲說話…' : '大肥魚正在用本地 AI 語音說話…'
  );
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

  // Fallback HTMLAudioElement WAV player if AudioContext stays suspended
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

// ---------------------------------------------------------------------------
// 4. Local Breeze TTS 2 Engine (caiji12138 / Breeze-TTS-2.cpp /v1/audio/speech)
// ---------------------------------------------------------------------------
let breezeProbeSeq = 0;

try {
  const savedUrl = localStorage.getItem('dafeiyu_breeze_url');
  if (savedUrl) breezeUrlInput.value = savedUrl;
} catch {}

function getBreezeBaseUrl() {
  const raw = String(breezeUrlInput.value || 'http://127.0.0.1:8080').trim().replace(/\/+$/, '');
  try { localStorage.setItem('dafeiyu_breeze_url', raw); } catch {}
  return raw || 'http://127.0.0.1:8080';
}

function setBreezeBadge(kind, badgeText, detailText) {
  breezeBadge.textContent = badgeText;
  breezeBadge.classList.remove('loading', 'ready', 'error');
  if (kind) breezeBadge.classList.add(kind);
  if (detailText) breezeDetail.textContent = detailText;
}

async function checkBreezeHealth({ autoSwitch = false, silent = false } = {}) {
  const probeId = ++breezeProbeSeq;
  const base = getBreezeBaseUrl();
  breezeCheckBtn.disabled = true;
  if (!silent) setBreezeBadge('loading', '偵測中', `正在連線 ${base}…`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);
  try {
    const res = await fetch(`${base}/health`, { signal: controller.signal });
    clearTimeout(timeout);
    if (probeId !== breezeProbeSeq) return breezeConnected;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || typeof data !== 'object') throw new Error('Invalid health payload');
    breezeConnected = true;
    breezeProbed = true;

    const accel = data?.gpu ? 'GPU' : data?.backend || 'Local';
    setBreezeBadge('ready', '已連線', `本機 Breeze TTS 2 就緒（${accel} · ${data?.sample_rate || 24000} Hz）`);

    // Populate live voice list from /v1/voices
    try {
      const vRes = await fetch(`${base}/v1/voices`);
      if (vRes.ok && probeId === breezeProbeSeq) {
        const vJson = await vRes.json();
        const list = Array.isArray(vJson) ? vJson : Array.isArray(vJson?.voices) ? vJson.voices : [];
        if (list.length > 0) {
          const prev = breezeVoiceSelect.value || 'dafeiyu';
          breezeVoiceSelect.innerHTML = '';
          const ids = list.map((item) => (typeof item === 'string' ? item : item?.id || item?.name)).filter(Boolean);
          // Put dafeiyu first if available
          ids.sort((a, b) => (a === 'dafeiyu' ? -1 : b === 'dafeiyu' ? 1 : a.localeCompare(b)));
          for (const id of ids) {
            const opt = document.createElement('option');
            opt.value = id;
            opt.textContent = id === 'dafeiyu' ? 'dafeiyu（大肥魚原聲）' : id;
            breezeVoiceSelect.appendChild(opt);
          }
          if (ids.includes(prev)) breezeVoiceSelect.value = prev;
          else if (ids.includes('dafeiyu')) breezeVoiceSelect.value = 'dafeiyu';
        }
      }
    } catch {
      // Keep default voice dropdown list
    }

    if (autoSwitch) {
      setActiveEngine('breeze');
    } else {
      syncSpeakControlsState();
    }
    return true;
  } catch {
    clearTimeout(timeout);
    if (probeId !== breezeProbeSeq) return breezeConnected;
    breezeConnected = false;
    breezeProbed = true;
    if (!silent) {
      setBreezeBadge('error', '未啟動', `連不上 ${base}（請先在本機啟動 Breeze 並加上 --cors）`);
    } else {
      setBreezeBadge('', '未啟動', '若要使用大肥魚原聲，請先在本機啟動 Breeze 服務');
    }
    syncSpeakControlsState();
    return false;
  } finally {
    if (probeId === breezeProbeSeq) {
      breezeCheckBtn.disabled = false;
    }
  }
}

breezeCheckBtn.addEventListener('click', () => checkBreezeHealth({ autoSwitch: false, silent: false }));
breezeUrlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    checkBreezeHealth({ autoSwitch: false, silent: false });
  }
});

function concatInt16Buffers(chunks) {
  let totalBytes = 0;
  for (const c of chunks) totalBytes += c.byteLength;
  const merged = new Uint8Array(totalBytes);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.byteLength;
  }
  const count = Math.floor(totalBytes / 2);
  const view = new DataView(merged.buffer, merged.byteOffset, count * 2);
  const out = new Float32Array(count);
  let peak = 0;
  for (let i = 0; i < count; i++) {
    const v = view.getInt16(i * 2, true) / 32768;
    const av = Math.abs(v);
    if (av > peak) peak = av;
    out[i] = v;
  }
  return { samples: out, peak };
}

async function speakWithBreeze(rawText) {
  const text = String(rawText || '').trim();
  if (!text || !modelReady || !breezeConnected) return;

  unlockAudioContext();
  stopSpeaking();

  const reqId = ++speechState.requestId;
  const controller = new AbortController();
  speechState.breezeAbort = controller;
  speechState.mode = 'ai-loading';
  speechState.aiFullText = text;
  speechState.aiDoneGenerating = false;
  speechState.startedAt = 0;

  const gesture = detectGestureFromText(text);
  if (lifeCtrl) lifeCtrl.setGesture(gesture);
  updateGestureButtons(gesture);

  showBubble(text);
  stopBtn.disabled = false;
  qaStopBtn.disabled = false;
  speakBtnLabel.textContent = '重新生成';
  setStatus('speaking', '正在呼叫本機 Breeze 大肥魚語音…');

  const base = getBreezeBaseUrl();
  const voice = breezeVoiceSelect.value || 'dafeiyu';
  const instructions = breezeStyleSelect.value || '自然、清晰、口语化，语速适中';

  try {
    const response = await fetch(`${base}/v1/audio/speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'tts-1',
        input: text,
        voice,
        instructions,
        cfg_scale: 1.2,
        seed: 42,
        response_format: 'pcm',
      }),
      signal: controller.signal,
    });

    if (reqId !== speechState.requestId) return;
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Breeze HTTP ${response.status}: ${detail.slice(0, 160)}`);
    }

    breezeConnected = true;
    breezeProbed = true;
    setBreezeBadge('ready', '已連線', `本機 Breeze TTS 2（音色：${voice}）`);

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const sampleRate = parseInt(response.headers.get('x-sample-rate') || '24000', 10) || 24000;

    // Stream raw s16le PCM chunks as Breeze generates them (~0.5s first audio!)
    if (response.body && (!contentType || contentType.includes('pcm') || contentType.includes('octet-stream'))) {
      const reader = response.body.getReader();
      let pendingChunks = [];
      let pendingBytes = 0;
      let tailByte = null;
      const MIN_FLUSH_BYTES = sampleRate * 2 * 0.45; // ~0.45s cushion per chunk

      const flushPending = () => {
        if (pendingBytes < 2) return;
        const { samples, peak } = concatInt16Buffers(pendingChunks);
        pendingChunks = [];
        pendingBytes = 0;
        if (samples.length === 0) return;
        speechState.aiQueue.push({
          samples,
          sampleRate,
          text,
          peak,
          engine: 'breeze',
        });
        playNextAiChunk();
      };

      while (true) {
        const { done, value } = await reader.read();
        if (reqId !== speechState.requestId) return;
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        let buf = value;
        if (tailByte !== null) {
          const combined = new Uint8Array(1 + buf.byteLength);
          combined[0] = tailByte;
          combined.set(buf, 1);
          buf = combined;
          tailByte = null;
        }
        if (buf.byteLength % 2 === 1) {
          tailByte = buf[buf.byteLength - 1];
          buf = buf.subarray(0, buf.byteLength - 1);
        }
        if (buf.byteLength > 0) {
          pendingChunks.push(buf);
          pendingBytes += buf.byteLength;
          if (pendingBytes >= MIN_FLUSH_BYTES) {
            flushPending();
          }
        }
      }

      flushPending();
      speechState.aiDoneGenerating = true;
      if (!speechState.aiSource && !speechState.aiFallbackAudio && speechState.aiQueue.length === 0) {
        stopSpeaking();
      }
      return;
    }

    // Fallback if server returned WAV/MP3 instead of PCM
    const arrayBuf = await response.arrayBuffer();
    if (reqId !== speechState.requestId) return;
    const ctx = ensureAudioContext();
    if (ctx) {
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const ch = decoded.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
      speechState.aiQueue.push({
        samples: new Float32Array(ch),
        sampleRate: decoded.sampleRate,
        text,
        peak,
        engine: 'breeze',
      });
      speechState.aiDoneGenerating = true;
      playNextAiChunk();
    }
  } catch (err) {
    if (err?.name === 'AbortError' || reqId !== speechState.requestId) return;
    breezeConnected = false;
    breezeProbed = true;
    setBreezeBadge('error', '連線失敗', '找不到本機 Breeze 服務（請確認已啟動並加 --cors）');
    stopSpeaking();
    syncSpeakControlsState();
    speechHint.textContent = `無法連線本機 Breeze（${err?.message || '網路錯誤'}）。發音按鍵已停用，請啟動本機腳本後點「偵測連線」，或切換至「🌐 瀏覽器 AI (Kokoro)」。`;
  }
}

// ---------------------------------------------------------------------------
// 5. Browser-Local Kokoro AI TTS Engine (Web Worker)
// ---------------------------------------------------------------------------
let kokoroWorker = null;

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

function ensureKokoroWorker() {
  if (kokoroWorker) return kokoroWorker;
  kokoroWorker = new Worker('./kokoro-worker.js?v=12', { type: 'module' });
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
      if (activeEngine === 'kokoro') {
        speechHint.textContent = `本地 AI 語音引擎已就緒（${tag}），輸入任何句子都能即時合成發音。`;
      }
      syncQaVoiceBar();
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
        engine: 'kokoro',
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

function speakWithKokoro(rawText) {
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
  qaStopBtn.disabled = false;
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

// ---------------------------------------------------------------------------
// 5b. System Native TTS Engine (Yoga2-style window.speechSynthesis)
// ---------------------------------------------------------------------------
const PREFERRED_ZH_FEMALE_RE = /HsiaoChen|HsiaoYu|Mei-?Jia|Yating|Hanhan|Xiaoxiao|Ting-?Ting|Sin-?Ji|Google 國語|國語（臺灣）|Chinese \(Taiwan\)/i;

function scoreNativeVoice(v) {
  const lang = String(v.lang || '').toLowerCase().replace('_', '-');
  const name = String(v.name || '');
  let score = 0;
  if (lang === 'zh-tw' || lang.startsWith('zh-hant')) score += 100;
  else if (lang === 'zh-hk') score += 75;
  else if (lang === 'zh-cn' || lang.startsWith('zh-hans') || lang === 'zh') score += 60;
  else if (lang.startsWith('zh')) score += 50;
  else if (lang.startsWith('en')) score += 10;
  if (v.localService) score += 18;
  if (PREFERRED_ZH_FEMALE_RE.test(name)) score += 25;
  if (/natural|online|neural|premium|enhanced/i.test(name)) score += 12;
  return score;
}

function setNativeBadge(kind, badgeText, detailText) {
  if (!nativeBadge || !nativeDetail) return;
  nativeBadge.textContent = badgeText;
  nativeBadge.classList.remove('loading', 'ready', 'error');
  if (kind) nativeBadge.classList.add(kind);
  if (detailText) nativeDetail.textContent = detailText;
}

function refreshNativeVoices() {
  if (!nativeTtsSupported) {
    setNativeBadge('error', '不支援', '此瀏覽器不支援 Web SpeechSynthesis 系統語音引擎');
    return;
  }
  let list = [];
  try {
    list = window.speechSynthesis.getVoices() || [];
  } catch {
    list = [];
  }
  nativeVoices = list.slice().sort((a, b) => scoreNativeVoice(b) - scoreNativeVoice(a));

  const zhVoices = nativeVoices.filter((v) => String(v.lang || '').toLowerCase().startsWith('zh'));
  const prevValue = nativeVoiceSelect.value;

  nativeVoiceSelect.innerHTML = '';
  const autoOpt = document.createElement('option');
  autoOpt.value = '';
  autoOpt.textContent =
    zhVoices.length > 0
      ? `系統自動選擇（推薦：${zhVoices[0].name}）`
      : '系統自動選擇（zh-TW 優先）';
  nativeVoiceSelect.appendChild(autoOpt);

  // List Chinese voices first, then up to 12 other voices so dropdown stays concise
  const shown = [
    ...zhVoices,
    ...nativeVoices.filter((v) => !String(v.lang || '').toLowerCase().startsWith('zh')).slice(0, 12),
  ];
  for (const v of shown) {
    const opt = document.createElement('option');
    opt.value = v.voiceURI || v.name;
    const tag = v.localService ? '本機' : '雲端';
    opt.textContent = `${v.name} (${v.lang} · ${tag})`;
    nativeVoiceSelect.appendChild(opt);
  }

  if (prevValue && [...nativeVoiceSelect.options].some((o) => o.value === prevValue)) {
    nativeVoiceSelect.value = prevValue;
  }

  if (zhVoices.length > 0) {
    setNativeBadge('ready', '已就緒', `系統原生 TTS 就緒（偵測到 ${zhVoices.length} 個中文語音 · 零下載即時發聲）`);
  } else if (nativeVoices.length > 0) {
    setNativeBadge('loading', '無中文包', '系統語音可用，但未偵測到繁體中文語音包（建議於系統設定安裝中文語音）');
  } else {
    setNativeBadge('ready', '已就緒', '系統原生 TTS（零下載、零延遲、零 Token）');
  }
}

function pickNativeVoice(text) {
  if (!nativeVoices.length) refreshNativeVoices();
  const selectedKey = nativeVoiceSelect.value;
  if (selectedKey) {
    const manual = nativeVoices.find((v) => (v.voiceURI || v.name) === selectedKey);
    if (manual) return { lang: manual.lang || 'zh-TW', voice: manual };
  }

  const str = String(text || '');
  const hanCount = (str.match(/[\u3400-\u9fff]/g) || []).length;
  const preferEnglish = str.length > 0 && hanCount === 0 && /[a-zA-Z]/.test(str);

  if (preferEnglish) {
    const enLocal = nativeVoices.find((v) => /^en/i.test(v.lang || '') && v.localService);
    const enAny = enLocal || nativeVoices.find((v) => /^en/i.test(v.lang || '')) || null;
    return { lang: enAny?.lang || 'en-US', voice: enAny };
  }

  // Yoga2-style preference: zh-TW (localService first) -> zh-HK -> zh-CN -> any zh
  const zhTw =
    nativeVoices.find((v) => /^zh[-_]tw$/i.test(v.lang || '') && v.localService && PREFERRED_ZH_FEMALE_RE.test(v.name || '')) ||
    nativeVoices.find((v) => /^zh[-_]tw$/i.test(v.lang || '') && v.localService) ||
    nativeVoices.find((v) => /^zh[-_]tw$/i.test(v.lang || '')) ||
    nativeVoices.find((v) => /^zh/i.test(v.lang || '') && v.localService) ||
    nativeVoices.find((v) => /^zh/i.test(v.lang || '')) ||
    null;

  return { lang: zhTw?.lang || 'zh-TW', voice: zhTw };
}

function speakWithNativeTts(rawText, { unsaidRetry = 0 } = {}) {
  const text = String(rawText || '').trim();
  if (!text || !modelReady || !nativeTtsSupported) return;

  stopSpeaking();

  const reqId = ++speechState.requestId;
  const rate = Math.max(0.75, Math.min(1.35, parseFloat(nativeRateRange.value) || 1.05));
  const pitch = Math.max(0.8, Math.min(1.35, parseFloat(nativePitchRange.value) || 1.08));

  speechState.mode = 'native';
  speechState.startedAt = performance.now() / 1000;
  speechState.chunkCues = tokenizeSyllables(text);
  speechState.nativeRate = rate;

  const gesture = detectGestureFromText(text);
  if (lifeCtrl) lifeCtrl.setGesture(gesture);
  updateGestureButtons(gesture);

  showBubble(text);
  stopBtn.disabled = false;
  qaStopBtn.disabled = false;
  speakBtnLabel.textContent = '重新念一次';

  const picked = pickNativeVoice(text);
  const utterance = new window.SpeechSynthesisUtterance(text);
  utterance.lang = picked.lang;
  if (picked.voice) utterance.voice = picked.voice;
  utterance.rate = rate;
  utterance.pitch = pitch;
  utterance.volume = 1;
  speechState.nativeUtterance = utterance;

  const voiceName = picked.voice?.name || '系統預設語音';
  setStatus('speaking', `大肥魚正在用系統原生 TTS 說話…`);
  if (activeMode === 'tts') {
    speechHint.textContent = `使用系統原生語音「${voiceName}」即時發聲（零下載、零 Token）`;
  }

  let started = false;
  const isCurrent = () => reqId === speechState.requestId && speechState.nativeUtterance === utterance;

  // Watchdog #1: start timeout (10s)
  speechState.nativeTimer = setTimeout(() => {
    if (!isCurrent()) return;
    speechHint.textContent = '系統語音啟動逾時（可能瀏覽器阻擋音效或未安裝語音包），請再點一次「讓大肥魚說」。';
    stopSpeaking();
  }, 10000);

  utterance.onstart = () => {
    if (!isCurrent()) return;
    started = true;
    speechState.startedAt = performance.now() / 1000;
    clearNativeTtsTimers();

    // Watchdog #2: end-lost guard (Yoga2 #768) so mouth never freezes if browser drops onend
    const estMs = Math.max(4500, Math.round((text.length * 420) / rate) + 3500);
    speechState.nativeTimer = setTimeout(() => {
      if (!isCurrent()) return;
      stopSpeaking();
    }, estMs);

    // Chrome desktop pause workaround for longer utterances
    speechState.nativeKeepAlive = setInterval(() => {
      if (!isCurrent()) {
        clearNativeTtsTimers();
        return;
      }
      try {
        if (window.speechSynthesis.speaking) window.speechSynthesis.resume();
      } catch {}
    }, 8000);
  };

  utterance.onend = () => {
    if (!isCurrent()) return;
    clearNativeTtsTimers();
    // Yoga2 #1482 guard: iOS/Safari can fire onend immediately without ever starting
    if (!started && unsaidRetry < 1) {
      speechState.nativeUtterance = null;
      setTimeout(() => {
        if (reqId !== speechState.requestId) return;
        speakWithNativeTts(text, { unsaidRetry: unsaidRetry + 1 });
      }, 90);
      return;
    }
    stopSpeaking();
  };

  utterance.onerror = (event) => {
    if (!isCurrent()) return;
    const code = event?.error || 'synthesis-error';
    if (code === 'interrupted' || code === 'canceled') {
      stopSpeaking();
      return;
    }
    clearNativeTtsTimers();
    const friendly =
      code === 'not-allowed'
        ? '瀏覽器暫時阻擋聲音輸出，請再點一次按鈕。'
        : code === 'language-unavailable' || code === 'voice-unavailable'
          ? '裝置尚未安裝對應中文語音包，可改切換「🌐 Kokoro AI」發聲。'
          : `系統原生 TTS 播放失敗（${code}），可改切換「🌐 Kokoro AI」或再試一次。`;
    speechHint.textContent = friendly;
    if (activeMode === 'qa') qaHint.textContent = friendly;
    stopSpeaking();
  };

  const launchSpeak = () => {
    if (!isCurrent()) return;
    try {
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch {
      speechHint.textContent = '無法啟動系統原生 TTS，請改用其他語音引擎。';
      stopSpeaking();
    }
  };

  // Yoga2 #1482 settle delay after a recent cancel() so Safari/Chrome doesn't swallow the new utterance
  const sinceStop = performance.now() - nativeLastStoppedAt;
  if (sinceStop < 70) {
    setTimeout(launchSpeak, 75);
  } else {
    launchSpeak();
  }
}

if (nativeTtsSupported) {
  refreshNativeVoices();
  try {
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', refreshNativeVoices);
    } else {
      window.speechSynthesis.onvoiceschanged = refreshNativeVoices;
    }
  } catch {}
}

nativeRateRange.addEventListener('input', () => {
  nativeRateOutput.textContent = `${parseFloat(nativeRateRange.value).toFixed(2).replace(/0$/, '')}×`;
});

nativePitchRange.addEventListener('input', () => {
  nativePitchOutput.textContent = parseFloat(nativePitchRange.value).toFixed(2);
});

function speakCurrentInput(rawText) {
  if (!modelReady) return;
  if (activeEngine === 'breeze') {
    if (!breezeConnected) {
      syncSpeakControlsState();
      return;
    }
    speakWithBreeze(rawText);
  } else if (activeEngine === 'native') {
    if (!nativeTtsSupported) {
      syncSpeakControlsState();
      return;
    }
    speakWithNativeTts(rawText);
  } else {
    speakWithKokoro(rawText);
  }
}

// ---------------------------------------------------------------------------
// 6. Pre-recorded Clips, Custom Upload & BGM
// ---------------------------------------------------------------------------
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
  qaStopBtn.disabled = false;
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
// 7. UI Event Wiring
// ---------------------------------------------------------------------------
function updateCharCount() {
  charCount.textContent = `${speechInput.value.length} 字`;
}
speechInput.addEventListener('input', updateCharCount);
updateCharCount();

speakBtn.addEventListener('click', () => speakCurrentInput(speechInput.value));
stopBtn.addEventListener('click', stopSpeaking);

speechInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    speakCurrentInput(speechInput.value);
  }
});

speedRange.addEventListener('input', () => {
  speedOutput.textContent = `${parseFloat(speedRange.value).toFixed(2).replace(/0$/, '')}×`;
});

for (const chip of quickChips) {
  chip.addEventListener('click', () => {
    speechInput.value = chip.dataset.text || '';
    updateCharCount();
    speakCurrentInput(speechInput.value);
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
// 7b. Gemma 4 Browser-Local Q&A + Voice Chat (LiteRT-LM WebGPU)
// ---------------------------------------------------------------------------
function setGemmaBadge(kind, badgeText, detailText, progressPct = null) {
  gemmaBadge.textContent = badgeText;
  gemmaBadge.classList.remove('loading', 'ready', 'error');
  if (kind) gemmaBadge.classList.add(kind);
  if (detailText) gemmaDetail.textContent = detailText;
  if (progressPct === null) {
    gemmaProgressTrack.hidden = true;
  } else {
    gemmaProgressTrack.hidden = false;
    gemmaProgressFill.style.width = `${Math.max(2, Math.min(100, progressPct))}%`;
  }
}

function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[`*_#~>\[\]]/g, '')
    .replace(/^\s*[-•\d]+[.)、]\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function syncQaVoiceBar() {
  if (!qaVoiceSelect) return;
  const optBreeze = qaVoiceSelect.querySelector('option[value="breeze"]');
  const optNative = qaVoiceSelect.querySelector('option[value="native"]');
  const optKokoro = qaVoiceSelect.querySelector('option[value="kokoro"]');

  if (optBreeze) {
    optBreeze.textContent = breezeConnected
      ? '🐟 本機 Breeze（已連線 · 大肥魚原聲）'
      : !breezeProbed
        ? '🐟 本機 Breeze（偵測中…）'
        : '🐟 本機 Breeze（未啟動 · 僅顯示文字）';
  }
  if (optNative) {
    optNative.textContent = nativeTtsSupported
      ? '🔊 系統原生 TTS（零下載 · 即時發音）'
      : '🔊 系統原生 TTS（此瀏覽器不支援）';
  }
  if (optKokoro) {
    optKokoro.textContent =
      kokoroStatus === 'ready'
        ? '🌐 瀏覽器 AI (Kokoro · 已就緒)'
        : '🌐 瀏覽器 AI (Kokoro)';
  }
  if (qaVoiceSelect.value !== activeEngine) {
    qaVoiceSelect.value = activeEngine;
  }

  const canSpeak = canSpeakWithActiveVoice();
  for (const btn of qaMessages.querySelectorAll('.qa-replay-btn')) {
    btn.disabled = !canSpeak;
  }
}

function syncQaControlsState({ preserveHint = false } = {}) {
  const isReady = gemmaStatus === 'ready';
  const isLoading = gemmaStatus === 'loading';
  const isUnsupported = gemmaStatus === 'unsupported';
  const selectedId = gemmaModelSelect.value;
  const isSelectedLoaded = isReady && gemmaLoadedModelId === selectedId;
  const isSelectedCached = gemmaCachedIds.includes(selectedId);

  gemmaModelSelect.disabled = isLoading || gemmaGenerating || isUnsupported;

  gemmaLoadBtn.classList.remove('accent-btn', 'danger-btn');
  if (isLoading) {
    gemmaLoadBtn.textContent = '取消下載';
    gemmaLoadBtn.disabled = false;
    gemmaLoadBtn.classList.add('danger-btn');
  } else if (isUnsupported) {
    gemmaLoadBtn.textContent = '不支援 WebGPU';
    gemmaLoadBtn.disabled = true;
  } else if (isSelectedLoaded) {
    gemmaLoadBtn.textContent = '已載入';
    gemmaLoadBtn.disabled = true;
  } else {
    gemmaLoadBtn.textContent = isSelectedCached ? '從快取載入' : '下載並載入';
    gemmaLoadBtn.disabled = gemmaGenerating;
    gemmaLoadBtn.classList.add('accent-btn');
  }

  gemmaUnloadBtn.hidden = !isReady;
  gemmaUnloadBtn.disabled = gemmaGenerating;

  const canAsk = isReady && !gemmaGenerating;
  qaAskBtn.disabled = !canAsk;
  qaAskLabel.textContent = gemmaGenerating ? '思考中…' : '送出提問';
  for (const chip of qaQuickChips) {
    chip.disabled = !canAsk;
  }

  qaMicBtn.disabled = !SpeechRecognitionCtor || !canAsk;
  if (!SpeechRecognitionCtor) {
    qaMicBtn.title = '此瀏覽器不支援語音辨識，請改用桌面版 Chrome / Edge 或直接輸入文字';
  } else if (!isReady) {
    qaMicBtn.title = '請先載入 Gemma 4 模型後即可使用語音提問';
  } else {
    qaMicBtn.title = micListening ? '點擊停止聆聽' : '點擊用麥克風語音提問';
  }

  qaStopBtn.disabled = !gemmaGenerating && !micListening && speechState.mode === 'idle';
  qaClearBtn.disabled = gemmaGenerating;

  if (!preserveHint && !gemmaGenerating && !micListening) {
    if (isUnsupported) {
      qaHint.textContent = '此環境缺少 WebGPU (shader-f16)，無法於瀏覽器執行 Gemma 4；建議改用桌面版 Chrome / Edge 並開啟硬體加速。';
    } else if (isLoading) {
      qaHint.textContent = '正在下載並初始化本地模型（首次會自動快取於瀏覽器，之後開啟免重載）…';
    } else if (isReady) {
      if (gemmaAutospeak.checked && canSpeakWithActiveVoice()) {
        qaHint.textContent = `${gemmaLoadedLabel} 已就緒！直接打字或按「🎤 語音提問」，回答完大肥魚會自動唸出來。`;
      } else if (!gemmaAutospeak.checked) {
        qaHint.textContent = `${gemmaLoadedLabel} 已就緒（目前為純文字回答，勾選「回答後自動唸出」即可對嘴發音）。`;
      } else {
        qaHint.textContent = `${gemmaLoadedLabel} 已就緒！本機 Breeze 未啟動，將先顯示文字回答；可在上方「朗讀聲音」改選「🔊 系統原生 TTS」或「🌐 Kokoro」即時朗讀。`;
      }
    } else if (gemmaStatus !== 'error') {
      qaHint.textContent = isSelectedCached
        ? '偵測到瀏覽器已快取此模型，點上方「從快取載入」即可快速啟動；未載入前發問按鍵會暫時停用。'
        : '請先點上方「下載並載入」啟動本地模型（首次下載後會快取在瀏覽器）；未載入前發問按鍵會暫時停用。';
    }
  }
}

function setActiveMode(mode) {
  activeMode = mode === 'qa' ? 'qa' : 'tts';
  modeTabTts.setAttribute('aria-selected', String(activeMode === 'tts'));
  modeTabQa.setAttribute('aria-selected', String(activeMode === 'qa'));
  modeTtsView.hidden = activeMode !== 'tts';
  modeQaView.hidden = activeMode !== 'qa';

  if (activeMode === 'qa') {
    if (gemmaWebGpuSupported === null && gemmaStatus === 'idle') {
      probeGemmaEnvironment();
    }
  } else {
    stopMicListening();
  }

  if (modelReady && speechState.mode === 'idle' && !gemmaGenerating) {
    setStatus('ready', getReadyStatusText());
  }
  syncQaVoiceBar();
  syncQaControlsState();
}

modeTabTts.addEventListener('click', () => setActiveMode('tts'));
modeTabQa.addEventListener('click', () => setActiveMode('qa'));

function appendQaMessage(role, text, { streaming = false, replayable = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `qa-msg ${role === 'user' ? 'qa-msg-user' : 'qa-msg-bot'}${streaming ? ' qa-msg-streaming' : ''}`;

  const head = document.createElement('div');
  head.className = 'qa-msg-head';

  const roleEl = document.createElement('span');
  roleEl.className = 'qa-msg-role';
  roleEl.textContent = role === 'user' ? '你' : '藍色大肥魚';
  head.appendChild(roleEl);

  let replayBtn = null;
  if (role === 'assistant') {
    replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'qa-replay-btn';
    replayBtn.textContent = '🔊 朗讀';
    replayBtn.hidden = !replayable;
    replayBtn.disabled = !canSpeakWithActiveVoice();
    replayBtn.addEventListener('click', () => {
      const spoken = cleanTextForSpeech(bodyEl.textContent);
      if (spoken) speakCurrentInput(spoken);
    });
    head.appendChild(replayBtn);
  }

  const bodyEl = document.createElement('p');
  bodyEl.className = 'qa-msg-body';
  bodyEl.textContent = text;

  wrap.appendChild(head);
  wrap.appendChild(bodyEl);
  qaMessages.appendChild(wrap);
  qaMessages.scrollTop = qaMessages.scrollHeight;
  return { wrap, bodyEl, replayBtn };
}

function resetQaMessages() {
  gemmaHistory = [];
  qaMessages.innerHTML = '';
  appendQaMessage(
    'assistant',
    gemmaStatus === 'ready'
      ? `對話已清除！目前使用 ${gemmaLoadedLabel}，直接打字或按麥克風問我問題吧～`
      : '你好呀魚片！點上方「下載並載入」啟動本地 Gemma 4 後，就能直接打字或按麥克風問我任何問題囉～'
  );
}

function ensureGemmaWorker() {
  if (gemmaWorker) return gemmaWorker;
  gemmaWorker = new Worker('./gemma-worker.js?v=12', { type: 'module' });

  gemmaWorker.addEventListener('message', (e) => {
    const msg = e.data || {};

    if (msg.type === 'probe-result') {
      gemmaWebGpuSupported = Boolean(msg.supported);
      gemmaCachedIds = Array.isArray(msg.cachedIds) ? msg.cachedIds : [];
      if (!msg.supported) {
        gemmaStatus = 'unsupported';
        setGemmaBadge('error', '不支援', msg.reason || '此瀏覽器不支援 WebGPU (shader-f16)', null);
      } else if (gemmaStatus === 'probing' || gemmaStatus === 'idle') {
        gemmaStatus = msg.loadedModelId ? 'ready' : 'idle';
        if (msg.loadedModelId) {
          gemmaLoadedModelId = msg.loadedModelId;
          gemmaLoadedLabel = msg.loadedModelLabel || msg.loadedModelId;
          setGemmaBadge('ready', 'AI 就緒', `${gemmaLoadedLabel} 已在 WebGPU 就緒`, null);
        } else if (gemmaCachedIds.includes(gemmaModelSelect.value)) {
          setGemmaBadge('ready', '已快取', '瀏覽器已快取此模型，點「從快取載入」即可快速啟動', null);
        } else {
          setGemmaBadge('', 'WebGPU 就緒', '瀏覽器支援 WebGPU，點「下載並載入」即可本機執行 Gemma 4', null);
        }
      }
      syncQaControlsState();
      return;
    }

    if (msg.type === 'progress') {
      gemmaStatus = 'loading';
      const pct = Math.round(msg.progress || 0);
      const badgeLabel = msg.phase === 'cache' ? `讀取 ${pct}%` : msg.phase === 'sdk' ? '初始化' : `下載 ${pct}%`;
      setGemmaBadge('loading', badgeLabel, msg.detail || '正在載入本地模型…', pct);
      syncQaControlsState();
      return;
    }

    if (msg.type === 'ready') {
      gemmaStatus = 'ready';
      gemmaLoadedModelId = msg.modelId;
      gemmaLoadedLabel = msg.label || msg.modelId;
      if (msg.modelId && !gemmaCachedIds.includes(msg.modelId) && !String(msg.modelId).startsWith('local:')) {
        gemmaCachedIds.push(msg.modelId);
      }
      setGemmaBadge('ready', 'AI 就緒', `${gemmaLoadedLabel} 已在瀏覽器 WebGPU 就緒（零 Token）`, null);
      if (modelReady && speechState.mode === 'idle') {
        setStatus('ready', getReadyStatusText());
      }
      syncQaControlsState();
      return;
    }

    if (msg.type === 'cancelled-load') {
      gemmaStatus = 'idle';
      setGemmaBadge('', '已取消', '已取消模型載入，隨時可再點「下載並載入」', null);
      syncQaControlsState();
      return;
    }

    if (msg.type === 'unloaded') {
      gemmaStatus = 'idle';
      gemmaLoadedModelId = null;
      gemmaLoadedLabel = '';
      gemmaGenerating = false;
      setGemmaBadge('', '已卸載', '已釋放顯示卡記憶體，可重新載入或切換其他模型', null);
      if (modelReady && speechState.mode === 'idle') {
        setStatus('ready', getReadyStatusText());
      }
      syncQaControlsState();
      return;
    }

    if (msg.type === 'token') {
      if (msg.requestId !== gemmaAskReqId || !activeQaBotMsg) return;
      activeQaBotMsg.bodyEl.textContent = msg.text;
      qaMessages.scrollTop = qaMessages.scrollHeight;
      showBubble(msg.text);
      return;
    }

    if (msg.type === 'reply') {
      if (msg.requestId !== gemmaAskReqId) return;
      gemmaGenerating = false;
      const finalText = String(msg.text || '').trim();
      const question = activeQaBotMsg?.question || '';

      if (activeQaBotMsg) {
        activeQaBotMsg.wrap.classList.remove('qa-msg-streaming');
        activeQaBotMsg.bodyEl.textContent = finalText;
        if (activeQaBotMsg.replayBtn) {
          activeQaBotMsg.replayBtn.hidden = false;
          activeQaBotMsg.replayBtn.disabled = !canSpeakWithActiveVoice();
        }
        activeQaBotMsg = null;
      }

      if (question && finalText) {
        gemmaHistory.push({ role: 'user', content: question });
        gemmaHistory.push({ role: 'assistant', content: finalText });
        if (gemmaHistory.length > 12) gemmaHistory = gemmaHistory.slice(-12);
      }

      const replyGesture = detectGestureFromText(finalText);
      if (lifeCtrl) lifeCtrl.setGesture(replyGesture);
      updateGestureButtons(replyGesture);
      showBubble(finalText);

      const secStr = Number.isFinite(msg.elapsedSec) ? `${msg.elapsedSec.toFixed(1)} 秒` : '';
      const speakable = cleanTextForSpeech(finalText);
      if (gemmaAutospeak.checked && speakable && canSpeakWithActiveVoice()) {
        qaHint.textContent = `${gemmaLoadedLabel} 回覆完成${secStr ? `（${secStr}）` : ''}，大肥魚正在為你唸出來…`;
        speakCurrentInput(speakable);
      } else {
        if (modelReady) setStatus('ready', getReadyStatusText());
        qaHint.textContent = `${gemmaLoadedLabel} 回覆完成${secStr ? `（${secStr}）` : ''}${
          gemmaAutospeak.checked && !canSpeakWithActiveVoice() ? '（本機 Breeze 未啟動，可在上方「朗讀聲音」改選「🔊 系統原生 TTS」或「🌐 Kokoro」即時唸出）' : ''
        }`;
      }
      syncQaControlsState({ preserveHint: true });
      return;
    }

    if (msg.type === 'cancelled') {
      if (msg.requestId !== gemmaAskReqId) return;
      gemmaGenerating = false;
      if (activeQaBotMsg) {
        activeQaBotMsg.wrap.classList.remove('qa-msg-streaming');
        if (!activeQaBotMsg.bodyEl.textContent || activeQaBotMsg.bodyEl.textContent === '正在思考…') {
          activeQaBotMsg.bodyEl.textContent = '（已停止生成）';
        }
        activeQaBotMsg = null;
      }
      if (speechState.mode === 'idle') {
        hideBubble();
        if (modelReady) setStatus('ready', getReadyStatusText());
      }
      qaHint.textContent = '已停止這次回答。';
      syncQaControlsState({ preserveHint: true });
      return;
    }

    if (msg.type === 'error') {
      if (msg.stage === 'ask') {
        if (msg.requestId && msg.requestId !== gemmaAskReqId) return;
        gemmaGenerating = false;
        if (activeQaBotMsg) {
          activeQaBotMsg.wrap.classList.remove('qa-msg-streaming');
          activeQaBotMsg.bodyEl.textContent = msg.error || '回答失敗，請再試一次。';
          activeQaBotMsg = null;
        }
        qaHint.textContent = msg.error || '生成回答時發生錯誤。';
        if (modelReady && speechState.mode === 'idle') setStatus('ready', getReadyStatusText());
        syncQaControlsState({ preserveHint: true });
      } else {
        gemmaStatus = msg.stage === 'gpu' ? 'unsupported' : 'error';
        setGemmaBadge('error', msg.stage === 'gpu' ? '不支援' : '載入失敗', msg.error || '模型載入失敗', null);
        qaHint.textContent = msg.error || '模型載入失敗，可改選輕量的 Qwen3.5 0.8B 再試一次。';
        syncQaControlsState({ preserveHint: true });
      }
    }
  });

  gemmaWorker.addEventListener('error', (err) => {
    const detail = err?.message || 'Gemma Worker 執行失敗';
    console.error('[gemma-worker] error event:', err);
    gemmaGenerating = false;
    gemmaStatus = 'error';
    setGemmaBadge('error', '引擎錯誤', detail, null);
    qaHint.textContent = detail;
    syncQaControlsState({ preserveHint: true });
  });

  return gemmaWorker;
}

function probeGemmaEnvironment() {
  gemmaStatus = 'probing';
  setGemmaBadge('loading', '偵測 GPU', '正在檢查瀏覽器 WebGPU 與已快取模型…', null);
  syncQaControlsState();
  const worker = ensureGemmaWorker();
  worker.postMessage({ type: 'probe' });
}

function loadGemmaModel(localFile = null) {
  if (gemmaStatus === 'loading' || gemmaGenerating) return;
  gemmaStatus = 'loading';
  setGemmaBadge('loading', '準備中', localFile ? `正在載入 ${localFile.name}…` : '正在準備載入模型…', 3);
  syncQaControlsState();
  const worker = ensureGemmaWorker();
  worker.postMessage({
    type: 'load',
    modelId: gemmaModelSelect.value || 'gemma-4-e2b',
    localFile: localFile || null,
  });
}

function askGemma(rawQuestion) {
  const question = String(rawQuestion || '').trim();
  if (!question || gemmaStatus !== 'ready' || gemmaGenerating) return;

  stopMicListening();
  unlockAudioContext();
  stopSpeaking();

  const reqId = ++gemmaAskReqId;
  gemmaGenerating = true;

  appendQaMessage('user', question);
  const botMsg = appendQaMessage('assistant', '正在思考…', { streaming: true, replayable: false });
  botMsg.question = question;
  activeQaBotMsg = botMsg;

  qaInput.value = '';
  if (lifeCtrl) lifeCtrl.setGesture('think');
  updateGestureButtons('think');
  showBubble('嗯…讓我想一下喔…');
  setStatus('speaking', `大肥魚正在用 ${gemmaLoadedLabel || 'Gemma 4'} 思考回答…`);
  qaHint.textContent = `正在使用 ${gemmaLoadedLabel || 'Gemma 4'} 本機生成回答…`;
  syncQaControlsState({ preserveHint: true });

  const worker = ensureGemmaWorker();
  worker.postMessage({
    type: 'ask',
    requestId: reqId,
    question,
    history: gemmaHistory,
  });
}

function stopGemmaAndSpeech() {
  stopMicListening();
  if (gemmaGenerating && gemmaWorker) {
    gemmaWorker.postMessage({ type: 'cancel-ask', requestId: gemmaAskReqId });
  }
  stopSpeaking();
}

function stopMicListening() {
  if (!micListening && !speechRec) return;
  micListening = false;
  if (speechRec) {
    try { speechRec.abort(); } catch {}
    speechRec = null;
  }
  qaMicBtn.setAttribute('aria-pressed', 'false');
  qaMicLabel.textContent = '語音提問';
  syncQaControlsState({ preserveHint: true });
}

function startMicListening() {
  if (!SpeechRecognitionCtor || gemmaStatus !== 'ready' || gemmaGenerating) return;
  if (micListening) {
    stopMicListening();
    return;
  }

  unlockAudioContext();
  stopSpeaking();

  const rec = new SpeechRecognitionCtor();
  rec.lang = 'zh-TW';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  speechRec = rec;
  micListening = true;

  qaMicBtn.setAttribute('aria-pressed', 'true');
  qaMicLabel.textContent = '聆聽中…';
  qaHint.textContent = '請對著麥克風說出你的問題，說完會自動送給 Gemma 4 回答…';
  syncQaControlsState({ preserveHint: true });

  let finalText = '';

  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const piece = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) {
        finalText += piece;
      } else {
        interim += piece;
      }
    }
    qaInput.value = (finalText + interim).trim();
  };

  rec.onerror = (event) => {
    const code = event?.error || '';
    if (code === 'aborted') return;
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      qaHint.textContent = '瀏覽器尚未允許麥克風權限，請在網址列允許麥克風後再試。';
    } else if (code === 'no-speech') {
      qaHint.textContent = '沒有聽到聲音，請靠近麥克風再點一次「🎤 語音提問」。';
    } else {
      qaHint.textContent = `語音辨識發生錯誤（${code || '未知錯誤'}），也可以直接打字提問。`;
    }
  };

  rec.onend = () => {
    if (speechRec !== rec) return;
    speechRec = null;
    micListening = false;
    qaMicBtn.setAttribute('aria-pressed', 'false');
    qaMicLabel.textContent = '語音提問';
    const captured = (finalText || qaInput.value).trim();
    syncQaControlsState({ preserveHint: true });
    if (captured && gemmaStatus === 'ready' && !gemmaGenerating) {
      askGemma(captured);
    }
  };

  try {
    rec.start();
  } catch {
    stopMicListening();
    qaHint.textContent = '無法啟動麥克風，請確認瀏覽器麥克風權限。';
  }
}

gemmaModelSelect.addEventListener('change', () => {
  if (gemmaStatus !== 'loading' && gemmaStatus !== 'unsupported') {
    if (gemmaLoadedModelId === gemmaModelSelect.value) {
      setGemmaBadge('ready', 'AI 就緒', `${gemmaLoadedLabel} 已在瀏覽器 WebGPU 就緒（零 Token）`, null);
    } else if (gemmaCachedIds.includes(gemmaModelSelect.value)) {
      setGemmaBadge('ready', '已快取', '瀏覽器已快取此模型，點「從快取載入」即可切換', null);
    } else if (gemmaStatus !== 'ready') {
      setGemmaBadge('', '尚未載入', '點擊「下載並載入」將模型快取於瀏覽器本機執行', null);
    }
  }
  syncQaControlsState();
});

gemmaLoadBtn.addEventListener('click', () => {
  if (gemmaStatus === 'loading') {
    gemmaWorker?.postMessage({ type: 'cancel-load' });
    return;
  }
  loadGemmaModel(null);
});

gemmaUnloadBtn.addEventListener('click', () => {
  if (gemmaGenerating) return;
  gemmaWorker?.postMessage({ type: 'unload' });
});

gemmaFileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  gemmaFileInput.value = '';
  loadGemmaModel(file);
});

gemmaAutospeak.addEventListener('change', () => syncQaControlsState());

qaVoiceSelect.addEventListener('change', () => {
  const chosen = qaVoiceSelect.value;
  setActiveEngine(chosen);
  if (chosen === 'breeze') {
    checkBreezeHealth({ autoSwitch: false, silent: false });
  }
});

qaClearBtn.addEventListener('click', () => {
  if (gemmaGenerating) return;
  resetQaMessages();
});

for (const chip of qaQuickChips) {
  chip.addEventListener('click', () => {
    const q = chip.dataset.question || '';
    if (!q) return;
    qaInput.value = q;
    askGemma(q);
  });
}

qaAskBtn.addEventListener('click', () => askGemma(qaInput.value));
qaStopBtn.addEventListener('click', stopGemmaAndSpeech);
qaMicBtn.addEventListener('click', startMicListening);

qaInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    askGemma(qaInput.value);
  }
});

// Default to Local Breeze engine and probe immediately so buttons stay disabled when Breeze is absent
const startupParams = new URLSearchParams(window.location.search);
const engineParam = startupParams.get('engine');
const initialEngine =
  engineParam === 'native' ? 'native' : engineParam === 'kokoro' ? 'kokoro' : 'breeze';
const initialMode = startupParams.get('mode') === 'qa' ? 'qa' : 'tts';
setActiveEngine(initialEngine);
setActiveMode(initialMode);
checkBreezeHealth({ autoSwitch: false, silent: initialEngine !== 'breeze' });

// ---------------------------------------------------------------------------
// 8. Animation Loop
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

  const isAudioPlaying =
    speechState.mode === 'ai-playing' || speechState.mode === 'clip' || speechState.mode === 'native';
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
    } else if (speechState.mode === 'native') {
      mouthCtrl.updateFromText(true, elapsed, speechState.chunkCues, speechState.nativeRate || 1.05, dt);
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
    const showGesture = isAudioPlaying || gemmaGenerating || previewGesture !== 'idle';
    const energy =
      speechState.mode === 'native'
        ? 0.76
        : isAudioPlaying
          ? Math.min(1, audioRms * 5.4 + 0.4)
          : gemmaGenerating
            ? 0.65
            : 0.78;
    lifeCtrl.update(now, dt, showGesture, elapsed, energy);
  }

  renderer.render(scene, camera);
}

animate();
