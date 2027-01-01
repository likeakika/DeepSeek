import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createCharacterAnimator,
  createDaFeiYuMouth,
  detectGestureFromText,
  tokenizeSyllables,
} from './lip-sync.js?v=10';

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

const tabBreeze = document.getElementById('tab-breeze');
const tabKokoro = document.getElementById('tab-kokoro');
const engineBreezePanel = document.getElementById('engine-breeze-panel');
const engineKokoroPanel = document.getElementById('engine-kokoro-panel');
const kokoroVoiceControls = document.getElementById('kokoro-voice-controls');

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
let activeEngine = 'breeze'; // 'breeze' | 'kokoro'
let breezeConnected = false;
let breezeProbed = false;
let kokoroStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'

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

function getReadyStatusText() {
  if (activeEngine === 'breeze' && !breezeConnected) {
    return '模型已就緒（尚未偵測到本機語音，發音按鍵已停用）';
  }
  return '藍色大肥魚已就緒，輸入任何文字就能說話';
}

function syncSpeakControlsState() {
  const isBreeze = activeEngine === 'breeze';
  breezeVoiceSelect.disabled = !breezeConnected;
  breezeStyleSelect.disabled = !breezeConnected;

  const canSpeak = modelReady && (!isBreeze || breezeConnected);
  speakBtn.disabled = !canSpeak;
  for (const chip of quickChips) {
    chip.disabled = !canSpeak;
  }

  if (speechState.mode === 'idle') {
    if (modelReady) {
      setStatus('ready', getReadyStatusText());
    }
    if (isBreeze) {
      if (!breezeProbed) {
        speechHint.textContent = '正在偵測本機 Breeze 大肥魚語音服務；未偵測到時會暫時停用發音按鍵。';
      } else if (breezeConnected) {
        speechHint.textContent = '已連線本機 Breeze 大肥魚語音服務，輸入任何文字就能用大肥魚原聲發音！';
      } else {
        speechHint.textContent = '未偵測到本機 Breeze 語音服務，發音按鍵已停用。請先啟動本機腳本後點「偵測連線」，或切換至「🌐 瀏覽器 AI (Kokoro)」。';
      }
    } else {
      speechHint.textContent =
        kokoroStatus === 'ready'
          ? '瀏覽器本地 AI 語音（Kokoro）已就緒，輸入任何句子都能即時合成發音。'
          : '已切換至瀏覽器 AI (Kokoro)：首次發音會下載本地中文語音模型並快取，免安裝、零 Token。';
    }
  }
}

function setActiveEngine(engine) {
  activeEngine = engine === 'breeze' ? 'breeze' : 'kokoro';
  tabBreeze.setAttribute('aria-selected', String(activeEngine === 'breeze'));
  tabKokoro.setAttribute('aria-selected', String(activeEngine === 'kokoro'));
  engineBreezePanel.hidden = activeEngine !== 'breeze';
  engineKokoroPanel.hidden = activeEngine !== 'kokoro';
  kokoroVoiceControls.hidden = activeEngine !== 'kokoro';
  syncSpeakControlsState();
}

tabBreeze.addEventListener('click', () => {
  setActiveEngine('breeze');
  checkBreezeHealth({ autoSwitch: false, silent: false });
});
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
  breezeAbort: null,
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

function stopSpeaking() {
  speechState.requestId += 1;
  if (kokoroWorker) {
    kokoroWorker.postMessage({ type: 'stop', requestId: speechState.requestId });
  }
  if (speechState.breezeAbort) {
    try { speechState.breezeAbort.abort(); } catch {}
    speechState.breezeAbort = null;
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
  if (modelReady) setStatus('ready', getReadyStatusText());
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
  kokoroWorker = new Worker('./kokoro-worker.js?v=10', { type: 'module' });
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

function speakCurrentInput(rawText) {
  if (!modelReady) return;
  if (activeEngine === 'breeze') {
    if (!breezeConnected) {
      syncSpeakControlsState();
      return;
    }
    speakWithBreeze(rawText);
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

// Default to Local Breeze engine and probe immediately so buttons stay disabled when Breeze is absent
const startupParams = new URLSearchParams(window.location.search);
const initialEngine = startupParams.get('engine') === 'kokoro' ? 'kokoro' : 'breeze';
setActiveEngine(initialEngine);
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
