// 効果音（Web Audio API）：外部の音声ファイルを使わず、7種類の効果音を合成する。
// 音の種類と鳴らす場所の対応はこのファイル先頭の表にまとめる。
import { Rng } from "../core/rng.js";

/** マスター音量倍率（参考 SFX より控えめ） */
export const SFX_MASTER_GAIN = 0.55;

export const SFX_NAMES = ["hit", "double", "homerun", "strikeout", "clash", "pop", "coin"];

/** 効果音の種類と鳴らす場所の対応表 */
export const SFX_USAGE_TABLE = {
  hit: { label: "単打", where: "打席の結果（1B / BUNT_HIT）" },
  double: { label: "長打", where: "打席の結果（2B / 3B）" },
  homerun: { label: "本塁打", where: "打席の結果（HR）" },
  strikeout: { label: "三振", where: "打席の結果（K）" },
  clash: { label: "にらみ合い", where: "勝負どころのカットイン（T-019）" },
  pop: { label: "決定", where: "決定ボタン・効果音ONの切り替え" },
  coin: { label: "大成功・ひらめき", where: "練習の大成功・ひらめき・伝授（大成功・ひらめきは1回、伝授は2回）" },
};

/** 7種の効果音レシピ（参考 SFX の周波数・時間・波形をもとに控えめなマスター音量で再生） */
export const SFX_SPECS = {
  hit: [
    { kind: "noise", dur: 0.06, vol: 0.22, filterFreq: 2400, delay: 0 },
    { kind: "tone", freq: 920, dur: 0.09, type: "triangle", vol: 0.18, endFreq: 320, delay: 0 },
  ],
  double: [
    { kind: "noise", dur: 0.08, vol: 0.26, filterFreq: 2200, delay: 0 },
    { kind: "tone", freq: 1050, dur: 0.12, type: "triangle", vol: 0.2, endFreq: 340, delay: 0 },
    { kind: "tone", freq: 523, dur: 0.12, type: "sine", vol: 0.08, endFreq: null, delay: 0.12 },
    { kind: "tone", freq: 659, dur: 0.18, type: "sine", vol: 0.09, endFreq: null, delay: 0.2 },
  ],
  homerun: [
    { kind: "noise", dur: 0.11, vol: 0.3, filterFreq: 2000, delay: 0 },
    { kind: "tone", freq: 1180, dur: 0.15, type: "triangle", vol: 0.22, endFreq: 260, delay: 0 },
    { kind: "tone", freq: 150, dur: 0.35, type: "sine", vol: 0.2, endFreq: 55, delay: 0.03 },
    { kind: "tone", freq: 523, dur: 0.14, type: "triangle", vol: 0.1, endFreq: null, delay: 0.22 },
    { kind: "tone", freq: 659, dur: 0.14, type: "triangle", vol: 0.1, endFreq: null, delay: 0.34 },
    { kind: "tone", freq: 784, dur: 0.14, type: "triangle", vol: 0.11, endFreq: null, delay: 0.46 },
    { kind: "tone", freq: 1046, dur: 0.38, type: "triangle", vol: 0.12, endFreq: null, delay: 0.58 },
    { kind: "noise", dur: 0.85, vol: 0.09, filterFreq: 900, delay: 0.25 },
  ],
  strikeout: [
    { kind: "noise", dur: 0.18, vol: 0.16, filterFreq: 700, delay: 0 },
    { kind: "tone", freq: 320, dur: 0.22, type: "sawtooth", vol: 0.08, endFreq: 120, delay: 0.05 },
  ],
  clash: [
    { kind: "tone", freq: 180, dur: 0.28, type: "sawtooth", vol: 0.12, endFreq: 95, delay: 0 },
    { kind: "tone", freq: 680, dur: 0.18, type: "square", vol: 0.08, endFreq: 1240, delay: 0.04 },
    { kind: "noise", dur: 0.16, vol: 0.14, filterFreq: 1800, delay: 0.02 },
  ],
  pop: [
    { kind: "tone", freq: 520, dur: 0.07, type: "sine", vol: 0.12, endFreq: 780, delay: 0 },
  ],
  coin: [
    { kind: "tone", freq: 988, dur: 0.09, type: "sine", vol: 0.11, endFreq: null, delay: 0 },
    { kind: "tone", freq: 1319, dur: 0.22, type: "sine", vol: 0.12, endFreq: null, delay: 0.08 },
  ],
};

