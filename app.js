import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createCharacterAnimator,
  createDaFeiYuMouth,
  detectGestureFromText,
  estimateSpeechSeconds,
  tokenizeSyllables,
} from './lip-sync.js';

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

const speechInput = document.getElementById('speech-input');
const charCount = document.getElementById('char-count');
const speakBtn = document.getElementById('speak-btn');
const speakBtnLabel = document.getElementById('speak-btn-label');
const stopBtn = document.getElementById('stop-btn');
const speechHint = document.getElementById('speech-hint');

const voiceSelect = document.getElementById('voice-select');
const rateRange = document.getElementById('rate-range');
const rateOutput = document.getElementById('rate-output');
const pitchRange = document.getElementById('pitch-range');
const pitchOutput = document.getElementById('pitch-output');
const bgmToggle = document.getElementById('bgm-toggle');
const viewButtons = [...document.querySelectorAll('.view-tools button')];
const quickChips = [...document.querySelectorAll('.quick-chip')];
const clipButtons = [...document.querySelectorAll('.clip-btn')];
const audioUpload = document.getElementById('audio-upload');

// ---------------------------------------------------------------------------
// 1. Three.js Studio Scene (Yoga2-style lighting + RoomEnvironment)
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

// Studio IBL environment
try {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.34;
  pmrem.dispose();
} catch {
  // Fallback safely if PMREM is unavailable
}

// Yoga2 three-point studio lights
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

// Soft contact shadow floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.ShadowMaterial({ opacity: 0.22 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.004;
floor.receiveShadow = true;
scene.add(floor);

// Subtle studio pedestal ring under feet
const ringGeo = new THREE.RingGeometry(0.42, 0.45, 64);
const ringMat = new THREE.MeshBasicMaterial({
  color: 0x9bb8d8,
  transparent: true,
  opacity: 0.35,
  side: THREE.DoubleSide,
});
const ringMesh = new THREE.Mesh(ringGeo, ringMat);
ringMesh.rotation.x = -Math.PI / 2;
ringMesh.position.y = 0.001;
scene.add(ringMesh);

// Camera & lightweight Yoga2-style orbit controller
const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);

const VIEW_PRESETS = {
  front: { azimuth: 0, polar: 1.52, distance: 2.65, targetY: 0.96 },
  closeup: { azimuth: 0.04, polar: 1.52, distance: 0.96, targetY: 1.38 },
  side: { azimuth: Math.PI / 2.2, polar: 1.50, distance: 2.55, targetY: 0.96 },
  back: { azimuth: Math.PI, polar: 1.50, distance: 2.65, targetY: 0.96 },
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

// Pointer drag orbit + wheel zoom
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
// 2. Load da-fei-yu.glb
// ---------------------------------------------------------------------------
let mouthCtrl = null;
let lifeCtrl = null;
let modelReady = false;

function setStatus(state, text) {
  statusText.textContent = text;
  statusDot.classList.remove('ready', 'speaking');
  if (state === 'ready') statusDot.classList.add('ready');
  if (state === 'speaking') statusDot.classList.add('speaking');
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

    // Center horizontally on Hips (so WhaleTail doesn't push her forward) and ground feet at y = 0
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

    // Calibrate camera presets based on actual head & body height
    const groundedBox = new THREE.Box3().setFromObject(model);
    const height = groundedBox.max.y - groundedBox.min.y;
    const headObj = model.getObjectByName('Head');
    let headY = height * 0.84;
    if (headObj) {
      model.updateMatrixWorld(true);
      headY = headObj.getWorldPosition(new THREE.Vector3()).y + 0.06;
    }
    VIEW_PRESETS.front.targetY = height * 0.56;
    VIEW_PRESETS.side.targetY = height * 0.56;
    VIEW_PRESETS.back.targetY = height * 0.56;
    VIEW_PRESETS.closeup.targetY = headY;
    Object.assign(camGoal, VIEW_PRESETS.front);
    Object.assign(camState, VIEW_PRESETS.front);

    mouthCtrl = createDaFeiYuMouth(model);
    lifeCtrl = createCharacterAnimator(model, THREE);
    lifeCtrl.update(performance.now() / 1000, 1.0, false, 0, 0);
    modelReady = true;

    loadingOverlay.classList.add('hidden');
    speakBtn.disabled = false;
    setStatus('ready', '大肥魚已就緒，輸入文字就能說話');
  },
  (xhr) => {
    if (xhr.total > 0) {
      const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
      loadingLabel.textContent = `正在載入 da-fei-yu.glb… ${pct}%`;
    }
  },
  (err) => {
    console.error('Failed to load da-fei-yu.glb:', err);
    loadingLabel.textContent = '模型載入失敗，請確認以 HTTP 伺服器開啟本頁。';
    setStatus('idle', '模型載入失敗');
  }
);

