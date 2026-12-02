// シード付き乱数。ゲーム中の乱数はすべてここを通す（Math.random は使わない）。
// 状態（4つの整数）をセーブに入れれば、読み込み直しても同じ続きになる。
// アルゴリズムは sfc32（速く、周期が長く、状態が小さい）。

// 文字列や数値のシードを、4つの32ビット整数に広げる（cyrb128）
function seedToState(seed) {
  const str = String(seed);
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export class Rng {
  /** @param {number[]} state 4つの32ビット整数 */
  constructor(state) {
    if (!Array.isArray(state) || state.length !== 4) throw new Error("Rng: 状態は4つの整数");
    [this.a, this.b, this.c, this.d] = state.map((x) => x >>> 0);
  }

  /** シードから作る。最初の数回を捨てて、似たシードでも結果が散らばるようにする */
  static fromSeed(seed) {
    const r = new Rng(seedToState(seed));
    for (let i = 0; i < 15; i++) r.next();
    return r;
  }

  /** セーブに入れる状態 */
  getState() {
    return [this.a, this.b, this.c, this.d];
  }

  /** 0以上1未満 */
  next() {
    let { a, b, c, d } = this;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    this.a = a >>> 0; this.b = b >>> 0; this.c = c >>> 0; this.d = d >>> 0;
    return (t >>> 0) / 4294967296;
  }

  /** a以上b以下の整数 */
  int(a, b) {
    return a + Math.floor(this.next() * (b - a + 1));
  }

  /** 確率 p で true */
  chance(p) {
    return this.next() < p;
  }

  /** 配列から1つ */
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** 重みに比例して添字を選ぶ（例：[20,50,28,2]） */
  weighted(weights) {
    let total = 0;
    for (const w of weights) total += w;
    let u = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      u -= weights[i];
      if (u < 0) return i;
    }
    return weights.length - 1;
  }

  /** 平均0・標準偏差1の正規乱数 */
  gauss() {
    const u = this.next() || 1e-9;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.next());
  }

  /** 配列を並べ替えた新しい配列 */
  shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}