/** 打席の結果コード → 効果音名 */
export const SFX_ATBAT_MAP = {
  "1B": "hit",
  BUNT_HIT: "hit",
  "2B": "double",
  "3B": "double",
  HR: "homerun",
  K: "strikeout",
};

/** 練習の特別なできごと（大成功・ひらめき・伝授） → 再生シーケンス */
export const SFX_PRACTICE_MAP = {
  great: [{ name: "coin", delay: 0 }],
  insight: [{ name: "coin", delay: 0 }],
  teach: [{ name: "coin", delay: 0 }, { name: "coin", delay: 0.22 }],
};

/** 互換用の別名 */
export const SFX_SLOT_MAP = SFX_PRACTICE_MAP;

/** 打席結果に対応する効果音名を返す（該当なしは null） */
export function sfxForAtBat(ev) {
  return SFX_ATBAT_MAP[ev] || null;
}

/** 練習のできごとに対応する再生シーケンスを返す */
export function sfxForPracticeEvent(kind) {
  return SFX_PRACTICE_MAP[kind] || [];
}

/** 互換用の別名 */
export function sfxForSlotTier(tier) {
  return sfxForPracticeEvent(tier);
}

/** 決定ボタンのクラス名かどうか（secondary・danger・no-sfx は除外） */
export function isConfirmButtonClass(cls) {
  const tokens = String(cls || "").trim().split(/\s+/).filter(Boolean);
  return tokens.includes("btn")
    && !tokens.includes("secondary")
    && !tokens.includes("danger")
    && !tokens.includes("no-sfx");
}

/** シード付き乱数でホワイトノイズ配列（-1〜1）を作る */
export function fillNoiseSamples(length, seed = "sfx-noise") {
  const rng = Rng.fromSeed(seed);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = rng.next() * 2 - 1;
  return out;
}

