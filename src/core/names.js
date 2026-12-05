// 選手名（"苗字 名前" 形式）の切り出しと結合。DOM は使わない
const trimSpaces = (s) => String(s ?? "").replace(/^[\s\u3000]+|[\s\u3000]+$/g, "");

function rawName(p) {
  if (p && typeof p === "object") return p.name;
  return p;
}

/** 苗字を取り出す（全角・半角空白で区切り、空白がなければ全体を返す） */
export function familyName(p) {
  const s = trimSpaces(rawName(p));
  if (!s) return "";
  return s.split(/[\s\u3000]+/)[0];
}

/** 名前（下の名前）を取り出す（空白がなければ空文字） */
export function givenName(p) {
  const s = trimSpaces(rawName(p));
  if (!s) return "";
  const parts = s.split(/[\s\u3000]+/);
  return parts.length > 1 ? parts.slice(1).join(" ") : "";
}

/** 苗字と名前を半角スペースでつなぐ */
export function joinName(family, given) {
  const f = trimSpaces(family);
  const g = trimSpaces(given);
  if (f && g) return `${f} ${g}`;
  return f || g;
}