// ---------------------------------------------------------------------------
// 3. Speech Engine (Web Speech API + Fallback Timer + Built-in MP3 Analyser)
// ---------------------------------------------------------------------------
const speechState = {
  mode: 'idle', // 'idle' | 'tts' | 'clip'
  startedAt: 0,
  cues: [],
  rate: 1.0,
  fallbackTimer: null,
  utterance: null,
  clipAudio: null,
  clipSource: null,
};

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
    analyserData = new Uint8Array(analyser.fftSize);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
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
  if (speechState.fallbackTimer) {
    clearTimeout(speechState.fallbackTimer);
    speechState.fallbackTimer = null;
  }
  if (speechState.utterance) {
    speechState.utterance.onstart = null;
    speechState.utterance.onend = null;
    speechState.utterance.onerror = null;
    speechState.utterance = null;
  }
  if (window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
  if (speechState.clipAudio) {
    speechState.clipAudio.pause();
    speechState.clipAudio.currentTime = 0;
    speechState.clipAudio = null;
  }
  clearActiveClipButtons();
  speechState.mode = 'idle';
  speechState.cues = [];
  hideBubble();
  stopBtn.disabled = true;
  speakBtnLabel.textContent = '讓大肥魚說';
  if (modelReady) setStatus('ready', '大肥魚已就緒，輸入文字就能說話');
}

// Populate browser voices
let availableVoices = [];

function populateVoices() {
  if (!window.speechSynthesis) return;
  const voices = window.speechSynthesis.getVoices() || [];
  availableVoices = voices;
  const currentVal = voiceSelect.value;

  voiceSelect.innerHTML = '';
  const autoOpt = document.createElement('option');
  autoOpt.value = '';
  autoOpt.textContent = voices.length ? '自動選擇中文語音（推薦）' : '瀏覽器無內建語音（自動嘴型模擬）';
  voiceSelect.appendChild(autoOpt);

  const sorted = [...voices].sort((a, b) => {
    const score = (v) => (/^zh-TW/i.test(v.lang) ? 3 : /^zh/i.test(v.lang) ? 2 : /^en/i.test(v.lang) ? 1 : 0);
    return score(b) - score(a);
  });

  for (const v of sorted) {
    const opt = document.createElement('option');
    opt.value = v.name;
    opt.textContent = `${v.name} (${v.lang})`;
    voiceSelect.appendChild(opt);
  }

  const silentOpt = document.createElement('option');
  silentOpt.value = '__silent__';
  silentOpt.textContent = '純嘴型模擬（無聲）';
  voiceSelect.appendChild(silentOpt);

  if (currentVal) voiceSelect.value = currentVal;
}

if (window.speechSynthesis) {
  populateVoices();
  window.speechSynthesis.onvoiceschanged = populateVoices;
}

function pickBestVoice(text) {
  if (voiceSelect.value === '__silent__') return null;
  if (voiceSelect.value) {
    return availableVoices.find((v) => v.name === voiceSelect.value) || null;
  }
  const hasZh = /[\u4e00-\u9fff]/.test(text);
  if (hasZh) {
    return (
      availableVoices.find((v) => /^zh-TW/i.test(v.lang) && /female|hsiao|yating|meijia|ting|xiaoxiao/i.test(v.name)) ||
      availableVoices.find((v) => /^zh-TW/i.test(v.lang)) ||
      availableVoices.find((v) => /^zh/i.test(v.lang)) ||
      null
    );
  }
  return availableVoices.find((v) => /^en/i.test(v.lang)) || availableVoices[0] || null;
}

