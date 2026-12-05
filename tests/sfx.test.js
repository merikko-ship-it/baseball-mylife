import { readFileSync } from "node:fs";
import {
  SFX_MASTER_GAIN,
  SFX_NAMES,
  SFX_SPECS,
  SFX_ATBAT_MAP,
  SFX_PRACTICE_MAP,
  SFX_SLOT_MAP,
  SFX_USAGE_TABLE,
  sfxForAtBat,
  sfxForPracticeEvent,
  sfxForSlotTier,
  isConfirmButtonClass,
  fillNoiseSamples,
  createSfx,
} from "../src/ui/sfx.js";
import { loadSettings } from "../src/ui/storage.js";
import { ok, equal, deepEqual } from "./assert.js";

function makeMockAudioContextClass(records) {
  return class MockAudioContext {
    constructor() {
      records.created++;
      this.currentTime = 1.5;
      this.sampleRate = 8000;
      this.state = "running";
      this.destination = { kind: "destination" };
      this.resumed = 0;
      this.suspended = 0;
      this.oscillators = [];
      this.sources = [];
      this.gains = [];
      records.instance = this;
    }
    createGain() {
      const g = {
        gain: {
          value: 1,
          calls: [],
          setValueAtTime(v, t) { this.value = v; this.calls.push(["set", v, t]); },
          linearRampToValueAtTime(v, t) { this.calls.push(["linear", v, t]); },
          exponentialRampToValueAtTime(v, t) {
            if (v <= 0) throw new Error("exponentialRamp must be > 0");
            this.calls.push(["exp", v, t]);
          },
        },
        connect() {},
      };
      this.gains.push(g);
      return g;
    }
    createOscillator() {
      const osc = {
        type: "sine",
        started: null,
        stopped: null,
        forceStopped: false,
        onended: null,
        frequency: {
          calls: [],
          setValueAtTime(v, t) { this.calls.push(["set", v, t]); },
          exponentialRampToValueAtTime(v, t) {
            if (v <= 0) throw new Error("exponentialRamp must be > 0");
            this.calls.push(["exp", v, t]);
          },
        },
        connect() {},
        start(t) { this.started = t; },
        stop(t) {
          this.stopped = t;
          if (t === 0) this.forceStopped = true;
        },
      };
      this.oscillators.push(osc);
      return osc;
    }
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: () => data,
        copyToChannel: (src) => data.set(src),
      };
    }
    createBufferSource() {
      const src = {
        buffer: null,
        started: null,
        stopped: null,
        forceStopped: false,
        onended: null,
        connect() {},
        start(t) { this.started = t; },
        stop(t) {
          this.stopped = t;
          if (t === 0) this.forceStopped = true;
        },
      };
      this.sources.push(src);
      return src;
    }
    createBiquadFilter() {
      return {
        type: "lowpass",
        frequency: {
          calls: [],
          setValueAtTime(v, t) { this.calls.push(["set", v, t]); },
        },
        connect() {},
      };
    }
    resume() {
      this.resumed++;
      this.state = "running";
      return Promise.resolve();
    }
    suspend() {
      this.suspended++;
      this.state = "suspended";
      return Promise.resolve();
    }
  };
}

function makeEmitter() {
  const map = new Map();
  return {
    addEventListener(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const s = map.get(type);
      if (s) s.delete(fn);
    },
    emit(type) {
      for (const fn of map.get(type) || []) fn();
    },
  };
}

