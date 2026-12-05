import { familyName, givenName, joinName } from "../src/core/names.js";
import { equal } from "./assert.js";

export const tests = {
  "苗字・名前の取り出し：半角・全角・複数空白・空白なし・選手オブジェクト": () => {
    equal(familyName("山田 太郎"), "山田");
    equal(givenName("山田 太郎"), "太郎");

    equal(familyName("山田　太郎"), "山田");
    equal(givenName("山田　太郎"), "太郎");

    equal(familyName("　山田　 太郎　"), "山田");
    equal(givenName("　山田　 太郎　"), "太郎");

    equal(familyName("A B C"), "A");
    equal(givenName("A B C"), "B C");

    equal(familyName("イチロー"), "イチロー");
    equal(givenName("イチロー"), "");

    equal(familyName({ name: "佐藤　翔" }), "佐藤");
    equal(givenName({ name: "佐藤　翔" }), "翔");

    equal(familyName(""), "");
    equal(givenName(""), "");
    equal(familyName(null), "");
    equal(givenName(undefined), "");

    equal(joinName("山田", "太郎"), "山田 太郎");
    equal(joinName(" 山田　", "　太郎 "), "山田 太郎");
    equal(joinName("山田", ""), "山田");
    equal(joinName("", ""), "");
  },
};
