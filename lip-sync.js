// Lip-sync & expressive body gesture animator for da-fei-yu.glb
// Morph target verified bounds (Yoga2 da-fei-yu-voice contract):
//   mouthOpen:   0 .. 0.80  (aa)
//   mouthClosed: 0 .. 1.00  (1 when silent, eases to 0 while speaking)
//   viseme_ee:   0 .. 0.55  (ee)
//   viseme_oh:   0 .. 0.85  (oh)
//   viseme_ou:   0 .. 0.85  (ou)
//   mouthSmile:  0 .. 0.48  (gentle resting smile)

const PAUSE = /[，。、！？；：,.!?;:…\s「」『』（）()·—\-♪★]/;

export const VISEME_LIMITS = Object.freeze({
  mouthOpen: 0.80,
  viseme_ee: 0.55,
  viseme_oh: 0.85,
  viseme_ou: 0.85,
  mouthSmile: 0.48,
});

export const VISEME_LABELS = Object.freeze({
  rest: '微笑靜止',
  aa: 'aa 張口',
  ee: 'ee 咿',
  oh: 'oh 喔',
  ou: 'ou 嗚',
});

const CHAR_OU = /[步舞住鼓呼吸酷獨路處駐足數術束素速訴出觸除初楚局舉聚句劇曲區去趣驅語雨宇羽遇育玉欲女綠律旅許續須需虛霧屋烏無午五物務誤悟嗚撲突途圖塗吐土兔奴怒努魯鹿露錄陸租組阻祖族蘇甦夫扶浮福伏服府撫附富副負婦付赴乎忽狐湖壺虎互戶護枯哭苦庫褲姑孤古股谷骨固故顧不補捕佈怖部木目牧幕慕墓暮讀毒賭肚度渡杜珠株諸豬竹逐燭主煮囑柱祝注助著鑄樹舒輸叔熟暑鼠屬述豎恕如儒乳入辱魚於余魚片]/;
const CHAR_OH = /[我落爍默動碰衝空控峰虹紅夢濃龍隆融容榮懂凍洞痛通童同銅統筒瞳總縱棕蹤宗鬆送宋頌風瘋豐楓封逢縫奉鳳捧朋棚彭蓬膨蒙盟萌猛孟翁嗡擁永泳勇湧詠喔哦噢歐偶藕嘔走奏驟搜瘦手首守受售壽獸秀休修羞朽繡宿透偷頭投豆斗抖逗鬥痘樓漏留流劉琉榴柳溜柔肉揉球求丘秋邱抽愁酬籌醜臭周洲州舟軸肘咒皺晝宙夠購構狗勾鉤溝扣叩口候後厚吼喉猴播撥波玻博搏脖泊伯柏薄破坡頗婆迫魄魔摩磨摸膜墨末莫漠沒佛錯搓措挫坐座做作左佐索鎖所縮梭拖托脫駝妥朵躲墮舵多奪羅螺蘿邏裸洛駱絡樂歌哥戈割格閣隔葛個各科顆棵柯咳殼渴可克刻客課呵喝禾和合盒河何荷核赫賀鶴惡餓額鵝俄]/;
const CHAR_EE = /[霓一起停輕心聽屏氣激擊急集極及級寂記既季技際劑繼跡奇祈旗棋齊騎企啟汽棄器泣契機雞積基肌飢績西希稀息悉惜昔夕汐席習襲洗喜戲細系係隙你泥尼擬逆匿膩利梨璃離黎狸禮李里理裡哩力歷曆厲勵麗粒立例迷謎彌瀰密蜜覓秘泌米眯低滴堤敵笛迪滌底抵地弟帝遞第締梯踢提題蹄體替涕剃披批霹皮疲脾啤匹痞屁譬逼鼻筆比彼幣蔽弊斃閉必畢碧壁避臂依衣醫儀移遺宜疑姨怡椅倚以尾已乙藝意憶益翼譯異義議毅億易亦溢抑邑音陰因銀吟雲隱引飲印應影映硬迎營盈螢瑩贏鷹英櫻嬰精晶經驚睛景井警頸境鏡敬靜淨竟競徑勁清青傾氫情晴擎請慶親侵欽琴勤芹禽擒寢沁星興醒省性姓幸杏新辛欣薪馨信訊迅零靈鈴玲齡凌菱陵嶺領令另冰兵餅瓶評憑萍平坪蘋病並併彬濱賓繽頻貧瀕品聘拼敏民閩鳴明名銘冥瞑命寧凝檸釘丁叮盯頂鼎定訂錠廳汀亭庭廷蜓挺艇金今斤筋津緊錦謹僅進近盡禁晉浸燼真珍針偵貞診枕振震鎮陣趁稱撐臣沉陳晨塵襯辰深身伸申紳參神審嬸沈慎甚滲腎聲升生昇牲勝繩聖盛剩城誠成承程呈乘澄橙懲秤正爭睜掙徵蒸症整政證鄭飛非妃扉菲肥匪誹費廢肺沸吠威危微薇巍唯維圍違韋偉偽緯委萎衛未味畏胃謂慰蔚餵位為誰水睡稅瑞銳追墜綴吹垂錘槌脆翠粹碎歲穗遂隧隨雖綏髓推腿退褪堆隊對兌雷蕾淚類累擂壘內捏聶囁滅咩跌蝶疊貼鐵帖撇瞥別憋癟切茄且怯竊愜姐街皆階接揭節潔結傑捷截劫竭睫解界介借戒屆誡藉些歇蠍協斜邪諧鞋攜寫血洩謝卸屑械懈蟹耶椰爺葉頁業夜液曳掖腋也野冶給黑嘿悲碑卑杯背貝備倍輩焙培陪賠佩配沛妹魅美梅媒枚眉莓煤每鎂醉嘴最罪誒欸吃]/;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export function vowelOf(token = '') {
  const s = String(token).trim();
  if (!s) return 'aa';
  if (/^[A-Za-z']+$/.test(s)) {
    const w = s.toLowerCase();
    if (/^(you|to|do|two|too|who|move|blue|true|cool|smooth|tune|loop|room|food)$/.test(w) || /(oo|ew|ue)/.test(w)) return 'ou';
    if (/^(oh|woah|go|no|so|yo|on|all|more|show|slow|flow|gold|hold|open|home|hello)$/.test(w) || /(oa|aw|au|ow|or)/.test(w)) return 'oh';
    if (/(ee|ea|ie|ei)/.test(w) || /^(hey|yeah|we|me|be|he|she|see|feel|sweet|free|ready|speak|eat|rice|this|is|in|it|with|live|give)$/.test(w)) return 'ee';
    if (/o/.test(w) && !/(ou|oi|oy)/.test(w)) return 'oh';
    if (/[iy]/.test(w) && !/(ai|ay|igh|ind|ine|ight|ime|ire|ive|y$)/.test(w)) return 'ee';
    return 'aa';
  }
  const ch = s[0];
  if (CHAR_OU.test(ch)) return 'ou';
  if (CHAR_OH.test(ch)) return 'oh';
  if (CHAR_EE.test(ch)) return 'ee';
  return 'aa';
}

export function tokenizeSyllables(text = '') {
  const out = [];
  for (const part of String(text).match(/[A-Za-z']+|\d+|[^\sA-Za-z'\d]/gu) || []) {
    if (PAUSE.test(part)) {
      if (/[!！]/.test(part) && out.at(-1)?.voiced) out.at(-1).emphasis = true;
      out.push({ voiced: false, vowel: 'aa', emphasis: false, length: /[，、,\s·]/.test(part) ? 0.55 : 0.95 });
      continue;
    }
    if (/^[A-Za-z']+$/.test(part)) {
      const chunks = part.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]*(?=$|[^aeiouy][aeiouy]))?/gi) || [part];
      for (const chunk of chunks) {
        out.push({ voiced: true, vowel: vowelOf(chunks.length === 1 ? part : chunk), emphasis: false, length: 0.95 });
      }
    } else if (/^\d+$/.test(part)) {
      for (const digit of part) {
        out.push({ voiced: true, vowel: digit === '1' || digit === '7' ? 'ee' : digit === '2' || digit === '5' ? 'ou' : 'aa', emphasis: false, length: 1 });
      }
    } else {
      out.push({ voiced: true, vowel: vowelOf(part), emphasis: false, length: 1 });
    }
  }
  return out;
}