function speakText(rawText) {
  const text = String(rawText || '').trim();
  if (!text || !modelReady) return;
  stopSpeaking();

  const rate = parseFloat(rateRange.value) || 1.0;
  const pitch = parseFloat(pitchRange.value) || 1.1;
  const cues = tokenizeSyllables(text);
  const estSec = estimateSpeechSeconds(text, rate);

  speechState.mode = 'tts';
  speechState.cues = cues;
  speechState.rate = rate;
  speechState.startedAt = performance.now() / 1000;
  if (lifeCtrl) lifeCtrl.setGesture(detectGestureFromText(text));

  showBubble(text);
  stopBtn.disabled = false;
  speakBtnLabel.textContent = '重新朗讀';
  setStatus('speaking', '大肥魚正在說話…');

  const silentMode = voiceSelect.value === '__silent__';
  const canSpeak = !silentMode && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

  if (!canSpeak) {
    speechHint.textContent = '目前使用純嘴型同步模式（未啟用語音合成）。';
    speechState.fallbackTimer = setTimeout(stopSpeaking, estSec * 1000);
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  speechState.utterance = utterance;
  utterance.rate = rate;
  utterance.pitch = pitch;
  utterance.volume = 1;
  utterance.lang = /[\u4e00-\u9fff]/.test(text) ? 'zh-TW' : 'en-US';
  const voice = pickBestVoice(text);
  if (voice) utterance.voice = voice;

  let started = false;
  let startedAtMs = 0;
  // Watchdog: if the browser lacks TTS voices or silently drops onstart/onend,
  // keep lip-sync smoothly running for the estimated duration instead of freezing.
  speechState.fallbackTimer = setTimeout(() => {
    if (speechState.utterance !== utterance) return;
    if (!started) {
      speechHint.textContent = '此瀏覽器環境無可用語音引擎，已自動以文字節奏同步嘴型。';
      speechState.fallbackTimer = setTimeout(stopSpeaking, Math.max(600, (estSec - 0.8) * 1000));
    }
  }, 850);

  utterance.onstart = () => {
    if (speechState.utterance !== utterance) return;
    started = true;
    startedAtMs = performance.now();
    speechState.startedAt = startedAtMs / 1000;
    speechHint.textContent = voice ? `使用語音：${voice.name}` : '正在以瀏覽器預設語音朗讀。';
    if (speechState.fallbackTimer) clearTimeout(speechState.fallbackTimer);
    // Safety upper bound in case browser misses onend (Yoga2 #768 pattern)
    speechState.fallbackTimer = setTimeout(stopSpeaking, Math.max(3000, estSec * 2200));
  };

  utterance.onend = () => {
    if (speechState.utterance !== utterance) return;
    const elapsedMs = startedAtMs ? performance.now() - startedAtMs : 0;
    // If TTS ended almost instantaneously on a real sentence (e.g., network voice unavailable),
    // keep lip-sync running cleanly for the estimated sentence duration.
    if (estSec > 1.0 && elapsedMs < 350) {
      speechState.utterance = null;
      speechHint.textContent = '瀏覽器語音未輸出聲音，已自動以文字節奏同步嘴型。';
      if (speechState.fallbackTimer) clearTimeout(speechState.fallbackTimer);
      speechState.fallbackTimer = setTimeout(stopSpeaking, estSec * 1000);
      return;
    }
    stopSpeaking();
  };

  utterance.onerror = () => {
    if (speechState.utterance !== utterance) return;
    const elapsedMs = startedAtMs ? performance.now() - startedAtMs : 0;
    if (!started || (estSec > 1.0 && elapsedMs < 350)) {
      speechState.utterance = null;
      speechHint.textContent = '語音合成無法啟動，已改用文字節奏同步嘴型。';
      if (speechState.fallbackTimer) clearTimeout(speechState.fallbackTimer);
      speechState.fallbackTimer = setTimeout(stopSpeaking, estSec * 1000);
    } else {
      stopSpeaking();
    }
  };

  try {
    window.speechSynthesis.resume?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    speechState.fallbackTimer = setTimeout(stopSpeaking, estSec * 1000);
  }
}

// Built-in or uploaded audio clip player with real-time Web Audio API lip-sync & gestures
let uploadedObjectUrl = null;

function playAudioClip(src, label, btnEl = null, gesture = 'explain') {
  if (!modelReady) return;
  stopSpeaking();

  const ctx = ensureAudioContext();
  const audio = new Audio(src);
  audio.crossOrigin = 'anonymous';
  speechState.clipAudio = audio;
  speechState.mode = 'clip';
  speechState.startedAt = performance.now() / 1000;
  if (lifeCtrl) lifeCtrl.setGesture(gesture || detectGestureFromText(label));

  if (ctx && analyser) {
    try {
      const source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(ctx.destination);
      speechState.clipSource = source;
    } catch {
      // Fallback: play audio directly
    }
  }

  if (btnEl) btnEl.classList.add('active');
  showBubble(label);
  stopBtn.disabled = false;
  setStatus('speaking', `正在播放：${label}`);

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

speakBtn.addEventListener('click', () => speakText(speechInput.value));
stopBtn.addEventListener('click', stopSpeaking);

speechInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    speakText(speechInput.value);
  }
});

