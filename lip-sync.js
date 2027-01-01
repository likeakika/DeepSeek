// Lip-sync & idle life motion modeled directly on Yoga2's da-fei-yu-voice contract:
// Morph target verified bounds for da-fei-yu.glb:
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
 * Yoga2-style mouth morph controller for da-fei-yu.glb.
 * Drives ONE single vowel viseme at a time within verified bounds,
 * eases mouthClosed cleanly, and rests on a gentle smile.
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

    /** Update mouth from text syllables while Web Speech API is speaking. */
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

      // Natural syllable envelope: open quickly, peak in middle, close gently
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

    /** Update mouth from real-time Web Audio amplitude (for built-in MP3 voice clips). */
    updateFromAudioLevel(playing, rms, elapsedSec, dt) {
      if (!playing) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 1, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.34 }, dt);
        return;
      }
      const level = clamp((rms - 0.015) * 4.4, 0, 1);
      if (level < 0.08) {
        activeLabel = VISEME_LABELS.rest;
        lerpTo({ mouthOpen: 0, mouthClosed: 0.78, viseme_ee: 0, viseme_oh: 0, viseme_ou: 0, mouthSmile: 0.24 }, dt);
        return;
      }

      // Gently alternate between aa / ee / oh / ou on syllable beats so MP3 lip-sync looks expressive
      const phase = Math.floor(elapsedSec * 5.2) % 4;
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
  };
}

/**
 * Yoga2-style subtle breathing, balance, head drift, and WhaleTail sway.
 */
const RAD = Math.PI / 180;
const wave = (t, period, phase = 0) => Math.sin((2 * Math.PI * t) / period + phase);

export function createIdleLife(model) {
  const boneNames = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'WhaleTail'];
  const bones = new Map();
  const baseRot = new Map();

  for (const name of boneNames) {
    const bone = model.getObjectByName(name);
    if (bone) {
      bones.set(name, bone);
      baseRot.set(name, bone.rotation.clone());
    }
  }

  return {
    update(t, speaking) {
      const breath = wave(t, 4.5);
      const inhale = (breath + 1) / 2;
      const speakBoost = speaking ? 1 : 0;

      const spine1 = bones.get('Spine1');
      if (spine1) {
        const b = baseRot.get('Spine1');
        spine1.rotation.set(b.x - 2.0 * RAD * inhale, b.y, b.z);
      }

      const hips = bones.get('Hips');
      if (hips) {
        const b = baseRot.get('Hips');
        hips.rotation.set(b.x, b.y + 1.2 * RAD * wave(t, 7.3, 0.7), b.z + 0.8 * RAD * wave(t, 7.3, 0.7));
      }

      const leftSh = bones.get('LeftShoulder');
      if (leftSh) {
        const b = baseRot.get('LeftShoulder');
        leftSh.rotation.set(b.x, b.y, b.z + 1.6 * RAD * inhale);
      }

      const rightSh = bones.get('RightShoulder');
      if (rightSh) {
        const b = baseRot.get('RightShoulder');
        rightSh.rotation.set(b.x, b.y, b.z - 1.6 * RAD * inhale);
      }

      const head = bones.get('Head');
      if (head) {
        const b = baseRot.get('Head');
        const nod = (1.1 + 1.8 * speakBoost) * RAD * (0.6 * wave(t, speaking ? 1.8 : 6.7, 2.1) + 0.4 * breath);
        const turn = (1.8 + 1.4 * speakBoost) * RAD * wave(t, speaking ? 3.2 : 9.1, 1.3);
        const tilt = (0.9 + 1.2 * speakBoost) * RAD * wave(t, speaking ? 2.6 : 8.3, 0.4);
        head.rotation.set(b.x + nod, b.y + turn, b.z + tilt);
      }

      const tail = bones.get('WhaleTail');
      if (tail) {
        const b = baseRot.get('WhaleTail');
        const tailAmp = speaking ? 9.0 : 4.2;
        const tailPeriod = speaking ? 1.3 : 3.4;
        tail.rotation.set(b.x + 1.5 * RAD * wave(t, tailPeriod * 1.4), b.y + tailAmp * RAD * wave(t, tailPeriod), b.z);
      }
    },
  };
}
