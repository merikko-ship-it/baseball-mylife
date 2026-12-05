/**
 * personSvg.js — 野球マイライフ 人物顔アイコン SVG ジェネレーター (v3絵柄完全統合版 / viewBox: 0 0 200 200)
 *
 * export:
 * - personSvg(kind, options)           拡張仕様メイン関数
 * - renderAvatarSVG(config)            v3 完全互換関数
 * - generatePersonFromSeed(seed, opts) v3 互換決定論ジェネレーター
 * - HEROINE_PRESETS, PERSON_KINDS, PARTNER_VARIANTS, STAFF_VARIANTS, CHILD_AGE_STAGES
 *
 * personSvg(kind, options) 引数一覧:
 * @param {string} kind
 *   'player' | 'child' | 'oldMaster' | 'coach' | 'manager' | 'foreignRep' |
 *   'partner' | 'doctor' | 'president' | 'realtor' | 'tabloid' | 'reporter' |
 *   'staff' | 'shopOwner' | 'mob'
 * @param {object} [options]
 * @param {number|string}  [options.seed=1]          決定論シード値
 * @param {string}         [options.expression]      'normal'|'smile'|'blush'|'serious'|'sad'|'angry' (mood互換も可)
 * @param {string}         [options.color='#e85d22'] 球団色（または代表色・アクセント色）
 * @param {string}         [options.ink='#ffffff']   球団色上の文字・ライン色
 * @param {string}         [options.letter='P']      帽子・ユニ頭文字（英数1〜3文字）
 * @param {string}         [options.variant='']
 *   - partner:   'childhood' | 'announcer' | 'shop' | 'fan' | 'friend'
 *   - staff:     'nutritionist' | 'trainer' | 'therapist'
 *   - oldMaster: 'hanten' | 'jersey'
 *   - player:    'jersey-solid' | 'jersey-stripe' | 'jersey-raglan' | 私服ID
 *   - mob:       CASUAL_OUTFITS(8種) | JOB_OUTFITS(6種)
 * @param {number}         [options.age]             年齢（childは0-2/3-6/7-12/13-18の4段階、playerは35以上でベテラン化）
 * @param {string}         [options.gender]          'male' | 'female'
 * @param {string}         [options.skinTone]        v3キー名('pale'〜'deep') または HEX('#fad4b4')
 * @param {string}         [options.hairColor]       v3キー名('black'〜'navyBlue') または HEX('#4a3222')
 * @param {boolean|string} [options.bg=true]         true:自動丸背景 / false:透過 / '#rrggbb':指定丸背景
 * @param {boolean}        [options.wearCap]         帽子の強制ON/OFF
 * @param {object}         [options.look]            外見詳細（bodyType, hairStyle, eyes, brows, eyewear, beard, extras等）
 * @returns {string} 純SVG文字列
 */

import {
  INK, HAIR_COLORS, SKIN_TONES, CLOTHING_COLORS, OUTFIT_STYLES,
  CASUAL_OUTFITS, ALL_OUTFITS, MALE_HAIR_STYLES, FEMALE_HAIR_STYLES,
  EYE_STYLES, BROW_STYLES,
  uid, mulberry32, pick, sanitizeLetter, shadeHex, autoInk,
  normalizeLook, resolveSkin, renderHeadV3,
} from './svgCore.js';

export const PERSON_KINDS = [
  'player', 'child', 'oldMaster', 'coach', 'manager', 'foreignRep',
  'partner', 'doctor', 'president', 'realtor', 'tabloid', 'reporter',
  'staff', 'shopOwner', 'mob',
];

export const PARTNER_VARIANTS = ['childhood', 'announcer', 'shop', 'fan', 'friend'];
export const STAFF_VARIANTS = ['nutritionist', 'trainer', 'therapist'];
export const CHILD_AGE_STAGES = [
  { id: 'baby', min: 0, max: 2, sampleAge: 1 },
  { id: 'toddler', min: 3, max: 6, sampleAge: 4 },
  { id: 'elementary', min: 7, max: 12, sampleAge: 9 },
  { id: 'teen', min: 13, max: 18, sampleAge: 15 },
];

export const HEROINE_PRESETS = [
  {
    id: 'childhood',
    config: {
      gender: 'female', bodyType: 'normal', skinTone: 'light', hairColor: 'brown', hairStyle: 'twintails',
      eyes: 'bright', expression: 'normal', outfitCategory: 'casual', outfitStyle: 'hoodie', outfitColor: '#ec709b',
      wearCap: false, eyewear: 'none', extras: { hairRibbon: true }, bgColor: '#fce7f3',
    },
  },
  {
    id: 'idol',
    config: {
      gender: 'female', bodyType: 'slim', skinTone: 'pale', hairColor: 'blonde', hairStyle: 'wavy-long',
      eyes: 'bright', expression: 'smile', outfitCategory: 'work', outfitStyle: 'idol', outfitColor: '#ec709b',
      wearCap: false, eyewear: 'none', extras: { idolHeadset: true, hairRibbon: true, earrings: true }, bgColor: '#fef3c7',
    },
  },
  {
    id: 'office',
    config: {
      gender: 'female', bodyType: 'normal', skinTone: 'pale', hairColor: 'darkBrown', hairStyle: 'bun',
      eyes: 'cool', expression: 'normal', outfitCategory: 'formal', outfitStyle: 'office-blazer', outfitColor: '#1b365d',
      wearCap: false, eyewear: 'square-glasses', extras: { earrings: true }, bgColor: '#e0f2fe',
    },
  },
  {
    id: 'sporty',
    config: {
      gender: 'female', bodyType: 'normal', skinTone: 'tanned', hairColor: 'lightBrown', hairStyle: 'ponytail',
      eyes: 'bright', expression: 'smile', outfitCategory: 'casual', outfitStyle: 'polo', outfitColor: '#e0a82e',
      wearCap: true, capLetter: 'P', teamColor: '#e85d22', eyewear: 'none', extras: {}, bgColor: '#fef9c3',
    },
  },
  {
    id: 'older',
    config: {
      gender: 'female', bodyType: 'normal', skinTone: 'light', hairColor: 'wineRed', hairStyle: 'long-straight',
      eyes: 'gentle', expression: 'normal', outfitCategory: 'casual', outfitStyle: 'onepiece', outfitColor: '#9b72cf',
      wearCap: false, eyewear: 'none', extras: { earrings: true, necklace: true }, bgColor: '#f3e8ff',
    },
  },
  {
    id: 'nurse',
    config: {
      gender: 'female', bodyType: 'slim', skinTone: 'pale', hairColor: 'pink', hairStyle: 'bob',
      eyes: 'gentle', expression: 'normal', outfitCategory: 'work', outfitStyle: 'nurse', outfitColor: '#f8fafc',
      wearCap: false, eyewear: 'none', extras: {}, bgColor: '#e0f2fe',
    },
  },
  {
    id: 'reporter',
    config: {
      gender: 'female', bodyType: 'normal', skinTone: 'light', hairColor: 'darkBrown', hairStyle: 'short-bob',
      eyes: 'normal', expression: 'normal', outfitCategory: 'work', outfitStyle: 'press', outfitColor: '#2b82c9',
      wearCap: false, eyewear: 'none', extras: {}, bgColor: '#fef08a',
    },
  },
];

