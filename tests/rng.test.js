import { Rng } from "../src/core/rng.js";
import { ok, equal, deepEqual } from "./assert.js";

export const tests = {
  "同じシードなら同じ乱数列": () => {
    const a = Rng.fromSeed("abc"), b = Rng.fromSeed("abc");
    for (let i = 0; i < 100; i++) equal(a.next(), b.next());
  },
  "違うシードなら違う乱数列": () => {
    const a = Rng.fromSeed(1), b = Rng.fromSeed(2);
    ok(a.next() !== b.next());
  },
  "状態を保存して戻すと同じ続きになる": () => {
    const a = Rng.fromSeed("save");
    for (let i = 0; i < 37; i++) a.next();
    const state = JSON.parse(JSON.stringify(a.getState()));
    const b = new Rng(state);
    for (let i = 0; i < 100; i++) equal(a.next(), b.next());
  },
  "next は 0以上1未満で、平均がほぼ0.5": () => {
    const r = Rng.fromSeed("mean");
    let s = 0;
    for (let i = 0; i < 100000; i++) {
      const x = r.next();
      ok(x >= 0 && x < 1, `範囲外 ${x}`);
      s += x;
    }
    ok(Math.abs(s / 100000 - 0.5) < 0.01, `平均 ${s / 100000}`);
  },
  "int は両端を含む": () => {
    const r = Rng.fromSeed("int"), seen = new Set();
    for (let i = 0; i < 1000; i++) {
      const x = r.int(3, 5);
      ok(x >= 3 && x <= 5);
      seen.add(x);
    }
    deepEqual([...seen].sort(), [3, 4, 5]);
  },
  "weighted は重みどおりの割合になる": () => {
    const r = Rng.fromSeed("w"), c = [0, 0, 0, 0], n = 100000;
    for (let i = 0; i < n; i++) c[r.weighted([20, 50, 28, 2])]++;
    [20, 50, 28, 2].forEach((w, i) => ok(Math.abs(c[i] / n * 100 - w) < 1, `添字${i}: ${c[i] / n * 100}%`));
  },
  "gauss の平均0・標準偏差1": () => {
    const r = Rng.fromSeed("g"), n = 100000;
    let s = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const x = r.gauss(); s += x; s2 += x * x; }
    const m = s / n, sd = Math.sqrt(s2 / n - m * m);
    ok(Math.abs(m) < 0.02 && Math.abs(sd - 1) < 0.02, `平均${m} 標準偏差${sd}`);
  },
};
