// 小さな assert。Node でもブラウザでも動くように、node:assert は使わない
export function ok(v, msg = "ok ではない") {
  if (!v) throw new Error(msg);
}
export function equal(a, b, msg) {
  if (a !== b) throw new Error(msg || `${JSON.stringify(a)} !== ${JSON.stringify(b)}`);
}
export function deepEqual(a, b, msg) {
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja !== jb) throw new Error(msg || `${ja} !== ${jb}`);
}
