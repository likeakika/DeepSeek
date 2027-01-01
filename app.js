import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createCharacterAnimator,
  createDaFeiYuMouth,
  detectGestureFromText,
} from './lip-sync.js?v=4';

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

// Three-point studio lights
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

// Camera & smooth orbit controller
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
// 2. Load da-fei-yu.glb & Immediately Lower Arms from T-Pose
// ---------------------------------------------------------------------------
let mouthCtrl = null;
let lifeCtrl = null;
let modelReady = false;
let previewGesture = 'idle'; // 'idle' or manual pose preview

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
    VIEW_PRESETS.front.targetY = height * 0.56;
    VIEW_PRESETS.side.targetY = height * 0.56;
    VIEW_PRESETS.back.targetY = height * 0.56;
    VIEW_PRESETS.closeup.targetY = headY;
    Object.assign(camGoal, VIEW_PRESETS.front);
    Object.assign(camState, VIEW_PRESETS.front);

    mouthCtrl = createDaFeiYuMouth(model);
    lifeCtrl = createCharacterAnimator(model, THREE);
    // Immediately snap arms down from T-pose into natural relaxed standing pose
    lifeCtrl.update(performance.now() / 1000, 10.0, false, 0, 0);
    modelReady = true;

    loadingOverlay.classList.add('hidden');
    speakBtn.disabled = false;
    setStatus('ready', '藍色大肥魚已就緒，輸入文字或點選語音就能互動');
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
// 3. Authentic 鯨魚娘 Audio Engine (Zero robotic system TTS)
// ---------------------------------------------------------------------------
const JINGJING_CLIPS = [
  { src: './resource/audio/jingjing/05_408.wav', gesture: 'happy', match: /抱|撒嬌|親|想你|愛/ },
  { src: './resource/audio/jingjing/05_690.wav', gesture: 'sassy', match: /鬼混|出去|去哪|跑去/ },
  { src: './resource/audio/jingjing/06_1218.wav', gesture: 'sassy', match: /主人|照顧|感受|合理/ },
  { src: './resource/audio/jingjing/07_434.wav', gesture: 'think', match: /昨天|晚上|累|熬夜|幹什麼|怎麼/ },
  { src: './resource/audio/jingjing/07_1668.wav', gesture: 'think', match: /暈倒|休息|睡|晚安|早點/ },
  { src: './resource/audio/jingjing/cheer.wav', gesture: 'happy', match: /加油|飯|吃|白米飯|開心|好耶|棒|喜歡|！|!/ },
  { src: './resource/audio/jingjing/shy.wav', gesture: 'think', match: /害羞|不好意思|可愛|漂亮|臉紅/ },
  { src: './resource/audio/jingjing/Breeze-xie-tease.wav', gesture: 'sassy', match: /胖|才不是|喂|哼|笨|肥魚|調侃/ },
  { src: './resource/audio/jingjing/12_1247.wav', gesture: 'wave', match: /你好|嗨|哈囉|魚片|hello|hi\b/i },
  { src: './resource/audio/jingjing/Breeze-long-daily.wav', gesture: 'explain', match: /.*/ },
];

function pickJingjingClip(text) {
  const s = String(text || '').trim();
  for (const item of JINGJING_CLIPS) {
    if (item.match.test(s)) return item;
  }
  return JINGJING_CLIPS[JINGJING_CLIPS.length - 1];
}

const speechState = {
  mode: 'idle', // 'idle' | 'clip'
  startedAt: 0,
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
  if (speechState.clipAudio) {
    speechState.clipAudio.pause();
    speechState.clipAudio.currentTime = 0;
    speechState.clipAudio = null;
  }
  clearActiveClipButtons();
  speechState.mode = 'idle';
  hideBubble();
  stopBtn.disabled = true;
  speakBtnLabel.textContent = '讓大肥魚說';
  updateGestureButtons(previewGesture);
  if (modelReady) setStatus('ready', '藍色大肥魚已就緒，輸入文字或點選語音就能互動');
}

let uploadedObjectUrl = null;

function playAudioClip(src, bubbleText, btnEl = null, gesture = 'explain', statusLabel = null) {
  if (!modelReady) return;
  stopSpeaking();

  const ctx = ensureAudioContext();
  const audio = new Audio(src);
  audio.crossOrigin = 'anonymous';
  speechState.clipAudio = audio;
  speechState.mode = 'clip';
  speechState.startedAt = performance.now() / 1000;

  const activeGesture = gesture || detectGestureFromText(bubbleText);
  if (lifeCtrl) lifeCtrl.setGesture(activeGesture);
  updateGestureButtons(activeGesture);

  if (ctx && analyser) {
    try {
      const source = ctx.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(ctx.destination);
      speechState.clipSource = source;
    } catch {
      // Play audio directly if already connected
    }
  }

  if (btnEl) btnEl.classList.add('active');
  showBubble(bubbleText);
  stopBtn.disabled = false;
  speakBtnLabel.textContent = '再說一次';
  setStatus('speaking', statusLabel || '大肥魚正在說話…');

  audio.addEventListener('ended', () => {
    if (speechState.clipAudio === audio) stopSpeaking();
  });
  audio.addEventListener('error', () => {
    if (speechState.clipAudio === audio) stopSpeaking();
  });
  audio.play().catch(() => {
    speechHint.textContent = '瀏覽器阻擋了自動播音，請再點一次按鈕。';
    stopSpeaking();
  });
}

function speakWithJingjingVoice(rawText) {
  const text = String(rawText || '').trim();
  if (!text || !modelReady) return;
  const clip = pickJingjingClip(text);
  const gesture = detectGestureFromText(text) || clip.gesture;
  speechHint.textContent = '已依台詞語氣搭配鯨魚娘原聲與手勢動作。';
  playAudioClip(clip.src, text, null, gesture, '大肥魚正在說話…');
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

speakBtn.addEventListener('click', () => speakWithJingjingVoice(speechInput.value));
stopBtn.addEventListener('click', stopSpeaking);

speechInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    speakWithJingjingVoice(speechInput.value);
  }
});

for (const chip of quickChips) {
  chip.addEventListener('click', () => {
    speechInput.value = chip.dataset.text || '';
    updateCharCount();
    speakWithJingjingVoice(speechInput.value);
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

  const isSpeaking = speechState.mode !== 'idle';
  const elapsed = isSpeaking ? Math.max(0, now - speechState.startedAt) : now;
  let audioRms = 0;

  if (mouthCtrl) {
    if (isSpeaking) {
      audioRms = readAudioRms();
      mouthCtrl.updateFromAudioLevel(true, audioRms, elapsed, dt);
    } else {
      mouthCtrl.updateFromAudioLevel(false, 0, 0, dt);
    }
    if (visemeNow.textContent !== mouthCtrl.label) {
      visemeNow.textContent = mouthCtrl.label;
    }
  }

  if (lifeCtrl) {
    const showGesture = isSpeaking || previewGesture !== 'idle';
    const energy = isSpeaking ? Math.min(1, audioRms * 5.2 + 0.35) : 0.72;
    lifeCtrl.update(now, dt, showGesture, elapsed, energy);
  }

  renderer.render(scene, camera);
}

animate();