export function estimateSpeechSeconds(text = '', rate = 1) {
  const cues = tokenizeSyllables(text);
  const units = cues.reduce((sum, c) => sum + c.length, 0);
  const syllablesPerSec = 4.2 * clamp(rate, 0.6, 1.8);
  return Math.max(0.8, units / syllablesPerSec);
}

/**
 * Picks a natural gesture style based on keywords / tone of the spoken sentence.
 */
export function detectGestureFromText(text = '') {
  const s = String(text);
  if (/你好|嗨|哈囉|早安|晚安|拜拜|hello|hi\b|魚片/i.test(s)) return 'wave';
  if (/胖|才不是|喂|哼|鬼混|生氣|不准|討厭|笨/.test(s)) return 'sassy';
  if (/飯|吃|開心|喜歡|愛|抱|加油|好耶|棒|！|!/.test(s)) return 'happy';
  if (/嗎|呢|什麼|怎麼|為什麼|？|\?|想|累/.test(s)) return 'think';
  return 'explain';
}

/**
 * Yoga2-style mouth morph controller for da-fei-yu.glb.
 */
export function createDaFeiYuMouth(model) {
  const morphMeshes = [];
  model.traverse((obj) => {
    if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
      morphMeshes.push(obj);
    }
  });

  const weights = {
    mouthOpen: 0,
    mouthClosed: 1,
    viseme_ee: 0,
    viseme_oh: 0,
    viseme_ou: 0,
    mouthSmile: 0.34,
  };

  let activeLabel = VISEME_LABELS.rest;
  const CLOSE_SECONDS = 0.14;

  function applyWeights() {
    for (const mesh of morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      for (const [key, val] of Object.entries(weights)) {
        const idx = dict[key];
        if (Number.isInteger(idx)) infl[idx] = val;
      }
    }
  }

  function lerpTo(target, dt) {
    const k = 1 - Math.exp(-dt * 18);
    const closeStep = dt / CLOSE_SECONDS;
    weights.mouthOpen += (target.mouthOpen - weights.mouthOpen) * k;
    weights.viseme_ee += (target.viseme_ee - weights.viseme_ee) * k;
    weights.viseme_oh += (target.viseme_oh - weights.viseme_oh) * k;
    weights.viseme_ou += (target.viseme_ou - weights.viseme_ou) * k;
    weights.mouthSmile += (target.mouthSmile - weights.mouthSmile) * k;
    weights.mouthClosed += clamp(target.mouthClosed - weights.mouthClosed, -closeStep, closeStep);
    applyWeights();
  }

  applyWeights();

  return {
    get label() {
      return activeLabel;
    },

    updateFromText(speaking, elapsedSec, cues, rate, dt) {
      if (!speaking || !cues.length) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 1, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.34 }, dt);
        return;
      }

      const speed = 4.2 * clamp(rate || 1, 0.65, 1.6);
      let cursor = elapsedSec * speed;
      const total = cues.reduce((s, c) => s + c.length, 0) || 1;
      if (cursor >= total) cursor = cursor % total;

      let acc = 0;
      let cue = cues[0];
      let localU = 0;
      for (const item of cues) {
        if (cursor <= acc + item.length) {
          cue = item;
          localU = (cursor - acc) / Math.max(0.01, item.length);
          break;
        }
        acc += item.length;
      }

      if (!cue.voiced) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 0.85, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.22 }, dt);
        return;
      }

      const env = Math.sin(clamp(localU, 0, 1) * Math.PI);
      const strength = clamp((0.32 + 0.68 * env) * (cue.emphasis ? 1.12 : 0.92), 0, 1);
      const target = {
        mouthOpen: 0,
        mouthClosed: 0,
        viseme_ee: 0,
        viseme_oh: 0,
        viseme_ou: 0,
        mouthSmile: 0.14,
      };

      if (cue.vowel === 'ee') {
        target.viseme_ee = strength * VISEME_LIMITS.viseme_ee;
        activeLabel = VISEME_LABELS.ee;
      } else if (cue.vowel === 'oh') {
        target.viseme_oh = strength * VISEME_LIMITS.viseme_oh;
        activeLabel = VISEME_LABELS.oh;
      } else if (cue.vowel === 'ou') {
        target.viseme_ou = strength * VISEME_LIMITS.viseme_ou;
        activeLabel = VISEME_LABELS.ou;
      } else {
        target.mouthOpen = strength * VISEME_LIMITS.mouthOpen;
        activeLabel = VISEME_LABELS.aa;
      }

      lerpTo(target, dt);
    },

    updateFromAudioLevel(playing, rms, elapsedSec, dt) {
      if (!playing) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 1, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.34 }, dt);
        return;
      }
      const level = clamp((rms - 0.012) * 4.8, 0, 1);
      if (level < 0.07) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 0.78, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.24 }, dt);
        return;
      }

      const phase = Math.floor(elapsedSec * 5.4) % 4;
      const target = {
        mouthOpen: 0,
        mouthClosed: 0,
        viseme_ee: 0,
        viseme_oh: 0,
        viseme_ou: 0,
        mouthSmile: 0.16,
      };
      if (phase === 0) {
        target.mouthOpen = level * VISEME_LIMITS.mouthOpen;
        activeLabel = VISEME_LABELS.aa;
      } else if (phase === 1) {
        target.viseme_ee = level * VISEME_LIMITS.viseme_ee;
        activeLabel = VISEME_LABELS.ee;
      } else if (phase === 2) {
        target.viseme_oh = level * VISEME_LIMITS.viseme_oh;
        activeLabel = VISEME_LABELS.oh;
      } else {
        target.viseme_ou = level * VISEME_LIMITS.viseme_ou;
        activeLabel = VISEME_LABELS.ou;
      }
      lerpTo(target, dt);
    },

    /** Combine exact spoken syllable vowels with real-time Web Audio amplitude for accurate AI TTS lip-sync. */
    updateFromAudioAndText(playing, rms, elapsedSec, durationSec, cues, dt) {
      if (!playing) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 1, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.34 }, dt);
        return;
      }

      const level = clamp((rms - 0.01) * 5.2, 0, 1);
      if (level < 0.06) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 0.84, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.24 }, dt);
        return;
      }

      let vowel = 'aa';
      if (cues && cues.length > 0 && durationSec > 0.05) {
        const totalUnits = cues.reduce((s, c) => s + c.length, 0) || 1;
        const progress = clamp(elapsedSec / durationSec, 0, 0.999);
        const cursor = progress * totalUnits;
        let acc = 0;
        for (const item of cues) {
          if (cursor <= acc + item.length) {
            vowel = item.voiced ? item.vowel : 'aa';
            break;
          }
          acc += item.length;
        }
      } else {
        const idx = Math.floor(elapsedSec * 5.2) % 4;
        vowel = ['aa', 'ee', 'oh', 'ou'][idx];
      }

      const target = {
        mouthOpen: 0,
        mouthClosed: 0,
        viseme_ee: 0,
        viseme_oh: 0,
        viseme_ou: 0,
        mouthSmile: 0.14,
      };
      if (vowel === 'ee') {
        target.viseme_ee = level * VISEME_LIMITS.viseme_ee;
        activeLabel = VISEME_LABELS.ee;
      } else if (vowel === 'oh') {
        target.viseme_oh = level * VISEME_LIMITS.viseme_oh;
        activeLabel = VISEME_LABELS.oh;
      } else if (vowel === 'ou') {
        target.viseme_ou = level * VISEME_LIMITS.viseme_ou;
        activeLabel = VISEME_LABELS.ou;
      } else {
        target.mouthOpen = level * VISEME_LIMITS.mouthOpen;
        activeLabel = VISEME_LABELS.aa;
      }
      lerpTo(target, dt);
    },
  };
}

