// 球団社長（T-029）：球団 id から名前と顔シードを決める（セーブには保存しない・DOM 不使用）
import { CONFIG } from "../config.js";
import { Rng } from "../rng.js";
import { SURNAMES } from "../league/names.js";

const PRESIDENT_GIVEN_NAMES = [
  "誠一郎", "健太郎", "浩司", "正彦", "隆史", "康夫", "伸二", "英明",
  "直人", "克彦", "秀樹", "文雄", "忠雄", "和夫", "良一", "哲夫",
  "博之", "幸男", "裕司", "昭彦", "雅彦", "俊彦", "邦彦", "清",
];

/**
 * 球団 id から球団社長の情報（架空の人物・決定論）を返す。
 * 実在ロスター読み込み時でも架空の人物として同じ球団 id から決める。
 */
export function presidentOf(teamId, cfg = CONFIG) {
  const count = cfg?.teams?.length || 12;
  const raw = Number.isFinite(teamId) ? Math.trunc(teamId) : 0;
  const id = ((raw % count) + count) % count;
  const rng = Rng.fromSeed(`president-name-${id}`);
  const surname = rng.pick(SURNAMES);
  const given = rng.pick(PRESIDENT_GIVEN_NAMES);
  const name = `${surname} ${given}`;
  return {
    teamId: id,
    seed: `president-${id}`,
    surname,
    given,
    name,
    title: "球団社長",
    label: `${name}（球団社長）`,
    shortLabel: `${surname}社長`,
  };
}

/** 大きな契約（高額契約・超大型契約）かどうか */
export function isBigContract(contract, cfg = CONFIG) {
  const offer = Number(contract?.offer ?? contract ?? 0);
  const bigOffer = cfg?.contract?.bigOffer ?? 10000;
  const megaOffer = cfg?.contract?.megaOffer ?? 30000;
  return {
    big: offer >= bigOffer,
    mega: offer >= megaOffer,
  };
}