for (const chip of quickChips) {
  chip.addEventListener('click', () => {
    speechInput.value = chip.dataset.text || '';
    updateCharCount();
    speakText(speechInput.value);
  });
}

for (const btn of clipButtons) {
  btn.addEventListener('click', () => {
    playAudioClip(btn.dataset.src, btn.dataset.label, btn, btn.dataset.gesture || 'explain');
  });
}

if (audioUpload) {
  audioUpload.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (uploadedObjectUrl) URL.revokeObjectURL(uploadedObjectUrl);
    uploadedObjectUrl = URL.createObjectURL(file);
    playAudioClip(uploadedObjectUrl, `🎵 ${file.name}`, null, 'explain');
    audioUpload.value = '';
  });
}

rateRange.addEventListener('input', () => {
  rateOutput.textContent = `${parseFloat(rateRange.value).toFixed(2).replace(/0$/, '')}×`;
});

pitchRange.addEventListener('input', () => {
  pitchOutput.textContent = parseFloat(pitchRange.value).toFixed(2);
});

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
  // Pace software WebGL renderers to ~20 fps so the browser main thread stays responsive
  if (isSoftwareGpu && tsMs - lastRenderMs < 50) return;
  lastRenderMs = tsMs;

  const now = tsMs / 1000;
  const dt = Math.min(0.08, Math.max(0.001, now - lastFrameTime));
  lastFrameTime = now;

  applyCamera(dt);

  const isSpeaking = speechState.mode !== 'idle';
  const elapsed = isSpeaking ? Math.max(0, now - speechState.startedAt) : 0;
  let audioRms = 0;

  if (mouthCtrl) {
    if (speechState.mode === 'tts') {
      mouthCtrl.updateFromText(true, elapsed, speechState.cues, speechState.rate, dt);
    } else if (speechState.mode === 'clip') {
      audioRms = readAudioRms();
      mouthCtrl.updateFromAudioLevel(true, audioRms, elapsed, dt);
    } else {
      mouthCtrl.updateFromText(false, 0, [], 1, dt);
    }
    if (visemeNow.textContent !== mouthCtrl.label) {
      visemeNow.textContent = mouthCtrl.label;
    }
  }

  if (lifeCtrl) {
    const energy = speechState.mode === 'clip' ? Math.min(1, audioRms * 5.2 + 0.35) : 0.85;
    lifeCtrl.update(now, dt, isSpeaking, elapsed, energy);
  }

  renderer.render(scene, camera);
}

animate();