function getChildStage(age) {
  const a = typeof age === 'number' ? age : 5;
  if (a <= 2) return 'baby';
  if (a <= 6) return 'toddler';
  if (a <= 12) return 'elementary';
  return 'teen';
}

function defaultBgColor(kind, color, isF) {
  const map = {
    player: shadeHex(color, 0.76),
    child: '#dcfce7',
    oldMaster: '#fef3c7',
    coach: shadeHex(color, 0.8),
    manager: '#e2e8f0',
    foreignRep: shadeHex(color, 0.78),
    partner: '#fce7f3',
    doctor: '#e0f2fe',
    president: '#e2e8f0',
    realtor: '#d1fae5',
    tabloid: '#fef9c3',
    reporter: '#fef08a',
    staff: '#ccfbf1',
    shopOwner: '#ffedd5',
    mob: isF ? '#fdf2f8' : '#f1f5f9',
  };
  return map[kind] || '#f1f5f9';
}

/**
 * v3 準拠の衣装＆拡張職業・役職衣装レンダラー
 */
function renderBodyV3(kind, M, opts) {
  const {
    skin, color, ink, variant, outfitStyle, clothColor, ageStage, extras,
  } = opts;

  const SM = `stroke="${INK}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"`;
  const SS = `stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
  const shPath = `M${M.shL},204 C${M.shL + 4},${M.shY + 8} ${100 - M.neckW - 14},${M.shY} ${100 - M.neckW / 2},${M.shY - 2} L${100 + M.neckW / 2},${M.shY - 2} C${100 + M.neckW + 14},${M.shY} ${M.shR - 4},${M.shY + 8} ${M.shR},204 Z`;
  const cDark = shadeHex(color, -0.22);
  const cLight = shadeHex(color, 0.25);

  const wrap = (fill, detail = '') => {
    const neckChain = extras?.necklace
      ? `<path d="M82,${M.shY + 2} Q100,${M.shY + 22} 118,${M.shY + 2}" fill="none" stroke="#f59e0b" stroke-width="3.5" stroke-dasharray="4 2.5" stroke-linecap="round"/>
         <circle cx="100" cy="${M.shY + 13}" r="3.2" fill="#fde047" stroke="${INK}" stroke-width="1.8"/>`
      : '';
    return `<g><path d="${shPath}" fill="${fill}" ${SM}/>${detail}${neckChain}</g>`;
  };

  // 共通のv3私服・職業スタイル（明示指定またはmob/partner用）
  const renderStyledGarment = (style, mainCol) => {
    switch (style) {
      case 'hoodie':
        return wrap(mainCol, `
          <path d="M68,${M.shY + 2} Q100,${M.shY + 26} 132,${M.shY + 2}" fill="none" stroke="rgba(0,0,0,0.22)" stroke-width="8" stroke-linecap="round"/>
          <path d="M76,${M.shY} Q100,${M.shY + 18} 124,${M.shY}" fill="none" ${SS}/>
          <line x1="91" y1="${M.shY + 12}" x2="89" y2="190" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="109" y1="${M.shY + 12}" x2="111" y2="190" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>`);
      case 'tshirt':
      case 'tee':
        return wrap(mainCol, `
          <path d="M80,${M.shY - 1} Q100,${M.shY + 18} 120,${M.shY - 1}" fill="${skin.base}" ${SM}/>
          <path d="M77,${M.shY} Q100,${M.shY + 22} 123,${M.shY}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="3"/>`);
      case 'polo':
        return wrap(mainCol, `
          <path d="M78,${M.shY - 2} L92,${M.shY + 18} L100,${M.shY + 10} L108,${M.shY + 18} L122,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
          <line x1="100" y1="${M.shY + 10}" x2="100" y2="188" ${SS}/>
          <circle cx="100" cy="174" r="2" fill="${INK}"/><circle cx="100" cy="183" r="2" fill="${INK}"/>`);
      case 'knit':
        return wrap(mainCol, `
          <path d="M78,${M.shY - 2} Q100,${M.shY + 16} 122,${M.shY - 2} L124,${M.shY + 9} Q100,${M.shY + 24} 76,${M.shY + 9} Z" fill="${mainCol}" ${SS}/>
          <g stroke="rgba(255,255,255,0.28)" stroke-width="2.2" stroke-dasharray="4 4">
            <line x1="64" y1="166" x2="64" y2="202"/><line x1="82" y1="172" x2="82" y2="202"/>
            <line x1="118" y1="172" x2="118" y2="202"/><line x1="136" y1="166" x2="136" y2="202"/>
          </g>`);
      case 'jacket':
        return wrap(mainCol, `
          <path d="M84,${M.shY - 2} L116,${M.shY - 2} L112,204 L88,204 Z" fill="#ffffff" ${SS}/>
          <path d="M76,${M.shY} L88,${M.shY + 24} L84,204 M124,${M.shY} L112,${M.shY + 24} L116,204" fill="none" ${SM}/>`);
      case 'cardigan':
        return wrap(mainCol, `
          <path d="M80,${M.shY - 2} L120,${M.shY - 2} L114,204 L86,204 Z" fill="#ffffff" ${SS}/>
          <path d="M80,${M.shY - 2} Q100,${M.shY + 14} 120,${M.shY - 2}" fill="none" stroke="#e2e8f0" stroke-width="3"/>
          <path d="M80,${M.shY} L90,204 M120,${M.shY} L110,204" fill="none" ${SM}/>`);
      case 'onepiece':
        return wrap(mainCol, `
          <path d="M80,${M.shY - 2} Q100,${M.shY + 18} 120,${M.shY - 2} Z" fill="${skin.base}" ${SS}/>
          <path d="M86,${M.shY + 12} L100,${M.shY + 18} L114,${M.shY + 12} L110,${M.shY + 24} L100,${M.shY + 18} L90,${M.shY + 24} Z" fill="#ffffff" ${SS}/>
          <circle cx="100" cy="${M.shY + 18}" r="3.5" fill="#f43f5e" ${SS}/>`);
      case 'aloha':
        return wrap(mainCol, `
          <path d="M82,${M.shY - 2} L100,${M.shY + 22} L118,${M.shY - 2} Z" fill="${skin.base}" ${SS}/>
          <circle cx="68" cy="178" r="7" fill="#fef08a" opacity="0.88"/><circle cx="68" cy="178" r="2.5" fill="#f97316"/>
          <circle cx="132" cy="182" r="7" fill="#fbcfe8" opacity="0.88"/><circle cx="132" cy="182" r="2.5" fill="#ec4899"/>
          <circle cx="118" cy="196" r="6" fill="#bbf7d0" opacity="0.88"/>`);
      case 'suit':
        return wrap('#1e293b', `
          <path d="M82,${M.shY - 2} L100,${M.shY + 34} L118,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
          <path d="M96,${M.shY + 8} L104,${M.shY + 8} L106,196 L100,202 L94,196 Z" fill="${mainCol}" ${SS}/>
          <path d="M74,${M.shY} L88,${M.shY + 22} L82,${M.shY + 26} L96,202 M126,${M.shY} L112,${M.shY + 22} L118,${M.shY + 26} L104,202" fill="none" stroke="#0f172a" stroke-width="2.8"/>`);
      case 'office-blazer':
      case 'office':
        return wrap(mainCol, `
          <path d="M82,${M.shY - 2} L100,${M.shY + 32} L118,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
          <path d="M76,${M.shY} L92,${M.shY + 28} L100,204 M124,${M.shY} L108,${M.shY + 28} L100,204" fill="none" ${SM}/>`);
      case 'nurse':
        return wrap('#f8fafc', `
          <path d="M82,${M.shY - 2} L100,${M.shY + 22} L118,${M.shY - 2} Z" fill="#e0f2fe" ${SS}/>
          <path d="M126,174 L138,174 M132,168 L132,180" stroke="#ef4444" stroke-width="4" stroke-linecap="round"/>`);
      case 'shop-apron':
      case 'apron':
        return wrap('#fef3c7', `
          <path d="M72,${M.shY + 12} L128,${M.shY + 12} L134,204 L66,204 Z" fill="${mainCol}" ${SM}/>
          <line x1="78" y1="${M.shY}" x2="78" y2="${M.shY + 14}" stroke="${mainCol}" stroke-width="5"/>
          <line x1="122" y1="${M.shY}" x2="122" y2="${M.shY + 14}" stroke="${mainCol}" stroke-width="5"/>`);
      case 'press':
      case 'reporter':
        return wrap(mainCol, `
          <path d="M84,${M.shY - 2} L100,${M.shY + 30} L116,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
          <path d="M80,${M.shY} L94,182 M120,${M.shY} L106,182" stroke="#1e3a8a" stroke-width="3.5" stroke-linecap="round"/>
          <rect x="86" y="178" width="28" height="16" rx="3" fill="#ffffff" stroke="${INK}" stroke-width="2.4"/>
          <line x1="92" y1="184" x2="108" y2="184" stroke="#1e3a8a" stroke-width="2.4" stroke-linecap="round"/>
          <line x1="92" y1="189" x2="104" y2="189" stroke="#64748b" stroke-width="2" stroke-linecap="round"/>`);
      case 'idol':
        return wrap(mainCol, `
          <path d="M78,${M.shY - 2} Q100,${M.shY + 16} 122,${M.shY - 2} Z" fill="${skin.base}" ${SS}/>
          <path d="M74,${M.shY + 10} Q87,${M.shY + 22} 100,${M.shY + 14} Q113,${M.shY + 22} 126,${M.shY + 10}" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
          <polygon points="100,170 103,178 112,178 105,183 107,191 100,186 93,191 95,183 88,178 97,178" fill="#facc15" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`);
      default:
        return wrap(mainCol, '');
    }
  };

  // 明示的な私服/職業指定がある場合はそちらを優先（オフの日の選手など）
  if (outfitStyle && ALL_OUTFITS.includes(outfitStyle)) {
    return renderStyledGarment(outfitStyle, clothColor);
  }

  // 1. 選手・監督・球場ファン（野球ユニフォーム3柄対応）
  if (kind === 'player' || kind === 'manager' || (kind === 'partner' && variant === 'fan')) {
    const uStyle = outfitStyle || variant || 'jersey-solid';
    const isLight = uStyle === 'jersey-stripe' || uStyle === 'jersey-raglan';
    const baseFill = isLight ? '#ffffff' : color;
    const lineCol = isLight ? color : ink;
    let extraUni = '';
    if (uStyle === 'jersey-stripe') {
      extraUni = `<g stroke="${color}" stroke-width="2" opacity="0.8">
        <line x1="62" y1="154" x2="62" y2="204"/><line x1="75" y1="150" x2="75" y2="204"/>
        <line x1="88" y1="150" x2="88" y2="204"/><line x1="112" y1="150" x2="112" y2="204"/>
        <line x1="125" y1="150" x2="125" y2="204"/><line x1="138" y1="154" x2="138" y2="204"/>
      </g>`;
    } else if (uStyle === 'jersey-raglan') {
      extraUni = `
        <path d="M${M.shL},204 C${M.shL + 4},${M.shY + 8} 68,${M.shY} 84,${M.shY - 1} L70,204 Z" fill="${color}" ${SM}/>
        <path d="M${M.shR},204 C${M.shR - 4},${M.shY + 8} 132,${M.shY} 116,${M.shY - 1} L130,204 Z" fill="${color}" ${SM}/>`;
    }
    const fanTowel = (kind === 'partner' && variant === 'fan')
      ? `<path d="M74,${M.shY - 2} Q100,${M.shY + 14} 126,${M.shY - 2} L132,204 L116,204 L114,${M.shY + 16} Q100,${M.shY + 22} 86,${M.shY + 16} L84,204 L68,204 Z" fill="${cLight}" ${SS}/>`
      : '';
    return wrap(baseFill, `
      ${extraUni}
      <path d="M80,${M.shY - 2} Q100,${M.shY + 22} 120,${M.shY - 2} Z" fill="#1e293b" ${SM}/>
      <path d="M77,${M.shY} Q100,${M.shY + 26} 100,204 M123,${M.shY} Q100,${M.shY + 26} 100,204" fill="none" stroke="${lineCol}" stroke-width="3.6" stroke-linecap="round"/>
      <circle cx="100" cy="186" r="2.2" fill="${INK}"/>
      ${fanTowel}`);
  }

  // 2. 架空代表（foreignRep）
  if (kind === 'foreignRep') {
    return wrap(color, `
      <path d="M${M.shL + 8},${M.shY + 26} L100,${M.shY + 44} L${M.shR - 8},${M.shY + 26} L${M.shR - 4},${M.shY + 38} L100,${M.shY + 56} L${M.shL + 4},${M.shY + 38} Z" fill="${ink}" opacity="0.9"/>
      <path d="M80,${M.shY - 2} L100,${M.shY + 18} L120,${M.shY - 2}" fill="none" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
      <polygon points="100,${M.shY + 21} 102.5,${M.shY + 27} 108.5,${M.shY + 27} 103.5,${M.shY + 30.5} 105.5,${M.shY + 36.5} 100,${M.shY + 33} 94.5,${M.shY + 36.5} 96.5,${M.shY + 30.5} 91.5,${M.shY + 27} 97.5,${M.shY + 27}" fill="#facc15" stroke="${INK}" stroke-width="1.4"/>`);
  }

  // 3. コーチ（球団ジャンパー）
  if (kind === 'coach') {
    return wrap(color, `
      <path d="M${M.shL + 4},${M.shY + 22} L${M.shL + 28},${M.shY + 4} L${M.shL + 22},204 L${M.shL},204 Z" fill="${cDark}"/>
      <path d="M${M.shR - 4},${M.shY + 22} L${M.shR - 28},${M.shY + 4} L${M.shR - 22},204 L${M.shR},204 Z" fill="${cDark}"/>
      <path d="M78,${M.shY - 4} L86,${M.shY + 16} L100,${M.shY + 22} L114,${M.shY + 16} L122,${M.shY - 4}" fill="${cDark}" ${SS}/>
      <line x1="100" y1="${M.shY + 22}" x2="100" y2="204" stroke="${ink}" stroke-width="3.2"/>
      <path d="M86,${M.shY + 4} L100,${M.shY + 34} L114,${M.shY + 4}" fill="none" stroke="#94a3b8" stroke-width="2"/>
      <rect x="96" y="${M.shY + 32}" width="10" height="7" rx="3" fill="#cbd5e1" stroke="${INK}" stroke-width="2"/>`);
  }

  // 4. 山奥の元名選手（oldMaster：はんてん / 古びたジャージ）
  if (kind === 'oldMaster') {
    if (variant === 'jersey') {
      return wrap('#1e3a5f', `
        <line x1="100" y1="${M.shY + 8}" x2="100" y2="204" stroke="#f8fafc" stroke-width="3"/>
        <path d="M${M.shL + 10},${M.shY + 10} L${M.shL + 4},204 M${M.shR - 10},${M.shY + 10} L${M.shR - 4},204" stroke="#f8fafc" stroke-width="4"/>`);
    }
    return wrap('#475569', `
      <path d="M76,${M.shY - 3} L100,${M.shY + 36} L124,${M.shY - 3} L132,${M.shY + 5} L100,${M.shY + 50} L68,${M.shY + 5} Z" fill="#1e293b" ${SS}/>
      <path d="M88,${M.shY + 34} L112,${M.shY + 34}" stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round"/>`);
  }

  // 5. 医師（清潔な白衣＋聴診器）
  if (kind === 'doctor') {
    return wrap('#ffffff', `
      <path d="M84,${M.shY - 2} L100,${M.shY + 34} L116,${M.shY - 2} Z" fill="#0ea5e9" ${SS}/>
      <path d="M78,${M.shY + 2} C70,${M.shY + 28} 80,${M.shY + 42} 80,${M.shY + 48}" fill="none" stroke="#334155" stroke-width="4" stroke-linecap="round"/>
      <path d="M122,${M.shY + 2} C130,${M.shY + 28} 120,${M.shY + 42} 120,${M.shY + 48}" fill="none" stroke="#334155" stroke-width="4" stroke-linecap="round"/>
      <circle cx="120" cy="${M.shY + 48}" r="6.5" fill="#94a3b8" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="120" cy="${M.shY + 48}" r="2.5" fill="#e2e8f0"/>`);
  }

  // 6. 球団社長（スーツ＋球団色ネクタイ）
  if (kind === 'president') {
    return renderStyledGarment('suit', color);
  }

  // 7. 不動産屋（スーツ＋緑ネクタイ＋家バッジ）
  if (kind === 'realtor') {
    return wrap('#334155', `
      <path d="M82,${M.shY - 2} L100,${M.shY + 34} L118,${M.shY - 2} Z" fill="#ffffff" ${SS}/>
      <path d="M96,${M.shY + 8} L104,${M.shY + 8} L105,196 L100,202 L95,196 Z" fill="#16a34a" ${SS}/>
      <g transform="translate(122, ${M.shY + 24})">
        <polygon points="0,-7 8,0 -8,0" fill="#16a34a" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
        <rect x="-5.5" y="0" width="11" height="8" fill="#fef3c7" stroke="${INK}" stroke-width="1.8"/>
      </g>`);
  }

  // 8. 週刊誌記者（くたびれたジャケット＋メモ帳）
  if (kind === 'tabloid') {
    return wrap('#a88c68', `
      <path d="M82,${M.shY - 2} L100,${M.shY + 34} L118,${M.shY - 2} Z" fill="#f8fafc" ${SS}/>
      <path d="M97,${M.shY + 10} L103,${M.shY + 10} L106,196 L101,202 L96,196 Z" fill="#b91c1c" ${SS}/>
      <g transform="translate(124, ${M.shY + 26}) rotate(-10)">
        <rect x="-12" y="-12" width="24" height="28" rx="3" fill="#fef9c3" stroke="${INK}" stroke-width="2.4"/>
        <line x1="-8" y1="-5" x2="8" y2="-5" stroke="#64748b" stroke-width="2"/>
        <line x1="-8" y1="2" x2="8" y2="2" stroke="#64748b" stroke-width="2"/>
      </g>`);
  }

  // 9. スポーツ紙記者
  if (kind === 'reporter') {
    return renderStyledGarment('press', '#2b82c9');
  }

  // 10. 専属スタッフ3種（nutritionist / trainer / therapist）
  if (kind === 'staff') {
    if (variant === 'trainer') {
      return wrap(color, `
        <path d="M80,${M.shY - 2} L100,${M.shY + 18} L120,${M.shY - 2}" fill="none" stroke="${ink}" stroke-width="3.2"/>
        <path d="M90,${M.shY + 2} L100,${M.shY + 34} L110,${M.shY + 2}" fill="none" stroke="${INK}" stroke-width="2.4"/>
        <path d="M95,${M.shY + 32} h12 a4 4 0 0 1 0 8 h-12 z" fill="#facc15" stroke="${INK}" stroke-width="2.2"/>`);
    }
    if (variant === 'therapist') {
      return wrap('#0d9488', `
        <path d="M82,${M.shY - 2} L100,${M.shY + 18} L118,${M.shY - 2}" fill="none" stroke="${INK}" stroke-width="2.6"/>
        <rect x="114" y="${M.shY + 22}" width="16" height="16" rx="4" fill="#ffffff" stroke="${INK}" stroke-width="2"/>
        <path d="M122,${M.shY + 25} v10 M117,${M.shY + 30} h10" stroke="#0d9488" stroke-width="3" stroke-linecap="round"/>`);
    }
    return wrap('#86efac', `
      <path d="M76,${M.shY + 8} L124,${M.shY + 8} L130,204 L70,204 Z" fill="#ffffff" ${SS}/>
      <line x1="82" y1="${M.shY - 2}" x2="82" y2="${M.shY + 10}" stroke="#ffffff" stroke-width="4.5"/>
      <line x1="118" y1="${M.shY - 2}" x2="118" y2="${M.shY + 10}" stroke="#ffffff" stroke-width="4.5"/>
      <circle cx="91" cy="${M.shY + 30}" r="5.5" fill="#22c55e" stroke="${INK}" stroke-width="2"/>
      <circle cx="107" cy="${M.shY + 34}" r="5" fill="#f97316" stroke="${INK}" stroke-width="2"/>`);
  }

  // 11. 定食屋（partner:shop）または 行きつけの店主（shopOwner）
  if ((kind === 'partner' && variant === 'shop') || kind === 'shopOwner') {
    return renderStyledGarment('shop-apron', kind === 'shopOwner' ? '#1e3a5f' : '#ea580c');
  }

  // 12. 交際相手（announcer / childhood / friend）
  if (kind === 'partner') {
    if (variant === 'announcer') return renderStyledGarment('office-blazer', '#38bdf8');
    if (variant === 'childhood') return renderStyledGarment('hoodie', clothColor);
    return renderStyledGarment('cardigan', clothColor);
  }

  // 13. 子ども（4段階）
  if (kind === 'child') {
    if (ageStage === 'baby') {
      return wrap(clothColor, `
        <path d="M80,${M.shY + 2} Q100,${M.shY + 36} 120,${M.shY + 2} Q100,${M.shY + 10} 80,${M.shY + 2} Z" fill="#ffffff" ${SS}/>
        <circle cx="100" cy="${M.shY + 16}" r="4.5" fill="#fbbf24" stroke="${INK}" stroke-width="1.8"/>`);
    }
    if (ageStage === 'toddler') {
      return wrap('#fef08a', `
        <rect x="76" y="${M.shY + 18}" width="48" height="44" rx="4" fill="#3b82f6" ${SS}/>
        <line x1="84" y1="${M.shY}" x2="84" y2="${M.shY + 20}" stroke="#3b82f6" stroke-width="6"/>
        <line x1="116" y1="${M.shY}" x2="116" y2="${M.shY + 20}" stroke="#3b82f6" stroke-width="6"/>
        <circle cx="84" cy="${M.shY + 22}" r="3" fill="#facc15" stroke="${INK}" stroke-width="1.6"/>
        <circle cx="116" cy="${M.shY + 22}" r="3" fill="#facc15" stroke="${INK}" stroke-width="1.6"/>`);
    }
    if (ageStage === 'elementary') {
      return wrap('#ffffff', `
        <path d="M84,${M.shY} Q100,${M.shY + 10} 116,${M.shY}" fill="none" stroke="${INK}" stroke-width="2.6"/>
        <circle cx="100" cy="${M.shY + 26}" r="7" fill="${color}" stroke="${INK}" stroke-width="2"/>`);
    }
    return renderStyledGarment('hoodie', clothColor);
  }

  // 14. 一般モブ（私服8種＋職業衣装6種）
  return renderStyledGarment(ALL_OUTFITS.includes(variant) ? variant : 'hoodie', clothColor);
}