// ---------------------------------------------------------------------------
// Expressive Body & Arm Gesture Animator (Model-space quaternion bone aiming)
// ---------------------------------------------------------------------------
const RAD = Math.PI / 180;
const wave = (t, period, phase = 0) => Math.sin((2 * Math.PI * t) / period + phase);

export function createCharacterAnimator(model, THREE) {
  const names = [
    'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'WhaleTail',
    'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
    'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  ];
  const bones = new Map();
  const restQuat = new Map();
  const restRot = new Map();

  for (const name of names) {
    const b = model.getObjectByName(name);
    if (b) {
      bones.set(name, b);
      restQuat.set(name, b.quaternion.clone());
      restRot.set(name, b.rotation.clone());
    }
  }

  // Record child bone local direction for exact shortest-arc aiming
  const limbPairs = [
    ['LeftArm', 'LeftForeArm'],
    ['LeftForeArm', 'LeftHand'],
    ['RightArm', 'RightForeArm'],
    ['RightForeArm', 'RightHand'],
  ];
  const localAxis = new Map();
  const restParentDir = new Map();
  for (const [parentName, childName] of limbPairs) {
    const p = bones.get(parentName);
    const c = bones.get(childName);
    if (p && c) {
      const axis = c.position.lengthSq() > 1e-8 ? c.position.clone().normalize() : new THREE.Vector3(0, 1, 0);
      localAxis.set(parentName, axis);
      restParentDir.set(parentName, axis.clone().applyQuaternion(restQuat.get(parentName)).normalize());
    }
  }

  const tmpParentWorldQ = new THREE.Quaternion();
  const tmpInvParentQ = new THREE.Quaternion();
  const tmpDeltaQ = new THREE.Quaternion();
  const tmpTargetLocal = new THREE.Vector3();

  function aimBone(boneName, targetWorldDir) {
    const bone = bones.get(boneName);
    const baseDir = restParentDir.get(boneName);
    const baseQ = restQuat.get(boneName);
    if (!bone || !bone.parent || !baseDir || !baseQ) return;

    bone.parent.updateMatrixWorld(true);
    bone.parent.getWorldQuaternion(tmpParentWorldQ);
    tmpInvParentQ.copy(tmpParentWorldQ).invert();
    tmpTargetLocal.copy(targetWorldDir).normalize().applyQuaternion(tmpInvParentQ).normalize();

    tmpDeltaQ.setFromUnitVectors(baseDir, tmpTargetLocal);
    bone.quaternion.copy(tmpDeltaQ).multiply(baseQ);
    bone.updateMatrixWorld(true);
  }

  // Smoothed arm direction states (model space: +X left, -X right, +Y up, +Z front)
  const cur = {
    lUpper: new THREE.Vector3(0.26, -0.95, 0.06).normalize(),
    lFore: new THREE.Vector3(0.14, -0.92, 0.30).normalize(),
    rUpper: new THREE.Vector3(-0.26, -0.95, 0.06).normalize(),
    rFore: new THREE.Vector3(-0.14, -0.92, 0.30).normalize(),
  };

  const goal = {
    lUpper: cur.lUpper.clone(),
    lFore: cur.lFore.clone(),
    rUpper: cur.rUpper.clone(),
    rFore: cur.rFore.clone(),
  };

  let activeGesture = 'explain';

  function computeArmGoals(t, speaking, speakElapsed, energy) {
    const sway = wave(t, 4.5);
    if (!speaking) {
      // Relaxed natural standing pose (arms resting gently beside skirt, elbows softly curved)
      goal.lUpper.set(0.24 + 0.03 * sway, -0.96, 0.07);
      goal.lFore.set(0.10, -0.92, 0.34 + 0.04 * sway);
      goal.rUpper.set(-0.24 - 0.03 * sway, -0.96, 0.07);
      goal.rFore.set(-0.10, -0.92, 0.34 + 0.04 * sway);
      return;
    }

    const e = clamp(energy, 0.55, 1.0);
    const beat1 = Math.sin(speakElapsed * 5.2);
    const beat2 = Math.sin(speakElapsed * 3.6 + 1.1);

    // After ~4.5 seconds of an intro wave during long speech, transition smoothly into lively explain
    const style = activeGesture === 'wave' && speakElapsed > 4.5 ? 'explain' : activeGesture;

    if (style === 'wave') {
      // Big cheerful overhead wave with right hand!
      const waveSwing = Math.sin(speakElapsed * 8.2) * 0.55;
      goal.rUpper.set(-0.78, 0.52, 0.32);
      goal.rFore.set(-0.25 + waveSwing, 0.92, 0.24);
      // Left hand placed playfully near waist
      goal.lUpper.set(0.55, -0.78, 0.16);
      goal.lFore.set(-0.32, -0.58, 0.68);
    } else if (style === 'happy') {
      // Big joyful cheer / excited both-hands raised high!
      const bounce = Math.sin(speakElapsed * 7.2) * 0.30 * e;
      goal.lUpper.set(0.66, 0.36 + 0.14 * bounce, 0.52);
      goal.lFore.set(0.28 + 0.24 * beat2, 0.88 + bounce, 0.32);
      goal.rUpper.set(-0.66, 0.36 - 0.14 * bounce, 0.52);
      goal.rFore.set(-0.28 - 0.24 * beat1, 0.88 - bounce, 0.32);
    } else if (style === 'sassy') {
      // Bold hand-on-hip right arm + emphatic waving/pointing left arm!
      goal.rUpper.set(-0.84, -0.38, 0.08);
      goal.rFore.set(0.76, -0.42, 0.32);
      goal.lUpper.set(0.52, -0.22 + 0.16 * beat2, 0.80);
      goal.lFore.set(0.18 + 0.42 * beat1 * e, 0.46 + 0.34 * beat2 * e, 0.78);
    } else if (style === 'think') {
      // Classic anime thinking pose: right hand raised near chin, left arm folded across waist
      goal.rUpper.set(-0.34, 0.10, 0.92);
      goal.rFore.set(0.45, 0.85 + 0.10 * beat2, 0.24);
      goal.lUpper.set(0.54, -0.66, 0.46);
      goal.lFore.set(-0.78, 0.08, 0.58);
    } else {
      // Lively VTuber conversational gestures: wide open/close & alternating arm swings
      goal.lUpper.set(0.56 + 0.14 * beat2, -0.42 + 0.22 * beat1 * e, 0.62);
      goal.lFore.set(0.36 + 0.34 * beat2 * e, 0.36 + 0.40 * beat1 * e, 0.76);
      goal.rUpper.set(-0.56 - 0.14 * beat1, -0.42 - 0.22 * beat2 * e, 0.62);
      goal.rFore.set(-0.36 - 0.34 * beat1 * e, 0.36 - 0.40 * beat2 * e, 0.76);
    }
  }

  return {
    setGesture(name) {
      activeGesture = name || 'explain';
    },

    update(t, dt, speaking, speakElapsed = 0, energy = 0.8) {
      const breath = wave(t, 4.5);
      const inhale = (breath + 1) / 2;
      const speakBoost = speaking ? 1 : 0;

      // Expressive torso lean, sway, and twist
      const spine1 = bones.get('Spine1');
      if (spine1) {
        const b = restRot.get('Spine1');
        const talkLean = speaking ? 5.0 * RAD * (0.5 + 0.5 * Math.sin(speakElapsed * 2.8)) : 0;
        const talkTwist = speaking ? 8.5 * RAD * Math.sin(speakElapsed * 2.1) : 0;
        const talkSway = speaking ? 4.5 * RAD * Math.sin(speakElapsed * 1.6 + 0.5) : 0;
        spine1.rotation.set(b.x - 2.2 * RAD * inhale + talkLean, b.y + talkTwist, b.z + talkSway);
      }

      const hips = bones.get('Hips');
      if (hips) {
        const b = restRot.get('Hips');
        const hipAmp = speaking ? 3.5 : 1.6;
        hips.rotation.set(
          b.x,
          b.y + hipAmp * RAD * wave(t, speaking ? 2.6 : 7.3, 0.7),
          b.z + (speaking ? 2.4 : 0.9) * RAD * wave(t, speaking ? 2.6 : 7.3, 0.7)
        );
      }

      // Vivid head nods & expressive tilts
      const head = bones.get('Head');
      if (head) {
        const b = restRot.get('Head');
        const styleTilt =
          speaking && activeGesture === 'think'
            ? 14.0 * RAD
            : speaking && activeGesture === 'sassy'
              ? -11.0 * RAD
              : speaking && activeGesture === 'wave'
                ? 8.0 * RAD
                : 0;
        const nod = (1.2 + 6.5 * speakBoost) * RAD * (0.65 * wave(t, speaking ? 1.4 : 6.7, 2.1) + 0.35 * breath);
        const turn = (1.8 + 7.5 * speakBoost) * RAD * wave(t, speaking ? 2.4 : 9.1, 1.3);
        const tilt = (1.0 + 4.5 * speakBoost) * RAD * wave(t, speaking ? 2.1 : 8.3, 0.4) + styleTilt;
        head.rotation.set(b.x + nod, b.y + turn, b.z + tilt);
      }

      // Super lively WhaleTail wag!
      const tail = bones.get('WhaleTail');
      if (tail) {
        const b = restRot.get('WhaleTail');
        const tailAmp = speaking ? (activeGesture === 'happy' ? 22.0 : 15.0) : 5.5;
        const tailPeriod = speaking ? (activeGesture === 'happy' ? 0.85 : 1.15) : 3.2;
        tail.rotation.set(b.x + 3.0 * RAD * wave(t, tailPeriod * 1.3), b.y + tailAmp * RAD * wave(t, tailPeriod), b.z);
      }

      // Smoothly aim upper arms & forearms
      computeArmGoals(t, speaking, speakElapsed, energy);
      const k = 1 - Math.exp(-dt * (speaking ? 8.5 : 5.5));
      cur.lUpper.lerp(goal.lUpper, k).normalize();
      cur.lFore.lerp(goal.lFore, k).normalize();
      cur.rUpper.lerp(goal.rUpper, k).normalize();
      cur.rFore.lerp(goal.rFore, k).normalize();

      aimBone('LeftArm', cur.lUpper);
      aimBone('LeftForeArm', cur.lFore);
      aimBone('RightArm', cur.rUpper);
      aimBone('RightForeArm', cur.rFore);
    },
  };
}