export const tests = {
  "7種の効果音レシピと対応表が揃い、音量は控えめに設定されている": () => {
    equal(SFX_NAMES.length, 7);
    ok(SFX_MASTER_GAIN > 0 && SFX_MASTER_GAIN < 1, "マスター音量が控えめ(0〜1未満)でない");
    const validTypes = new Set(["sine", "triangle", "sawtooth", "square"]);
    for (const name of SFX_NAMES) {
      const spec = SFX_SPECS[name];
      ok(Array.isArray(spec) && spec.length >= 1, `${name}のレシピが空`);
      ok(SFX_USAGE_TABLE[name] && SFX_USAGE_TABLE[name].where, `${name}の対応表がない`);
      for (const step of spec) {
        ok(step.dur > 0, `${name}のdurが正でない`);
        ok(step.vol > 0 && step.vol <= 0.35, `${name}のvolが範囲外`);
        ok((step.delay || 0) >= 0, `${name}のdelayが負`);
        if (step.kind === "tone") {
          ok(validTypes.has(step.type), `${name}の波形が不正: ${step.type}`);
          ok(step.freq > 0, `${name}のfreqが正でない`);
          if (step.endFreq !== null && step.endFreq !== undefined) {
            ok(step.endFreq > 0, `${name}のendFreqが正でない`);
          }
        } else if (step.kind === "noise") {
          ok(step.filterFreq > 0, `${name}のfilterFreqが正でない`);
        } else {
          throw new Error(`未知のステップ種別: ${step.kind}`);
        }
      }
    }
    ok(Object.keys(SFX_ATBAT_MAP).length >= 5);
    equal(Object.keys(SFX_PRACTICE_MAP).length, 3);
    equal(SFX_SLOT_MAP, SFX_PRACTICE_MAP);
  },

  "打席結果・練習イベント・決定ボタンの対応関数が正しく判定する": () => {
    equal(sfxForAtBat("1B"), "hit");
    equal(sfxForAtBat("BUNT_HIT"), "hit");
    equal(sfxForAtBat("2B"), "double");
    equal(sfxForAtBat("3B"), "double");
    equal(sfxForAtBat("HR"), "homerun");
    equal(sfxForAtBat("K"), "strikeout");
    for (const silent of ["BB", "OUT", "ROE", "SAC", "BUNT_FAIL", "INNING_OVER", "UNKNOWN"]) {
      equal(sfxForAtBat(silent), null);
    }

    deepEqual(sfxForPracticeEvent("great"), [{ name: "coin", delay: 0 }]);
    deepEqual(sfxForPracticeEvent("insight"), [{ name: "coin", delay: 0 }]);
    const teach = sfxForPracticeEvent("teach");
    equal(teach.length, 2);
    equal(teach[0].name, "coin");
    equal(teach[1].name, "coin");
    ok(teach[1].delay > 0, "伝授の2回目のcoinに遅延がない");
    deepEqual(sfxForPracticeEvent("normal"), []);
    deepEqual(sfxForSlotTier("teach"), teach);

    equal(isConfirmButtonClass("btn"), true);
    equal(isConfirmButtonClass("btn small"), true);
    equal(isConfirmButtonClass("btn secondary"), false);
    equal(isConfirmButtonClass("btn small secondary"), false);
    equal(isConfirmButtonClass("btn danger"), false);
    equal(isConfirmButtonClass("btn no-sfx"), false);
    equal(isConfirmButtonClass("chip-btn"), false);
    equal(isConfirmButtonClass(""), false);
  },

  "ノイズ生成がRngで決定的であり、Math.randomを使っていない": () => {
    const a = fillNoiseSamples(64, "seed-a");
    const b = fillNoiseSamples(64, "seed-a");
    const c = fillNoiseSamples(64, "seed-b");
    equal(a.length, 64);
    deepEqual([...a], [...b]);
    ok(a.some((v, i) => v !== c[i]), "異なるシードで同じノイズになった");
    for (const v of a) ok(v >= -1 && v <= 1, `ノイズ値が範囲外: ${v}`);

    const src = readFileSync(new URL("../src/ui/sfx.js", import.meta.url), "utf8");
    ok(!src.includes("Math.random"), "sfx.jsにMath.randomが含まれている");
  },

  "初回タップ前はAudioContextを作らず、タップ後に7種と虹2回再生・OFFと非表示停止が効く": () => {
    const records = { created: 0, instance: null };
    let hidden = false;
    const AC = makeMockAudioContextClass(records);
    const win = makeEmitter();
    const doc = makeEmitter();
    Object.defineProperty(doc, "hidden", { get: () => hidden });

    const engine = createSfx({
      getAudioContextCtor: () => AC,
      isHidden: () => hidden,
      enabled: true,
    });
    const unbind = engine.bindLifecycle(win, doc);

    // 初回タップ前：鳴らず AudioContext も作られない
    equal(engine.play("pop"), false);
    equal(engine.playAtBat("HR"), false);
    equal(records.created, 0);
    equal(engine.isUnlocked(), false);

    // 初回タップ（pointerdown）でアンロック＆AudioContext生成
    doc.emit("pointerdown");
    equal(engine.isUnlocked(), true);
    equal(records.created, 1);
    equal(records.instance.gains[0].gain.value, SFX_MASTER_GAIN);

    // 7種すべて再生できる
    for (const name of SFX_NAMES) {
      equal(engine.play(name), true);
    }
    equal(engine.getPlayCount(), 7);

    // 伝授は coin を2回（合計4オシレータ）スケジュール
    const oscBefore = records.instance.oscillators.length;
    equal(engine.playPractice("teach"), true);
    equal(records.instance.oscillators.length - oscBefore, 4);

    // 設定 OFF で停止＆サスペンドされ、以降の再生を抑止
    const latestOsc = records.instance.oscillators[records.instance.oscillators.length - 1];
    engine.setEnabled(false);
    equal(latestOsc.forceStopped, true);
    equal(records.instance.suspended, 1);
    equal(engine.play("hit"), false);

    // 設定 ON に戻すと再び鳴る（suspended からの resume も呼ばれる）
    engine.setEnabled(true);
    equal(engine.play("hit"), true);
    ok(records.instance.resumed >= 1);

    // タブが裏に回ると停止し、非表示中は鳴らない
    hidden = true;
    doc.emit("visibilitychange");
    equal(records.instance.suspended, 2);
    equal(engine.play("pop"), false);

    // pagehide でも停止
    hidden = false;
    equal(engine.play("pop"), true);
    win.emit("pagehide");
    equal(records.instance.suspended, 3);

    unbind();
  },

  "設定の初期値では効果音がONになっている": () => {
    const st = loadSettings();
    equal(st.sound, true);
  },
};