/**
 * 人物顔アイコン SVG を生成する
 */
export function personSvg(kind = 'player', options = {}) {
  const {
    seed = 1,
    expression: optExpr,
    mood: optMood,
    color = '#e85d22',
    ink = autoInk(color),
    letter = 'P',
    variant = '',
    outfitStyle: optOutfitStyle = '',
    outfit: optOutfit = '',
    clothColor: optClothColor,
    outfitColor: optOutfitColor,
    age,
    gender: optGender,
    skinTone: optSkinTone,
    hairColor: optHairColor,
    bg = true,
    wearCap: optWearCap,
    cap: optCap,
    look: optLook = {},
    showFx = false,
  } = options;

  const rng = mulberry32(`${kind}:${seed}:${variant}:${optOutfitStyle || optOutfit}`);
  const clipId = uid('pclip');
  const safeLetter = sanitizeLetter(letter, 3);

  const base = normalizeLook({
    ...optLook,
    gender: optGender || optLook.gender,
    skinTone: optSkinTone || optLook.skinTone,
    hairColor: optHairColor || optLook.hairColor,
    brows: options.brows || optLook.brows || optLook.browStyle,
    expression: optExpr || optLook.expression,
    mood: optMood || optLook.mood,
    outfitStyle: optOutfitStyle || optOutfit || optLook.outfitStyle || optLook.outfit,
    outfitColor: optClothColor || optOutfitColor || optLook.outfitColor || optLook.clothColor,
  }, `${kind}:${seed}`);

  let gender = base.gender;
  let bodyType = base.bodyType;
  let skin = base.skin;
  let hairStyle = base.hairStyle;
  let hairColor = base.hairColor;
  let eyes = base.eyes;
  let brows = base.brows;
  let eyewear = base.eyewear;
  let beard = base.beard;
  let expression = base.expression;
  let extras = { ...base.extras };
  let ageStage = 'adult';
  let wrinkles = false;
  let cap = null;
  let resolvedVariant = variant;
  let resolvedOutfitStyle = base.outfitStyle;
  const clothColor = optClothColor || optOutfitColor || optLook.outfitColor || optLook.clothColor || pick(rng, CLOTHING_COLORS);

  if (kind === 'player') {
    if (!resolvedOutfitStyle && ALL_OUTFITS.includes(variant)) {
      resolvedOutfitStyle = variant;
    }
    const wantCap = optWearCap !== undefined ? optWearCap : (optCap !== undefined ? optCap : !ALL_OUTFITS.includes(resolvedOutfitStyle));
    cap = wantCap ? { color, ink, letter: safeLetter, style: 'baseball' } : null;
    if (typeof age === 'number' && age >= 35) {
      wrinkles = true;
      if (gender === 'male' && beard === 'none') beard = 'stubble';
    }
  } else if (kind === 'child') {
    ageStage = getChildStage(age);
    gender = optGender || (rng() < 0.5 ? 'male' : 'female');
    skin = optSkinTone ? resolveSkin(optSkinTone) : SKIN_TONES.light;
    hairColor = optHairColor || HAIR_COLORS.brown.hex;
    bodyType = 'normal';
    beard = 'none';
    eyewear = 'none';
    extras = {};
    eyes = optLook.eyes || 'bright';
    brows = options.brows || optLook.brows || 'soft';
    hairStyle = gender === 'female' ? pick(rng, ['bob', 'twintails', 'short-bob', 'ponytail']) : pick(rng, ['short', 'mash', 'spiky']);
    if (ageStage === 'elementary' && gender === 'male' && rng() < 0.45) {
      cap = { color, ink, letter: safeLetter, style: 'baseball' };
    }
  } else if (kind === 'oldMaster') {
    gender = 'male';
    ageStage = 'elder';
    wrinkles = true;
    skin = optSkinTone ? resolveSkin(optSkinTone) : SKIN_TONES.tanned;
    hairColor = optHairColor || '#e2e8f0';
    beard = 'chin';
    eyewear = 'none'; // 博士風回避
    extras = {};
    hairStyle = 'short';
    brows = options.brows || optLook.brows || 'thick';
    cap = { color: '#f8fafc', ink: INK, letter: '', style: 'towel' };
    resolvedVariant = variant || 'hanten';
  } else if (kind === 'coach') {
    gender = optGender || 'male';
    skin = optSkinTone ? resolveSkin(optSkinTone) : pick(rng, [SKIN_TONES.warm, SKIN_TONES.tanned]);
    wrinkles = true;
    hairColor = optHairColor || pick(rng, [HAIR_COLORS.black.hex, HAIR_COLORS.darkBrown.hex, HAIR_COLORS.ashGray.hex]);
    beard = gender === 'male' && rng() < 0.35 ? 'mustache' : 'none';
    cap = { color, ink, letter: safeLetter, style: 'baseball' };
  } else if (kind === 'manager') {
    gender = optGender || 'male';
    ageStage = 'elder';
    wrinkles = true;
    hairColor = optHairColor || HAIR_COLORS.silver.hex;
    brows = options.brows || optLook.brows || 'thick';
    beard = gender === 'male' ? 'mustache' : 'none';
    cap = { color, ink, letter: safeLetter, style: 'baseball' };
  } else if (kind === 'foreignRep') {
    gender = optGender || (rng() < 0.35 ? 'female' : 'male');
    skin = optSkinTone ? resolveSkin(optSkinTone) : pick(rng, Object.values(SKIN_TONES));
    hairColor = optHairColor || pick(rng, [HAIR_COLORS.black.hex, HAIR_COLORS.brown.hex, HAIR_COLORS.blonde.hex, HAIR_COLORS.darkBrown.hex, HAIR_COLORS.wineRed.hex]);
    hairStyle = optLook.hairStyle || pick(rng, gender === 'female' ? FEMALE_HAIR_STYLES : MALE_HAIR_STYLES);
    cap = { color, ink, letter: safeLetter, style: 'national' };
  } else if (kind === 'partner') {
    gender = 'female';
    beard = 'none';
    resolvedVariant = PARTNER_VARIANTS.includes(variant) ? variant : 'childhood';
    hairStyle = optLook.hairStyle || pick(rng, FEMALE_HAIR_STYLES);
    hairColor = optHairColor || pick(rng, [HAIR_COLORS.darkBrown.hex, HAIR_COLORS.brown.hex, HAIR_COLORS.lightBrown.hex, HAIR_COLORS.black.hex, HAIR_COLORS.wineRed.hex]);
    eyes = optLook.eyes || pick(rng, ['bright', 'gentle', 'normal']);
    if (resolvedVariant === 'shop') {
      cap = { color: '#f59e0b', ink: '#ffffff', letter: '', style: 'kerchief' };
    } else if (resolvedVariant === 'fan') {
      cap = { color, ink, letter: safeLetter, style: 'baseball' };
    } else if (resolvedVariant === 'announcer') {
      hairStyle = optLook.hairStyle || pick(rng, ['bob', 'short-bob', 'long-straight']);
      eyewear = optLook.eyewear || 'none';
    }
  } else if (kind === 'doctor') {
    gender = optGender || (rng() < 0.4 ? 'female' : 'male');
    hairColor = optHairColor || pick(rng, [HAIR_COLORS.black.hex, HAIR_COLORS.darkBrown.hex, HAIR_COLORS.ashGray.hex]);
    hairStyle = optLook.hairStyle || (gender === 'female' ? 'bun' : 'center-part');
    beard = 'none';
    eyewear = optLook.eyewear || (rng() < 0.5 ? 'square-glasses' : 'none');
  } else if (kind === 'president') {
    gender = optGender || 'male';
    ageStage = 'elder';
    wrinkles = true;
    hairColor = optHairColor || HAIR_COLORS.ashGray.hex;
    hairStyle = optLook.hairStyle || 'slick-back';
    eyewear = optLook.eyewear || 'square-glasses';
    beard = 'none';
  } else if (kind === 'realtor') {
    gender = optGender || (rng() < 0.35 ? 'female' : 'male');
    hairStyle = optLook.hairStyle || (gender === 'female' ? 'bob' : 'short');
    beard = 'none';
  } else if (kind === 'tabloid') {
    gender = optGender || 'male';
    hairStyle = optLook.hairStyle || 'spiky';
    beard = gender === 'male' ? 'stubble' : 'none';
    eyes = 'cool';
  } else if (kind === 'reporter') {
    gender = optGender || (rng() < 0.65 ? 'female' : 'male');
    hairStyle = optLook.hairStyle || (gender === 'female' ? pick(rng, ['short-bob', 'bob', 'ponytail']) : 'center-part');
    beard = 'none';
  } else if (kind === 'staff') {
    resolvedVariant = STAFF_VARIANTS.includes(variant) ? variant : 'trainer';
    gender = optGender || (resolvedVariant === 'nutritionist' ? 'female' : 'male');
    hairStyle = optLook.hairStyle || (gender === 'female' ? pick(rng, ['bun', 'ponytail', 'bob']) : 'short');
    beard = 'none';
  } else if (kind === 'shopOwner') {
    gender = optGender || 'male';
    hairStyle = optLook.hairStyle || 'short';
    cap = { color: '#f8fafc', ink: INK, letter: '', style: 'towel' };
  } else if (kind === 'mob') {
    const pool = gender === 'female' ? CASUAL_OUTFITS : CASUAL_OUTFITS.filter((o) => o !== 'onepiece');
    resolvedVariant = ALL_OUTFITS.includes(variant) ? variant : (resolvedOutfitStyle || pick(rng, pool));
  }

  const headParts = renderHeadV3({
    gender, bodyType, skin, hairStyle, hairColor, eyes, brows, eyewear, beard,
    expression, ageStage, wrinkles, cap, extras, showFx,
  });

  const torso = renderBodyV3(kind, headParts.metrics, {
    skin, color, ink, variant: resolvedVariant, outfitStyle: resolvedOutfitStyle,
    clothColor, ageStage, extras,
  });

  const hasBg = bg !== false && bg !== 'transparent';
  const bgFill = (typeof bg === 'string' && bg !== 'transparent' && bg !== 'auto')
    ? bg
    : defaultBgColor(kind, color, gender === 'female');
  const bgCircle = hasBg ? `<circle cx="100" cy="100" r="96" fill="${bgFill}"/>` : '';
  const ringStroke = hasBg ? `<circle cx="100" cy="100" r="95" fill="none" stroke="${INK}" stroke-width="3" opacity="0.14"/>` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" role="img">
  <defs>
    <clipPath id="${clipId}"><circle cx="100" cy="100" r="95"/></clipPath>
    ${headParts.defs}
  </defs>
  ${bgCircle}
  <g clip-path="url(#${clipId})">
    ${headParts.backHair}
    ${torso}
    ${headParts.head}
    ${headParts.capOverlay}
    ${headParts.fxOverlay}
  </g>
  ${ringStroke}
</svg>`;
}

/**
 * v3 完全互換: シードから決定論的に人物設定オブジェクトを生成する
 */
export function generatePersonFromSeed(seed = 1, options = {}) {
  const rng = mulberry32(seed);
  const mode = options.mode || 'town'; // 'town' | 'team_off' | 'women'
  const gender = options.gender || (mode === 'women' ? 'female' : (mode === 'team_off' ? (rng() < 0.2 ? 'female' : 'male') : (rng() < 0.5 ? 'female' : 'male')));
  const bodyTypes = gender === 'female' ? ['slim', 'normal', 'normal', 'chubby'] : ['slim', 'normal', 'normal', 'muscular', 'chubby'];
  const bodyType = pick(rng, bodyTypes);
  const skinTone = rng() < 0.82 ? pick(rng, ['pale', 'light', 'warm', 'tanned']) : pick(rng, Object.keys(SKIN_TONES));
  const hairColor = rng() < 0.72 ? pick(rng, ['black', 'darkBrown', 'brown', 'lightBrown']) : pick(rng, Object.keys(HAIR_COLORS));
  const hairStyle = pick(rng, gender === 'female' ? FEMALE_HAIR_STYLES : MALE_HAIR_STYLES);
  const eyes = pick(rng, EYE_STYLES);
  const brows = pick(rng, gender === 'female' ? ['normal', 'soft', 'normal', 'fierce'] : BROW_STYLES);
  const ageGroup = mode === 'team_off' ? pick(rng, ['rookie', 'prime', 'prime', 'veteran']) : pick(rng, ['rookie', 'prime', 'veteran']);
  const expression = pick(rng, ['normal', 'normal', 'smile', 'blush']);

  const outfitPool = gender === 'female' ? CASUAL_OUTFITS : CASUAL_OUTFITS.filter((o) => o !== 'onepiece');
  const outfitStyle = pick(rng, outfitPool);
  const outfitColor = pick(rng, CLOTHING_COLORS);
  const eyewear = rng() < 0.72 ? 'none' : pick(rng, ['round-glasses', 'square-glasses', 'sunglasses']);
  const beard = (gender === 'male' && ageGroup !== 'rookie' && rng() < 0.35) ? pick(rng, ['stubble', 'mustache', 'goatee', 'mustache-goatee', 'full-beard']) : 'none';
  const extras = {
    earrings: gender === 'female' && rng() < 0.4,
    hairRibbon: gender === 'female' && rng() < 0.25,
    necklace: rng() < 0.25,
  };

  const config = {
    kind: options.kind || (mode === 'team_off' ? 'player' : 'mob'),
    seed,
    gender, bodyType, skinTone, hairColor, hairStyle, eyes, brows, expression, ageGroup,
    outfitCategory: 'casual', outfitStyle, outfitColor, wearCap: false,
    capLetter: 'P', teamColor: '#e85d22', eyewear, beard, extras, bgColor: 'auto',
    ...(options.overrides || {}),
  };
  return { seed, config, ...config };
}

/**
 * v3 完全互換: config オブジェクトから 200x200 SVG 文字列を返す
 */
export function renderAvatarSVG(cfg = {}) {
  const isUniform = cfg.outfitCategory === 'uniform' || cfg.kind === 'player';
  const kind = cfg.kind || (isUniform ? 'player' : 'mob');
  const color = cfg.color || cfg.teamColor || cfg.outfitColor || '#e85d22';
  const outfitStyle = cfg.outfitStyle || cfg.outfit || '';
  const age = cfg.age ?? (cfg.ageGroup === 'veteran' ? 36 : (cfg.ageGroup === 'rookie' ? 19 : 25));
  return personSvg(kind, {
    seed: cfg.seed ?? 1,
    expression: cfg.expression,
    mood: cfg.mood,
    color,
    ink: cfg.ink || autoInk(color),
    letter: cfg.letter || cfg.capLetter || 'P',
    variant: cfg.variant || outfitStyle,
    outfitStyle: isUniform && !ALL_OUTFITS.includes(outfitStyle) ? outfitStyle : outfitStyle,
    clothColor: cfg.outfitColor || cfg.clothColor,
    age,
    gender: cfg.gender,
    skinTone: cfg.skinTone,
    hairColor: cfg.hairColor,
    bg: cfg.bg !== undefined ? cfg.bg : (cfg.bgColor && cfg.bgColor !== 'auto' ? cfg.bgColor : true),
    wearCap: cfg.wearCap,
    showFx: cfg.mood === 'great' || cfg.mood === 'blush' || cfg.showFx,
    look: cfg.look || cfg,
  });
}