function defaultAudioContextCtor() {
  if (typeof globalThis === "undefined") return null;
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

function defaultIsHidden() {
  return typeof document !== "undefined" && !!document.hidden;
}

/**
 * Web Audio API の効果音エンジンを作る（テスト時に env でモックを差し替え可能）
 */
export function createSfx(env = {}) {
  const getAudioContextCtor = env.getAudioContextCtor || defaultAudioContextCtor;
  const isHidden = env.isHidden || defaultIsHidden;
  const masterGainValue = env.masterGain ?? SFX_MASTER_GAIN;

  let enabled = env.enabled !== false;
  let hasGesture = false;
  let ctx = null;
  let master = null;
  const activeNodes = new Set();
  const noiseCache = new Map();
  let playCount = 0;
  let unbindFn = null;

  function ensureContext() {
    if (!hasGesture || !enabled || isHidden()) return null;
    if (!ctx) {
      const AC = getAudioContextCtor();
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.setValueAtTime ? master.gain.setValueAtTime(masterGainValue, ctx.currentTime || 0) : (master.gain.value = masterGainValue);
        master.connect(ctx.destination);
      } catch {
        ctx = null;
        master = null;
        return null;
      }
    }
    if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
      try { Promise.resolve(ctx.resume()).catch(() => {}); } catch { /* ignore */ }
    }
    return ctx;
  }

  function trackNode(node) {
    activeNodes.add(node);
    const prev = node.onended;
    node.onended = () => {
      activeNodes.delete(node);
      if (typeof prev === "function") prev();
    };
  }

  function getNoiseBuffer(c, dur) {
    const sampleRate = c.sampleRate || 44100;
    const len = Math.max(1, Math.floor(sampleRate * dur));
    const key = `${sampleRate}:${len}`;
    if (noiseCache.has(key)) return noiseCache.get(key);
    const buffer = c.createBuffer(1, len, sampleRate);
    const samples = fillNoiseSamples(len, `sfx-${key}`);
    if (typeof buffer.copyToChannel === "function") {
      buffer.copyToChannel(samples, 0);
    } else {
      const ch = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = samples[i];
    }
    noiseCache.set(key, buffer);
    return buffer;
  }

  function playTone(c, step, baseDelay) {
    const start = (c.currentTime || 0) + (step.delay || 0) + baseDelay;
    const dur = step.dur;
    const attack = Math.min(0.01, dur * 0.3);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = step.type || "sine";
    osc.frequency.setValueAtTime(step.freq, start);
    if (step.endFreq) osc.frequency.exponentialRampToValueAtTime(step.endFreq, start + dur);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(step.vol, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(master || c.destination);
    trackNode(osc);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function playNoise(c, step, baseDelay) {
    const start = (c.currentTime || 0) + (step.delay || 0) + baseDelay;
    const dur = step.dur;
    const src = c.createBufferSource();
    src.buffer = getNoiseBuffer(c, dur);
    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(step.filterFreq || 1200, start);
    const gain = c.createGain();
    gain.gain.setValueAtTime(step.vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master || c.destination);
    trackNode(src);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  function stopAll() {
    for (const node of Array.from(activeNodes)) {
      try { node.stop(0); } catch { /* already stopped */ }
    }
    activeNodes.clear();
    if (ctx && ctx.state === "running" && typeof ctx.suspend === "function") {
      try { Promise.resolve(ctx.suspend()).catch(() => {}); } catch { /* ignore */ }
    }
  }

  function unlock() {
    hasGesture = true;
    if (enabled && !isHidden()) ensureContext();
  }

  function setEnabled(flag) {
    enabled = !!flag;
    if (!enabled) stopAll();
  }

  function play(name, opts = {}) {
    if (!hasGesture || !enabled || isHidden()) return false;
    const spec = SFX_SPECS[name];
    if (!spec) return false;
    const c = ensureContext();
    if (!c) return false;
    const baseDelay = opts.delay || 0;
    for (const step of spec) {
      if (step.kind === "tone") playTone(c, step, baseDelay);
      else if (step.kind === "noise") playNoise(c, step, baseDelay);
    }
    playCount++;
    return true;
  }

  function playSequence(items) {
    let played = 0;
    for (const item of items || []) {
      if (play(item.name, { delay: item.delay || 0 })) played++;
    }
    return played > 0;
  }

  function playAtBat(ev) {
    const name = sfxForAtBat(ev);
    return name ? play(name) : false;
  }

  function playPractice(kind) {
    const seq = sfxForPracticeEvent(kind);
    return seq.length ? playSequence(seq) : false;
  }

  function playSlot(tier) {
    return playPractice(tier);
  }

  function bindLifecycle(win, doc) {
    if (unbindFn) return unbindFn;
    if (!win && !doc) return () => {};
    const onGesture = () => unlock();
    const onVisibility = () => {
      if (doc && doc.hidden) stopAll();
    };
    const onPageHide = () => stopAll();

    const gestureEvents = ["pointerdown", "touchend", "click", "keydown"];
    const target = doc || win;
    if (target && typeof target.addEventListener === "function") {
      for (const ev of gestureEvents) target.addEventListener(ev, onGesture, { capture: true, passive: true });
    }
    if (doc && typeof doc.addEventListener === "function") {
      doc.addEventListener("visibilitychange", onVisibility);
    }
    if (win && typeof win.addEventListener === "function") {
      win.addEventListener("pagehide", onPageHide);
    }

    unbindFn = () => {
      if (target && typeof target.removeEventListener === "function") {
        for (const ev of gestureEvents) target.removeEventListener(ev, onGesture, { capture: true });
      }
      if (doc && typeof doc.removeEventListener === "function") {
        doc.removeEventListener("visibilitychange", onVisibility);
      }
      if (win && typeof win.removeEventListener === "function") {
        win.removeEventListener("pagehide", onPageHide);
      }
      unbindFn = null;
    };
    return unbindFn;
  }

  return {
    unlock,
    setEnabled,
    isEnabled: () => enabled,
    isUnlocked: () => hasGesture,
    getPlayCount: () => playCount,
    getContext: () => ctx,
    play,
    playSequence,
    playAtBat,
    playPractice,
    playSlot,
    stopAll,
    bindLifecycle,
  };
}

export const sfx = createSfx();

export function initSfx({ enabled = true } = {}) {
  sfx.setEnabled(enabled);
  const win = typeof window !== "undefined" ? window : null;
  const doc = typeof document !== "undefined" ? document : null;
  if (win || doc) sfx.bindLifecycle(win, doc);
  return sfx;
}

export const setSfxEnabled = (v) => sfx.setEnabled(v);
export const playSfx = (name, opts) => sfx.play(name, opts);
export const playAtBatSfx = (ev) => sfx.playAtBat(ev);
export const playPracticeSfx = (kind) => sfx.playPractice(kind);
export const playSlotSfx = (tier) => sfx.playSlot(tier);
export const stopAllSfx = () => sfx.stopAll();
export const getSfxPlayCount = () => sfx.getPlayCount();
