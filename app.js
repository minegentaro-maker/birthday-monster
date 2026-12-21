(function(){
  "use strict";

  const $ = id => document.getElementById(id);
  // 効果音（sound.js が読み込めなければ鳴らさない）
  const sfx = name => { if (window.BMSound) BMSound.play(name); };

  /* ---------- 基礎データ ---------- */
  const INDIVIDUALITIES = [
    {name:"れんだ", desc:"こうげき時、威力60%の攻撃を2〜4回くり出す", type:"doubleHit", powerEach:0.6},
    {name:"かいしんのいちげき", desc:"こうげきが70%の確率でダメージ1.6倍になる", type:"crit", chance:0.7, mult:1.6},
    {name:"きゅうけつ", desc:"与えたダメージの25%だけ自分のHPを回復する(1回のこうげきで最大HPの8%まで)", type:"lifesteal", ratio:0.25, capRatio:0.08},
    {name:"ばくれつ", desc:"こうげき時、1/2の確率で防御を無視した追加ダメージ(相手の最大HPの10%。自分のこうげき力まで)", type:"bonusFixedDamage", chance:0.5, ratio:0.1},
    {name:"こんじょう", desc:"HPが1/3以下のとき、あたえるダメージが1.4倍になる", type:"lowHpAtkBoost", threshold:0.33, mult:1.4},
    {name:"ふくしゅうしん", desc:"HPが半分以下のとき、あたえるダメージが1.3倍になる", type:"lowHpAtkBoost", threshold:0.5, mult:1.3},
    {name:"きあい", desc:"戦闘中1回だけ、たおれるはずの一撃をHP1でたえる", type:"surviveFatal"},
    {name:"ちょうはんしゃ", desc:"通常こうげきを受けたとき、そのダメージの30%を相手にはね返す", type:"reflectDamage", ratio:0.3},
    {name:"さいせいりょく", desc:"自分のターン開始時、最大HPの6%を回復する", type:"regenOnTurn", ratio:0.06},
    {name:"どくのキバ", desc:"こうげき命中時20%の確率で相手を毒状態にする", type:"poisonOnHit", chance:0.2, ratio:0.08},
    {name:"もうどく", desc:"こうげき命中時15%の確率で相手を猛毒状態にする(毎ターン悪化)", type:"poisonOnHit", chance:0.15, ratio:0.05, growing:true},
    {name:"せんせいのめ", desc:"すばやさに関係なく必ず先に行動する", type:"alwaysFirst"},
    {name:"がんじょう", desc:"防御力(%)が+15される", type:"defBonus", flat:15},
    {name:"みきり", desc:"相手のこうげきを20%の確率で完全に回避する(ためている最中にかわせば、ためは くずれない)", type:"dodgeChance", chance:0.2},
    {name:"きあいだめ", desc:"3回に1回、渾身のこうげきで威力が2倍になる", type:"everyNthBoost", n:3, mult:2},
    {name:"じゃあく", desc:"こうげき時、相手の防御力を3わり無視して計算する", type:"ignoreDefense", ratio:0.3},
    {name:"しんぴのちから", desc:"被弾時25%の確率で、最大HPの10%を回復する", type:"healOnHitTaken", chance:0.25, ratio:0.10},
    {name:"てっぺき", desc:"相手の会心の一撃を無効化する", type:"critImmune"},
    {name:"のろいのめ", desc:"こうげき命中時、相手の次のこうげきのダメージを20%下げる", type:"debuffOnHit", ratio:0.2},
    {name:"あばれんぼう", desc:"ダメージのばらつきが大きくなる代わりに期待値が高い", type:"wildVariance", min:0.6, max:1.8},
    {name:"つみかさね", desc:"こうげきするたびに、こうげき力が10%上がる(戦闘中ずっと続く)", type:"stackingAtkBoost", ratio:0.1},
    {name:"あしどめ", desc:"こうげき命中時30%の確率で、相手のすばやさを20%下げる(戦闘中ずっと続く)", type:"spdDownOnHit", chance:0.3, ratio:0.2},
    {name:"いちげきひっさつ", desc:"こうげき時、8%の確率で相手をHPに関係なく一撃で倒す", type:"instaKill", chance:0.08}
  ];
  const BONUS_INDIVIDUALITY_LEVEL = 15;
  // 牧場に いられる 数の上限（セーブデータ1人ぶんの上限 1MB に余裕を持たせる。1匹 約1KB）
  const FARM_MAX = 100;
  const MAX_LEVEL = 50;        // ノーマルの レベル上限（Lv50 ごほうび・対人戦の Lv50 ルールの きじゅん）
  // レア度ごとの レベル上限（キラ 60・ゴールド 70）。Lv50 より上は ゆるやかに のびる
  const LEVEL_CAP = { normal: 50, kira: 60, gold: 70 };
  const ABS_MAX_LEVEL = 70;
  /* たまご: 仲間を1匹呼ぶたびに1個つかう。10分ごとに1個たまり、最大5個まで */
  const EGG_MAX = 5;
  const EGG_INTERVAL_MS = 10 * 60 * 1000;
  /* レア度: 孵化のたびに抽選（名前＋誕生日では決まらない）。HP・こうげき・すばやさに倍率がかかり、特別な能力を持つ
     キラ     … 生まれつき個性が2つ（ふつうはLv15で目覚める2つ目を最初から持つ）
     ゴールド … 生まれつき個性が2つ（倍率がキラより高い） */
  const RARITIES = {
    normal: {label:"",        mult:1.0},
    kira:   {label:"キラ",     mult:1.15, chance:0.08, perk:"生まれつき 個性が2つ ・ Lv.60 まで そだつ"},
    gold:   {label:"ゴールド", mult:1.3,  chance:0.03, perk:"生まれつき 個性が2つ ・ Lv.70 まで そだつ"}
  };
  function rollRarity(){
    const r = Math.random();
    if (r < RARITIES.gold.chance) return "gold";
    if (r < RARITIES.gold.chance + RARITIES.kira.chance) return "kira";
    return "normal";
  }
  function rarityOf(mon){ return RARITIES[mon.rarity] ? mon.rarity : "normal"; }
  function maxLevelOf(mon){ return LEVEL_CAP[rarityOf(mon)] || MAX_LEVEL; }
  // レア（キラ・ゴールド）の子に2つ目の個性を持たせる（すでに持っていれば何もしない）
  function grantRareIndividuality(mon){
    if (rarityOf(mon) === "normal" || mon.individuality2 != null) return;
    const choices = INDIVIDUALITIES.map((_,i)=>i).filter(i => i !== mon.individuality);
    mon.individuality2 = choices[Math.floor(Math.random()*choices.length)];
  }
  const VS_FLAT_LEVEL = 50;    // 仲間同士・対人戦では全員このレベルとして戦う（育成量の差をなくす）
  function findIndiv(mon, type){
    if (battle && battle.tower && battle.tower.field === "shizuka") return null; // うら塔「しずけさ」
    if (INDIVIDUALITIES[mon.individuality].type === type) return INDIVIDUALITIES[mon.individuality];
    if (mon.individuality2 != null && INDIVIDUALITIES[mon.individuality2].type === type) return INDIVIDUALITIES[mon.individuality2];
    return null;
  }
  function indivName(mon){
    const name = INDIVIDUALITIES[mon.individuality].name;
    return mon.individuality2 != null ? name + "・" + INDIVIDUALITIES[mon.individuality2].name : name;
  }
  const PREFIX = ["ピカ","モコ","ドス","キラ","ふわ","ずし","バリ","ころ","ぴょん","ごろ","しゅわ","つや","むく","とげ","ぷに"];
  const SUFFIX = ["ゴン","タン","ロン","ピー","マル","ジー","ノス","キュー","ダー","ミィ","ラ","ボン","フィ","ズ"];
  const STORAGE_KEY = "monsterFarmData_v3";
  /* コイン: バトルでもらい、衣装ガチャに使う */
  const COIN_START = 100;
  const COIN_REWARD = { wildWin: 10, wildLose: 3 }; // オンライン対戦は コインなし（2026/12/07）
  // Lv.MAX（Lv50）に なったときの ごほうび（1匹につき1回。mon.maxRewarded で記録）
  const MAX_LEVEL_REWARD = 400;
  const GACHA_DUP_REFUND = 10; // もう持っている衣装が出たときに戻るコイン

  /* ---------- 乱数（決定論的シード） ---------- */
  function xmur3(str){
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++){
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function(){
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }
  function mulberry32(seed){
    let a = seed;
    return function(){
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRng(seedStr){
    const seedFn = xmur3(seedStr);
    return mulberry32(seedFn());
  }

  /* ---------- モンスター生成 ---------- */
  function genStats(rng, hpMin, hpMax, statMin, statMax){
    return {
      hp:  Math.round(hpMin + rng()*(hpMax-hpMin)),
      atk: Math.round(statMin + rng()*(statMax-statMin)),
      spd: Math.round(statMin + rng()*(statMax-statMin)),
      defPct: Math.round(5 + rng()*40)
    };
  }

  /* ---------- 色づくり ----------
     乱数で決まった色相(0〜359)を、パステルの10系統に均等に割り当てる。
     12°ずつ30スロットに分け、スロット番号×7 mod 10 で系統を選ぶので
     どの系統も同じ確率(3スロットずつ)になり、近い色相どうしも別の系統に散らばる。
     スロット内の位置で色相を少しだけずらし、同じ系統でもまったく同じ色にはならない。
     見た目だけの変換なので、同じ名前と誕生日からは必ず同じ色になる */
  const HUE_FAMILIES = [
    {h:340, s:82, l:74}, // ピンク
    {h:8,   s:86, l:72}, // コーラル
    {h:26,  s:92, l:72}, // ピーチ
    {h:48,  s:95, l:66}, // レモン（黄色はこの1系統だけ）
    {h:152, s:58, l:64}, // ミント
    {h:178, s:60, l:60}, // ティール
    {h:202, s:82, l:70}, // スカイ
    {h:228, s:82, l:75}, // ペリウィンクル
    {h:314, s:70, l:73}, // オーキッド（緑系がミント・ティールと重なりすぎるのでリーフから変更）
    {h:286, s:66, l:70}  // グレープ
  ];
  // いろかえスプレーで選べる色（10系統＋かっこいい色2つ）
  const COLOR_CHOICES = HUE_FAMILIES.map((f, i) => Object.assign({ name: ["ピンク","コーラル","ピーチ","レモン","ミント","ティール","スカイ","ペリウィンクル","オーキッド","グレープ"][i] }, f))
    .concat([{ name: "ミッドナイト", h: 248, s: 40, l: 46 }, { name: "スノー", h: 220, s: 30, l: 90 }]);
  function familyPalette(fam){
    const h = fam.h;
    return {
      c1: `hsl(${h}, ${fam.s}%, ${fam.l}%)`,
      c2: `hsl(${(h + 16) % 360}, ${Math.min(95, fam.s + 20)}%, ${Math.min(96, fam.l + 18)}%)`,
      dark: `hsl(${(h + 350) % 360}, ${Math.min(92, fam.s + 6)}%, ${Math.max(20, fam.l - 18)}%)`
    };
  }
  function monsterPalette(rawHue){
    const raw = ((Math.round(rawHue) % 360) + 360) % 360;
    const slot = Math.floor(raw / 12);
    const fam = HUE_FAMILIES[(slot * 7) % HUE_FAMILIES.length];
    const jitter = Math.round(((raw % 12) / 11 - 0.5) * 12); // -6〜+6°
    const h = (fam.h + jitter + 360) % 360;
    return {
      c1: `hsl(${h}, ${fam.s}%, ${fam.l}%)`,
      c2: `hsl(${(h + 16) % 360}, 95%, 91%)`,
      dark: `hsl(${(h + 350) % 360}, ${Math.min(92, fam.s + 6)}%, ${fam.l - 18}%)`
    };
  }

  function generateMonster(ownerName, birthday, opts){
    opts = opts || {};
    const seedStr = (ownerName||"") + "|" + (birthday||"");
    const rng = makeRng(seedStr);

    const individualityIdx = Math.floor(rng()*INDIVIDUALITIES.length);

    const hue = Math.floor(rng()*360);
    const pal = monsterPalette(hue);
    const color1 = pal.c1;
    const color2 = pal.c2;

    const body = {
      bodyType: Math.floor(rng()*8),
      earType: Math.floor(rng()*9),
      eyeType: Math.floor(rng()*9),
      patternType: Math.floor(rng()*4),
      mouthType: Math.floor(rng()*7)
    };

    const stats = genStats(rng, opts.hpMin || 1, opts.hpMax || 1000, opts.statMin || 1, opts.statMax || 500);

    const nickname = PREFIX[Math.floor(rng()*PREFIX.length)] + SUFFIX[Math.floor(rng()*SUFFIX.length)];

    return {
      id: Date.now() + "_" + Math.floor(rng()*1e6),
      ownerName: ownerName,
      birthday: birthday,
      nickname: nickname,
      individuality: individualityIdx,
      individuality2: null,
      hue: hue,
      color1: color1,
      color2: color2,
      body: body,
      baseStats: stats,
      level: 1,
      exp: 0,
      wins: 0,
      losses: 0,
      createdAt: Date.now()
    };
  }

  /* 成長カーブ: Lv1で1倍 → Lv50で3倍。序盤はぐんぐん伸び、上限に近づくほどゆるやかになる */
  function levelMult(level){
    const lv = Math.min(level, ABS_MAX_LEVEL);
    if (lv > MAX_LEVEL) return 3 + (lv - MAX_LEVEL) * 0.03; // Lv50 より上（キラ・ゴールド）は 1レベル +0.03倍（Lv60 3.3倍・Lv70 3.6倍）
    const t = (lv - 1) / (MAX_LEVEL - 1);
    return 1 + 2 * (1 - (1 - t) * (1 - t));
  }
  /* ---------- 装備の ちから ----------
     着けている いしょうの ステータスアップを たす（hp/atk/spd は 合計 +20% まで、ぼうぎょ は +10 まで）。
     SSR の とくべつな こうかは 1つだけ（あたま→かお→ふく→せなか→てもち→あし の 順で さいしょの 1つ） */
  const OUTFIT_STAT_CAP = 0.20, OUTFIT_DEF_CAP = 10;
  const OUTFIT_SLOT_ORDER = ["head", "face", "neck", "back", "hand", "feet"];
  // きている そうびの うち、とくべつな ちからを もつ物（スロットの じゅん）
  function outfitSpecials(mon){
    const o = mon && mon.outfit;
    if (!o || !window.BMOutfits) return [];
    return OUTFIT_SLOT_ORDER.map(slot => BMOutfits.BY_ID[o[slot]]).filter(it => it && it.fx && it.fx.special && o[it.slot] === it.id);
  }
  /* とくべつな ちからは 1ぴきに 1つだけ。えらんだ そうび（mon.fxPick）が きていれば それ、なければ スロットの じゅんで さいしょ */
  function outfitBonus(mon){
    const b = { hp: 0, atk: 0, spd: 0, def: 0, special: null, specialFrom: null };
    const o = mon && mon.outfit;
    if (!o || !window.BMOutfits) return b;
    OUTFIT_SLOT_ORDER.forEach(slot => {
      const it = BMOutfits.BY_ID[o[slot]];
      if (!it || !it.fx || it.slot !== slot) return;
      Object.keys(it.fx.stat || {}).forEach(k => { b[k] += it.fx.stat[k]; });
    });
    const sp = outfitSpecials(mon);
    const pick = sp.find(it => it.id === mon.fxPick) || sp[0];
    if (pick){ b.special = pick.fx.special; b.specialFrom = pick.id; }
    ["hp", "atk", "spd"].forEach(k => { b[k] = Math.min(OUTFIT_STAT_CAP, b[k]); });
    b.def = Math.min(OUTFIT_DEF_CAP, b.def);
    return b;
  }
  function hasSpecial(ctx, type){ return !!(ctx && ctx.special && ctx.special.type === type); }
  function effectiveStats(mon, levelOverride){
    const level = Math.min(ABS_MAX_LEVEL, levelOverride || mon.level);
    const mult = levelMult(level) * RARITIES[rarityOf(mon)].mult;
    const defBonus = findIndiv(mon, "defBonus");
    let defPct = mon.baseStats.defPct + (level - 1) * 0.5;
    if (defBonus) defPct += defBonus.flat;
    const ob = outfitBonus(mon);
    return {
      hp:  Math.round(mon.baseStats.hp  * mult * (1 + ob.hp)),
      atk: Math.round(mon.baseStats.atk * mult * (1 + ob.atk)),
      spd: Math.round(mon.baseStats.spd * mult * (1 + ob.spd)),
      defPct: Math.min(75, Math.round(defPct + ob.def))
    };
  }

  /* ---------- SVG見た目生成 ---------- */
  let svgRenderSeq = 0;
  function renderMonsterSvg(mon, size){
    size = size || 120;
    // 同じ仲間が画面上の複数箇所（タイトルのヒーロー表示・牧場一覧・詳細モーダルなど）に
    // 同時に描画されてもグラデーションIDが衝突しないよう、呼び出しごとに一意なIDにする
    const gid = "g" + mon.id.replace(/[^a-zA-Z0-9]/g,"") + "_" + (svgRenderSeq++);
    const hue = mon.hue != null ? mon.hue : parseInt((mon.color1.match(/hsl\((\d+)/) || [0,0])[1], 10);
    // 保存済みの古い色ではなく、色相から毎回パステル配色を作り直す（いろかえスプレーを使った子はその色）
    const pal = COLOR_CHOICES[mon.colorOverride] ? familyPalette(COLOR_CHOICES[mon.colorOverride]) : monsterPalette(hue);
    const C1 = pal.c1, C2 = pal.c2, colorDark = pal.dark;
    const INK = "#43305e";
    // 輪郭線: 同じ形を太いインク線で下に敷き、上に塗りだけを重ねる。
    // 円を重ねた体型でも内側に線が出ず、外周だけがシールのように縁取られる
    const bodyShape = (F) => {
      switch(mon.body.bodyType){
        case 0: return `<circle cx="60" cy="70" r="38" ${F}/>`;
        case 1: return `<rect x="22" y="32" width="76" height="76" rx="28" ${F}/>`;
        case 2: return `<ellipse cx="60" cy="68" rx="32" ry="42" ${F}/>`;
        case 3: return `<path d="M60 26 L82 40 L94 66 L82 96 L60 110 L38 96 L26 66 L38 40 Z" stroke-linejoin="round" ${F}/>`;
        case 5: return `<path d="M60 26 L70 55 L102 55 L76 74 L86 106 L60 87 L34 106 L44 74 L18 55 L50 55 Z" stroke-linejoin="round" ${F}/>`;
        case 6: return `<circle cx="40" cy="58" r="18" ${F}/><circle cx="60" cy="50" r="22" ${F}/><circle cx="82" cy="58" r="18" ${F}/><circle cx="50" cy="82" r="24" ${F}/><circle cx="75" cy="82" r="22" ${F}/>`;
        case 7: return `<path d="M20 34 L100 34 L60 112 Z" stroke-linejoin="round" ${F}/>`;
        default: return `<circle cx="42" cy="74" r="28" ${F}/><circle cx="60" cy="62" r="34" ${F}/><circle cx="80" cy="76" r="26" ${F}/>`;
      }
    };
    const body = bodyShape(`fill="${INK}" stroke="${INK}" stroke-width="5"`) + bodyShape(`fill="url(#${gid})"`);
    const shadow = "";
    const gloss = `<ellipse cx="45" cy="48" rx="10" ry="14" fill="#fff" opacity="0.45" transform="rotate(-18 45 48)"/>`;
    // ほっぺ: 白を下に敷いてからピンクを重ね、黄色や緑の体でも濁らずピンクに見せる
    const blush = [36, 84].map(cx =>
      `<ellipse cx="${cx}" cy="76" rx="7.5" ry="4.5" fill="#fff" opacity="0.55"/><ellipse cx="${cx}" cy="76" rx="7" ry="4" fill="#ff5c93" opacity="0.6"/>`
    ).join("");
    let ears = "";
    const ES = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"`;
    switch(mon.body.earType){
      case 1: ears = `<circle cx="34" cy="32" r="11" fill="${C1}" ${ES}/><circle cx="86" cy="32" r="11" fill="${C1}" ${ES}/>`; break;
      case 2: ears = `<path d="M32 40 L22 12 L46 30 Z" fill="${C1}" ${ES}/><path d="M88 40 L98 12 L74 30 Z" fill="${C1}" ${ES}/>`; break;
      case 3: ears = `<line x1="60" y1="32" x2="60" y2="10" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><circle cx="60" cy="8" r="6" fill="${C2}" ${ES}/>`; break;
      case 4: ears = `<ellipse cx="26" cy="70" rx="12" ry="20" fill="${C2}" transform="rotate(-18 26 70)" ${ES}/><ellipse cx="94" cy="70" rx="12" ry="20" fill="${C2}" transform="rotate(18 94 70)" ${ES}/>`; break;
      case 5: ears = `<path d="M40 34 Q30 6 54 24 Z" fill="${C1}" ${ES}/><path d="M80 34 Q90 6 66 24 Z" fill="${C1}" ${ES}/>`; break;
      case 6: ears = `<path d="M24 58 Q12 46 26 74 Z" fill="${C1}" ${ES}/><path d="M96 58 Q108 46 94 74 Z" fill="${C1}" ${ES}/>`; break;
      case 7: ears = `<path d="M40 36 L34 10 L52 28 Z" fill="${C1}" ${ES}/><path d="M84 36 L94 8 L72 26 Z" fill="${C1}" ${ES}/>`; break;
      case 8: ears = `<path d="M60 8 L72 42 L48 42 Z" fill="${C2}" ${ES}/>`; break;
      default: ears = "";
    }
    let eyes;
    if (mon.body.eyeType === 1){
      eyes = `<path d="M40 64 Q46 58 52 64" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M68 64 Q74 58 80 64" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    } else if (mon.body.eyeType === 2){
      eyes = `<circle cx="46" cy="64" r="7" fill="#fff"/><circle cx="46" cy="64" r="3" fill="${INK}"/><circle cx="74" cy="64" r="7" fill="#fff"/><circle cx="74" cy="64" r="3" fill="${INK}"/><circle cx="43" cy="61" r="1.6" fill="#fff"/><circle cx="71" cy="61" r="1.6" fill="#fff"/>`;
    } else if (mon.body.eyeType === 3){
      eyes = `<circle cx="46" cy="64" r="6" fill="none" stroke="${INK}" stroke-width="2"/><circle cx="48" cy="62" r="2.5" fill="${INK}"/><circle cx="74" cy="64" r="6" fill="none" stroke="${INK}" stroke-width="2"/><circle cx="76" cy="62" r="2.5" fill="${INK}"/>`;
    } else if (mon.body.eyeType === 4){
      eyes = `<ellipse cx="46" cy="64" rx="6" ry="7" fill="none" stroke="${INK}" stroke-width="2"/><ellipse cx="74" cy="63" rx="5" ry="9" fill="none" stroke="${INK}" stroke-width="2" transform="rotate(15 74 63)"/>`;
    } else if (mon.body.eyeType === 5){
      eyes = `<path d="M46 58 L46 70 M40 64 L52 64 M42 60 L50 68 M50 60 L42 68" stroke="${INK}" stroke-width="2"/><path d="M74 58 L74 70 M68 64 L80 64 M70 60 L78 68 M78 60 L70 68" stroke="${INK}" stroke-width="2"/>`;
    } else if (mon.body.eyeType === 6){
      eyes = `<path d="M40 60 L52 66" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M80 60 L68 66" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    } else if (mon.body.eyeType === 7){
      eyes = `<path d="M40 58 L52 64 L40 70" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M80 58 L68 64 L80 70" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (mon.body.eyeType === 8){
      eyes = `<circle cx="46" cy="64" r="2.5" fill="${INK}"/><circle cx="74" cy="64" r="2.5" fill="${INK}"/>`;
    } else {
      eyes = `<circle cx="46" cy="64" r="6" fill="${INK}"/><circle cx="74" cy="64" r="6" fill="${INK}"/><circle cx="44" cy="62" r="1.6" fill="#fff"/><circle cx="72" cy="62" r="1.6" fill="#fff"/>`;
    }
    let mouth;
    switch(mon.body.mouthType){
      case 1: mouth = `<path d="M50 92 Q60 85 70 92" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`; break;
      case 2: mouth = `<ellipse cx="60" cy="90" rx="8" ry="6" fill="none" stroke="${INK}" stroke-width="2"/>`; break;
      case 3: mouth = `<path d="M48 90 L72 90" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`; break;
      case 4: mouth = `<path d="M50 88 L70 88 L60 100 Z" fill="${INK}"/>`; break;
      case 5: mouth = `<rect x="52" y="86" width="16" height="7" rx="2" fill="none" stroke="${INK}" stroke-width="2"/>`; break;
      case 6: mouth = `<circle cx="60" cy="90" r="2" fill="${INK}"/>`; break;
      default: mouth = `<path d="M50 88 Q60 95 70 88" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
    }
    let pattern = "";
    if (mon.body.patternType === 1){
      pattern = `<circle cx="45" cy="80" r="5" fill="${C2}" opacity="0.7"/><circle cx="75" cy="55" r="4" fill="${C2}" opacity="0.7"/><circle cx="70" cy="90" r="4" fill="${C2}" opacity="0.7"/>`;
    } else if (mon.body.patternType === 2){
      pattern = `<path d="M30 60 L45 45" stroke="${C2}" stroke-width="4" opacity="0.6"/><path d="M75 45 L90 60" stroke="${C2}" stroke-width="4" opacity="0.6"/>`;
    } else if (mon.body.patternType === 3){
      pattern = `<ellipse cx="60" cy="82" rx="16" ry="20" fill="${C2}" opacity="0.6"/>`;
    }
    const rarity = rarityOf(mon);
    // 着せている衣装（せなかは体の後ろ、それ以外は前に重ねる）
    const outfitL = window.BMOutfits ? BMOutfits.renderLayers(mon) : { back: "", front: "" };
    const star = (x, y, r, fill, delay) =>
      `<path class="twk" style="animation-delay:${delay}s" d="M${x} ${y-r} Q${x+r*0.18} ${y-r*0.18} ${x+r} ${y} Q${x+r*0.18} ${y+r*0.18} ${x} ${y+r} Q${x-r*0.18} ${y+r*0.18} ${x-r} ${y} Q${x-r*0.18} ${y-r*0.18} ${x} ${y-r} Z" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
    let rareDefs = "", rareOver = "";
    if (rarity === "kira"){
      // ホログラムシール: 体の形にそって虹色の光沢を重ね、まわりで星がまたたく
      rareDefs = `<linearGradient id="${gid}h" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff9ec4"/><stop offset="25%" stop-color="#fff2a1"/><stop offset="50%" stop-color="#a6f0d4"/><stop offset="75%" stop-color="#a9d8ff"/><stop offset="100%" stop-color="#d4c2ff"/>
      </linearGradient>`;
      rareOver = bodyShape(`fill="url(#${gid}h)" opacity="0.5" style="mix-blend-mode:overlay"`)
        + star(103, 24, 8, "#fff", 0) + star(15, 40, 6, "#fff2a1", 0.5) + star(104, 92, 5, "#fff", 1);
    } else if (rarity === "gold"){
      // ゴールドシール: 金色の光沢と王冠
      rareDefs = `<linearGradient id="${gid}h" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0%" stop-color="#fff6c2"/><stop offset="45%" stop-color="#ffd84a"/><stop offset="100%" stop-color="#e8a316"/>
      </linearGradient>`;
      rareOver = bodyShape(`fill="url(#${gid}h)" opacity="0.38" style="mix-blend-mode:overlay"`)
        + `<g transform="rotate(14 100 14)"><path d="M84 22 L86 6 L94 13 L100 3 L106 13 L114 6 L116 22 Z" fill="#ffd84a" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`
        + `<circle cx="100" cy="17" r="2.4" fill="#ff6f9f" stroke="${INK}" stroke-width="1.2"/></g>`
        + star(14, 44, 6, "#ffd84a", 0.3);
    }
    return `<svg class="mon-svg rarity-${rarity}" width="${size}" height="${size}" viewBox="0 0 120 120">
      <defs><radialGradient id="${gid}" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stop-color="${C2}"/><stop offset="55%" stop-color="${C1}"/><stop offset="100%" stop-color="${colorDark}"/>
      </radialGradient>${rareDefs}</defs>
      ${outfitL.back}${shadow}${ears}${body}${gloss}${pattern}${rareOver}${outfitL.clothes ? `<clipPath id="${gid}c">${bodyShape("")}</clipPath><g clip-path="url(#${gid}c)">${outfitL.clothes}</g>` : ""}${blush}${eyes}${mouth}${outfitL.front}
    </svg>`;
  }

  /* ---------- 永続化 ---------- */
  function freshState(){ return {monsters:[], lastVisit: Date.now(), eggs: EGG_MAX, eggAt: Date.now(), savedAt: 0, coins: COIN_START, wardrobe: {}, favoriteIds: []}; }
  // 古い形式のデータや、クラウドから読み込んだデータの足りない項目を補う
  function normalizeState(d){
    if (!d || typeof d !== "object") return freshState();
    if (!Array.isArray(d.monsters)) d.monsters = [];
    if (!d.lastVisit) d.lastVisit = Date.now();
    // たまご導入前のデータは満タンからスタート
    if (typeof d.eggs !== "number"){ d.eggs = EGG_MAX; d.eggAt = Date.now(); }
    if (typeof d.savedAt !== "number") d.savedAt = 0;
    // コインと衣装（導入記念に、はじめは100コイン）
    if (typeof d.coins !== "number") d.coins = COIN_START;
    if (!d.wardrobe || typeof d.wardrobe !== "object") d.wardrobe = {};
    // お気に入りは何匹でも（前の1匹だけの形からも引き継ぐ）
    if (!Array.isArray(d.favoriteIds)) d.favoriteIds = d.favoriteId ? [d.favoriteId] : [];
    delete d.favoriteId;
    // レベル上限導入前のデータで上限を超えている子はLv50にそろえる
    d.monsters.forEach(m => {
      if (m.level > maxLevelOf(m)){ m.level = maxLevelOf(m); m.exp = 0; }
      grantRareIndividuality(m); // レアの能力を追加する前に生まれた子にも付ける
    });
    return d;
  }
  function loadData(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeState(JSON.parse(raw)) : freshState();
    }catch(e){ return freshState(); }
  }
  let dataWiped = false; // 「データを ぜんぶ けす」の あとは もう ほぞんしない
  function saveData(){
    if (dataWiped) return;
    state.savedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    scheduleCloudSave();
  }

  /* ---------- クラウド保存（Firebase） ----------
     端末に保存したあと、少し待ってからまとめてクラウドにも送る。
     Firebase が使えない環境では何もしない（これまで通り端末だけで動く） */
  const CLOUD_SAVE_DELAY_MS = 20000; // 2026/12/09 に 3秒から のばした（Firebase の 1日の 書きこみ枠を へらす。とじる・きりかえる ときは すぐ おくる）
  let cloudTimer = null;
  let cloudReady = false; // ログイン後、クラウドとの突き合わせが終わるまでは送らない
  function scheduleCloudSave(){
    if (!window.BMNet || !cloudReady) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(flushCloudSave, CLOUD_SAVE_DELAY_MS);
  }
  function flushCloudSave(){
    clearTimeout(cloudTimer);
    if (!window.BMNet || !cloudReady || dataWiped) return;
    BMNet.saveCloud(JSON.stringify(state), state.savedAt).catch(err => console.warn("[cloud] save failed", err));
  }

  let state = loadData();
  let selectedId = state.monsters[0] ? state.monsters[0].id : null;
  let pickingOpponent = false;

  /* ---------- 放置成長ボーナス ---------- */
  const IDLE_BONUS_CAP = 50; // 放置ボーナスで1体が伸びる合計の上限
  function applyIdleGrowth(){
    const now = Date.now();
    const hours = Math.min(72, (now - state.lastVisit) / 3600000);
    const points = Math.floor(hours / 3);
    if (points > 0 && state.monsters.length > 0){
      const keys = ["hp","atk","defPct","spd"];
      let grownCount = 0;
      state.monsters.forEach(m => {
        const used = m.idleBonus || 0;
        const gain = Math.min(points, IDLE_BONUS_CAP - used);
        if (gain <= 0) return;
        for (let i=0;i<gain;i++){
          const k = keys[Math.floor(Math.random()*keys.length)];
          m.baseStats[k] += 1;
        }
        m.idleBonus = used + gain;
        grownCount++;
      });
      const h = Math.floor(hours);
      if (grownCount > 0) showToast(`${h}時間ぶり!みんな少し成長したよ (+${points})`);
    }
    state.lastVisit = now;
    saveData();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden"){
      state.lastVisit = Date.now();
      saveData();
      flushCloudSave(); // アプリを閉じる・切り替える前にすぐ送る
    } else {
      applyIdleGrowth();
    }
  });
  window.addEventListener("beforeunload", () => {
    state.lastVisit = Date.now();
    saveData();
  });

  /* ---------- たまご ---------- */
  // eggAt = 次のたまごのカウントを始めた時刻。満タンの間はカウントしない
  function refreshEggs(){
    const now = Date.now();
    if (state.eggs >= EGG_MAX){ state.eggs = EGG_MAX; state.eggAt = now; return; }
    const gained = Math.floor((now - state.eggAt) / EGG_INTERVAL_MS);
    if (gained > 0){
      state.eggs = Math.min(EGG_MAX, state.eggs + gained);
      state.eggAt = state.eggs >= EGG_MAX ? now : state.eggAt + gained * EGG_INTERVAL_MS;
      saveData();
    }
  }
  /* たまごの たま: 仲間を 手放すと もらえる（ノーマル1こ・キラ2こ・ゴールド3こ）。1こで つぎの たまごまでが 2分 ちぢむ */
  const EGG_ORB_MS = 2 * 60 * 1000;
  const EGG_ORB_BY_RARITY = { normal: 1, kira: 2, gold: 3 };
  function useEggOrb(){
    refreshEggs();
    if (!(state.eggOrbs > 0)) return;
    if (state.eggs >= EGG_MAX){ showToast("たまごは まんたんだよ。へってから つかってね"); return; }
    state.eggOrbs--;
    state.eggAt -= EGG_ORB_MS;
    refreshEggs();
    saveData();
    sfx("coin");
    showToast("たまごの じかんが 2分 ちぢんだ!");
    renderEggs();
  }
  /* コインで たまごを かう: 1こ 100コイン・1日5こまで（まんたんの ときは かえない） */
  const EGG_PRICE = 100, EGG_BUY_PER_DAY = 5;
  function todayKey(){ const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
  function eggsBoughtToday(){ return state.eggBuy && state.eggBuy.day === todayKey() ? state.eggBuy.n : 0; }
  let eggBuyArmed = 0; // 1かいめの タップで「ほんとに?」→ 3びょう いないに もう1かい で かう
  function buyEgg(){
    refreshEggs();
    const left = EGG_BUY_PER_DAY - eggsBoughtToday();
    if (state.eggs >= EGG_MAX){ showToast("たまごは まんたんだよ"); return; }
    if (left <= 0){ showToast("きょうは もう かえないよ（あした また 5こ）"); return; }
    if ((state.coins || 0) < EGG_PRICE){ sfx("error"); showToast(`コインが たりないよ（${EGG_PRICE}コイン）`); return; }
    if (Date.now() - eggBuyArmed > 3000){ eggBuyArmed = Date.now(); renderEggs(); setTimeout(renderEggs, 3100); return; }
    eggBuyArmed = 0;
    state.coins -= EGG_PRICE;
    state.eggBuy = { day: todayKey(), n: eggsBoughtToday() + 1 };
    state.eggs++;
    if (state.eggs >= EGG_MAX) state.eggAt = Date.now();
    saveData();
    sfx("coin");
    showToast("たまごを 1こ かった!");
    renderEggs();
  }
  function useEgg(){
    refreshEggs();
    if (state.eggs <= 0) return false;
    if (state.eggs >= EGG_MAX) state.eggAt = Date.now(); // 満タンから減ったらここからカウント開始
    state.eggs--;
    saveData();
    return true;
  }
  function eggIcon(filled){
    return filled
      ? `<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M12 2C6.5 2 3 11 3 18a9 9 0 0 0 18 0C21 11 17.5 2 12 2z" fill="#fff8de" stroke="#43305e" stroke-width="2.2"/><circle cx="9" cy="16" r="2" fill="#ff9ec4"/><circle cx="15.5" cy="21" r="1.6" fill="#8fe0c4"/><circle cx="14.5" cy="12" r="1.3" fill="#a9d8ff"/></svg>`
      : `<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M12 2C6.5 2 3 11 3 18a9 9 0 0 0 18 0C21 11 17.5 2 12 2z" fill="none" stroke="#b6a9cf" stroke-width="2" stroke-dasharray="3 3"/></svg>`;
  }
  function fmtRemain(ms){
    const t = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(t / 60), sec = t % 60;
    return `${m}:${String(sec).padStart(2,"0")}`;
  }
  function renderEggs(){
    refreshEggs();
    let icons = "";
    for (let i=0;i<EGG_MAX;i++) icons += eggIcon(i < state.eggs);
    $("eggRow").innerHTML = icons;
    $("eggRow").setAttribute("aria-label", `たまご ${state.eggs}こ`);
    const orbs = state.eggOrbs || 0;
    $("eggOrbs").classList.toggle("hidden", !orbs);
    $("eggOrbCount").textContent = orbs;
    $("btnUseOrb").disabled = state.eggs >= EGG_MAX;
    const left = EGG_BUY_PER_DAY - eggsBoughtToday();
    $("eggBuyInfo").innerHTML = `<b>コインで かう</b><small>1こ ${EGG_PRICE}コイン・きょう あと ${Math.max(0, left)}こ</small><small>もっている コイン ${state.coins || 0}</small>`;
    const armed = Date.now() - eggBuyArmed <= 3000;
    $("btnBuyEgg").disabled = state.eggs >= EGG_MAX || left <= 0 || (state.coins || 0) < EGG_PRICE;
    $("btnBuyEgg").textContent = armed ? "ほんとに?" : "かう";
    $("btnBuyEgg").classList.toggle("armed", armed);
    $("eggText").textContent = state.eggs >= EGG_MAX
      ? "たまご まんたん!"
      : `つぎのたまごまで ${fmtRemain(state.eggAt + EGG_INTERVAL_MS - Date.now())}`;
    const re = state.rareEggs || {};
    if (eggChoice !== "normal" && !(re[eggChoice] > 0)) eggChoice = "normal";
    $("eggPick").classList.toggle("hidden", !(re.kira > 0 || re.gold > 0));
    $("eggPickKira").textContent = re.kira || 0;
    $("eggPickGold").textContent = re.gold || 0;
    document.querySelectorAll(".egg-pick-btn").forEach(b => {
      const on = b.dataset.egg === eggChoice;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
      if (b.dataset.egg !== "normal") b.disabled = !(re[b.dataset.egg] > 0);
    });
    const btn = $("btnGenerate");
    const full = state.monsters.length >= FARM_MAX;
    const rare = eggChoice !== "normal";
    btn.classList.toggle("is-empty", (!rare && state.eggs <= 0) || full);
    btn.textContent = full ? `牧場が いっぱい（${FARM_MAX}ひき）`
      : rare ? `${RARITIES[eggChoice].label}の たまごで 生み出す`
      : (state.eggs > 0 ? "たまごを1こ使って生み出す" : "たまごが たまるまで まってね");
  }
  // キラの たまご・ゴールドの たまご（ショップで かう。生むと かならず その レア。2026/12/10）
  let eggChoice = "normal";
  $("eggPick").addEventListener("click", e => {
    const b = e.target.closest(".egg-pick-btn");
    if (!b || b.disabled) return;
    eggChoice = b.dataset.egg;
    renderEggs();
  });
  setInterval(()=>{ if ($("screen-create").classList.contains("active")) renderEggs(); }, 1000);
  $("btnUseOrb").addEventListener("click", useEggOrb);
  $("btnBuyEgg").addEventListener("click", buyEgg);

  /* ---------- トースト ---------- */
  function showToast(msg){
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    // つづけて でても つみかさならない ように、いつも さいしんの 1つだけ
    $("toastArea").querySelectorAll(".toast").forEach(t => t.remove());
    $("toastArea").appendChild(el);
    setTimeout(()=>el.remove(), 3200);
  }

  /* ---------- 画面切り替え ---------- */
  function showScreen(id){
    document.querySelectorAll(".screen").forEach(s=>s.classList.remove("active"));
    $(id).classList.add("active");
    const tabOf = {"screen-reveal":"screen-create", "screen-battlemenu":"screen-battle", "screen-tower":"screen-battle", "screen-rank":"screen-battle", "screen-raid":"screen-battle"};
    if (id === "screen-home") renderProtectNag();
    document.querySelectorAll(".tabbtn").forEach(b=>b.classList.toggle("active", b.dataset.screen===(tabOf[id] || id)));
    if (id === "screen-battlemenu") renderBattleMenu();
    if (id === "screen-friends") openFriendsScreen();
    if (id === "screen-tower") openTowerScreen();
    if (id === "screen-rank"){ renderRank(); loadGlobalRank(false, true); }
    if (id === "screen-create") renderEggs();
    if (id === "screen-gacha") renderGacha();
    $("gsMenu").classList.add("hidden");
    if (id === "screen-home"){
      renderCollection();
      updateCollectionHint();
    } else {
      pickingOpponent = false;
      bulkMode = false; bulkSel.clear();
    }
  }
  document.querySelectorAll(".tabbtn").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      // たまごを使って生まれた子は、迎えるボタンを押さずに画面を移っても牧場に入る（引き直し防止）
      if (pendingMonster) adoptPending(false);
      if (btn.dataset.screen === "screen-battle"){
        showScreen(battle && !battle.over ? "screen-battle" : "screen-battlemenu");
        return;
      }
      if (btn.dataset.screen === "screen-friends" && !state.playerName){ openNameModal(false, true); return; }
      if (btn.dataset.screen === "screen-gacha"){ $("gsMenu").classList.toggle("hidden"); return; }
      showScreen(btn.dataset.screen);
    });
  });

  /* ---------- 誕生日の入力（年・月・日を別々に選ぶ） ----------
     選んだ結果は、今までと同じ YYYY-MM-DD の形で #inputBirthday に入れる
     （同じ名前と誕生日なら同じ子が生まれるしくみは変わらない） */
  function fillSelect(sel, values, placeholder, keep){
    sel.innerHTML = `<option value="">${placeholder}</option>` + values.map(v => `<option value="${v}">${v}</option>`).join("");
    if (keep && values.includes(+keep)) sel.value = keep;
  }
  function daysIn(y, m){ return new Date(y || 2000, m, 0).getDate(); } // 年が未選択ならうるう年(2000)として29日まで出す
  function setupBirthdayPicker(){
    const thisYear = new Date().getFullYear();
    const years = []; for (let y = thisYear; y >= 1900; y--) years.push(y);
    fillSelect($("bdYear"), years, "----");
    fillSelect($("bdMonth"), Array.from({length:12}, (_, i) => i + 1), "--");
    updateBirthdayDays();
    ["bdYear","bdMonth","bdDay"].forEach(id => $(id).addEventListener("change", ()=>{
      if (id !== "bdDay") updateBirthdayDays();
      syncBirthday();
    }));
  }
  function updateBirthdayDays(){
    const y = +$("bdYear").value, m = +$("bdMonth").value;
    const n = m ? daysIn(y, m) : 31;
    fillSelect($("bdDay"), Array.from({length:n}, (_, i) => i + 1), "--", $("bdDay").value);
  }
  function syncBirthday(){
    const y = $("bdYear").value, m = $("bdMonth").value, d = $("bdDay").value;
    $("inputBirthday").value = (y && m && d) ? `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}` : "";
  }
  function resetBirthday(){
    $("bdYear").value = ""; $("bdMonth").value = ""; updateBirthdayDays(); $("bdDay").value = ""; syncBirthday();
  }
  setupBirthdayPicker();

  /* ---------- 生成フロー ---------- */
  let pendingMonster = null;

  function spawnSparkles(container){
    container.innerHTML = "";
    const n = 10;
    for (let i=0;i<n;i++){
      const s = document.createElement("span");
      s.className = "sparkle";
      s.textContent = Math.random() < 0.5 ? "✦" : "✧";
      const angle = (Math.PI*2*i/n) + (Math.random()*0.4 - 0.2);
      const dist = 42 + Math.random()*32;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 24;
      s.style.setProperty("--dx", dx.toFixed(1) + "px");
      s.style.setProperty("--dy", dy.toFixed(1) + "px");
      s.style.animationDelay = (Math.random()*0.15) + "s";
      container.appendChild(s);
    }
  }

  function playGiftReveal(rarity){
    const box = $("giftBox");
    const mon = $("revealSvg");
    const info = $("revealInfo");
    const sparkles = $("giftSparkles");
    const hint = $("revealHint");

    box.classList.remove("opened","wiggle");
    mon.classList.remove("show");
    info.classList.remove("show");
    sparkles.innerHTML = "";
    hint.textContent = "プレゼントが とどいた…!";
    hint.classList.remove("rare");
    void box.offsetWidth; // アニメーションをリスタートさせるための強制リフロー

    setTimeout(()=>{ box.classList.add("wiggle"); }, 150);
    setTimeout(()=>{
      box.classList.add("opened");
      sfx(rarity !== "normal" ? "hatchRare" : "hatch");
      mon.classList.add("show");
      spawnSparkles(sparkles);
      if (rarity !== "normal") setTimeout(()=>spawnSparkles(sparkles), 350);
      hint.textContent = rarity === "gold" ? "ゴールドの仲間が うまれた!!"
        : rarity === "kira" ? "キラキラの仲間が うまれた!" : "仲間が うまれた!";
      hint.classList.toggle("rare", rarity !== "normal");
    }, 1550);
    setTimeout(()=>{ info.classList.add("show"); }, 1950);
  }

  // 運営用
  const SPECIAL_EGGS = [
    { h: [2470312311, 1104543301], mon: {
      rarity: "gold", level: 70, exp: 0, maxRewarded: true,
      individuality: 1, individuality2: 8, hue: 47,
      body: { bodyType: 1, earType: 1, eyeType: 3, patternType: 1, mouthType: 2 },
      baseStats: { hp: 1000, atk: 500, spd: 500, defPct: 45 } } }
  ];
  function specialEgg(name, birthday){
    const f = xmur3("bm-special|" + name + "|" + birthday);
    const a = f(), b = f();
    return SPECIAL_EGGS.find(s => s.h[0] === a && s.h[1] === b) || null;
  }
  /* おなじ なまえ＋誕生日の 子は 1つの 端末で 1ぴきだけ（強い子の 量産を ふせぐ）
     いちど 生み出したら、手放しても もう 生み出せない。state.bornKeys に ハッシュだけ のこす */
  function bornKey(name, birthday){ return xmur3("born|" + name + "|" + birthday)(); }
  function alreadyBorn(name, birthday){
    const k = bornKey(name, birthday);
    return (state.bornKeys || []).includes(k) || state.monsters.some(m => m.ownerName === name && m.birthday === birthday);
  }
  $("btnGenerate").addEventListener("click", ()=>{
    const name = $("inputName").value.trim();
    const birthday = $("inputBirthday").value;
    if (!name || !birthday){
      showToast("なまえと誕生日を入力してね");
      return;
    }
    if (alreadyBorn(name, birthday)){
      sfx("error");
      showToast("この なまえと 誕生日の 仲間は もう うまれているよ（1つの 端末で 1ぴきだけ）");
      return;
    }
    if (state.monsters.length >= FARM_MAX){
      showToast(`牧場が いっぱいだよ（${FARM_MAX}ひきまで）。だれかを てばなすと むかえられるよ`);
      return;
    }
    const rareEgg = eggChoice !== "normal" && state.rareEggs && state.rareEggs[eggChoice] > 0 ? eggChoice : null;
    if (rareEgg){
      state.rareEggs[rareEgg]--;
      eggChoice = "normal";
    } else if (!useEgg()){
      renderEggs();
      showToast("たまごがないよ。たまるまで まってね");
      return;
    }
    state.bornKeys = (state.bornKeys || []).concat(bornKey(name, birthday));
    saveData();
    pendingMonster = generateMonster(name, birthday);
    pendingMonster.nickname = name;
    const special = specialEgg(name, birthday);
    if (special) Object.assign(pendingMonster, JSON.parse(JSON.stringify(special.mon)));
    else pendingMonster.rarity = rareEgg || rollRarity();
    grantRareIndividuality(pendingMonster);
    $("revealSvg").innerHTML = renderMonsterSvg(pendingMonster, 140);
    const rLabel = RARITIES[pendingMonster.rarity].label;
    $("revealIndividuality").textContent = (rLabel ? rLabel + " ・ " : "") + "個性: " + indivName(pendingMonster);
    $("revealIndividuality").className = "badge" + (rLabel ? " badge-" + pendingMonster.rarity : "");
    $("revealIndividualityDesc").textContent = INDIVIDUALITIES[pendingMonster.individuality].desc
      + (pendingMonster.individuality2 != null ? " ／ " + INDIVIDUALITIES[pendingMonster.individuality2].desc : "")
      + (rLabel ? `（${rLabel}の ちから: ${RARITIES[pendingMonster.rarity].perk}）` : "");
    $("inputNickname").value = pendingMonster.nickname;
    fillStats("r", effectiveStats(pendingMonster));
    showScreen("screen-reveal");
    playGiftReveal(pendingMonster.rarity);
  });

  function adoptPending(goHome){
    if (!pendingMonster) return;
    const nick = $("inputNickname").value.trim();
    pendingMonster.nickname = nick || pendingMonster.nickname;
    state.monsters.push(pendingMonster);
    selectedId = pendingMonster.id;
    saveData();
    showToast(`${pendingMonster.nickname} が牧場に加わった!`);
    pendingMonster = null;
    pushProfile(); // はじめての子なら、フレンドに見える姿にもなる
    $("inputName").value = "";
    resetBirthday();
    if (goHome) showScreen("screen-home");
  }
  $("btnAdopt").addEventListener("click", ()=>adoptPending(true));
  // むかえずに てばなす（2026/12/09）: 牧場に いれずに たまごの たまに する。おなじ なまえ＋誕生日は もう 生み出せない
  $("btnReleaseNow").addEventListener("click", ()=>{
    const m = pendingMonster;
    if (!m) return;
    const orbs = releaseOrbs([m]);
    const rare = rarityOf(m) !== "normal" ? `（${RARITIES[rarityOf(m)].label}の 子だよ!）` : "";
    if (!confirm(`${m.nickname} を むかえずに てばなす?${rare}\nたまごの たまを ${orbs}こ もらえるよ\n（おなじ なまえと 誕生日の 子は もう うまれないよ）`)) return;
    pendingMonster = null;
    state.eggOrbs = (state.eggOrbs || 0) + orbs;
    saveData();
    $("inputName").value = "";
    resetBirthday();
    showToast(`${m.nickname} を てばなした… たまごの たまを ${orbs}こ もらった`);
    showScreen("screen-create");
  });

  /* ---------- お気に入り（牧場で1匹だけ） ---------- */
  const HEART_SVG = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 20.5C6 16 2 12.4 2 8a5 5 0 0 1 10-1.2A5 5 0 0 1 22 8c0 4.4-4 8-10 12.5z"/></svg>';
  // お気に入りは何匹でも。favoriteIds は付けた順。代表（タイトル・ガチャの見本・フレンドに見える子）は最初に付けた子
  function isFavorite(m){ return !!m && (state.favoriteIds || []).includes(m.id); }
  function favoriteMon(){
    for (const id of state.favoriteIds || []){ const m = state.monsters.find(x => x.id === id); if (m) return m; }
    return null;
  }
  // ならべかえ（牧場・なかまえらび）。お気に入りの子は どの並びでも先頭
  const RARITY_RANK = { gold: 2, kira: 1, normal: 0 };
  const SORTERS = {
    added:  null,
    new:    (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    level:  (a, b) => (b.level - a.level) || (RARITY_RANK[rarityOf(b)] - RARITY_RANK[rarityOf(a)]),
    rarity: (a, b) => (RARITY_RANK[rarityOf(b)] - RARITY_RANK[rarityOf(a)]) || (b.level - a.level),
    name:   (a, b) => a.nickname.localeCompare(b.nickname, "ja"),
    hp:     (a, b) => effectiveStats(b).hp - effectiveStats(a).hp,       // いまの レベルでの 値が 多い じゅん
    atk:    (a, b) => effectiveStats(b).atk - effectiveStats(a).atk,
    spd:    (a, b) => effectiveStats(b).spd - effectiveStats(a).spd,
    def:    (a, b) => effectiveStats(b).defPct - effectiveStats(a).defPct
  };
  function sortedMonsters(list){
    const f = SORTERS[state.sortMode];
    if (!f) return list.slice();
    return list.map((m, i) => ({ m, i })).sort((x, y) => f(x.m, y.m) || (x.i - y.i)).map(x => x.m);
  }
  function favoritesFirst(list){
    const sorted = sortedMonsters(list);
    return [...sorted.filter(isFavorite), ...sorted.filter(m => !isFavorite(m))];
  }
  function toggleFavorite(m){
    const was = isFavorite(m);
    state.favoriteIds = was ? state.favoriteIds.filter(id => id !== m.id) : [...(state.favoriteIds || []), m.id];
    saveData();
    showToast(was ? `${m.nickname} を おきにいりから はずしたよ` : `${m.nickname} を おきにいりに したよ`);
    renderTitleHero();
    pushProfile(); // フレンドに見える姿も変える
  }

  $("sortMode").addEventListener("change", e => {
    state.sortMode = e.target.value;
    saveData();
    renderCollection();
  });

  /* ---------- コレクション表示 ---------- */
  function renderCollection(){
    const grid = $("collectionGrid");
    grid.innerHTML = "";
    $("emptyMsg").style.display = state.monsters.length ? "none" : "block";
    // 上限が近づいたら（8わり）「◯ / 100ひき」で知らせる
    $("collectionCount").textContent = state.monsters.length >= FARM_MAX * 0.8
      ? `${state.monsters.length} / ${FARM_MAX}ひき` : state.monsters.length + "ひき";
    $("sortMode").value = SORTERS.hasOwnProperty(state.sortMode) ? state.sortMode : "added";
    renderBulkBar();
    favoritesFirst(state.monsters).forEach(m=>{
      const div = document.createElement("div");
      div.className = "mon-card" + (bulkMode ? (bulkSel.has(m.id) ? " bulk-on" : "") : (m.id===selectedId ? " selected" : "")) + (isFavorite(m) ? " fav" : "");
      div.innerHTML = `
        <button class="del" data-id="${m.id}" aria-label="${escapeHtml(m.nickname)} を手放す">×</button>
        ${isFavorite(m) ? `<span class="fav-badge" title="おきにいり">${HEART_SVG}</span>` : ""}
        ${renderMonsterSvg(m, 84)}
        <div class="nm">${escapeHtml(m.nickname)}</div>
        <div class="lv"><b>Lv.${m.level}</b>${rarityOf(m) !== "normal" ? `<i class="rar rar-${rarityOf(m)}">${RARITIES[rarityOf(m)].label}</i>` : ""}<span>${indivName(m)}</span></div>
        <button class="more" type="button"><span>くわしく</span></button>
      `;
      div.querySelector(".more").addEventListener("click", (e)=>{
        e.stopPropagation();
        showMonsterDetail(m);
      });
      div.addEventListener("click", (e)=>{
        if (e.target.classList.contains("del")) return;
        if (bulkMode){ toggleBulk(m); return; }
        if (pickingOpponent){
          if (m.id === selectedId){
            showToast("ちがう仲間を選んでね");
            return;
          }
          pickingOpponent = false;
          updateCollectionHint();
          startBattle(m.id);
          showScreen("screen-battle");
          return;
        }
        selectedId = m.id;
        renderCollection();
      });
      div.addEventListener("dblclick", (e)=>{
        if (e.target.classList.contains("del")) return;
        if (bulkMode) return;
        if (pickingOpponent) return;
        showMonsterDetail(m);
      });
      div.querySelector(".del").addEventListener("click", (e)=>{
        e.stopPropagation();
        const orbs = releaseOrbs([m]);
        if (confirm(`${m.nickname} を牧場から手放す?` + (isFavorite(m) ? "（おきにいりの子です）" : "") + `
たまごの たまを ${orbs}こ もらえるよ`)){
          releaseMonsters([m]);
          showToast(`${m.nickname} を 手放した… たまごの たまを ${orbs}こ もらった`);
        }
      });
      grid.appendChild(div);
    });
  }
  /* ---------- てばなす（1ぴき・まとめて）（2026/12/09 に まとめてを ふやした） ---------- */
  function releaseOrbs(list){ return list.reduce((n, m) => n + (EGG_ORB_BY_RARITY[rarityOf(m)] || 1), 0); }
  function releaseMonsters(list){
    const ids = new Set(list.map(m => m.id));
    state.eggOrbs = (state.eggOrbs || 0) + releaseOrbs(list);
    state.favoriteIds = (state.favoriteIds || []).filter(id => !ids.has(id));
    if (ids.has(state.rankMonId)) state.rankMonId = null;
    state.monsters = state.monsters.filter(x => !ids.has(x.id));
    if (ids.has(selectedId)) selectedId = state.monsters[0] ? state.monsters[0].id : null;
    saveData();
    renderCollection();
    pushProfile();
  }
  // まとめて てばなす: えらぶ モード。おきにいりの子は えらべない（まちがい ふせぎ）
  let bulkMode = false;
  const bulkSel = new Set();
  function setBulkMode(on){
    bulkMode = on; bulkSel.clear();
    renderCollection();
  }
  function toggleBulk(m){
    if (isFavorite(m)){ showToast("おきにいりの子は えらべないよ（はずしてから えらんでね）"); return; }
    if (bulkSel.has(m.id)) bulkSel.delete(m.id); else bulkSel.add(m.id);
    renderCollection();
  }
  function renderBulkBar(){
    $("bulkBar").classList.toggle("hidden", !bulkMode);
    $("collectionGrid").classList.toggle("bulk", bulkMode);
    $("btnBulk").classList.toggle("hidden", bulkMode || !state.monsters.length);
    if (!bulkMode) return;
    const list = state.monsters.filter(m => bulkSel.has(m.id));
    $("bulkInfo").textContent = list.length ? `${list.length}ひき えらんだ（たま ${releaseOrbs(list)}こ）` : "てばなす 子を タップして えらんでね";
    $("btnBulkGo").disabled = !list.length;
  }
  $("btnBulk").addEventListener("click", () => setBulkMode(true));
  $("btnBulkCancel").addEventListener("click", () => setBulkMode(false));
  $("btnBulkGo").addEventListener("click", () => {
    const list = state.monsters.filter(m => bulkSel.has(m.id));
    if (!list.length) return;
    const orbs = releaseOrbs(list);
    const rare = list.filter(m => rarityOf(m) !== "normal").length;
    const names = list.slice(0, 5).map(m => m.nickname).join("・") + (list.length > 5 ? ` ほか${list.length - 5}ひき` : "");
    if (!confirm(`${list.length}ひきを 牧場から てばなす?\n${names}` + (rare ? `\n（キラキラ・ゴールドが ${rare}ひき はいっているよ）` : "") + `\nたまごの たまを ${orbs}こ もらえるよ`)) return;
    bulkMode = false; bulkSel.clear();
    releaseMonsters(list);
    showToast(`${list.length}ひきを てばなした… たまごの たまを ${orbs}こ もらった`);
  });

  function escapeHtml(s){
    return s.replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  // バーの長さはLv1時点のおおよその上限(HP1000/こうげき・すばやさ500/ぼうぎょ75%)を満タンとする
  const STAT_BAR_MAX = {Hp:1000, Atk:500, Def:75, Spd:500};
  function fillStats(prefix, stats){
    const vals = {Hp:stats.hp, Atk:stats.atk, Def:stats.defPct, Spd:stats.spd};
    Object.keys(vals).forEach(k=>{
      $(prefix+k).textContent = k === "Def" ? vals[k] + "%" : vals[k];
      const bar = $(prefix+k+"Bar");
      if (!bar) return;
      bar.style.width = "0%";
      const pct = Math.max(4, Math.min(100, vals[k] / STAT_BAR_MAX[k] * 100));
      requestAnimationFrame(()=>requestAnimationFrame(()=>{ bar.style.width = pct + "%"; }));
    });
  }
  function showMonsterDetail(m){
    const stats = effectiveStats(m);
    const indiv = INDIVIDUALITIES[m.individuality];
    const indiv2 = m.individuality2 != null ? INDIVIDUALITIES[m.individuality2] : null;
    $("detailSvg").innerHTML = renderMonsterSvg(m, 100);
    $("detailName").textContent = m.nickname;
    $("detailLv").textContent = `Lv.${m.level}`;
    const rar = rarityOf(m);
    $("detailRarity").className = rar === "normal" ? "hidden" : "rar rar-" + rar;
    $("detailRarity").textContent = RARITIES[rar].label;
    $("detailRarityPerk").textContent = rar === "normal" ? "" : `${RARITIES[rar].label}の ちから: ${RARITIES[rar].perk}`;
    const ob = outfitBonus(m);
    const obParts = [["hp", "HP"], ["atk", "こうげき"], ["spd", "すばやさ"]].filter(([k]) => ob[k] > 0).map(([k, l]) => `${l} +${Math.round(ob[k] * 100)}%`)
      .concat(ob.def > 0 ? [`ぼうぎょ +${ob.def}`] : []);
    $("dOutfitFx").classList.toggle("hidden", !obParts.length && !ob.special);
    const sps = outfitSpecials(m);
    $("dOutfitFx").innerHTML = `<b>そうびの ちから</b> ${obParts.join(" ・ ")}`
      + (sps.length > 1
        ? `<br><i>とくべつ（1つだけ えらべる）:</i><span class="fx-picks">${sps.map(it => `<button type="button" class="fx-pick${it.id === ob.specialFrom ? " on" : ""}" data-fx="${it.id}"><b>${escapeHtml(it.name)}</b>${escapeHtml(it.fx.special.text)}</button>`).join("")}</span>`
        : ob.special ? `<br><i>とくべつ:</i> ${escapeHtml(ob.special.text)}` : "");
    $("detailIndiv").textContent = "個性: " + indiv.name + (indiv2 ? " / " + indiv2.name : "");
    $("detailIndivDesc").textContent = indiv.desc + (indiv2 ? " ／ " + indiv2.desc : "");
    fillStats("d", stats);
    $("dBirthday").innerHTML = birthdayText(m.birthday);
    $("dExp").textContent = m.level >= maxLevelOf(m) ? "MAX" : `${m.exp} / ${m.level*30}`;
    $("dRecord").textContent = `${m.wins}勝 ${m.losses}敗`;
    detailMon = m;
    renderFavButton();
    $("monsterDetailModal").classList.remove("hidden");
  }
  let detailMon = null;
  $("dOutfitFx").addEventListener("click", e => {
    const b = e.target.closest(".fx-pick");
    if (!b || !detailMon) return;
    detailMon.fxPick = b.dataset.fx;
    saveData();
    pushProfile();
    showMonsterDetail(detailMon);
  });
  // 誕生日の表示: 「1998年3月30日（あと118日）」。当日は「きょうが たんじょうび!」
  function birthdayText(bd){
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bd || "");
    if (!m) return "ーー";
    const y = +m[1], mo = +m[2], d = +m[3];
    const label = `${y}年${mo}月${d}日`;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let next = new Date(today.getFullYear(), mo - 1, d);
    // 2月29日生まれは、うるう年でない年は2月28日にお祝いする
    if (mo === 2 && d === 29 && next.getMonth() !== 1) next = new Date(today.getFullYear(), 1, 28);
    if (next < today){
      next = new Date(today.getFullYear() + 1, mo - 1, d);
      if (mo === 2 && d === 29 && next.getMonth() !== 1) next = new Date(today.getFullYear() + 1, 1, 28);
    }
    const days = Math.round((next - today) / 86400000);
    return days === 0 ? `${label}<b class="bday-today">きょうが たんじょうび!</b>` : `${label}<small>（あと ${days}日）</small>`;
  }
  function renderFavButton(){
    const on = isFavorite(detailMon);
    const b = $("btnFavorite");
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.innerHTML = HEART_SVG + (on ? "<span>おきにいり</span>" : "<span>おきにいりに する</span>");
  }
  $("btnFavorite").addEventListener("click", ()=>{
    if (!detailMon) return;
    toggleFavorite(detailMon);
    renderFavButton();
    if ($("screen-home").classList.contains("active")) renderCollection();
  });
  $("closeMonsterDetail").addEventListener("click", ()=>{
    $("monsterDetailModal").classList.add("hidden");
  });
  $("monsterDetailModal").addEventListener("click", (e)=>{
    if (e.target.id === "monsterDetailModal") e.currentTarget.classList.add("hidden");
  });
  $("btnGoBattle").addEventListener("click", ()=>{
    if (!selectedId){ showToast("仲間を選んでね"); return; }
    showScreen(battle && !battle.over ? "screen-battle" : "screen-battlemenu");
  });
  function updateCollectionHint(){
    $("collectionHint").textContent = pickingOpponent
      ? "対戦相手にする仲間をタップしてね"
      : "タップでえらぶ・「くわしく」でステータスを見る";
    $("btnCancelPickOpponent").classList.toggle("hidden", !pickingOpponent);
    $("collectionGrid").classList.toggle("picking", pickingOpponent);
    $("collectionHint").classList.toggle("picking", pickingOpponent);
  }
  $("btnBattleVsOwn").addEventListener("click", ()=>{
    if (!selectedId){ showToast("まず たたかう仲間を えらんでね"); return; }
    if (state.monsters.length < 2){ showToast("仲間が2匹以上いないと対戦できないよ"); return; }
    pickingOpponent = true;
    showScreen("screen-home");
    showToast("牧場で 対戦相手を タップしてね");
  });
  $("btnCancelPickOpponent").addEventListener("click", ()=>{
    pickingOpponent = false;
    updateCollectionHint();
  });

  /* ---------- バトルロジック ---------- */
  let battle = null;
  function makeCtx(mon, stats){
    return {
      mon: mon, stats: stats, hp: stats.hp, maxHp: stats.hp,
      poison: null, nextAtkDebuff: 0, usedKiai: false,
      special: outfitBonus(mon).special, burn: 0, usedRevive: false,
      // ためる成功で2(相手がまもるなら3)。次のこうげきの倍率になり、使うと0に戻る
      charge: 0
    };
  }
  function startBattle(opponentId, towerFloorNo, teamIds){
    const player = state.monsters.find(m=>m.id===(teamIds ? teamIds[0] : selectedId));
    if (!player) return;
    // 仲間同士・対人戦はレベル差が出ないよう、両者ともLv50として計算する
    // 仲間同士・対人戦は Lv50、塔の レベル上限の階は 上限まで
    const pLevel = opponentId ? VS_FLAT_LEVEL : (towerFloorNo ? towerPlayerLevel(player, towerFloorNo) : player.level);
    const pStats = effectiveStats(player, pLevel);
    let enemyMon, eStats, arriveMsg;
    if (opponentId){
      enemyMon = state.monsters.find(m=>m.id===opponentId);
      if (!enemyMon) return;
      eStats = effectiveStats(enemyMon, VS_FLAT_LEVEL);
      arriveMsg = `${enemyMon.nickname} が しょうぶを うけた! (Lv.${VS_FLAT_LEVEL}ルール: みんな同じレベルで戦うよ)`;
    } else if (towerFloorNo){
      enemyMon = towerEnemy(towerFloorNo);
      eStats = towerEnemyStats(enemyMon, towerFloorNo);
      // チームで ちょうせんする ボスは、人数に あわせて HP が ふえる（2ひき ×1.8、3びき ×2.6）
      if (towerFloorType(towerFloorNo) === "boss" && teamIds && teamIds.length > 1) eStats.hp = Math.round(eStats.hp * (1 + 0.8 * (teamIds.length - 1)));
      const towerName = isUraFloor(towerFloorNo) ? "うら塔" : "ぼうけんの塔";
      arriveMsg = `${towerName} ${towerFloorNo}かい! ${enemyMon.nickname} (Lv.${enemyMon.level}) が あらわれた!`;
      if (towerFloorType(towerFloorNo) === "team3") arriveMsg = `${towerName} ${towerFloorNo}かい 3たいせん! 1せんめ: ${enemyMon.nickname} (Lv.${enemyMon.level})`;
      if (towerLevelCap(towerFloorNo) && player.level > pLevel) arriveMsg += ` （Lv.${pLevel} に そろえて たたかう）`;
      const uf = uraField(towerFloorNo);
      if (uf) arriveMsg += ` ／ ふしぎな ちから「${uf.name}」: ${uf.text}`;
    } else {
      enemyMon = makeWildMonster(player);
      eStats = effectiveStats(enemyMon);
      arriveMsg = `${enemyMon.nickname} (Lv.${enemyMon.level}) が あらわれた!`;
    }

    leaveOnlineBattle();
    battle = { player: makeCtx(player, pStats), enemy: makeCtx(enemyMon, eStats), over: false, vsOwn: !!opponentId,
      tower: towerFloorNo ? { floor: towerFloorNo, mode: towerFloorType(towerFloorNo), team: teamIds || [player.id], idx: 0, entered: [player],
        enemies: towerFloorType(towerFloorNo) === "team3" ? [0, 1, 2].map(k => k ? towerEnemy(towerFloorNo, k) : enemyMon) : null, eIdx: 0,
        field: uraField(towerFloorNo) ? uraField(towerFloorNo).id : null } : null, pHist: [] };
    $("battleUra").classList.toggle("hidden", !(battle.tower && battle.tower.field));
    if (battle.tower && battle.tower.field){ const uf = uraField(towerFloorNo); $("battleUra").innerHTML = `<b>${uf.name}</b>${uf.text}` + (towerFloorNo > URA_MID ? `<br><b>151かい〜</b>${STATUS_CURE_TEXT}` : ""); }
    $("btnBattleResult").textContent = towerFloorNo ? "塔に もどる" : "つぎの バトルへ";
    setBattleLayout(false, null);
    $("battleUra").classList.toggle("hidden", !(battle.tower && battle.tower.field));
    $("playerSvg").innerHTML = renderMonsterSvg(player, 112);
    $("enemySvg").innerHTML = renderMonsterSvg(enemyMon, 112);
    $("playerSvg").classList.remove("fainted","attack-left","attack-right","hit-shake","level-up");
    closeLevelUp();
    $("enemySvg").classList.remove("fainted","attack-left","attack-right","hit-shake");
    $("playerName").textContent = `${player.nickname} Lv.${pLevel}` + (teamIds && teamIds.length > 1 ? ` (1/${teamIds.length})` : "");
    $("enemyName").textContent = `${enemyMon.nickname} Lv.${opponentId ? VS_FLAT_LEVEL : enemyMon.level}`;
    $("playerIndiv").textContent = "個性: " + indivName(player);
    $("enemyIndiv").textContent = "個性: " + indivName(enemyMon);
    $("battleLog").innerHTML = "";
    $("btnBattleResult").classList.add("hidden");
    setStamp(null);
    $("battleActions").style.display = "grid";
    $("rpsHint").classList.remove("hidden");
    setActionsEnabled(true);
    logMsg(arriveMsg);
    updateBars();
  }
  /* やせいの モンスター: 戦う子の レベル感に あわせる
     ・レベルは 戦う子の −2〜+1（1〜50）。レベルによる伸びは 仲間と同じ計算
     ・HP・こうげき・すばやさは 戦う子の素のステータスの 85%〜110%、ぼうぎょは ±5%
       （レアの倍率は敵につかないので、キラ・ゴールドの子は すこし有利なまま）
     ・Lv15以上なら 仲間と同じく 個性が2つ */
  const WILD_LEVEL_OFFSET = { min: -2, max: 1 };
  const WILD_STAT_RANGE = { min: 0.85, max: 1.10 };
  function makeWildMonster(player){
    const seed = "wild_" + Date.now() + "_" + Math.floor(Math.random()*1e6);
    const mon = generateMonster(seed, randomBirthday());
    mon.nickname = "やせいの" + mon.nickname;
    const off = WILD_LEVEL_OFFSET.min + Math.floor(Math.random() * (WILD_LEVEL_OFFSET.max - WILD_LEVEL_OFFSET.min + 1));
    mon.level = Math.max(1, Math.min(ABS_MAX_LEVEL, player.level + off));
    const pb = player.baseStats;
    const r = () => WILD_STAT_RANGE.min + Math.random() * (WILD_STAT_RANGE.max - WILD_STAT_RANGE.min);
    mon.baseStats = {
      hp:  Math.max(1, Math.round(pb.hp  * r())),
      atk: Math.max(1, Math.round(pb.atk * r())),
      spd: Math.max(1, Math.round(pb.spd * r())),
      defPct: Math.max(0, Math.round(pb.defPct + (Math.random() * 10 - 5)))
    };
    if (mon.level >= BONUS_INDIVIDUALITY_LEVEL){
      const choices = INDIVIDUALITIES.map((_, i) => i).filter(i => i !== mon.individuality);
      mon.individuality2 = choices[Math.floor(Math.random() * choices.length)];
    }
    return mon;
  }
  function randomBirthday(){
    const m = 1 + Math.floor(Math.random()*12);
    const d = 1 + Math.floor(Math.random()*28);
    return `2020-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  }
  let raidLogSink = null; // レイドの 計算中は ログを ここに ためる
  function logMsg(msg){
    if (raidLogSink){ raidLogSink.push(msg); return; }
    const log = $("battleLog");
    const p = document.createElement("div");
    p.textContent = msg;
    log.appendChild(p);
    log.scrollTop = log.scrollHeight;
  }
  function updateBars(){
    const pPct = Math.max(0, battle.player.hp / battle.player.maxHp * 100);
    const ePct = Math.max(0, battle.enemy.hp / battle.enemy.maxHp * 100);
    const pBar = $("playerHpBar");
    const eBar = $("enemyHpBar");
    pBar.style.width = pPct + "%";
    eBar.style.width = ePct + "%";
    pBar.classList.toggle("low", pPct < 30);
    eBar.classList.toggle("low", ePct < 30);
    $("playerHpText").textContent = `${Math.max(0,battle.player.hp)} / ${battle.player.maxHp}`;
    $("enemyHpText").textContent = `${Math.max(0,battle.enemy.hp)} / ${battle.enemy.maxHp}`;
    [["player", battle.player], ["enemy", battle.enemy]].forEach(([side, ctx])=>{
      const chip = $(side + "Charge");
      chip.classList.toggle("hidden", !ctx.charge);
      chip.textContent = `ため ×${ctx.charge}`;
      // じょうたいいじょう（右上に しるし）
      const st = [];
      if (ctx.hp > 0 && ctx.poison) st.push(ctx.poison.growing ? `<i class="st st-poison">もうどく ${Math.round(ctx.poison.ratio * 100)}%</i>` : `<i class="st st-poison">どく</i>`);
      if (ctx.hp > 0 && ctx.burn) st.push(`<i class="st st-burn">やけど</i>`);
      if (ctx.hp > 0 && ctx.nextAtkDebuff) st.push(`<i class="st st-curse">のろい</i>`);
      $(side + "Status").innerHTML = st.join("");
    });
  }
  // オンライン対戦では部屋ごとの種から作った乱数を使い、両方の端末で同じ結果を計算する
  function battleRand(){ return battle && battle.rng ? battle.rng() : Math.random(); }
  function calcDamage(atk, defPct, mult, varianceRange){
    const range = fieldIs("arashi") ? [0.5, 1.5] : (varianceRange || [0.85, 1.15]);
    const variance = range[0] + battleRand()*(range[1]-range[0]);
    const raw = atk * variance * mult;
    const reduced = raw * (1 - Math.min(0.9, defPct/100));
    return Math.max(1, Math.round(reduced));
  }
  function startOfTurn(ctx){
    if (ctx.hp <= 0) return;
    if (battle.tower && ctx === battle.enemy && isBossFloor(battle.tower.floor) && battle.tower.floor >= 20 && !ctx.enraged && ctx.hp < ctx.maxHp / 2){
      ctx.enraged = true;
      ctx.stats = Object.assign({}, ctx.stats, { atk: Math.round(ctx.stats.atk * 1.25) });
      logMsg(`${ctx.mon.nickname} は おこった! こうげきが あがった!`);
    }
    if (fieldIs("dokunuma")){
      const dmg = Math.max(1, Math.round(ctx.maxHp * 0.04));
      ctx.hp -= dmg;
      logMsg(`${ctx.mon.nickname} は どくぬまで ${dmg} うしなった!`);
      battleFx(ctx, String(dmg), "dmg poison");
    }
    const regen = !fieldIs("fuuin") && findIndiv(ctx.mon, "regenOnTurn");
    if (regen){
      const heal = Math.round(ctx.maxHp * regen.ratio);
      ctx.hp = Math.min(ctx.maxHp, ctx.hp + heal);
      logMsg(`${ctx.mon.nickname} は じぶんの力で ${heal} HP回復した!`);
      battleFx(ctx, regen.name + " +" + heal, "heal");
    }
    if (hasSpecial(ctx, "regen") && ctx.hp < ctx.maxHp && !fieldIs("fuuin")){
      const heal = Math.round(ctx.maxHp * ctx.special.ratio);
      ctx.hp = Math.min(ctx.maxHp, ctx.hp + heal);
      logMsg(`${ctx.mon.nickname} は そうびの ちからで ${heal} HP回復した!`);
      battleFx(ctx, "+" + heal, "heal");
    }
    // あまのがわの ゆかた：へった HP を おぼえておき、3ターンごとに その いちぶを とりもどす
    if (hasSpecial(ctx, "wish")){
      const w = ctx.wish || (ctx.wish = { mark: ctx.maxHp, sum: 0, turn: 0 });
      w.sum += Math.max(0, w.mark - ctx.hp);
      w.turn++;
      if (w.turn > ctx.special.every && w.sum > 0 && !fieldIs("fuuin")){
        const heal = Math.min(ctx.maxHp - ctx.hp, Math.round(w.sum * ctx.special.ratio));
        w.sum = 0; w.turn = 1;
        if (heal > 0){
          ctx.hp += heal;
          logMsg(`${ctx.mon.nickname} の ねがいが ほしに とどいた! ${heal} HP回復した!`);
          battleFx(ctx, "ねがいごと!", "skill");
          battleFx(ctx, "+" + heal, "heal", { gap: 0 });
        }
      }
      w.mark = ctx.hp;
    }
    if (ctx.poison){
      const dmg = Math.round(ctx.maxHp * ctx.poison.ratio);
      ctx.hp -= dmg;
      logMsg(`${ctx.mon.nickname} は どくのダメージで ${dmg} うしなった!`);
      battleFx(ctx, "どく " + dmg, "dmg poison");
      if (ctx.poison.growing) ctx.poison.ratio = Math.min(0.3, ctx.poison.ratio + 0.03);
      // うら塔 151かい〜: じょうたいいじょうは 2ターンで なおる
      if (statusCureOn(ctx) && (ctx.poison.turns = (ctx.poison.turns || 0) + 1) >= STATUS_CURE_TURNS){
        ctx.poison = null;
        if (ctx.hp > 0) logMsg(`${ctx.mon.nickname} の どくが なおった!`);
      }
    }
    if (ctx.burn){
      const dmg = Math.round(ctx.maxHp * ctx.burn);
      ctx.hp -= dmg;
      logMsg(`${ctx.mon.nickname} は やけどで ${dmg} うしなった!`);
      battleFx(ctx, "やけど " + dmg, "dmg fire");
      if (statusCureOn(ctx) && (ctx.burnTurns = (ctx.burnTurns || 0) + 1) >= STATUS_CURE_TURNS){
        ctx.burn = 0; ctx.burnTurns = 0;
        if (ctx.hp > 0) logMsg(`${ctx.mon.nickname} の やけどが なおった!`);
      }
    }
    tryRevive(ctx);
  }
  /* ---------- 個性・そうびの はつどうを 見える ように する（バトル画面だけ。レイドの けいさん中は なにもしない） ----------
     battleFx(ctx, "かいしん!", "skill")  … ctx の モンスターの 上に ラベルや 数字を とばす。
     つづけて よばれたら すこしずつ ずらして 出す（れんだ の 1発ずつ など） */
  let fxNext = 0;
  let raidFxSink = null; // レイドの けいさん中は ここに ためて、あとで えんしゅつ する
  function battleFx(ctx, text, cls, opts){
    if (raidLogSink){
      if (raidFxSink && ctx) raidFxSink.push({ who: ctx.uid || "boss", text, cls: cls || "" });
      return;
    }
    if (!battle || !battle.player || !ctx) return;
    const side = ctx === battle.player ? "player" : ctx === battle.enemy ? "enemy" : null;
    if (!side) return;
    opts = opts || {};
    const now = Date.now(), at = Math.max(now, fxNext);
    fxNext = at + (opts.gap != null ? opts.gap : 150);
    setTimeout(() => {
      const stage = $(side + "Svg");
      if (!stage || !stage.parentElement) return;
      const el = document.createElement("span");
      el.className = "bfx " + (cls || "");
      el.textContent = text;
      // おなじ 子の 上に いくつも でたら かさならない ように ずらす（ラベルは 下へ、数字は 左右と 上へ）
      const isSkill = (cls || "").includes("skill");
      const n = stage.parentElement.querySelectorAll(isSkill ? ".bfx.skill" : ".bfx:not(.skill)").length;
      el.style.setProperty("--dx", isSkill ? "0px" : ((n % 2 ? 1 : -1) * (12 + (n % 3) * 14) + Math.round(Math.random() * 10 - 5)) + "px");
      el.style.setProperty("--dy", (isSkill ? n * 36 : -n * 20) + "px");
      stage.parentElement.appendChild(el);
      if (opts.shake){ stage.classList.remove("hit-shake"); void stage.offsetWidth; stage.classList.add("hit-shake"); }
      setTimeout(() => el.remove(), cls && cls.includes("skill") ? 1500 : 1100);
    }, at - now);
  }
  // guardMult: まもられたときの倍率。会心・ばくれつの追加ダメージも含めた最終ダメージにかける
  // isCounter: まもりの はんげき。こうげきする がわの 個性（れんだ・かいしん・どく など）は でない。
  //            うける がわの 個性（ちょうはんしゃ・みきり・しんぴのちから・きあい など）は でる（2026/12/09）
  function resolveAttack(atkCtx, defCtx, basePowerMult, label, isNormalAttack, noInstaKill, guardMult, isCounter){
    if (defCtx.hp <= 0) return 0;
    const atkIndiv = type => isCounter ? null : findIndiv(atkCtx.mon, type);

    const charged = !isCounter && label === "ためこうげき";
    // ひの くるま：こうげきを つづけた かず（ためる・まもるで 0 に もどる）
    let accel = 0;
    if (!isCounter && hasSpecial(atkCtx, "accel")){
      accel = Math.min(atkCtx.special.max, (atkCtx.chain || 0) * atkCtx.special.step);
      atkCtx.chain = (atkCtx.chain || 0) + 1;
    }
    // しろぎつねの おめん：HPが はんぶん いかなら 1かいだけ かならず かわして ばけ返し
    if (!isCounter && hasSpecial(defCtx, "foxTrick") && !defCtx.usedFox && defCtx.hp / defCtx.maxHp <= defCtx.special.threshold){
      defCtx.usedFox = true;
      defCtx.dodged = true;
      logMsg(`${defCtx.mon.nickname} は まぼろしだった! こうげきは あたらない!`);
      battleFx(defCtx, "ばけくらべ!!", "skill big");
      battleFx(defCtx, "MISS", "miss", { gap: 0 });
      specialHit(defCtx, atkCtx, defCtx.special.ratio, "ばけ返し", "dmg crit");
      holdOn(atkCtx); tryRevive(atkCtx);
      return 0;
    }
    const defDodge = findIndiv(defCtx.mon, "dodgeChance");
    const dodgeChance = (defDodge ? defDodge.chance : 0) + (hasSpecial(defCtx, "dodge") ? defCtx.special.chance : 0);
    if (dodgeChance > 0 && battleRand() < dodgeChance){
      logMsg(`${defCtx.mon.nickname} は こうげきを みかわした!`);
      battleFx(defCtx, defDodge ? defDodge.name + "!" : "かわした!", "skill");
      battleFx(defCtx, "MISS", "miss", { gap: 0 });
      defCtx.dodged = true;
      return 0;
    }
    if (fieldIs("kiri") && battleRand() < 0.2){
      logMsg(`きりで ${atkCtx.mon.nickname} の ${label}は はずれた!`);
      battleFx(defCtx, "MISS", "miss");
      defCtx.dodged = true; defCtx.fogMiss = true;
      return 0;
    }

    let totalDmg;
    const instaKill = atkIndiv("instaKill");
    let instaHit = instaKill && !noInstaKill && battleRand() < instaKill.chance;
    // 塔の ボス（10かいごと）には いちげきひっさつが きかない（2026/12/09）
    if (instaHit && battle && battle.tower && isBossFloor(battle.tower.floor) && defCtx === battle.enemy){
      instaHit = false;
      logMsg(`${atkCtx.mon.nickname} の ひっさつわざ! …でも ボスには きかなかった!`);
      battleFx(defCtx, "きかない!", "skill");
    }
    if (instaHit){
      totalDmg = defCtx.hp;
      defCtx.hp = 0;
      logMsg(`${atkCtx.mon.nickname} の ひっさつわざ! ${defCtx.mon.nickname} を いちげきで たおした!`);
      battleFx(atkCtx, instaKill.name + "!!", "skill big");
      battleFx(defCtx, String(totalDmg), "dmg crit", { shake: true });
    } else {
      let powerMult = basePowerMult;
      if (accel){ powerMult *= 1 + accel; battleFx(atkCtx, `かそく +${Math.round(accel * 100)}%`, "skill fire"); }
      const atkPower = atkCtx.stats.atk + (hasSpecial(atkCtx, "gale") ? Math.round(atkCtx.stats.spd * atkCtx.special.ratio) : 0);
      if (hasSpecial(atkCtx, "gale") && !isCounter) battleFx(atkCtx, "しっぷう!", "skill");
      if (hasSpecial(atkCtx, "rage") && atkCtx.hp / atkCtx.maxHp <= atkCtx.special.threshold) powerMult *= atkCtx.special.mult;
      if (fieldIs("gyakuten") && atkCtx.hp / atkCtx.maxHp <= 0.5) powerMult *= 1.2;
      const lowHpBoost = atkIndiv("lowHpAtkBoost");
      if (lowHpBoost && atkCtx.hp / atkCtx.maxHp <= lowHpBoost.threshold){
        powerMult *= lowHpBoost.mult;
        battleFx(atkCtx, lowHpBoost.name + "!", "skill");
      }
      const nthBoost = atkIndiv("everyNthBoost");
      if (nthBoost && atkCtx.atkCount && atkCtx.atkCount % nthBoost.n === 0){
        powerMult *= nthBoost.mult;
        battleFx(atkCtx, nthBoost.name + "!", "skill");
      }
      if (atkCtx.nextAtkDebuff){
        powerMult *= (1 - atkCtx.nextAtkDebuff);
        atkCtx.nextAtkDebuff = 0;
      }

      let defPct = defCtx.stats.defPct;
      if (hasSpecial(atkCtx, "pierce")) defPct *= (1 - atkCtx.special.ratio);
      { const jaaku = atkIndiv("ignoreDefense"); if (jaaku) defPct *= (1 - jaaku.ratio); } // じゃあく: 3わり むし（2026/12/09 まで ぜんぶ、2026/12/15 まで はんぶん）

      const wildVar = atkIndiv("wildVariance");
      const variance = wildVar ? [wildVar.min, wildVar.max] : null;
      const doubleHit = atkIndiv("doubleHit");
      const hits = doubleHit ? 2 + Math.floor(battleRand()*3) : 1;
      const hitPowerMult = doubleHit ? powerMult*doubleHit.powerEach : powerMult;

      const crit = atkIndiv("crit");
      const critImmune = findIndiv(defCtx.mon, "critImmune");
      const bonusFixed = atkIndiv("bonusFixedDamage");

      totalDmg = 0;
      if (doubleHit) battleFx(atkCtx, `${doubleHit.name} ×${hits}!`, "skill");
      let shownCrit = false, shownBonus = false;
      for (let i=0; i<hits; i++){
        if (defCtx.hp <= 0) break;
        let dmg = calcDamage(atkPower, defPct, hitPowerMult, variance);
        let isCrit = false;
        if (crit && !critImmune && battleRand() < crit.chance){ dmg = Math.round(dmg * crit.mult); isCrit = true; }
        if (bonusFixed && battleRand() < bonusFixed.chance){ dmg += Math.round(Math.min(defCtx.maxHp * bonusFixed.ratio, atkCtx.stats.atk)); /* 2026/12/15 まで 100 */ if (!shownBonus){ shownBonus = true; battleFx(atkCtx, bonusFixed.name + "!", "skill"); } }
        if (guardMult) dmg = Math.max(1, Math.round(dmg * guardMult));
        if (isCrit && !shownCrit){ shownCrit = true; battleFx(atkCtx, crit.name + "!", "skill"); }
        defCtx.hp -= dmg;
        totalDmg += dmg;
        battleFx(defCtx, String(dmg), "dmg" + (isCrit ? " crit" : "") + (guardMult ? " small" : ""), { shake: hits > 1 || isCrit, gap: doubleHit ? 260 : 150 });
      }
      logMsg(`${atkCtx.mon.nickname} の${label}! ${totalDmg}のダメージ!`);
    }

    const healOnHit = !fieldIs("fuuin") && findIndiv(defCtx.mon, "healOnHitTaken");
    if (healOnHit && defCtx.hp > 0 && battleRand() < healOnHit.chance){
      const heal = Math.round(defCtx.maxHp * healOnHit.ratio);
      defCtx.hp = Math.min(defCtx.maxHp, defCtx.hp + heal);
      logMsg(`${defCtx.mon.nickname} は ${heal} HP回復した!`);
      battleFx(defCtx, healOnHit.name + "!", "skill");
      battleFx(defCtx, "+" + heal, "heal", { gap: 0 });
    }

    const lifesteal = !fieldIs("fuuin") && atkIndiv("lifesteal");
    if (lifesteal){
      // 回復しすぎないよう、1回のこうげきで回復できる量に上限がある
      const heal = Math.min(Math.round(totalDmg * lifesteal.ratio), Math.round(atkCtx.maxHp * (lifesteal.capRatio || 1)));
      atkCtx.hp = Math.min(atkCtx.maxHp, atkCtx.hp + heal);
      logMsg(`${atkCtx.mon.nickname} は ${heal} HP回復した!`);
      if (heal > 0){ battleFx(atkCtx, lifesteal.name + "!", "skill"); battleFx(atkCtx, "+" + heal, "heal", { gap: 0 }); }
    }
    const reflect = findIndiv(defCtx.mon, "reflectDamage");
    if (reflect && (isNormalAttack || isCounter) && defCtx.hp > 0){ // はんげきも はねかえす
      const reflectDmg = Math.round(totalDmg * reflect.ratio);
      if (reflectDmg > 0){
        atkCtx.hp -= reflectDmg;
        logMsg(`${defCtx.mon.nickname} が こうげきを はねかえした! ${reflectDmg}のダメージ!`);
        battleFx(defCtx, reflect.name + "!", "skill");
        battleFx(atkCtx, String(reflectDmg), "dmg", { shake: true, gap: 0 });
      }
    }
    if (hasSpecial(atkCtx, "fireBreath") && totalDmg > 0 && defCtx.hp > 0 && battleRand() < atkCtx.special.chance){
      battleFx(atkCtx, "ほのおの いき!", "skill fire");
      specialHit(atkCtx, defCtx, atkCtx.special.ratio, "ほのおの いき", "dmg fire");
    }
    // らいじんの おうぎ：ためこうげきに かみなり（まもられても とおる。かわされたら おちない）
    if (charged && hasSpecial(atkCtx, "thunder") && defCtx.hp > 0){
      battleFx(atkCtx, "いかずち!!", "skill big");
      specialHit(atkCtx, defCtx, atkCtx.special.ratio, "かみなり", "dmg crit");
    }
    // はなびの はっぴ：3かい 当てるたびに 大はなび（まもられた こうげきは かぞえない）
    if (!isCounter && !guardMult && hasSpecial(atkCtx, "firework") && totalDmg > 0){
      atkCtx.fireworks = (atkCtx.fireworks || 0) + 1;
      if (atkCtx.fireworks < atkCtx.special.every) battleFx(atkCtx, `はなび ${atkCtx.fireworks}/${atkCtx.special.every}`, "skill fire");
      else {
        atkCtx.fireworks = 0;
        if (defCtx.hp > 0){
          battleFx(atkCtx, "大はなび!!", "skill big fire");
          specialHit(atkCtx, defCtx, atkCtx.special.ratio, "大はなび", "dmg crit");
        }
      }
    }
    if (hasSpecial(atkCtx, "burn") && !defCtx.immune && totalDmg > 0 && !defCtx.burn && defCtx.hp > 0 && battleRand() < atkCtx.special.chance){
      defCtx.burn = atkCtx.special.ratio;
      logMsg(`${defCtx.mon.nickname} は やけどを おった!`);
      battleFx(defCtx, "やけど!", "skill fire");
    }
    const poisonTrait = atkIndiv("poisonOnHit");
    // まもりで うけとめられた こうげき（guardMult あり）では どくは つかない（2026/12/10）
    if (poisonTrait && !guardMult && !defCtx.immune && !defCtx.poison && battleRand() < poisonTrait.chance){
      defCtx.poison = {ratio: poisonTrait.ratio, growing: !!poisonTrait.growing};
      logMsg(`${defCtx.mon.nickname} は 状態異常になった!`);
      battleFx(atkCtx, poisonTrait.name + "!", "skill poison");
      battleFx(defCtx, "どく!", "skill poison", { gap: 0 });
    }
    const debuffTrait = atkIndiv("debuffOnHit");
    if (debuffTrait && !defCtx.immune){
      if (!defCtx.nextAtkDebuff) battleFx(atkCtx, debuffTrait.name + "!", "skill poison");
      defCtx.nextAtkDebuff = debuffTrait.ratio;
    }
    const spdDown = atkIndiv("spdDownOnHit");
    if (spdDown && !defCtx.immune && defCtx.hp > 0 && battleRand() < spdDown.chance){
      defCtx.stats.spd = Math.max(1, Math.round(defCtx.stats.spd * (1 - spdDown.ratio)));
      logMsg(`${defCtx.mon.nickname} の すばやさが さがった!`);
      battleFx(defCtx, spdDown.name + "! すばやさ↓", "skill poison");
    }
    holdOn(defCtx); holdOn(atkCtx); // きあいは まもりの 個性なので はんげきでも でる
    tryRevive(defCtx); tryRevive(atkCtx);
    return totalDmg;
  }
  // そうびの ちからの 追加ダメージ（こうげきの ratio ばい。ぼうぎょで へる・まもりでは へらない）
  function specialHit(from, to, ratio, name, cls){
    const dmg = Math.max(1, Math.round(from.stats.atk * ratio * (1 - Math.min(0.9, to.stats.defPct / 100))));
    to.hp -= dmg;
    logMsg(`${from.mon.nickname} の ${name}! ${dmg}の ダメージ!`);
    battleFx(to, String(dmg), cls, { shake: true, gap: 0 });
    return dmg;
  }
  // 個性「きあい」：1かいだけ HP1 で もちこたえる
  function holdOn(ctx){
    if (ctx.hp > 0 || ctx.usedKiai || !findIndiv(ctx.mon, "surviveFatal")) return;
    ctx.hp = 1;
    ctx.usedKiai = true;
    logMsg(`${ctx.mon.nickname} は きあいで もちこたえた!`);
    battleFx(ctx, "きあい!", "skill big");
  }
  // 1かいだけ ふっかつ（ふしちょうのれい）
  function tryRevive(ctx){
    if (ctx.hp > 0 || ctx.usedRevive || !hasSpecial(ctx, "revive")) return;
    ctx.usedRevive = true;
    ctx.hp = Math.round(ctx.maxHp * ctx.special.ratio);
    logMsg(`${ctx.mon.nickname} は ほのおの なかから ふっかつした!`);
    battleFx(ctx, "ふっかつ!!", "skill big fire");
  }
  // 自分が操作している側（オンラインのゲストは battle.enemy）
  function myCtx(){
    return battle && battle.online && battle.online.role === "guest" ? battle.enemy : battle.player;
  }
  function setActionsEnabled(enabled){
    ["actAttack","actCharge","actGuard","actRun"].forEach(id => { $(id).disabled = !enabled; });
    // まもりが空ぶりした次のターンは まもれない（成功したら つづけて まもれる）
    const locked = !!(battle && myCtx() && myCtx().guardLocked);
    const g = $("actGuard");
    g.classList.toggle("locked", locked);
    g.innerHTML = locked ? "まもる<small>からぶりで やすみ</small>" : "まもる";
    if (locked) g.disabled = true;
  }
  const ATTACK_ANIM_MS = 220;
  function clearAttackAnim(stage){
    // attack-left/attack-right/hit-shakeは同じsvgに対するCSSアニメーションを
    // 奪い合うので、常にどれか1つだけが付いている状態にする
    stage.classList.remove("attack-left","attack-right","hit-shake");
  }
  function playAttackMotion(turn){
    const atkStage = turn === "player" ? $("playerSvg") : $("enemySvg");
    const defStage = turn === "player" ? $("enemySvg") : $("playerSvg");
    // ふだんは player が右側。オンラインのゲスト側は左右を入れ替えて表示する
    const playerOnRight = !(battle && battle.swapped);
    const lungeClass = (turn === "player") === playerOnRight ? "attack-left" : "attack-right";
    clearAttackAnim(atkStage);
    void atkStage.offsetWidth; // アニメーションをリスタートさせるための強制リフロー
    atkStage.classList.add(lungeClass);
    sfx("attack");
    setTimeout(()=>{
      clearAttackAnim(defStage);
      void defStage.offsetWidth;
      defStage.classList.add("hit-shake");
    }, ATTACK_ANIM_MS);
  }
  /* ---------- 三すくみコマンド ----------
     こうげき は ためる に強い … ためている相手に割り込み、1.3倍のダメージ＋ためを崩す
     ためる   は まもる に強い … 相手がまもっている隙に深くためる（次のこうげき×3。ふだんは×2）
     まもる   は こうげき に強い … 受けるダメージを1/10にして、威力0.5の反撃（ためこうげきも止める） */
  const CMD = {
    attack: {label:"こうげき"},
    charge: {label:"ためる"},
    guard:  {label:"まもる"}
  };
  const GUARD_DAMAGE_MULT = 0.1;
  const GUARD_COUNTER_MULT = 0.5;
  const INTERRUPT_MULT = 1.3;
  const CHARGE_MULT = 2;
  const CHARGE_MULT_VS_GUARD = 3;

  // 相手の作戦: 基本はこうげき多め。自分がためていれば撃つ、相手がためていれば割り込みを狙う
  function enemyChooseCommand(){
    const base = baseEnemyCommand();
    return battle.tower || battle.rank ? towerAiCommand(base) : base;
  }
  function baseEnemyCommand(){
    const me = battle.enemy, foe = battle.player;
    const canGuard = !me.guardLocked; // まもりが空ぶりした次のターンは まもれない
    if (me.charge) return (!canGuard || Math.random() < 0.8) ? "attack" : "guard";
    let w = {attack:50, charge:25, guard:25};
    if (foe.charge) w = {attack:35, charge:15, guard:50}; // ためこうげきは まもれば止められる
    if (me.hp / me.maxHp < 0.3) w.guard += 15;
    if (battle.rank){ const b = battle.rank.theme.w; w.attack *= b[0]; w.charge *= b[1]; w.guard *= b[2]; } // ランク戦：チームの くせ
    if (!canGuard) w.guard = 0;
    const total = w.attack + w.charge + w.guard;
    let r = Math.random() * total;
    for (const k of ["attack","charge","guard"]){ if ((r -= w[k]) < 0) return k; }
    return "attack";
  }

  function turnOrder(){
    const first = (battle.turnNo || 0) <= 1;
    const pAlwaysFirst = findIndiv(battle.player.mon, "alwaysFirst") || (first && hasSpecial(battle.player, "firstStrike"));
    const eAlwaysFirst = findIndiv(battle.enemy.mon, "alwaysFirst") || (first && hasSpecial(battle.enemy, "firstStrike"));
    let pFirst;
    if (pAlwaysFirst && !eAlwaysFirst) pFirst = true;
    else if (eAlwaysFirst && !pAlwaysFirst) pFirst = false;
    else if (fieldIs("sakasa")) pFirst = battle.player.stats.spd <= battle.enemy.stats.spd; // さかさ: おそい ほうが 先
    else pFirst = battle.player.stats.spd >= battle.enemy.stats.spd;
    return pFirst ? ["player","enemy"] : ["enemy","player"];
  }

  function showCommandPops(pCmd, eCmd){
    [["player", pCmd], ["enemy", eCmd]].forEach(([side, cmd])=>{
      const el = $(side + "Cmd");
      el.className = "cmd-pop cmd-" + cmd;
      el.textContent = CMD[cmd].label;
      void el.offsetWidth;
      el.classList.add("show");
      const stage = $(side + "Svg");
      stage.classList.toggle("guarding", cmd === "guard");
      stage.classList.toggle("charging", cmd === "charge");
    });
  }
  function clearStances(){
    ["player","enemy"].forEach(side=>{
      $(side + "Svg").classList.remove("guarding","charging");
      $(side + "Cmd").classList.remove("show");
    });
  }

  function playerAction(pCmd){
    if (!battle || battle.over) return;
    if (battle.online) return submitOnlineMove(pCmd);
    const eCmd = enemyChooseCommand();
    // 塔の敵が「よみ」に使う、こちらのコマンドの記録（敵が えらんだ あとに足す＝今のコマンドは見ない）
    if (battle.pHist) battle.pHist.push(pCmd);
    runRound(pCmd, eCmd);
  }
  // pCmd = battle.player のコマンド、eCmd = battle.enemy のコマンド
  function runRound(pCmd, eCmd){
    const cmds = {player: pCmd, enemy: eCmd};
    // まもりが空ぶり（あいてが こうげきしなかった）だと、次のターンは まもれない。
    // 万一送られてきても、両方の端末で同じように こうげき に置きかえる
    ["player","enemy"].forEach(side => {
      const c = side === "player" ? battle.player : battle.enemy;
      if (cmds[side] === "guard" && c.guardLocked) cmds[side] = "attack";
      if (cmds[side] !== "attack") c.chain = 0;
    });
    // まもりが成功（あいてが こうげきしてきた）なら、次のターンも まもれる
    battle.player.guardLocked = guardLockAfter(battle.player, cmds.player === "guard" && cmds.enemy !== "attack", fieldIs("kaze"));
    battle.enemy.guardLocked = guardLockAfter(battle.enemy, cmds.enemy === "guard" && cmds.player !== "attack", fieldIs("kaze"));
    battle.turnNo = (battle.turnNo || 0) + 1;
    battle.player.lastCmd = cmds.player; battle.enemy.lastCmd = cmds.enemy;
    pCmd = cmds.player; eCmd = cmds.enemy;
    const ctxOf = side => side === "player" ? battle.player : battle.enemy;
    const foeOf = side => side === "player" ? "enemy" : "player";
    const order = turnOrder();
    const broken = {player:false, enemy:false};

    setActionsEnabled(false);
    showCommandPops(pCmd, eCmd);
    logMsg(`${battle.player.mon.nickname}「${CMD[pCmd].label}」 vs ${battle.enemy.mon.nickname}「${CMD[eCmd].label}」`);

    // 1) ターン開始時の効果（さいせいりょく・どく）
    const steps = [];
    steps.push(()=>{
      order.forEach(side => startOfTurn(ctxOf(side)));
      updateBars(); checkEnd();
      return 0;
    });
    // 2) こうげきを選んだ側が、すばやさ順に攻撃
    order.forEach(side => {
      if (cmds[side] !== "attack") return;
      steps.push(()=>{
        const atk = ctxOf(side), def = ctxOf(foeOf(side));
        if (atk.hp <= 0 || def.hp <= 0) return 0;
        playAttackMotion(side);
        return { delay: ATTACK_ANIM_MS, run: ()=>{
          atk.atkCount = (atk.atkCount||0) + 1;
          const defCmd = cmds[foeOf(side)];
          const charged = atk.charge;
          let mult = 1, label = "こうげき";
          if (charged){
            mult *= charged; label = "ためこうげき";
            atk.charge = 0; // まもられても、ためは使い切る
          }
          const guarded = defCmd === "guard";
          if (guarded) logMsg(`${def.mon.nickname} は しっかり まもった!`);
          // ためている相手への こうげきは ダメージ1.3倍で、ためを くずす。
          // ただし みきりで かわされたら、ためは くずれない
          const interrupt = defCmd === "charge" && !broken[foeOf(side)];
          if (interrupt) mult *= INTERRUPT_MULT;
          sfx(guarded ? "guard" : (charged ? "bigHit" : "hit"));
          def.dodged = false; def.fogMiss = false;
          resolveAttack(atk, def, mult, label, true, guarded, guarded ? GUARD_DAMAGE_MULT * (hasSpecial(def, "guardUp") ? def.special.mult : 1) : 0);
          if (interrupt){
            if (def.dodged) logMsg(def.fogMiss ? `${def.mon.nickname} の ためは くずれなかった!` : `${def.mon.nickname} は みきりで かわして、ためを まもった!`);
            else { broken[foeOf(side)] = true; logMsg(`ためている すきを ついた!`); }
          }
          const stackBoost = findIndiv(atk.mon, "stackingAtkBoost");
          if (stackBoost && atk.hp > 0){
            atk.stats.atk = Math.round(atk.stats.atk * (1 + stackBoost.ratio));
            logMsg(`${atk.mon.nickname} の こうげきが あがった!`);
            battleFx(atk, stackBoost.name + "! こうげき↑", "skill");
          }
          // まもりが成功したら反撃
          if (guarded && def.hp > 0 && atk.hp > 0){
            setTimeout(()=>sfx("counter"), 180);
            resolveAttack(def, atk, GUARD_COUNTER_MULT, "はんげき", false, true, 0, true);
          }
        }};
      });
    });
    // 3) ためる・まもるの結果
    steps.push(()=>{
      ["player","enemy"].forEach(side=>{
        const me = ctxOf(side), foeCmd = cmds[foeOf(side)];
        if (me.hp <= 0) return;
        if (cmds[side] === "charge"){
          if (broken[side]){
            me.charge = 0;
            logMsg(`${me.mon.nickname} の ためが くずれた…`);
          } else {
            me.charge = (foeCmd === "guard" ? CHARGE_MULT_VS_GUARD : CHARGE_MULT)
              + (hasSpecial(me, "chargeUp") && (!me.special.normalOnly || foeCmd !== "guard") ? me.special.add : 0);
            sfx("charge");
            logMsg(foeCmd === "guard"
              ? `${me.mon.nickname} は あいてが まもる すきに ふかく ためた! (つぎのこうげき×${me.charge})`
              : `${me.mon.nickname} は ちからを ためた! (つぎのこうげき×${me.charge})`);
          }
        } else if (cmds[side] === "guard" && foeCmd !== "attack"){
          logMsg(`${me.mon.nickname} は みがまえたが、こうげきは こなかった (つぎは まもれない)`);
        }
      });
      updateBars(); checkEnd();
      return 0;
    });

    let i = 0;
    function next(){
      if (battle.over || i >= steps.length){
        clearStances();
        if (!battle.over && battle.pendingSwitch) switchTowerMember();
        if (!battle.over && battle.pendingNext){ if (battle.rank) rkNextBout(); else nextTeam3Match(); }
        if (!battle.over && battle.online && battle.online.pendingNext) nextOnlineMatch();
        if (!battle.over) setActionsEnabled(true);
        if (battle.onRoundEnd) battle.onRoundEnd();
        return;
      }
      const res = steps[i++]();
      if (res && res.run){
        setTimeout(()=>{
          res.run();
          updateBars(); checkEnd();
          if (battle.over){ clearStances(); return; }
          setTimeout(next, 480);
        }, res.delay);
      } else {
        if (battle.over){ clearStances(); return; }
        setTimeout(next, i === 1 ? 650 : 200);
      }
    }
    next();
  }
  // 決着時にバトル場の上へ「かち!」などのシールを貼る（表示のみ）
  function setStamp(kind){
    if (kind === "win") sfx("win");
    else if (kind === "lose") sfx("lose");
    const el = $("battleStamp");
    el.className = "result-stamp" + (kind ? " " + kind : " hidden");
    el.textContent = kind === "win" ? "かち!" : kind === "lose" ? "まけ…" : kind === "run" ? "にげた" : "";
  }
  function showBattleResult(){
    $("battleActions").style.display = "none";
    $("rpsHint").classList.add("hidden");
    $("btnBattleResult").classList.remove("hidden");
  }
  function checkEnd(){
    if (battle.online) return checkEndOnline();
    if (battle.rank) return checkEndRank();
    const tw = battle.tower;
    if (battle.enemy.hp <= 0 && !battle.over && tw && tw.mode === "team3" && tw.eIdx < tw.enemies.length - 1){
      if (!battle.pendingNext){
        battle.pendingNext = true;
        $("enemySvg").classList.add("fainted");
        const es = battle.enemy.stats;
        const expGain = 20 + Math.round((es.hp+es.atk+es.defPct+es.spd)/8);
        logMsg(`${battle.enemy.mon.nickname} に 勝った! (${tw.eIdx + 1}/${tw.enemies.length}) けいけんち ${expGain}`);
        grantExp(battle.player.mon, expGain);
      }
      return;
    }
    if (battle.enemy.hp <= 0 && !battle.over){
      battle.over = true;
      showBattleResult();
      $("enemySvg").classList.add("fainted");
      setStamp("win");
      battleTeam().forEach(m => { m.wins++; });
      if (battle.vsOwn){
        battle.enemy.mon.losses++;
        logMsg(`${battle.enemy.mon.nickname} をたおした!`);
      } else {
        const es = battle.enemy.stats;
        const expGain = 20 + Math.round((es.hp+es.atk+es.defPct+es.spd)/8);
        // 塔の ボス戦は チームで けいけんちを わける（2026/12/09。まえは 全員が まるごと もらえた）
        const team = battle.tower && battle.tower.mode === "boss" ? battleTeam() : [battle.player.mon];
        const share = Math.ceil(expGain / team.length);
        logMsg(team.length > 1
          ? `${battle.enemy.mon.nickname} をたおした! けいけんち ${expGain} を ${team.length}ひきで わけた!（1ぴき ${share}）`
          : `${battle.enemy.mon.nickname} をたおした! けいけんち ${expGain} を かくとく!`);
        if (battle.tower) towerWin(); else addCoins(COIN_REWARD.wildWin);
        const lvInfo = grantExp(battle.player.mon, share);
        if (lvInfo) setTimeout(()=>playLevelUp(lvInfo), 500);
        team.filter(m => m !== battle.player.mon).forEach(m => grantExp(m, share));
      }
      saveData();
    } else if (battle.player.hp <= 0 && !battle.over && battle.tower && battle.tower.mode === "boss" && battle.tower.idx < battle.tower.team.length - 1){
      if (!battle.pendingSwitch){
        battle.pendingSwitch = true;
        $("playerSvg").classList.add("fainted");
        logMsg(`${battle.player.mon.nickname} は たおれた!`);
      }
    } else if (battle.player.hp <= 0 && !battle.over){
      battle.over = true;
      showBattleResult();
      $("playerSvg").classList.add("fainted");
      setStamp("lose");
      logMsg(`${battle.player.mon.nickname} は たおれてしまった… でも大丈夫、休めばまた戦える!`);
      battleTeam().forEach(m => { m.losses++; });
      if (battle.tower) logMsg("また ちょうせん しよう! 仲間を そだてたり、コマンドの よみあいを くふう してみてね");
      else if (!battle.vsOwn) addCoins(COIN_REWARD.wildLose);
      if (battle.vsOwn) battle.enemy.mon.wins++;
      saveData();
    }
  }
  // レベルアップした場合は演出用の情報（前後のレベル・ステータス・新しい個性）を返す
  function grantExp(mon, exp){
    const cap = maxLevelOf(mon);
    if (mon.level >= cap){ mon.exp = 0; return null; }
    const beforeLevel = mon.level;
    const beforeStats = effectiveStats(mon);
    let newIndiv = null;
    mon.exp += exp;
    let levelUps = 0;
    let needed = mon.level * 30;
    while (mon.level < cap && mon.exp >= needed){
      mon.exp -= needed;
      mon.level++;
      levelUps++;
      needed = mon.level * 30;
    }
    if (mon.level >= cap) mon.exp = 0;
    if (levelUps > 0) logMsg(`${mon.nickname} は レベルが${levelUps}上がった! (Lv.${mon.level}${mon.level >= cap ? " MAX" : ""})`);
    if (mon.level >= BONUS_INDIVIDUALITY_LEVEL && mon.individuality2 == null){
      const choices = INDIVIDUALITIES.map((_,i)=>i).filter(i => i !== mon.individuality);
      mon.individuality2 = choices[Math.floor(Math.random()*choices.length)];
      logMsg(`${mon.nickname} は あらたな個性「${INDIVIDUALITIES[mon.individuality2].name}」に めざめた!`);
      newIndiv = INDIVIDUALITIES[mon.individuality2];
    }
    let maxReward = 0;
    if (mon.level >= MAX_LEVEL && !mon.maxRewarded){
      mon.maxRewarded = true;
      maxReward = MAX_LEVEL_REWARD;
      logMsg(`Lv.50 たっせい! ごほうびに ${MAX_LEVEL_REWARD}コイン!`);
      addCoins(MAX_LEVEL_REWARD);
    }
    if (levelUps === 0) return null;
    return { mon, beforeLevel, afterLevel: mon.level, beforeStats, afterStats: effectiveStats(mon), newIndiv, maxReward };
  }

  /* ---------- レベルアップ演出 ---------- */
  function playLevelUp(info){
    if (!info) return;
    sfx("levelUp");
    // 1) 自分のモンスターがぴょんと跳ねて、星が飛び散る
    const stage = $("playerSvg");
    stage.classList.remove("fainted","level-up");
    void stage.offsetWidth;
    stage.classList.add("level-up");
    spawnSparkles($("playerSparkles"));
    setTimeout(()=>spawnSparkles($("playerSparkles")), 300);
    $("playerName").textContent = `${info.mon.nickname} Lv.${info.afterLevel}`;
    $("playerIndiv").textContent = "個性: " + indivName(info.mon);
    // 2) 少し遅れてレベルアップカード
    setTimeout(()=>{
      $("lvFrom").textContent = `Lv.${info.beforeLevel}`;
      $("lvTo").textContent = `Lv.${info.afterLevel}${info.afterLevel >= maxLevelOf(info.mon) ? " MAX" : ""}`;
      $("lvMon").innerHTML = renderMonsterSvg(info.mon, 96);
      const rows = [["HP","hp",""],["こうげき","atk",""],["ぼうぎょ","defPct","%"],["すばやさ","spd",""]];
      $("lvStats").innerHTML = rows.map(([label, k, unit])=>{
        const a = info.beforeStats[k], b = info.afterStats[k], d = b - a;
        return `<div class="lv-row"><span>${label}</span><span class="lv-before">${a}${unit}</span><span class="lv-arrow">→</span><b>${b}${unit}</b><i class="${d > 0 ? "up" : ""}">${d > 0 ? "+" + d : "±0"}</i></div>`;
      }).join("");
      $("lvReward").classList.toggle("hidden", !info.maxReward);
      if (info.maxReward) $("lvRewardNum").textContent = info.maxReward;
      const ind = $("lvIndiv");
      if (info.newIndiv){
        ind.classList.remove("hidden");
        $("lvIndivName").textContent = info.newIndiv.name;
        $("lvIndivDesc").textContent = info.newIndiv.desc;
      } else {
        ind.classList.add("hidden");
      }
      $("levelUp").classList.remove("hidden");
      $("btnLevelUpOk").focus();
    }, 900);
  }
  function closeLevelUp(){ $("levelUp").classList.add("hidden"); }
  $("btnLevelUpOk").addEventListener("click", closeLevelUp);
  $("levelUp").addEventListener("click", (e)=>{ if (e.target.id === "levelUp") closeLevelUp(); });
  $("actAttack").addEventListener("click", ()=>playerAction("attack"));
  $("actCharge").addEventListener("click", ()=>playerAction("charge"));
  $("actGuard").addEventListener("click", ()=>playerAction("guard"));
  $("actRun").addEventListener("click", ()=>{
    if (!battle || battle.over) return;
    if (battle.online) return forfeitOnline();
    if (battle.rank){
      if (!confirm("ランク戦を ぬけると まけに なるよ。ほんとうに ぬける?")) return;
      logMsg("ランク戦を ぬけた…");
      battle.over = true;
      setStamp("lose");
      showBattleResult();
      rkFinish(false, true);
      return;
    }
    logMsg("にげだした!");
    battle.over = true;
    setStamp("run");
    showBattleResult();
  });
  $("btnBattleResult").addEventListener("click", ()=>{
    showScreen(battle && battle.rank ? "screen-rank" : battle && battle.tower ? "screen-tower" : "screen-battlemenu");
  });

  /* =========================================================
     オンライン対戦（Firebase の部屋を通して、2人が同時にコマンドを選ぶ）
     ・両方の端末で同じ計算をするため、battle.player は常にホスト、battle.enemy は常にゲスト。
       ゲストの端末では左右を入れ替えて、自分が右側に見えるようにする
     ・乱数は部屋の seed から作るので、同じコマンドなら両端末でまったく同じ結果になる
     ・Lv50ルールで戦い、経験値は入らない。勝敗だけ自分の子に記録する
     ========================================================= */
  const ONLINE_TURN_TIMEOUT_MS = 60 * 1000;
  let online = null; // { code, role, unsub, myMonId }

  // 相手に送るのは見た目とステータスだけ（名前の元になった本名・誕生日は送らない）
  function monSnapshot(m){
    return {
      id: m.id, nickname: m.nickname, level: m.level,
      body: m.body, hue: m.hue != null ? m.hue : null, color1: m.color1, color2: m.color2,
      individuality: m.individuality, individuality2: m.individuality2 != null ? m.individuality2 : null,
      rarity: rarityOf(m), baseStats: m.baseStats,
      outfit: m.outfit || null, fxPick: m.fxPick || null,
      colorOverride: m.colorOverride != null ? m.colorOverride : null
    };
  }
  function setBattleLayout(swapped, myRole){
    $("battleUra").classList.add("hidden"); // うら塔の ふしぎな ちから（塔の バトルだけ startBattle で だす）
    $("battleField").classList.toggle("swapped", !!swapped);
    if (!myRole) document.querySelectorAll(".fighter.me").forEach(el => el.classList.remove("me"));
    $("onlineBar").classList.toggle("hidden", !myRole);
  }
  function setOnlineStatus(text){ $("onlineStatus").textContent = text || ""; }

  function leaveOnlineBattle(){
    // 対戦が終わったあとに部屋を出る場合は、相手に「でた」と知らせる
    if (online && battle && battle.online){
      // 対戦の途中で出る場合は降参あつかい
      const opp = battle.online.role === "host" ? "guest" : "host";
      BMNet.endRoom(online.code, battle.over ? null : { winner: opp, reason: "run" }).catch(()=>{});
    }
    if (online && online.unsub) online.unsub();
    clearTimeout(online && online.timer);
    online = null;
    $("btnOnlineGiveUp").classList.add("hidden");
    if (battle) battle.online = null;
  }

  // オンラインの ctx（アイテムなしなら そうびの ちからを はずして けいさん。見た目は もとの まま 描く）
  function onlineCtx(m, rule){
    const sm = rule && rule.noItems ? Object.assign({}, m, { outfit: null, fxPick: null }) : m;
    return makeCtx(sm, effectiveStats(sm, VS_FLAT_LEVEL));
  }
  function onlineTeamLabel(side){
    const ob = battle.online, t = ob.teams[side];
    return t.length > 1 ? ` (${ob.idx[side] + 1}/${t.length})` : "";
  }
  function startOnlineBattle(room, role){
    const rule = Object.assign({ mode: "single", noItems: false }, room.rule || {});
    const teams = { host: room.host.team && room.host.team.length ? room.host.team : [room.host.mon],
                    guest: room.guest.team && room.guest.team.length ? room.guest.team : [room.guest.mon] };
    const hostMon = teams.host[0], guestMon = teams.guest[0];
    const hostCtx = onlineCtx(hostMon, rule);
    const guestCtx = onlineCtx(guestMon, rule);
    battle = {
      player: hostCtx, enemy: guestCtx, over: false, vsOwn: false,
      online: { role, turn: 1, resolving: false, sent: false, lastRoom: room, round: room.round || 1, rematchSent: false,
        rule, teams, idx: { host: 0, guest: 0 }, wins: { host: 0, guest: 0 } },
      rng: mulberry32(room.seed), swapped: role === "guest"
    };
    online.myTeamIds = teams[role].map(t => t.id);
    battle.onRoundEnd = onOnlineRoundEnd;
    sentInvite = null; // 対戦が始まったら、送ったおさそいは役目を終える
    const me = role === "host" ? "player" : "enemy";
    online.myMonId = (role === "host" ? hostMon : guestMon).id;
    $("rematchBox").classList.add("hidden");
    $("playerSvg").innerHTML = renderMonsterSvg(hostMon, 112);
    $("enemySvg").innerHTML = renderMonsterSvg(guestMon, 112);
    ["playerSvg","enemySvg"].forEach(id => $(id).classList.remove("fainted","attack-left","attack-right","hit-shake","level-up"));
    $("playerName").textContent = `${hostMon.nickname} Lv.${VS_FLAT_LEVEL}` + onlineTeamLabel("host");
    $("enemyName").textContent = `${guestMon.nickname} Lv.${VS_FLAT_LEVEL}` + onlineTeamLabel("guest");
    document.querySelector(".fighter.player").classList.toggle("me", me === "player");
    document.querySelector(".fighter.enemy").classList.toggle("me", me === "enemy");
    $("playerIndiv").textContent = "個性: " + indivName(hostMon);
    $("enemyIndiv").textContent = "個性: " + indivName(guestMon);
    $("battleLog").innerHTML = "";
    $("btnBattleResult").classList.add("hidden");
    setStamp(null);
    closeLevelUp();
    $("battleActions").style.display = "grid";
    $("rpsHint").classList.remove("hidden");
    setBattleLayout(role === "guest", role);
    $("onlineCode").textContent = online.code;
    logMsg((battle.online.round > 1 ? `${battle.online.round}せんめ ` : "") + `オンライン対戦 スタート! (Lv.${VS_FLAT_LEVEL}ルール・${ruleText(rule)})`);
    if (isTeamRule(rule)){
      const opp = role === "host" ? "guest" : "host";
      logMsg(`あいての チーム: ${teams[opp].map(t => t.nickname).join(" → ")}`);
    }
    setOnlineStatus("コマンドを えらんでね");
    setActionsEnabled(true);
    updateBars();
    showScreen("screen-battle");
    armTurnTimer();
  }

  function submitOnlineMove(cmd){
    const ob = battle.online;
    if (ob.sent || ob.resolving) return;
    ob.sent = true;
    setActionsEnabled(false);
    setOnlineStatus(`「${CMD[cmd].label}」を えらんだ! あいてを まっています…`);
    BMNet.submitMove(online.code, ob.turn, ob.role, cmd).catch(err => {
      console.warn(err);
      ob.sent = false;
      setActionsEnabled(true);
      setOnlineStatus("おくれなかった… もう一度えらんでね");
    });
  }

  function onRoomUpdate(room){
    if (!online) return;
    if (!room){ setOnlineStatus("部屋が なくなりました"); return; }
    // 待っている間（ホスト側）: ゲストが入ったら対戦開始
    if (!battle || !battle.online){
      if (room.status === "playing" && room.guest){
        closeOnlineModal();
        startOnlineBattle(room, online.role);
      }
      return;
    }
    const ob = battle.online;
    ob.lastRoom = room;
    // 次の試合が始まった
    if ((room.round || 1) > ob.round && room.status === "playing"){
      startOnlineBattle(room, ob.role);
      return;
    }
    if (battle.over){ updateRematch(room); return; }
    // KO以外の決着（にげた・時間切れ）
    if (room.result){
      finishOnline(room.result.winner, room.result.reason);
      return;
    }
    // 対戦の途中で相手が部屋を出た
    if (room.status === "ended"){
      finishOnline(ob.role, "left");
      return;
    }
    if (ob.resolving) return;
    const mv = (room.moves || {})[ob.turn] || {};
    const oppRole = ob.role === "host" ? "guest" : "host";
    if (mv.host && mv.guest){
      ob.resolving = true;
      clearTimeout(online.timer);
      setOnlineStatus("");
      runRound(mv.host, mv.guest);
    } else if (ob.sent && mv[oppRole] == null){
      setOnlineStatus("あいてを まっています…");
    } else if (!ob.sent && mv[oppRole] != null){
      setOnlineStatus("あいては もう えらんだよ! コマンドを えらんでね");
    }
  }

  function onOnlineRoundEnd(){
    const ob = battle && battle.online;
    if (!ob || battle.over) return;
    ob.turn++;
    ob.sent = false;
    ob.resolving = false;
    setOnlineStatus("コマンドを えらんでね");
    armTurnTimer();
    onRoomUpdate(ob.lastRoom); // 相手が先に次のコマンドを送っていた場合に備えて
  }

  // 相手が長い間えらばないときは、勝ちにして終われるようにする
  function armTurnTimer(){
    if (!online) return;
    clearTimeout(online.timer);
    $("btnOnlineGiveUp").classList.add("hidden");
    online.timer = setTimeout(()=>{
      if (battle && battle.online && !battle.over) $("btnOnlineGiveUp").classList.remove("hidden");
    }, ONLINE_TURN_TIMEOUT_MS);
  }
  $("btnOnlineGiveUp").addEventListener("click", ()=>{
    if (!battle || !battle.online || battle.over) return;
    const myRole = battle.online.role;
    BMNet.endRoom(online.code, { winner: myRole, reason: "timeout" }).catch(console.warn);
    finishOnline(myRole, "timeout");
  });

  function forfeitOnline(){
    const myRole = battle.online.role;
    const oppRole = myRole === "host" ? "guest" : "host";
    BMNet.endRoom(online.code, { winner: oppRole, reason: "run" }).catch(console.warn);
    finishOnline(oppRole, "run");
  }

  function checkEndOnline(){
    if (battle.over) return;
    const ob = battle.online;
    if (ob.pendingNext) return;
    const hostDown = battle.player.hp <= 0, guestDown = battle.enemy.hp <= 0;
    if (!hostDown && !guestDown) return;
    // 同時に倒れた場合はホストの負け扱いにせず、先に倒れた側＝HPが低い側の負けとする
    const winner = hostDown && guestDown ? (battle.player.hp >= battle.enemy.hp ? "host" : "guest")
                 : (guestDown ? "host" : "guest");
    const mode = ob.rule && ob.rule.mode;
    if (mode === "bo3"){
      ob.wins[winner]++;
      const loserSlot = winner === "host" ? "enemySvg" : "playerSvg";
      $(loserSlot).classList.add("fainted");
      logMsg(`${ob.idx.host + 1}せんめは ${(winner === "host" ? battle.player : battle.enemy).mon.nickname} の かち! （${ob.wins.host} - ${ob.wins.guest}）`);
      if (ob.wins[winner] >= 2) return finishOnline(winner, "ko");
      ob.pendingNext = ["host", "guest"];
      return;
    }
    if (mode === "kachinuki"){
      const downs = [];
      if (hostDown) downs.push("host");
      if (guestDown) downs.push("guest");
      const out = downs.filter(s => ob.idx[s] >= ob.teams[s].length - 1); // もう つぎの 子が いない
      downs.forEach(s => { $(s === "host" ? "playerSvg" : "enemySvg").classList.add("fainted"); logMsg(`${(s === "host" ? battle.player : battle.enemy).mon.nickname} は たおれた!`); });
      if (out.length === 2) return finishOnline(winner, "ko");
      if (out.length === 1) return finishOnline(out[0] === "host" ? "guest" : "host", "ko");
      ob.pendingNext = downs;
      return;
    }
    finishOnline(winner, "ko");
  }
  // 3たい3: ターンの おわりに つぎの 子を だす（両方の 端末で おなじ じゅんばんで けいさん）
  function nextOnlineMatch(){
    const ob = battle.online, sides = ob.pendingNext || [];
    ob.pendingNext = null;
    sides.forEach(side => {
      ob.idx[side]++;
      const mon = ob.teams[side][ob.idx[side]];
      const ctx = onlineCtx(mon, ob.rule);
      if (side === "host") battle.player = ctx; else battle.enemy = ctx;
      const svg = side === "host" ? "playerSvg" : "enemySvg";
      $(svg).innerHTML = renderMonsterSvg(mon, 112);
      $(svg).classList.remove("fainted", "attack-left", "attack-right", "hit-shake", "level-up");
      $(side === "host" ? "playerName" : "enemyName").textContent = `${mon.nickname} Lv.${VS_FLAT_LEVEL}` + onlineTeamLabel(side);
      $(side === "host" ? "playerIndiv" : "enemyIndiv").textContent = "個性: " + indivName(mon);
      logMsg(`${mon.nickname} が でてきた!`);
    });
    updateBars();
  }

  function finishOnline(winnerRole, reason){
    if (battle.over) return;
    battle.over = true;
    const ob = battle.online;
    const iWon = winnerRole === ob.role;
    const loserSlot = winnerRole === "host" ? "enemySvg" : "playerSvg";
    if (reason === "ko") $(loserSlot).classList.add("fainted");
    setStamp(iWon ? "win" : (reason === "run" ? "run" : "lose"));
    if (reason === "run") logMsg(iWon ? "あいてが にげだした!" : "にげだした…");
    else if (reason === "timeout") logMsg(iWon ? "あいてが いなくなったので かちになったよ" : "時間ぎれで まけになったよ");
    else if (reason === "left") logMsg("あいてが へやを でたので かちになったよ");
    else logMsg(iWon ? "オンライン対戦に かった!" : "オンライン対戦に まけてしまった…");
    // 勝敗は自分の子にだけ記録する
    (online.myTeamIds || [online.myMonId]).forEach(id => {
      const mine = state.monsters.find(m => m.id === id);
      if (mine){ if (iWon) mine.wins++; else mine.losses++; }
    });
    if (ob.rule && ob.rule.mode === "bo3" && reason === "ko") logMsg(`けっか ${ob.wins.host} - ${ob.wins.guest}`);
    // オンライン対戦では コインは もらえない（2026/12/07 から。なれあいで ふやせない ように）
    saveData();
    if (ob.role === "host" && reason === "ko") BMNet.finishRoom(online.code, null).catch(console.warn);
    setOnlineStatus("");
    clearTimeout(online.timer);
    $("btnOnlineGiveUp").classList.add("hidden");
    showBattleResult();
    // オンラインは「けっかへ」の代わりに、連戦するか部屋を出るかを選ぶ
    $("btnBattleResult").classList.add("hidden");
    showRematchBox(reason === "left");
  }

  /* ---------- 連戦 ---------- */
  function showRematchBox(opponentLeft){
    onlinePickId = state.monsters.some(m => m.id === online.myMonId) ? online.myMonId : (state.monsters[0] && state.monsters[0].id);
    renderPicker("rematchPicker");
    $("rematchBox").classList.remove("hidden");
    $("btnRematch").disabled = false;
    const team = battle.online && isTeamRule(battle.online.rule);
    $("btnRematch").textContent = team ? "おなじ チームで もういっかい!" : "この子で もういっかい!";
    $("rematchPicker").classList.toggle("hidden", !!team);
    $("rematchTitle").textContent = "もういっかい たたかう?";
    $("rematchStatus").textContent = "";
    if (opponentLeft) markOpponentLeft();
    else updateRematch(battle.online.lastRoom);
    // 下のタブに隠れないよう、連戦ボックスが見える位置までスクロール
    setTimeout(()=>$("rematchBox").scrollIntoView({behavior:"smooth", block:"center"}), 600);
  }
  function markOpponentLeft(){
    $("rematchTitle").textContent = "あいては へやを でました";
    $("rematchPicker").classList.add("hidden");
    $("btnRematch").classList.add("hidden");
    $("rematchStatus").textContent = "";
    $("btnLeaveRoom").textContent = "牧場へ もどる";
  }
  function updateRematch(room){
    if (!room || $("rematchBox").classList.contains("hidden")) return;
    const ob = battle.online;
    if (room.status === "ended"){ markOpponentLeft(); return; }
    const oppRole = ob.role === "host" ? "guest" : "host";
    const rm = room.rematch || {};
    if (rm.host && rm.guest){
      $("rematchStatus").textContent = "つぎの しあいを はじめるよ!";
      if (ob.role === "host") BMNet.startRematch(online.code, room).catch(console.warn);
    } else if (rm[ob.role]){
      $("rematchStatus").textContent = "あいての へんじを まっています…";
    } else if (rm[oppRole]){
      $("rematchStatus").textContent = "あいては もういっかい したいみたい!";
    }
  }
  $("btnRematch").addEventListener("click", ()=>{
    if (!battle || !battle.online || !online) return;
    let snaps;
    if (isTeamRule(battle.online.rule)){
      snaps = (online.myTeamIds || []).map(id => state.monsters.find(m => m.id === id)).filter(Boolean).map(monSnapshot);
      if (snaps.length !== 3){ showToast("チームの 子が いなくなったよ"); return; }
    } else {
      const me = pickedMon();
      if (!me){ showToast("たたかう仲間を えらんでね"); return; }
      snaps = [monSnapshot(me)];
      online.myMonId = me.id; online.myTeamIds = [me.id];
    }
    $("btnRematch").disabled = true;
    $("btnRematch").textContent = "じゅんび OK!";
    $("rematchPicker").classList.add("hidden");
    BMNet.requestRematch(online.code, battle.online.role, snaps).catch(err => {
      console.warn(err);
      $("btnRematch").disabled = false;
      $("btnRematch").textContent = "この子で もういっかい!";
      $("rematchPicker").classList.remove("hidden");
      showToast("おくれなかったよ。もう一度ためしてね");
    });
  });
  $("btnLeaveRoom").addEventListener("click", ()=>{
    leaveOnlineBattle();
    $("rematchBox").classList.add("hidden");
    $("btnRematch").classList.remove("hidden");
    $("btnLeaveRoom").textContent = "おわる";
    showScreen("screen-battlemenu");
  });

  /* ---------- バトルメニュー ---------- */
  function renderBattleMenu(){
    const has = state.monsters.length > 0;
    $("battleMenuEmpty").classList.toggle("hidden", has);
    $("battleMenuBody").classList.toggle("hidden", !has);
    if (!has) return;
    if (!state.monsters.some(m => m.id === selectedId)) selectedId = (favoriteMon() || state.monsters[0]).id;
    onlinePickId = selectedId;
    renderPicker("battlePicker", m => { selectedId = m.id; });
  }
  $("btnWildBattle").addEventListener("click", ()=>{
    if (!selectedId) return;
    startBattle();
    showScreen("screen-battle");
  });

  /* ---------- 仲間えらび（オンライン対戦・連戦で使う） ---------- */
  let onlinePickId = null;
  function renderPicker(containerId, onPick){
    const box = $(containerId);
    box.innerHTML = "";
    // お気に入りの子を左に
    favoritesFirst(state.monsters).forEach(m => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pick" + (m.id === onlinePickId ? " on" : "");
      b.setAttribute("aria-pressed", m.id === onlinePickId ? "true" : "false");
      b.innerHTML = `${isFavorite(m) ? `<span class="fav-badge small">${HEART_SVG}</span>` : ""}${renderMonsterSvg(m, 56)}<span class="pick-name">${escapeHtml(m.nickname)}</span>`;
      b.addEventListener("click", () => {
        onlinePickId = m.id;
        box.querySelectorAll(".pick").forEach(el => { el.classList.remove("on"); el.setAttribute("aria-pressed","false"); });
        b.classList.add("on"); b.setAttribute("aria-pressed","true");
        if (onPick) onPick(m);
      });
      box.appendChild(b);
    });
    const on = box.querySelector(".pick.on");
    if (on) on.scrollIntoView({block:"nearest", inline:"center"});
  }
  function pickedMon(){ return state.monsters.find(m => m.id === onlinePickId); }

  /* ---------- オンライン対戦の ルール（ホストが きめる） ----------
     mode: single（1たい1）／ kachinuki（3たい3 かちぬき）／ bo3（3たい3 2ほんせんしゅ）
     noItems: そうびの ちから（ステータス・とくべつ）を つかわない（見た目は そのまま） */
  const ONLINE_MODES = {
    single:    { label: "1たい1", desc: "1ぴきどうしで しょうぶ" },
    kachinuki: { label: "3たい3 かちぬき", desc: "たおされたら つぎの子。かった子は HPが へったまま つづける。さきに 3びき たおしたら かち" },
    bo3:       { label: "3たい3 2ほんせんしゅ", desc: "1ぴきめどうし・2ひきめどうし…と HP まんたんで たたかい、さきに 2かい かったら かち" }
  };
  let onlineRule = { mode: "single", noItems: false };
  let onlineRuleLocked = false;   // へやに はいる がわは へやの ルールに あわせる（かえられない）
  let onlineTeam = [];            // 3たい3 で えらんだ じゅん（id）
  function isTeamRule(rule){ return !!(rule && rule.mode && rule.mode !== "single"); }
  function ruleText(rule){ rule = rule || {}; return (ONLINE_MODES[rule.mode] || ONLINE_MODES.single).label + (rule.noItems ? "・アイテムなし" : ""); }
  function renderOnlineRule(){
    $("ruleModes").innerHTML = Object.keys(ONLINE_MODES).map(k => `<button type="button" class="rule-mode${onlineRule.mode === k ? " on" : ""}" data-mode="${k}" ${onlineRuleLocked ? "disabled" : ""}>${ONLINE_MODES[k].label}</button>`).join("");
    $("ruleNoItems").checked = !!onlineRule.noItems;
    $("ruleNoItems").disabled = onlineRuleLocked;
    $("ruleNote").textContent = (onlineRuleLocked ? "この へやの ルール: " + ruleText(onlineRule) + " ／ " : "") + (ONLINE_MODES[onlineRule.mode] || ONLINE_MODES.single).desc
      + (onlineRule.noItems ? "（そうびの ちからは つかわない）" : "");
    renderOnlinePicker();
  }
  $("ruleModes").addEventListener("click", e => {
    const b = e.target.closest(".rule-mode");
    if (!b || b.disabled) return;
    onlineRule = Object.assign({}, onlineRule, { mode: b.dataset.mode });
    renderOnlineRule();
  });
  $("ruleNoItems").addEventListener("change", () => { if (!onlineRuleLocked) onlineRule = Object.assign({}, onlineRule, { noItems: $("ruleNoItems").checked }); renderOnlineRule(); });
  // あいことばを 4けた いれたら へやの ルールを よみこむ
  $("inputRoomCode").addEventListener("input", () => {
    const code = $("inputRoomCode").value.replace(/[^0-9]/g, "");
    if (code.length !== 4){ if (onlineRuleLocked && !(onlineFriend && onlineFriend.mode === "join")){ onlineRuleLocked = false; renderOnlineRule(); } return; }
    BMNet.getRoom(code).then(r => {
      if (!r || r.status !== "waiting" || $("inputRoomCode").value.replace(/[^0-9]/g, "") !== code) return;
      onlineRule = Object.assign({ mode: "single", noItems: false }, r.rule || {});
      onlineRuleLocked = true;
      renderOnlineRule();
    }).catch(() => {});
  });
  function renderOnlinePicker(){
    if (!isTeamRule(onlineRule)){ $("onlinePickLabel").textContent = "たたかう仲間を えらんでね"; renderPicker("onlinePicker"); return; }
    onlineTeam = onlineTeam.filter(id => state.monsters.some(m => m.id === id));
    $("onlinePickLabel").textContent = `ちがう子を 3びき えらんでね（えらんだ じゅんに でるよ。あいてには はじまるまで ないしょ） ${onlineTeam.length}/3`;
    const box = $("onlinePicker");
    box.innerHTML = favoritesFirst(state.monsters).map(m => {
      const order = onlineTeam.indexOf(m.id);
      const dup = order < 0 && onlineTeam.some(id => charKey(state.monsters.find(x => x.id === id)) === charKey(m));
      return `<button type="button" class="pick${order >= 0 ? " on" : ""}${dup ? " ng" : ""}" data-id="${m.id}" ${dup ? "disabled" : ""}>
        ${order >= 0 ? `<span class="pick-order">${order + 1}</span>` : ""}${isFavorite(m) ? `<span class="fav-badge small">${HEART_SVG}</span>` : ""}
        ${renderMonsterSvg(m, 56)}<span class="pick-name">${escapeHtml(m.nickname)}</span>${dup ? `<span class="pick-ng">おなじ子</span>` : ""}</button>`;
    }).join("");
  }
  $("onlinePicker").addEventListener("click", e => {
    if (!isTeamRule(onlineRule)) return; // 1たい1 は renderPicker の しくみで えらぶ
    const b = e.target.closest(".pick");
    if (!b || b.disabled) return;
    const id = b.dataset.id, i = onlineTeam.indexOf(id);
    if (i >= 0) onlineTeam.splice(i, 1);
    else if (onlineTeam.length < 3) onlineTeam.push(id);
    else showToast("3びき まで だよ（はずしたい子を もう一度 タップ）");
    renderOnlinePicker();
  });
  // いまの ルールで たたかう チーム（スナップショット）。たりなければ null
  function pickedTeamSnaps(){
    if (!isTeamRule(onlineRule)){ const me = pickedMon(); return me ? [monSnapshot(me)] : null; }
    if (onlineTeam.length !== 3){ showToast("3びき えらんでね"); return null; }
    return onlineTeam.map(id => monSnapshot(state.monsters.find(m => m.id === id)));
  }

  /* ---------- オンライン対戦: 部屋を作る／入るモーダル ---------- */
  // フレンド対戦のとき: { friendUid, name, mode: "invite"（さそう）| "join"（おさそいを受ける）, room }
  let onlineFriend = null;
  let sentInvite = null; // 自分が送ったおさそい { uid, room }
  function openOnlineModal(opts){
    if (!window.BMNet){ showToast("オンラインにつながっていないよ"); return; }
    onlineFriend = opts && opts.friendUid ? opts : null;
    if (!state.monsters.length){ showToast("まず「生み出す」で仲間を迎えてね"); return; }
    onlinePickId = state.monsters.some(m => m.id === selectedId) ? selectedId
      : (favoriteMon() || state.monsters[0]).id;
    onlineRuleLocked = false;
    if (!onlineFriend || onlineFriend.mode !== "join") onlineRule = Object.assign({ mode: "single", noItems: false }, state.onlineRule || {});
    renderOnlineRule();
    // おさそいを うけた ときは へやの ルールに あわせる
    if (onlineFriend && onlineFriend.mode === "join" && onlineFriend.room){
      onlineRuleLocked = true; renderOnlineRule();
      BMNet.getRoom(onlineFriend.room).then(r => { if (r){ onlineRule = Object.assign({ mode: "single", noItems: false }, r.rule || {}); renderOnlineRule(); } }).catch(() => {});
    }
    $("onlineTitle").textContent = onlineFriend ? `${onlineFriend.name}と たいせん` : "オンラインで たいせん";
    $("onlineFriend").classList.toggle("hidden", !onlineFriend);
    if (onlineFriend) $("btnFriendGo").textContent = onlineFriend.mode === "join" ? "この仲間で たいせん!" : "この仲間で さそう";
    $("onlineWaitNote").textContent = "あいてに この合言葉を つたえてね";
    $("onlineStart").classList.toggle("hidden", !!onlineFriend);
    $("onlineWaiting").classList.add("hidden");
    $("inputRoomCode").value = "";
    $("onlineModal").classList.remove("hidden");
  }
  function closeOnlineModal(){ $("onlineModal").classList.add("hidden"); }
  function cancelWaiting(){
    if (sentInvite){ BMNet.clearInvite(sentInvite.uid).catch(()=>{}); sentInvite = null; }
    if (online && (!battle || !battle.online)){
      if (online.unsub) online.unsub();
      BMNet.endRoom(online.code, null).catch(()=>{});
      online = null;
    }
    closeOnlineModal();
  }
  $("btnOnline").addEventListener("click", openOnlineModal);
  $("closeOnlineModal").addEventListener("click", cancelWaiting);
  $("btnOnlineCancelWait").addEventListener("click", cancelWaiting);
  $("onlineModal").addEventListener("click", e => { if (e.target.id === "onlineModal") cancelWaiting(); });

  $("btnCreateRoom").addEventListener("click", async ()=>{
    if (onlineRuleLocked){ onlineRuleLocked = false; renderOnlineRule(); }
    const team = pickedTeamSnaps();
    if (!team){ if (!isTeamRule(onlineRule)) showToast("たたかう仲間を えらんでね"); return; }
    const btn = $("btnCreateRoom");
    btn.disabled = true;
    try{
      leaveOnlineBattle();
      state.onlineRule = Object.assign({}, onlineRule); saveData();
      const code = await BMNet.createRoom(team, onlineRule);
      online = { code, role: "host", myMonId: team[0].id, myTeamIds: team.map(t => t.id), unsub: null, timer: null };
      online.unsub = BMNet.watchRoom(code, onRoomUpdate);
      $("roomCodeBig").textContent = code;
      $("onlineStart").classList.add("hidden");
      $("onlineWaiting").classList.remove("hidden");
    }catch(err){
      console.warn(err);
      showToast(err.message || "部屋を作れなかったよ");
    }finally{ btn.disabled = false; }
  });

  $("btnJoinRoom").addEventListener("click", async ()=>{
    const code = $("inputRoomCode").value.replace(/[^0-9]/g, "");
    if (code.length !== 4){ showToast("4けたの合言葉を入れてね"); return; }
    if (!onlineRuleLocked){ showToast("へやを さがしています… もう一度 おしてね"); return; }
    const team = pickedTeamSnaps();
    if (!team) return;
    const btn = $("btnJoinRoom");
    btn.disabled = true;
    try{
      leaveOnlineBattle();
      online = { code, role: "guest", myMonId: team[0].id, myTeamIds: team.map(t => t.id), unsub: null, timer: null };
      await BMNet.joinRoom(code, team);
      online.unsub = BMNet.watchRoom(code, onRoomUpdate);
    }catch(err){
      console.warn(err);
      online = null;
      showToast(err.message || "部屋に入れなかったよ");
    }finally{ btn.disabled = false; }
  });

  /* ---------- アカウント（ログインとクラウド保存） ---------- */
  function renderAccount(){
    const box = $("accountBox");
    if (!window.BMNet){ box.classList.add("hidden"); return; }
    box.classList.remove("hidden");
    const u = BMNet.user;
    if (!u){
      $("accountStatus").textContent = "つないでいます…";
      $("btnGoogleLogin").classList.add("hidden");
      $("btnLogout").classList.add("hidden");
      return;
    }
    if (u.isAnonymous){
      $("accountStatus").textContent = "ゲスト（この端末だけに保存）";
      $("accountNote").textContent = "Googleでログインすると、機種変更しても牧場を引き継げるよ";
      $("btnGoogleLogin").classList.remove("hidden");
      $("btnLogout").classList.add("hidden");
    } else {
      $("accountStatus").textContent = u.google ? `${u.name} でログイン中` : `ひきつぎコード ${u.transfer || ""} で ほぞん中`;
      $("accountNote").textContent = u.google ? "牧場はクラウドに保存されています。どの端末でも同じGoogleでログインすれば続きから遊べるよ"
        : "牧場はクラウドに保存されています。ほかの端末では ひきつぎコードと パスワードで もどせるよ";
      $("btnGoogleLogin").classList.add("hidden");
      $("btnLogout").classList.remove("hidden");
    }
  }

  /* データを まもろう: まだ Google・ひきつぎコードで まもって いない 人に、仲間が 3びき いじょう できたら 1日1かい あんない */
  function renderProtectNag(){
    const el = $("protectNag");
    if (!el) return;
    const u = window.BMNet && BMNet.user;
    const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const show = !!(u && u.isAnonymous && !u.transfer && state.monsters.length >= 3 && state.protectNagDay !== today);
    el.classList.toggle("hidden", !show);
  }
  $("btnProtectGo").addEventListener("click", () => { openSettings(); setTimeout(() => $("setDataBox").scrollIntoView({ block: "center" }), 100); });
  $("btnProtectLater").addEventListener("click", () => {
    const d = new Date(); state.protectNagDay = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; saveData(); renderProtectNag();
  });

  // ログインしたら、クラウドのデータと端末のデータを突き合わせる
  async function syncWithCloud(user){
    cloudReady = false;
    renderAccount();
    let cloud = null;
    try{ cloud = await BMNet.loadCloud(); }
    catch(err){ console.warn("[cloud] load failed", err); renderAccount(); return; }
    if (cloud && cloud.state){
      const cloudState = normalizeState(cloud.state);
      const localBelongsHere = state.cloudUid === user.uid;
      let useCloud;
      if (localBelongsHere || state.monsters.length === 0){
        useCloud = (cloud.savedAt || 0) > (state.savedAt || 0) || state.monsters.length === 0;
      } else {
        // この端末のデータは別のアカウントのもの: どちらを使うか本人に聞く
        useCloud = confirm(
          `このアカウントには ${cloudState.monsters.length}ひき の牧場が保存されています。\n` +
          `OK: そのデータを読み込む（この端末の ${state.monsters.length}ひき は置きかわります）\n` +
          `キャンセル: この端末のデータを使う（クラウドの牧場は上書きされます）`);
      }
      if (useCloud) applyState(cloudState);
    }
    state.cloudUid = user.uid;
    cloudReady = true;
    saveData();
    flushCloudSave();
    renderAccount();
    renderProtectNag();
  }
  function applyState(next){
    state = next;
    selectedId = state.monsters[0] ? state.monsters[0].id : null;
    renderTitleHero();
    const active = document.querySelector(".screen.active");
    if (active && (active.id === "screen-home" || active.id === "screen-create")) showScreen(active.id);
    showToast("クラウドの牧場を 読みこんだよ");
    if ($("titleScreen").classList.contains("hidden")) grantPastMaxRewards();
    // クラウドの牧場にプレイヤー名があれば、名前の入力はいらない
    if (state.playerName && nameRequired) closeNameModal();
  }

  $("btnGoogleLogin").addEventListener("click", async ()=>{
    try{
      const r = await BMNet.signInWithGoogle();
      if (!r.switched){
        // 同じアカウントにGoogleがついただけ: データはそのまま
        renderAccount();
        showToast("Googleアカウントとつながったよ!");
      }
      // 別のアカウントに切り替わった場合は onAuth → syncWithCloud が動く
    }catch(err){
      console.warn(err);
      if (err && err.code === "auth/popup-closed-by-user") return;
      showToast("ログインできなかったよ");
    }
  });
  // ログアウト: クラウドに ほぞん してから この端末の 牧場を けす（のこすと 新しい ゲストに おなじ 牧場が うつり、ランキングに ふえてしまう）
  $("btnLogout").addEventListener("click", async ()=>{
    if (!confirm("ログアウトしますか?\nこの端末の牧場は けされて、さいしょから に なります。\n（クラウドに ほぞん されているので、おなじ Google で ログインすれば もどります）")) return;
    clearTimeout(cloudTimer);
    try{
      if (cloudReady) await BMNet.saveCloud(JSON.stringify(state), state.savedAt);
    }catch(err){
      console.warn(err);
      if (!confirm("クラウドに ほぞん できなかったよ。それでも ログアウトする?（さいごの へんこうが きえるかも）")) return;
    }
    dataWiped = true; cloudReady = false;
    localStorage.removeItem(STORAGE_KEY);
    await BMNet.signOut();
    location.reload();
  });

  /* =========================================================
     コインと衣装ガチャ・きせかえ
     ========================================================= */
  function addCoins(n){
    state.coins = (state.coins || 0) + n;
    if (battle) logMsg(`コイン +${n} (もちコイン ${state.coins})`);
    setTimeout(()=>sfx("coin"), 700); // 勝ち負けの音のあとに鳴らす
  }
  // 衣装の見本として使うモンスター（お気に入り → 選択中 → 最初の子 → 見本用）
  const MANNEQUIN = generateMonster("mannequin", "2000-01-01");
  function previewMon(){
    return favoriteMon() || state.monsters.find(m => m.id === selectedId) || state.monsters[0] || MANNEQUIN;
  }
  // 衣装だけを着せた見た目（持ち物一覧の見本）
  function wearing(mon, itemId){
    const it = BMOutfits.BY_ID[itemId];
    return Object.assign({}, mon, { outfit: it && it.slot ? { [it.slot]: it.id } : {} });
  }
  // アイテムの見た目: イラストがあれば画像、どうぐはアイコン、それ以外は見本の子が着た姿
  function itemVisual(it, size, cls){
    if (it.icon) return `<img class="${cls}" src="${it.icon}" alt="" loading="lazy">`;
    if (it.drawIcon) return `<span class="${cls} icon-svg">${it.drawIcon()}</span>`;
    // 服は シャツの形で 切りぬいた 絵にする
    if (it.clothes){
      const cid = "shirt" + (svgRenderSeq++);
      const shirt = "M30 28 L48 20 Q60 28 72 20 L90 28 L106 48 L90 56 L88 104 L32 104 L30 56 L14 48 Z";
      return `<span class="${cls} icon-svg"><svg viewBox="0 0 120 120" width="${size}" height="${size}"><defs><clipPath id="${cid}"><path d="${shirt}"/></clipPath></defs>
        ${it.drawBack ? `<g class="outfit">${it.drawBack()}</g>` : ""}<g ${it.drawBack ? 'transform="translate(14 22) scale(.76)"' : ""}><g clip-path="url(#${cid})">${it.draw(it.drawBack ? 70 : 50)}</g><path d="${shirt}" fill="none" stroke="#43305e" stroke-width="3" stroke-linejoin="round"/></g></svg></span>`;
    }
    // うしろの 絵が ある そうび（おまつり SSR）は、いっしょに ならべて 見せる
    if (it.drawBack){
      const front = it.slot === "feet" ? `<g transform="translate(-15 -24) scale(1.25)">${it.draw(98, 18)}</g>` : `<g transform="translate(${it.slot === "face" ? "22 26) scale(1.2" : "-76 -72) scale(1.6"})">${it.draw(30)}</g>`;
      return `<span class="${cls} icon-svg"><svg viewBox="0 0 120 120" width="${size}" height="${size}"><g class="outfit outfit-${it.slot}">${it.drawBack()}${front}</g></svg></span>`;
    }
    // イラストがない衣装は、衣装の絵だけを描いて、あとで fitItemIcons で大きさを合わせる
    return `<span class="${cls} icon-svg"><svg class="fit-item" viewBox="0 0 120 120" width="${size}" height="${size}"><g class="outfit outfit-${it.slot}">${it.draw(30)}</g></svg></span>`;
  }
  // 衣装だけの絵を、ちょうど収まるように拡大する（表示されてからでないと大きさが測れない）
  function fitItemIcons(root){
    root.querySelectorAll("svg.fit-item").forEach(svg => {
      const bb = svg.getBBox();
      if (!bb.width || !bb.height) return;
      const side = Math.max(bb.width, bb.height) + 8;
      svg.setAttribute("viewBox", `${(bb.x + bb.width/2 - side/2).toFixed(1)} ${(bb.y + bb.height/2 - side/2).toFixed(1)} ${side.toFixed(1)} ${side.toFixed(1)}`);
      svg.classList.remove("fit-item");
    });
  }
  /* ---------- こせいの たね（2026/12/10） ----------
     2しゅるい：N「こせいの たね」＝ ぜんぶの 個性から ランダム／SSR「○○の たね」＝ その個性に なる
     ガチャから でる SSR は 6つだけで、3日ごとに いれかわる（日づけで きまるので だれでも おなじ）。もっている数は state.wardrobe */
  const SEED_PICK_DAYS = 3, SEED_PICK_COUNT = 6, SEED_PICK_START = Date.UTC(2026, 11, 10);
  function seedPeriod(){
    const d = new Date();
    return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - SEED_PICK_START) / 86400000 / SEED_PICK_DAYS);
  }
  // period 回目の SSR 6つ。ひとまわり（4回＝12日）で ぜんぶの 個性が 1どは SSR に なる。さいごの 回の たりない ぶんは はじめから たす
  function seedLineup(period){
    const n = INDIVIDUALITIES.length, rounds = Math.ceil(n / SEED_PICK_COUNT);
    const cycle = Math.floor(period / rounds), at = (period - cycle * rounds) * SEED_PICK_COUNT;
    const rng = makeRng("seedpick|" + cycle), order = INDIVIDUALITIES.map((_, i) => i);
    for (let i = n - 1; i > 0; i--){ const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return Array.from({ length: SEED_PICK_COUNT }, (_, k) => order[(at + k) % n]);
  }
  let seedNow = null;
  // いまの 回の 6つだけ ガチャに いれる（のこりは series "seed_off"。もっている たねは いつでも つかえる）。いれかわったら true
  function refreshSeeds(){
    setupSeeds();
    const p = seedPeriod();
    if (seedNow === p) return false;
    const changed = seedNow !== null;
    seedNow = p;
    const ssr = seedLineup(p);
    INDIVIDUALITIES.forEach((_, i) => { BMOutfits.BY_ID["seed_" + i].series = ssr.includes(i) ? "seed" : "seed_off"; });
    return changed;
  }
  function seedEndText(){
    const end = new Date(SEED_PICK_START + ((seedNow + 1) * SEED_PICK_DAYS - 1) * 86400000);
    return `${end.getUTCMonth() + 1}月${end.getUTCDate()}日`;
  }
  function seedPickText(){
    return `いまの SSR（${seedEndText()}まで）<br><b>${seedLineup(seedNow).map(i => INDIVIDUALITIES[i].name).join("・")}</b>`;
  }
  const SEED_CAT_COLOR = { atk: "#ff8f6b", def: "#8fb8ff", heal: "#7fdca4", foe: "#b48cff" };
  function seedIcon(color, mark){
    return `<svg viewBox="0 0 120 120"><g stroke="#43305e" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
      <path d="M60 40 Q58 26 62 16" fill="none"/><path d="M61 24 Q44 24 38 10 Q56 6 61 24 Z" fill="#8fe0a4"/><path d="M62 20 Q66 4 84 6 Q82 22 62 20 Z" fill="#8fe0a4"/>
      <path d="M60 38 Q94 50 90 82 Q84 110 60 112 Q36 110 30 82 Q26 50 60 38 Z" fill="${color}"/></g>
      <path d="M42 70 Q42 56 54 51" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>
      <text x="60" y="92" font-size="${mark.length > 1 ? 24 : 34}" font-weight="900" text-anchor="middle" fill="#43305e" font-family="sans-serif">${mark}</text></svg>`;
  }
  let seedsReady = false;
  function setupSeeds(){
    if (seedsReady || !window.BMOutfits) return;
    seedsReady = true;
    const add = it => { it = Object.assign({ slot: null, kind: "consumable", series: "seed", icon: null }, it); BMOutfits.ITEMS.push(it); BMOutfits.BY_ID[it.id] = it; };
    add({ id: "seed_n", rarity: "N", name: "こせいの たね", seed: { random: true }, desc: "どの個性に なるかは おたのしみ", drawIcon: () => seedIcon("#ffe9b0", "?") });
    INDIVIDUALITIES.forEach((ind, i) => add({ id: "seed_" + i, rarity: "SSR", series: "seed_off", name: ind.name + "の たね", seed: { indiv: i }, desc: ind.desc,
      drawIcon: () => seedIcon(SEED_CAT_COLOR[skillCat(ind).id] || "#ffd0e2", ind.name.slice(0, 1)) }));
  }
  let gachaSeries = "cute";
  function gachaCost(){ return BMOutfits.GACHAS[gachaSeries].cost; }
  let shopOpen = false;
  // ナビの「ガチャ＆ショップ」から えらぶ
  document.querySelectorAll("#gsMenu [data-gs]").forEach(b => b.addEventListener("click", ()=>{
    shopOpen = b.dataset.gs === "shop";
    showScreen("screen-gacha");
  }));
  document.addEventListener("click", e => {
    if (!e.target.closest("#gsMenu") && !e.target.closest("#tabGacha")) $("gsMenu").classList.add("hidden");
  });
  document.querySelectorAll(".gacha-tabs:not(.skill-tabs) .gacha-tab[data-series]").forEach(b => b.addEventListener("click", ()=>{
    shopOpen = false;
    gachaSeries = b.dataset.series;
    renderGacha();
  }));

  /* ---------- ショップ（ナビ右はし「ガチャ＆ショップ」から ひらく。2026/12/10） ----------
     ・いしょう：ガチャの N・R・SR を えらんで かえる（SSR は うらない＝ガチャ・塔・レイドの たのしみ）
     ・きょうの おかいどく：毎日 1つ、いしょうが 3わりびき（日づけで きまる。だれでも おなじ）
     ・どうぐ：けいけんちキャンディ・レベルアップだま（1日 3こまで） */
  const SHOP_PRICE = { N: 100, R: 300, SR: 1000 };
  const SHOP_DEAL_RATE = 0.7;
  // とくべつな たまご（かずの せいげんは なし）
  const SHOP_EGGS = [
    { id: "kira", name: "キラの たまご",     price: 1000, text: "かならず キラが うまれる" },
    { id: "gold", name: "ゴールドの たまご", price: 2000, text: "かならず ゴールドが うまれる" }
  ];
  function rareEggIcon(kind){
    const c = kind === "gold" ? ["#ffe27a", "#f4b400"] : ["#e8f4ff", "#9fc8ff"];
    return `<span class="shop-img icon-svg"><svg viewBox="0 0 24 30" width="56" height="56" aria-hidden="true"><defs><linearGradient id="reg-${kind}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient></defs>
      <path d="M12 2C6.5 2 3 11 3 18a9 9 0 0 0 18 0C21 11 17.5 2 12 2z" fill="url(#reg-${kind})" stroke="#43305e" stroke-width="2"/>
      <path d="M8 9 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1z M16 17 l.8 1.6 1.6.8 -1.6.8 -.8 1.6 -.8 -1.6 -1.6 -.8 1.6 -.8z" fill="#fff"/></svg></span>`;
  }
  function shopEggCard(e){
    const have = (state.rareEggs && state.rareEggs[e.id]) || 0;
    return `<button type="button" class="shop-item shop-egg ${e.id}" data-egg="${e.id}">
      ${rareEggIcon(e.id)}
      <span class="shop-name">${e.name}</span>
      <span class="shop-price"><i class="coin" aria-hidden="true"></i>${e.price}</span>
      <small>${e.text}</small><small>もっている数 ${have}</small>
    </button>`;
  }
  // てんせいの ほし（2026/12/10）：ノーマル→キラ・キラ→ゴールド。Lv.MAX の子だけ。Lv1 に もどって そだてなおし
  // （すきな子を えらべるぶん、とくべつな たまご より たかい）
  const SHOP_REBORN = [
    { id: "kira", name: "てんせいの ほし（キラ）",     price: 2000, from: "normal", text: "ノーマルの子を キラに" },
    { id: "gold", name: "てんせいの ほし（ゴールド）", price: 4000, from: "kira",   text: "キラの子を ゴールドに" }
  ];
  function rebornIcon(kind){
    const c = kind === "gold" ? ["#fff6c2", "#f4b400"] : ["#ffffff", "#b9a8ff"];
    return `<span class="shop-img icon-svg"><svg viewBox="0 0 40 40" width="56" height="56" aria-hidden="true"><defs><linearGradient id="rbs-${kind}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient></defs>
      <circle cx="20" cy="21" r="16" fill="none" stroke="${c[1]}" stroke-width="2.4" stroke-dasharray="5 4" opacity=".8"/>
      <path d="M20 5 L24.2 15 L35 15.8 L26.8 22.8 L29.4 33.4 L20 27.6 L10.6 33.4 L13.2 22.8 L5 15.8 L15.8 15 Z" fill="url(#rbs-${kind})" stroke="#43305e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M17 18 q3 -3 6 0" fill="none" stroke="#43305e" stroke-width="1.6" stroke-linecap="round"/></svg></span>`;
  }
  function rebornHave(id){ return (state.reborn && state.reborn[id]) || 0; }
  function shopRebornCard(r){
    return `<button type="button" class="shop-item shop-reborn ${r.id}" data-reborn="${r.id}">
      ${rebornIcon(r.id)}
      <span class="shop-name">${r.name}</span>
      <span class="shop-price"><i class="coin" aria-hidden="true"></i>${r.price}</span>
      <small>Lv.MAX の ${r.text}（Lv.1 に もどる）</small><small>もっている数 ${rebornHave(r.id)}</small>
    </button>`;
  }
  // てんせい：レアを 1つ あげて Lv1 から そだてなおし（なまえ・見た目・個性・そうびは そのまま。Lv50 ごほうびは 1かいきり）
  function rebornMonster(mon, to){
    mon.rarity = to;
    mon.level = 1; mon.exp = 0;
    grantRareIndividuality(mon);
    mon.reborn = (mon.reborn || 0) + 1;
  }
  const SHOP_TOOLS = [
    { id: "expcandy", price: 80 },
    { id: "levelorb", price: 300, perDay: 3 }
  ];
  function shopWearables(){
    return BMOutfits.ITEMS.filter(it => it.slot && it.kind !== "consumable" && SHOP_PRICE[it.rarity]
      && ["cute", "cool", "mamori", "matsuri"].some(s => BMOutfits.inSeries(it, s)));
  }
  function shopDeal(){
    const list = shopWearables().slice().sort((a, b) => a.id < b.id ? -1 : 1);
    if (!list.length) return null;
    return list[xmur3("shop|" + todayKey())() % list.length];
  }
  function shopPriceOf(it){
    const base = SHOP_PRICE[it.rarity] || 0;
    const deal = shopDeal();
    return deal && deal.id === it.id ? Math.round(base * SHOP_DEAL_RATE) : base;
  }
  function shopBoughtToday(id){ return state.shopBuy && state.shopBuy.day === todayKey() ? (state.shopBuy.n[id] || 0) : 0; }
  function shopCard(it, price, opts){
    opts = opts || {};
    const owned = !!it.slot && !!state.wardrobe[it.id]; // どうぐは なんこでも かえる
    const left = opts.perDay ? opts.perDay - shopBoughtToday(it.id) : null;
    const can = !owned && (left == null || left > 0);
    return `<button type="button" class="shop-item${owned ? " owned" : ""}${opts.deal ? " deal" : ""}" data-id="${it.id}" ${can ? "" : "disabled"}>
      ${itemVisual(it, 56, "shop-img")}
      <span class="shop-name">${rarityChip(it.rarity)} ${escapeHtml(it.name)}</span>
      <span class="shop-price">${owned ? "もってるよ" : `<i class="coin" aria-hidden="true"></i>${price}`}${opts.deal && !owned ? ` <s>${SHOP_PRICE[it.rarity]}</s>` : ""}</span>
      ${left != null ? `<small>きょう あと ${Math.max(0, left)}こ</small>` : (it.kind === "consumable" ? `<small>もっている数 ${state.wardrobe[it.id] || 0}</small>` : "")}
    </button>`;
  }
  function renderShop(){
    const box = $("shopBox");
    const deal = shopDeal();
    const tools = SHOP_TOOLS.map(t => ({ t, it: BMOutfits.BY_ID[t.id] })).filter(x => x.it);
    const RANK = { N: 0, R: 1, SR: 2 };
    const wear = shopWearables().filter(it => !state.wardrobe[it.id]).sort((a, b) => RANK[a.rarity] - RANK[b.rarity]);
    box.innerHTML = `
      <p class="mini hint">コインで いしょうや どうぐを えらんで かえるよ（SSR は ガチャ・塔・レイドで ゲットしてね）</p>
      ${deal ? `<h3 class="shop-head">きょうの おかいどく <small>3わりびき・日づけが かわると いれかわる</small></h3><div class="shop-grid">${shopCard(deal, shopPriceOf(deal), { deal: true })}</div>` : ""}
      <h3 class="shop-head">とくべつな たまご <small>「生み出す」で えらんで つかう</small></h3>
      <div class="shop-grid">${SHOP_EGGS.map(shopEggCard).join("")}</div>
      <h3 class="shop-head">てんせい <small>「くわしく」→「どうぐ」で つかう</small></h3>
      <div class="shop-grid">${SHOP_REBORN.map(shopRebornCard).join("")}</div>
      <h3 class="shop-head">どうぐ</h3>
      <div class="shop-grid">${tools.map(x => shopCard(x.it, x.t.price, { perDay: x.t.perDay })).join("")}</div>
      <h3 class="shop-head">いしょう <small>まだ もっていない ${wear.length}こ</small></h3>
      <div class="shop-grid">${wear.map(it => shopCard(it, shopPriceOf(it))).join("") || `<p class="mini">ぜんぶ もってるよ!</p>`}</div>`;
    fitItemIcons(box);
  }
  $("shopBox").addEventListener("click", e => {
    const b = e.target.closest(".shop-item");
    if (!b || b.disabled) return;
    if (b.dataset.reborn){
      const r = SHOP_REBORN.find(x => x.id === b.dataset.reborn);
      if (state.coins < r.price){ sfx("error"); showToast(`コインが たりないよ (あと ${r.price - state.coins})`); return; }
      if (!confirm(`${r.name} を ${r.price}コインで かう?
（${r.text}。Lv.1 に もどって そだてなおしに なるよ）`)) return;
      state.coins -= r.price;
      state.reborn = state.reborn || {};
      state.reborn[r.id] = rebornHave(r.id) + 1;
      saveData();
      sfx("coin");
      showToast(`${r.name}を かった!「くわしく」→「どうぐ」で つかえるよ`);
      renderGacha();
      return;
    }
    if (b.dataset.egg){
      const egg = SHOP_EGGS.find(x => x.id === b.dataset.egg);
      if (state.coins < egg.price){ sfx("error"); showToast(`コインが たりないよ (あと ${egg.price - state.coins})`); return; }
      if (!confirm(`${egg.name} を ${egg.price}コインで かう?\n（${egg.text}。「生み出す」で えらんで つかうよ）`)) return;
      state.coins -= egg.price;
      state.rareEggs = state.rareEggs || {};
      state.rareEggs[egg.id] = (state.rareEggs[egg.id] || 0) + 1;
      saveData();
      sfx("coin");
      showToast(`${egg.name}を かった!「生み出す」で えらんで つかってね`);
      renderGacha();
      return;
    }
    const it = BMOutfits.BY_ID[b.dataset.id];
    if (!it) return;
    const tool = SHOP_TOOLS.find(t => t.id === it.id);
    const price = tool ? tool.price : shopPriceOf(it);
    if (!tool && state.wardrobe[it.id]){ showToast("もう もってるよ"); return; }
    if (tool && tool.perDay && shopBoughtToday(it.id) >= tool.perDay){ showToast(`${it.name}は 1日 ${tool.perDay}こ までだよ`); return; }
    if (state.coins < price){ sfx("error"); showToast(`コインが たりないよ (あと ${price - state.coins})`); return; }
    if (!confirm(`${it.name} を ${price}コインで かう?`)) return;
    state.coins -= price;
    state.wardrobe[it.id] = (state.wardrobe[it.id] || 0) + 1;
    if (tool){
      if (!state.shopBuy || state.shopBuy.day !== todayKey()) state.shopBuy = { day: todayKey(), n: {} };
      state.shopBuy.n[it.id] = (state.shopBuy.n[it.id] || 0) + 1;
    }
    saveData();
    sfx("coin");
    showToast(tool ? `${it.name}を かった!「くわしく」→「どうぐ」で つかえるよ` : `${it.name}を かった!「くわしく」→「きせかえ」で きせられるよ`);
    renderGacha();
  });
  function rarityChip(r){ return `<i class="ochip ochip-${r}">${r}</i>`; }

  /* ---------- ピックアップ（SSRを順番に見せる看板） ---------- */
  const PICKUP_INTERVAL_MS = 3000;
  let pickupIndex = 0, pickupTimer = null, pickupSeries = null;
  function pickupItems(){ return BMOutfits.ITEMS.filter(it => BMOutfits.inSeries(it, gachaSeries) && it.rarity === "SSR"); }
  function showPickup(){
    const items = pickupItems();
    if (!items.length){ $("pickup").classList.add("hidden"); return; }
    $("pickup").classList.remove("hidden");
    $("pickup").classList.toggle("cool", gachaSeries === "cool");
    ["mamori", "matsuri", "seed"].forEach(s => $("pickup").classList.toggle(s, gachaSeries === s));
    const it = items[pickupIndex % items.length];
    // まだ持っていないSSRはネタバレしないよう、シルエットと「？？？」で隠す
    // （こせいの たねは こせいずかんで わかるので かくさない）
    const owned = !!it.seed || !!state.wardrobe[it.id];
    const art = $("pickupArt");
    art.innerHTML = itemVisual(it, 110, "pickup-img") + (owned ? "" : '<span class="pickup-q" aria-hidden="true">?</span>');
    art.classList.toggle("secret", !owned);
    art.classList.remove("pop"); void art.offsetWidth; art.classList.add("pop");
    $("pickupName").textContent = owned ? it.name : "？？？";
    const mon = previewMon();
    $("pickupWear").innerHTML = it.seed ? `<small>${escapeHtml(it.desc)}</small>` : !owned ? "<small>まだ だれも しらない SSR…</small>"
      : `<i class="got-chip">ゲットずみ</i>` + (it.slot ? `${renderMonsterSvg(wearing(mon, it.id), 40)}<small>${escapeHtml(mon.nickname)}が きると</small>` : "");
    $("pickupDots").innerHTML = items.map((_, i) => `<i class="${i === pickupIndex % items.length ? "on" : ""}"></i>`).join("");
    fitItemIcons(art);
  }
  function startPickup(){
    if (pickupSeries !== gachaSeries){ pickupSeries = gachaSeries; pickupIndex = 0; }
    showPickup();
    clearInterval(pickupTimer);
    pickupTimer = setInterval(()=>{
      // ガチャ画面を見ていないときは止めておく
      if (!$("screen-gacha").classList.contains("active")){ clearInterval(pickupTimer); pickupTimer = null; return; }
      pickupIndex++;
      showPickup();
    }, PICKUP_INTERVAL_MS);
  }
  $("pickup").addEventListener("click", ()=>{ pickupIndex++; startPickup(); });

  function renderGacha(){
    refreshSeeds();
    $("coinCount").textContent = state.coins;
    $("screen-gacha").classList.toggle("shop-mode", shopOpen);
    if (shopOpen){
      $("gachaTitle").textContent = "ショップ";
      clearInterval(pickupTimer); pickupTimer = null;
      renderShop();
      return;
    }
    startPickup();
    const g = BMOutfits.GACHAS[gachaSeries];
    document.querySelectorAll(".gacha-tab").forEach(b => b.classList.toggle("on", b.dataset.series === gachaSeries));
    $("gachaMachine").classList.toggle("cool", gachaSeries === "cool");
    ["mamori", "matsuri", "seed"].forEach(s => $("gachaMachine").classList.toggle(s, gachaSeries === s));
    const isSeed = gachaSeries === "seed";
    $("gachaHint").textContent = isSeed ? `たねで 仲間の こせいを かえられるよ。SSR は ${SEED_PICK_DAYS}日ごとに いれかわる（いまのは ${seedEndText()}まで）` : "バトルで コインを あつめて、いしょうを ひこう";
    $("wardrobeTitle").textContent = isSeed ? "たねずかん" : "いしょうずかん";
    $("wardrobeHint").textContent = isSeed ? "「牧場」→ 仲間の「くわしく」→「どうぐ」で つかえるよ" : "「牧場」→ 仲間の「くわしく」→「きせかえ」で きせられるよ";
    $("gachaTitle").textContent = `${g.label}ガチャ`;
    $("gachaRates").innerHTML = ["N", "R", "SR", "SSR"].filter(r => g.rates[r]).map(r => `${r} ${Math.round(g.rates[r]*100)}%`).join(" ・ ") + "<br>"
      + (isSeed ? `N は ランダムの たね ／ SSR は こせいが きまっている たね<br>${seedPickText()}` : `もっている いしょうが でたら ${GACHA_DUP_REFUND}コイン もどるよ`);
    // レア度順（N→R→SR→SSR）、同じレア度の中は部位の順（どうぐは最後）
    const RANK = { N: 0, R: 1, SR: 2, SSR: 3 };
    const SLOT_ORDER = ["head", "face", "neck", "back", "hand", "feet"];
    const slotRank = it => it.slot ? SLOT_ORDER.indexOf(it.slot) : SLOT_ORDER.length;
    // たねは おやすみ中の ものも うしろに ならべる
    const rest = it => it.series === "seed_off" ? 1 : 0;
    const list = BMOutfits.ITEMS.filter(it => isSeed ? it.seed : BMOutfits.inSeries(it, gachaSeries))
      .map((it, i) => ({ it, i }))
      .sort((a, b) => (rest(a.it) - rest(b.it)) || (RANK[a.it.rarity] - RANK[b.it.rarity]) || (slotRank(a.it) - slotRank(b.it)) || (a.i - b.i))
      .map(x => x.it);
    const owned = list.filter(it => state.wardrobe[it.id]).length;
    $("wardrobeCount").textContent = isSeed ? `もっている たね ${list.reduce((n, it) => n + (state.wardrobe[it.id] || 0), 0)}こ` : `${owned} / ${list.length}`;
    const btn = $("btnGacha");
    btn.disabled = false;
    btn.classList.toggle("is-empty", state.coins < gachaCost());
    btn.innerHTML = `1かい ひく <small>${gachaCost()}コイン</small>`;
    const b10 = $("btnGacha10");
    b10.disabled = false;
    b10.classList.toggle("is-empty", state.coins < gachaCost() * 10);
    b10.innerHTML = `10れん <small>${gachaCost() * 10}コイン</small>` + (g.sure === false ? "" : "<em>SRいじょう 1つ かくてい!</em>");
    // 持ち物一覧（持っていないものは「?」。どうぐは持っている数）
    $("wardrobeGrid").innerHTML = list.map(it => {
      const n = state.wardrobe[it.id] || 0, has = n > 0;
      if (it.seed) return `<div class="witem seed${has ? "" : " none"}" title="${escapeHtml(it.desc)}">${itemVisual(it, 52, "witem-img")}
        ${has ? `<span class="count-badge">×${n}</span>` : ""}<span class="wname">${it.name}</span>${rest(it) ? "<small>おやすみ中</small>" : rarityChip(it.rarity)}</div>`;
      return `<div class="witem${has ? "" : " locked"}" title="${has ? it.name : "まだ もっていない"}">
        ${itemVisual(it, 52, "witem-img")}
        ${has ? "" : '<span class="q">?</span>'}
        ${it.kind === "consumable" && has ? `<span class="count-badge">×${n}</span>` : ""}
        <span class="wname">${has ? it.name : "？？？"}</span>${rarityChip(it.rarity)}
        ${has && it.fx ? `<span class="wfx">${BMOutfits.fxText(it)}</span>` : ""}
      </div>`;
    }).join("");
    fitItemIcons($("wardrobeGrid"));
  }

  let lastPull = null;
  // 画面を ひらいたまま 日づけが かわって SSR が いれかわったら、ひくまえに 見せなおす
  function seedChanged(){
    if (gachaSeries !== "seed" || !refreshSeeds()) return false;
    pickupIndex = 0;
    renderGacha();
    showToast("SSR の たねが いれかわったよ! たしかめてから ひいてね");
    return true;
  }
  $("btnGacha").addEventListener("click", ()=>{
    if (seedChanged()) return;
    const cost = gachaCost();
    if (state.coins < cost){
      showToast(`コインが たりないよ。バトルで コインを あつめよう (あと ${cost - state.coins})`);
      return;
    }
    state.coins -= cost;
    const item = BMOutfits.rollItem(gachaSeries);
    const isNew = !state.wardrobe[item.id];
    const consumable = item.kind === "consumable";
    state.wardrobe[item.id] = (state.wardrobe[item.id] || 0) + 1;
    // 衣装のかぶりはコインが戻る。どうぐは数が増えるだけ
    if (!isNew && !consumable) state.coins += GACHA_DUP_REFUND;
    saveData();
    pushProfile();
    lastPull = item;
    // ハンドルが回ってカプセルが出てくる → 中身の発表
    const machine = $("gachaMachine");
    $("btnGacha").disabled = true; $("btnGacha10").disabled = true;
    machine.classList.remove("spin"); void machine.offsetWidth; machine.classList.add("spin");
    sfx("spin");
    machine.style.setProperty("--cap", BMOutfits.RARITY[item.rarity].color);
    setTimeout(()=>{
      const mon = previewMon();
      $("pullRarity").className = "pull-rarity r-" + item.rarity;
      $("pullRarity").textContent = item.rarity;
      // 大きなアイテムの絵と、お気に入りの子が着た見本（どうぐは見本なし）
      $("pullMon").innerHTML = itemVisual(item, 150, "pull-item")
        + (consumable ? "" : `<div class="pull-wear">${renderMonsterSvg(wearing(mon, item.id), 76)}<span>${escapeHtml(mon.nickname)}が きると</span></div>`);
      $("pullName").textContent = item.name;
      $("pullNote").textContent = consumable ? `のこり ${state.wardrobe[item.id]}こ（「くわしく」→「${item.id === "colorspray" ? "いろをかえる" : "どうぐ"}」で つかえるよ）`
        : (isNew ? "NEW!" : `もっていたので ${GACHA_DUP_REFUND}コイン もどったよ`);
      $("pullNote").className = "pull-note" + (isNew || consumable ? " new" : "");
      $("pullEffect").classList.toggle("hidden", !item.fx && !item.seed);
      $("pullEffect").textContent = item.seed ? item.desc : item.fx ? "ちから: " + BMOutfits.fxText(item) : "";
      const canWear = state.monsters.length > 0;
      $("btnPullWear").classList.toggle("hidden", !canWear);
      $("btnPullWear").textContent = !canWear ? "" : (consumable ? (item.id === "colorspray" ? `${previewMon().nickname} の いろをかえる` : `${previewMon().nickname} に つかう`) : `${previewMon().nickname} に きせる`);
      $("pullOverlay").classList.remove("hidden");
      fitItemIcons($("pullMon"));
      $("pullOverlay").classList.toggle("ssr", item.rarity === "SSR");
      sfx("pull" + item.rarity);
      renderGacha();
    }, 1100);
  });
  /* 10れん: 10回ぶんの コインで 10回ひく。9回目までに SR以上が出なければ、10回目は SR以上が確定 */
  const RARITY_ORDER = ["N", "R", "SR", "SSR"];
  $("btnGacha10").addEventListener("click", ()=>{
    if (seedChanged()) return;
    const cost = gachaCost() * 10;
    if (state.coins < cost){
      showToast(`コインが たりないよ。バトルで コインを あつめよう (あと ${cost - state.coins})`);
      return;
    }
    state.coins -= cost;
    const results = [];
    let refund = 0;
    for (let i = 0; i < 10; i++){
      const needSR = i === 9 && BMOutfits.GACHAS[gachaSeries].sure !== false && !results.some(r => r.item.rarity === "SR" || r.item.rarity === "SSR");
      const item = BMOutfits.rollItem(gachaSeries, needSR ? { minSR: true } : null);
      const isNew = !state.wardrobe[item.id];
      const consumable = item.kind === "consumable";
      state.wardrobe[item.id] = (state.wardrobe[item.id] || 0) + 1;
      if (!isNew && !consumable){ state.coins += GACHA_DUP_REFUND; refund += GACHA_DUP_REFUND; }
      results.push({ item, isNew, consumable, guaranteed: needSR });
    }
    saveData();
    pushProfile();
    const best = results.reduce((a, r) => Math.max(a, RARITY_ORDER.indexOf(r.item.rarity)), 0);
    const machine = $("gachaMachine");
    $("btnGacha").disabled = true; $("btnGacha10").disabled = true;
    machine.classList.remove("spin"); void machine.offsetWidth; machine.classList.add("spin");
    sfx("spin");
    machine.style.setProperty("--cap", BMOutfits.RARITY[RARITY_ORDER[best]].color);
    setTimeout(()=>{ showPull10(results, refund); renderGacha(); }, 1100);
  });

  /* 10れんの演出: カプセル10こを並べて 1こずつ ひらく（タップ or「ぜんぶ ひらく」）。
     SSR だけは カプセルが金色に光って長く ふるえ → 画面が光って 大きく発表する。
     カプセルの色は中身と関係なく ランダム（ひらくまで わからない） */
  const CAP_COLORS = ["#ffb3cc", "#a9d8ff", "#9fe8cf", "#ffe27a", "#cdbcff", "#ffc69e"];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let p10 = null, ssrBurstOn = false;
  function showPull10(results, refund){
    p10 = { results, refund, opened: results.map(() => false), auto: false };
    $("pull10Grid").innerHTML = results.map((r, i) => `<button type="button" class="p10 closed r-${r.item.rarity}" data-i="${i}"
        style="--cap:${CAP_COLORS[Math.floor(Math.random() * CAP_COLORS.length)]}; animation-delay:${i * 0.06}s" aria-label="カプセル ${i + 1}">
        <span class="cap" aria-hidden="true"><i class="cap-top"></i><i class="cap-bot"></i></span>
        <span class="p10-in">
          ${itemVisual(r.item, 56, "p10-img")}
          ${rarityChip(r.item.rarity)}
          <span class="p10-name">${escapeHtml(r.item.name)}</span>
          <span class="p10-tag${r.isNew || r.consumable ? " new" : ""}">${r.item.seed ? "たね" : r.consumable ? "どうぐ" : (r.isNew ? "NEW!" : `+${GACHA_DUP_REFUND}`)}</span>
          ${r.guaranteed ? '<i class="p10-sure">かくてい</i>' : ""}
        </span>
      </button>`).join("");
    $("pull10Title").textContent = "カプセルを ひらこう!";
    $("pull10Note").textContent = "タップで 1こずつ ひらけるよ";
    $("pull10Note").className = "pull-note";
    $("btnPull10All").classList.remove("hidden");
    $("btnPull10Close").classList.add("hidden");
    $("pull10Overlay").classList.remove("ssr");
    $("pull10Overlay").classList.remove("hidden");
    fitItemIcons($("pull10Grid"));
  }
  async function openP10(i){
    if (!p10 || p10.opened[i]) return;
    while (ssrBurstOn) await wait(100);
    if (!p10 || p10.opened[i]) return;
    p10.opened[i] = true;
    const r = p10.results[i];
    const cell = $("pull10Grid").querySelector(`[data-i="${i}"]`);
    const ssr = r.item.rarity === "SSR";
    cell.classList.add(ssr ? "charging" : "shaking");
    if (ssr) sfx("spin");
    await wait(ssr ? 1100 : 260);
    if (ssr) await playSsrBurst(r.item);
    cell.classList.remove("closed", "shaking", "charging");
    cell.classList.add("open");
    if (!ssr) sfx("pull" + r.item.rarity);
    if (p10.opened.every(Boolean)) finishP10();
  }
  async function openAllP10(){
    if (!p10 || p10.auto) return;
    p10.auto = true;
    $("btnPull10All").classList.add("hidden");
    for (let i = 0; p10 && i < p10.results.length; i++){
      if (!p10) return;
      if (!p10.opened[i]){ await openP10(i); await wait(160); }
    }
  }
  function finishP10(){
    const results = p10.results;
    const newCount = results.filter(r => r.isNew && !r.consumable).length;
    $("pull10Title").textContent = "10れん けっか";
    $("pull10Note").textContent = results.every(r => r.item.seed) ? "「くわしく」→「どうぐ」で つかえるよ"
      : `あたらしい いしょう ${newCount}こ` + (p10.refund ? ` ・ もっていた ぶん ${p10.refund}コイン もどったよ` : "");
    $("pull10Note").className = "pull-note" + (newCount ? " new" : "");
    $("pull10Overlay").classList.toggle("ssr", results.some(r => r.item.rarity === "SSR"));
    $("btnPull10All").classList.add("hidden");
    $("btnPull10Close").classList.remove("hidden");
  }
  // SSR の特別演出（タップ、または しばらくすると もどる）
  function playSsrBurst(item){
    return new Promise(resolve => {
      ssrBurstOn = true;
      const box = $("ssrBurst");
      $("ssrBurstItem").innerHTML = itemVisual(item, 170, "ssr-img");
      $("ssrBurstName").textContent = item.name;
      box.classList.remove("hidden", "go"); void box.offsetWidth; box.classList.add("go");
      fitItemIcons($("ssrBurstItem"));
      sfx("pullSSR");
      const started = Date.now();
      let done = false;
      const finish = () => {
        if (done) return; done = true;
        box.removeEventListener("click", onTap);
        box.classList.add("hidden");
        ssrBurstOn = false;
        resolve();
      };
      const onTap = () => { if (Date.now() - started > 700) finish(); };
      box.addEventListener("click", onTap);
      setTimeout(finish, 4000);
    });
  }
  $("pull10Grid").addEventListener("click", e => {
    const c = e.target.closest(".p10.closed");
    if (c) openP10(Number(c.dataset.i));
  });
  $("btnPull10All").addEventListener("click", openAllP10);
  $("btnPull10Close").addEventListener("click", () => { $("pull10Overlay").classList.add("hidden"); p10 = null; });
  $("pull10Overlay").addEventListener("click", e => {
    // ぜんぶ ひらいたあとだけ、外側タップで とじる
    if (e.target.id === "pull10Overlay" && p10 && p10.opened.every(Boolean)){ $("pull10Overlay").classList.add("hidden"); p10 = null; }
  });

  function closePull(){ $("pullOverlay").classList.add("hidden"); }
  $("btnPullClose").addEventListener("click", closePull);
  $("pullOverlay").addEventListener("click", e => { if (e.target.id === "pullOverlay") closePull(); });
  $("btnPullWear").addEventListener("click", ()=>{
    const mon = previewMon();
    if (!lastPull || !state.monsters.includes(mon)) return;
    if (lastPull.kind === "consumable"){
      closePull();
      if (lastPull.id === "colorspray") openColor(mon); else if (lastPull.seed) openSeed(mon, lastPull.id); else useItem(mon, lastPull.id);
      return;
    }
    mon.outfit = Object.assign({}, mon.outfit, { [lastPull.slot]: lastPull.id });
    saveData();
    closePull();
    renderTitleHero();
    showToast(`${mon.nickname} が ${lastPull.name} を きたよ!`);
  });

  /* ---------- どうぐ（けいけんちキャンディ・レベルアップだま） ---------- */
  const USE_ITEMS = ["expcandy", "levelorb"];
  let itemMon = null;
  function useItem(mon, id){
    const it = BMOutfits.BY_ID[id];
    if (!it || !it.use || !(state.wardrobe[id] > 0)) return false;
    if (mon.level >= maxLevelOf(mon)){ showToast(`${mon.nickname} は もう Lv.MAX だよ`); return false; }
    const before = mon.level;
    // レベルアップだまは「つぎの レベルまで ちょうど」の けいけんちを あげる（2つめの個性・Lv50 ごほうびも いつもどおり）
    const exp = it.use.level ? Math.max(1, mon.level * 30 - mon.exp) : it.use.exp;
    grantExp(mon, exp);
    state.wardrobe[id]--;
    saveData();
    sfx("levelUp");
    showToast(mon.level > before ? `${mon.nickname} は Lv.${mon.level} に なった!` : `${mon.nickname} は けいけんち +${exp}!`);
    return true;
  }
  function openItems(mon){
    itemMon = mon;
    renderItems();
    $("itemModal").classList.remove("hidden");
  }
  function renderItems(){
    const mon = itemMon;
    $("itemSvg").innerHTML = renderMonsterSvg(mon, 100);
    $("itemMonName").textContent = `${mon.nickname} Lv.${mon.level}` + (mon.level >= maxLevelOf(mon) ? " (MAX)" : ` ・ けいけんち ${mon.exp} / ${mon.level * 30}`);
    $("itemList").innerHTML = USE_ITEMS.map(id => {
      const it = BMOutfits.BY_ID[id], n = state.wardrobe[id] || 0;
      return `<div class="item-row">${itemVisual(it, 44, "item-img")}
        <span class="item-info"><b>${it.name}</b><small>${it.use.level ? "レベルが 1 あがる" : `けいけんち +${it.use.exp}`} ・ のこり ${n}こ</small></span>
        <button type="button" class="chip-btn ok" data-use="${id}" ${n > 0 && mon.level < maxLevelOf(mon) ? "" : "disabled"}>つかう</button></div>`;
    }).join("") + SHOP_REBORN.filter(r => r.from === rarityOf(mon)).map(r => {
      const n = rebornHave(r.id), isMax = mon.level >= maxLevelOf(mon);
      return `<div class="item-row reborn-row">${rebornIcon(r.id).replace('class="shop-img icon-svg"', 'class="item-img icon-svg"').replace(/width="56" height="56"/, 'width="44" height="44"')}
        <span class="item-info"><b>${r.name}</b><small>${isMax ? `${r.text}・Lv.1 に もどる` : `Lv.${maxLevelOf(mon)}（MAX）に なったら つかえるよ`} ・ のこり ${n}こ</small></span>
        <button type="button" class="chip-btn ok" data-reborn="${r.id}" ${n > 0 && isMax ? "" : "disabled"}>てんせい</button></div>`;
    }).join("") + `<div class="item-row"><span class="item-img icon-svg">${seedIcon("#ffe9b0", "?")}</span>
        <span class="item-info"><b>こせいの たね</b><small>こせいを 1つ かえる ・ のこり ${ownedSeeds().reduce((n, it) => n + state.wardrobe[it.id], 0)}こ</small></span>
        <button type="button" class="chip-btn ok" data-seed-open ${ownedSeeds().length ? "" : "disabled"}>えらぶ</button></div>`;
  }
  $("itemList").addEventListener("click", e => {
    if (e.target.closest("[data-seed-open]") && itemMon){ openSeed(itemMon); return; }
    const rb = e.target.closest("[data-reborn]");
    if (rb && itemMon){
      const mon = itemMon, r = SHOP_REBORN.find(x => x.id === rb.dataset.reborn);
      if (!r || r.from !== rarityOf(mon) || rebornHave(r.id) <= 0) return;
      if (mon.level < maxLevelOf(mon)){ showToast(`Lv.${maxLevelOf(mon)}（MAX）に なったら てんせい できるよ`); return; }
      const label = RARITIES[r.id].label;
      if (!confirm(`${mon.nickname} を ${label}に てんせい させる?

Lv.${mon.level} → Lv.1 に もどって そだてなおしに なるよ。
なまえ・見た目・個性・そうびは そのまま。${label}に なると ${RARITIES[r.id].perk}`)) return;
      state.reborn[r.id]--;
      rebornMonster(mon, r.id);
      saveData();
      pushProfile();
      sfx("hatchRare");
      showToast(`${mon.nickname} が ${label}に てんせい した!`);
      renderItems();
      if (detailMon === mon) showMonsterDetail(mon);
      return;
    }
    const b = e.target.closest("[data-use]");
    if (!b || !itemMon) return;
    if (useItem(itemMon, b.dataset.use)){
      renderItems();
      if (detailMon === itemMon) showMonsterDetail(itemMon);
    }
  });
  /* ---------- こせいの たねを つかう（1つめ・2つめの どちらを かえるか えらぶ） ---------- */
  let seedMon = null, seedSlot = 1, seedPick = null;
  function ownedSeeds(){ setupSeeds(); return BMOutfits.ITEMS.filter(it => it.seed && state.wardrobe[it.id] > 0); }
  function seedSlotIndiv(mon, slot){ return slot === 2 ? mon.individuality2 : mon.individuality; }
  // えらんだ わくに つけられる 個性：いまの個性と、のこす個性（と おなじ しゅるい。2つ つけても 片方しか はたらかない）は のぞく
  function seedCandidates(mon, slot){
    const now = seedSlotIndiv(mon, slot), keep = seedSlotIndiv(mon, slot === 2 ? 1 : 2);
    return INDIVIDUALITIES.map((_, i) => i).filter(i => i !== now && (keep == null || INDIVIDUALITIES[i].type !== INDIVIDUALITIES[keep].type));
  }
  function seedUsable(mon, slot, it){ return !!it && !(slot === 2 && mon.individuality2 == null) && (it.seed.random || seedCandidates(mon, slot).includes(it.seed.indiv)); }
  function rollSeed(mon, slot, it){
    if (!it.seed.random) return it.seed.indiv;
    const pool = seedCandidates(mon, slot);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function openSeed(mon, id){
    seedMon = mon; seedPick = id || null;
    seedSlot = mon.individuality2 != null ? 2 : 1;
    renderSeed();
    $("seedModal").classList.remove("hidden");
  }
  function renderSeed(){
    const mon = seedMon, seeds = ownedSeeds();
    if (seedPick && !(state.wardrobe[seedPick] > 0)) seedPick = null;
    $("seedSvg").innerHTML = renderMonsterSvg(mon, 92);
    $("seedMonName").textContent = `${mon.nickname} Lv.${mon.level}`;
    $("seedSlots").innerHTML = [1, 2].map(s => {
      const i = seedSlotIndiv(mon, s);
      return `<button type="button" class="seed-slot${seedSlot === s ? " on" : ""}" data-slot="${s}" ${i == null ? "disabled" : ""} aria-pressed="${seedSlot === s}">
        <small>${s}つめ</small><b>${i == null ? "まだ ないよ" : INDIVIDUALITIES[i].name}</b>${i == null ? `<small>Lv.${BONUS_INDIVIDUALITY_LEVEL}で めざめる</small>` : ""}</button>`;
    }).join("");
    $("seedList").innerHTML = seeds.map(it => `<button type="button" class="seed-pick${seedPick === it.id ? " on" : ""}" data-seed="${it.id}" ${seedUsable(mon, seedSlot, it) ? "" : "disabled"} aria-pressed="${seedPick === it.id}">
      ${itemVisual(it, 40, "seed-img")}<b>${it.name}</b><small>×${state.wardrobe[it.id]}</small></button>`).join("") || `<p class="mini">たねが ないよ。こせいの たねガチャで ひこう!</p>`;
    const it = seedPick ? BMOutfits.BY_ID[seedPick] : null, ok = seedUsable(mon, seedSlot, it);
    $("seedDesc").textContent = it && !ok ? "その こせい（か おなじ しゅるい）は もう もっているよ" : it ? it.desc : "";
    $("btnSeedUse").disabled = !ok;
    $("btnSeedUse").textContent = ok ? `「${INDIVIDUALITIES[seedSlotIndiv(mon, seedSlot)].name}」を ${it.seed.random ? "???" : `「${INDIVIDUALITIES[it.seed.indiv].name}」`}に かえる` : "たねを えらんでね";
  }
  $("seedSlots").addEventListener("click", e => { const b = e.target.closest("[data-slot]"); if (b && !b.disabled){ seedSlot = +b.dataset.slot; renderSeed(); } });
  $("seedList").addEventListener("click", e => { const b = e.target.closest("[data-seed]"); if (b && !b.disabled){ seedPick = b.dataset.seed; renderSeed(); } });
  $("btnSeedUse").addEventListener("click", () => {
    const mon = seedMon, it = seedPick && BMOutfits.BY_ID[seedPick];
    if (!it || !(state.wardrobe[it.id] > 0) || !seedUsable(mon, seedSlot, it)) return;
    if (battle && !battle.over){ sfx("error"); showToast("バトルが おわってから つかってね"); return; } // たたかいの とちゅうで 個性が かわらないように
    const old = INDIVIDUALITIES[seedSlotIndiv(mon, seedSlot)].name;
    if (!confirm(`${mon.nickname} の「${old}」は なくなるよ。\n「${it.name}」を つかう?`)) return;
    const next = rollSeed(mon, seedSlot, it);
    if (seedSlot === 2) mon.individuality2 = next; else mon.individuality = next;
    state.wardrobe[it.id]--;
    saveData();
    pushProfile();
    sfx("hatchRare");
    renderSeed();
    $("seedDesc").textContent = `「${old}」→「${INDIVIDUALITIES[next].name}」に なった! ${INDIVIDUALITIES[next].desc}`;
    showToast(`${mon.nickname} の こせいが「${INDIVIDUALITIES[next].name}」に なった!`);
    if (itemMon === mon && !$("itemModal").classList.contains("hidden")) renderItems();
    if (detailMon === mon) showMonsterDetail(mon);
    if (gachaSeries === "seed" && $("screen-gacha").classList.contains("active")) renderGacha();
  });
  const closeSeed = () => { $("seedModal").classList.add("hidden"); if ($("screen-home").classList.contains("active")) renderCollection(); };
  $("closeSeed").addEventListener("click", closeSeed);
  $("btnSeedClose").addEventListener("click", closeSeed);

  const closeItems = () => { $("itemModal").classList.add("hidden"); if ($("screen-home").classList.contains("active")) renderCollection(); };
  $("closeItems").addEventListener("click", closeItems);
  $("btnItemsClose").addEventListener("click", closeItems);
  $("btnItems").addEventListener("click", () => { if (detailMon) openItems(detailMon); });

  /* ---------- いろかえスプレー ---------- */
  let colorMon = null;
  function sprayCount(){ return state.wardrobe.colorspray || 0; }
  // colorPreview: 見本として選んでいる色（スプレーは「このいろに する」で決めたときだけ使う）
  let colorPreview = null;
  function currentColor(mon){ return COLOR_CHOICES[mon.colorOverride] ? mon.colorOverride : null; }
  function openColor(mon){
    colorMon = mon;
    colorPreview = currentColor(mon);
    renderColor();
    $("colorModal").classList.remove("hidden");
  }
  function renderColor(){
    const mon = colorMon;
    // 見本は、えらんでいる色で表示する（まだ決まっていない）
    const preview = Object.assign({}, mon, { colorOverride: colorPreview == null ? undefined : colorPreview });
    $("colorSvg").innerHTML = renderMonsterSvg(preview, 110);
    $("colorLeft").textContent = `いろかえスプレー のこり ${sprayCount()}こ`;
    const cells = COLOR_CHOICES.map((c, i) => {
      const pal = familyPalette(c);
      return `<button type="button" class="swatch${colorPreview === i ? " on" : ""}" data-i="${i}" title="${c.name}">
        <i style="background:radial-gradient(circle at 35% 30%, ${pal.c2}, ${pal.c1} 55%, ${pal.dark})"></i><span>${c.name}</span></button>`;
    });
    cells.push(`<button type="button" class="swatch reset${colorPreview == null ? " on" : ""}" data-i=""><i></i><span>もとの いろ</span></button>`);
    $("colorGrid").innerHTML = cells.join("");
    $("colorGrid").querySelectorAll(".swatch").forEach(b => b.addEventListener("click", ()=>{
      colorPreview = b.dataset.i === "" ? null : +b.dataset.i;
      renderColor();
    }));
    // 決定ボタン: 今の色と同じ／もとの色に戻す（無料）／スプレーを使う／スプレーが足りない
    const btn = $("btnColorApply");
    const same = colorPreview === currentColor(mon);
    btn.disabled = same || (colorPreview != null && sprayCount() <= 0);
    btn.innerHTML = same ? "いまの いろだよ"
      : colorPreview == null ? "もとの いろに もどす <small>むりょう</small>"
      : sprayCount() <= 0 ? "スプレーが たりないよ"
      : `${COLOR_CHOICES[colorPreview].name}に する <small>スプレー1こ</small>`;
  }
  $("btnColorApply").addEventListener("click", ()=>{
    const mon = colorMon;
    if (!mon || colorPreview === currentColor(mon)) return;
    if (colorPreview == null){
      delete mon.colorOverride; // もとの色にもどすのは無料
      showToast("もとの いろに もどったよ");
    } else {
      if (sprayCount() <= 0){ sfx("error"); showToast("いろかえスプレーが ないよ。かっこいいガチャで ひこう!"); return; }
      state.wardrobe.colorspray--;
      mon.colorOverride = colorPreview;
      showToast(`${COLOR_CHOICES[colorPreview].name}いろに なったよ!`);
    }
    saveData();
    renderColor();
  });
  function closeColor(){
    $("colorModal").classList.add("hidden");
    if (colorMon && !$("monsterDetailModal").classList.contains("hidden")) showMonsterDetail(colorMon);
    if ($("screen-home").classList.contains("active")) renderCollection();
    if ($("screen-gacha").classList.contains("active")) renderGacha();
    renderTitleHero();
  }
  $("btnColor").addEventListener("click", ()=>{ if (detailMon) openColor(detailMon); });
  $("closeColor").addEventListener("click", closeColor);
  $("btnColorClose").addEventListener("click", closeColor);
  $("colorModal").addEventListener("click", e => { if (e.target.id === "colorModal") closeColor(); });

  /* ---------- きせかえ ---------- */
  let dressMon = null, dressSlot = "head";
  function openDress(mon){
    dressMon = mon;
    if (!dressMon.outfit) dressMon.outfit = {};
    $("dressTabs").innerHTML = BMOutfits.SLOTS.map(sl =>
      `<button type="button" class="dtab${sl.id === dressSlot ? " on" : ""}" data-slot="${sl.id}">${sl.label}</button>`).join("");
    $("dressTabs").querySelectorAll(".dtab").forEach(b => b.addEventListener("click", ()=>{
      dressSlot = b.dataset.slot;
      $("dressTabs").querySelectorAll(".dtab").forEach(x => x.classList.toggle("on", x === b));
      renderDress();
    }));
    renderDress();
    $("dressModal").classList.remove("hidden");
  }
  function renderDress(){
    const mon = dressMon;
    $("dressSvg").innerHTML = renderMonsterSvg(mon, 120);
    $("dressName").textContent = mon.nickname;
    const items = BMOutfits.ITEMS.filter(it => it.slot === dressSlot && state.wardrobe[it.id]);
    const cur = mon.outfit[dressSlot] || null;
    const cells = [`<button type="button" class="ditem none${cur ? "" : " on"}" data-id=""><span class="none-mark">なし</span><span class="wname">はずす</span></button>`]
      .concat(items.map(it => `<button type="button" class="ditem${cur === it.id ? " on" : ""}" data-id="${it.id}">
        ${renderMonsterSvg(Object.assign({}, mon, { outfit: Object.assign({}, mon.outfit, { [it.slot]: it.id }) }), 56)}
        <span class="wname">${it.name}</span>${rarityChip(it.rarity)}${it.fx ? `<span class="wfx">${BMOutfits.fxText(it)}</span>` : ""}</button>`));
    $("dressGrid").innerHTML = cells.join("");
    $("dressEmpty").classList.toggle("hidden", items.length > 0);
    $("dressGrid").querySelectorAll(".ditem").forEach(b => b.addEventListener("click", ()=>{
      const id = b.dataset.id;
      if (id) mon.outfit[dressSlot] = id; else delete mon.outfit[dressSlot];
      saveData();
      renderDress();
    }));
  }
  function closeDress(){
    $("dressModal").classList.add("hidden");
    if (dressMon && !$("monsterDetailModal").classList.contains("hidden")) showMonsterDetail(dressMon);
    if ($("screen-home").classList.contains("active")) renderCollection();
    renderTitleHero();
  }
  $("btnDress").addEventListener("click", ()=>{ if (detailMon) openDress(detailMon); });
  $("closeDress").addEventListener("click", closeDress);
  $("btnDressDone").addEventListener("click", closeDress);
  $("dressModal").addEventListener("click", e => { if (e.target.id === "dressModal") closeDress(); });

  /* ---------- 効果音: ボタンの音とオン/オフ ---------- */
  /* 自動化対策: 指（マウス）で押したクリックだけを受けつけるボタン。
     コンソールやブックマークレットから button.click() で連打するようなプログラムを止める */
  const HUMAN_ONLY = new Set(["btnTowerGo", "btnWildBattle", "btnBattleResult", "actAttack", "actCharge", "actGuard", "btnGacha", "btnGacha10", "btnGenerate", "btnBuyEgg"]);
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("button");
    if (b && HUMAN_ONLY.has(b.id) && (!e.isTrusted || botCheckOn)){ e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  /* 自動化対策その2: 機械っぽい操作を見つけたら「ひとやすみ チェック」
     直近20回のタッチが、①同じ場所（±2px）を ほぼ同じ間隔（ばらつき25ms未満）で押している、
     ②間隔のばらつきが 6ms未満（人間には まず無理）、③平均の間隔が 70ms未満（1秒に14回以上）
     のどれかなら、ランダムな場所に出る モンスターを 3回タッチするまで ボタンを止める。
     オンライン対戦中は相手を待たせないよう調べない */
  const BOT_WINDOW = 20;
  let tapLog = [], botCheckOn = false, botLeft = 0;
  function looksMechanical(log){
    const iv = [];
    for (let i = 1; i < log.length; i++) iv.push(log[i].t - log[i - 1].t);
    const mean = iv.reduce((a, v) => a + v, 0) / iv.length;
    const sd = Math.sqrt(iv.reduce((a, v) => a + (v - mean) * (v - mean), 0) / iv.length);
    const samePlace = log.every(p => Math.abs(p.x - log[0].x) <= 2 && Math.abs(p.y - log[0].y) <= 2);
    return (samePlace && sd < 25) || sd < 6 || mean < 70;
  }
  window.addEventListener("pointerdown", e => {
    if (!e.isTrusted || botCheckOn) return;
    if (battle && battle.online && !battle.over) return;
    tapLog.push({ t: performance.now(), x: Math.round(e.clientX), y: Math.round(e.clientY) });
    if (tapLog.length > BOT_WINDOW) tapLog.shift();
    if (tapLog.length === BOT_WINDOW && looksMechanical(tapLog)) startBotCheck();
  }, true);
  function moveBotTarget(){
    const t = $("botTarget");
    const w = window.innerWidth, h = window.innerHeight;
    t.style.left = Math.round(20 + Math.random() * Math.max(10, w - 120)) + "px";
    t.style.top = Math.round(160 + Math.random() * Math.max(10, h - 330)) + "px";
  }
  function startBotCheck(){
    botCheckOn = true; botLeft = 3; tapLog = [];
    $("botCheckLeft").textContent = botLeft;
    $("botTarget").innerHTML = renderMonsterSvg(previewMon(), 72);
    moveBotTarget();
    $("botCheck").classList.remove("hidden");
  }
  $("botTarget").addEventListener("click", e => {
    if (!e.isTrusted || !botCheckOn) return;
    botLeft--;
    sfx("tap");
    if (botLeft <= 0){
      botCheckOn = false; tapLog = [];
      $("botCheck").classList.add("hidden");
      showToast("ありがとう! つづけて あそんでね");
      return;
    }
    $("botCheckLeft").textContent = botLeft;
    moveBotTarget();
  });
  // iPhoneの ピンチでの拡大も止める
  document.addEventListener("gesturestart", e => e.preventDefault());
  const NO_TAP_SFX = new Set(["btnGacha", "btnSound"]); // btnSound は せっていの 中
  document.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b && !b.disabled && !NO_TAP_SFX.has(b.id)) sfx("tap");
  }, true);
  function renderSoundButton(){
    const on = window.BMSound && BMSound.enabled;
    const b = $("btnSound");
    if (!window.BMSound){ b.disabled = true; b.textContent = "なし"; return; }
    b.classList.toggle("on", !!on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.textContent = on ? "オン" : "オフ";
  }
  /* ---------- せってい（右上の はぐるま） ---------- */
  function rankMon(){ return state.monsters.find(m => m.id === state.rankMonId) || favoriteMon() || state.monsters[0]; }
  function renderSettings(){
    renderSoundButton();
    $("setName").textContent = state.playerName || "（まだ ないよ）";
    const pub = !!state.rankPublic;
    $("btnRankPublic").closest(".set-row").classList.toggle("hidden", !GLOBAL_RANK_ENABLED);
    $("btnRankPublic").classList.toggle("on", pub);
    $("btnRankPublic").setAttribute("aria-pressed", pub ? "true" : "false");
    $("btnRankPublic").textContent = pub ? "オン" : "オフ";
    const cur = rankMon();
    $("rankMonPicker").innerHTML = favoritesFirst(state.monsters).map(m => `<button type="button" class="pick${cur && m.id === cur.id ? " on" : ""}" data-id="${m.id}">
      ${isFavorite(m) ? `<span class="fav-badge small">${HEART_SVG}</span>` : ""}${renderMonsterSvg(m, 56)}<span class="pick-name">${escapeHtml(m.nickname)}</span></button>`).join("")
      || `<p class="mini">まだ 仲間が いないよ</p>`;
  }
  function protectState(){
    const u = window.BMNet && BMNet.user;
    if (!u) return { ok: false, text: window.BMNet ? "つないでいます…" : "オフライン（この端末だけ）" };
    if (u.isAnonymous && !u.transfer) return { ok: false, text: "まだ まもられて いないよ（この端末の ブラウザだけ）。Google で まもっておこう" };
    if (u.google) return { ok: true, text: `Google（${u.name}）で まもられて いるよ` };
    if (u.transfer) return { ok: true, text: `ひきつぎコード ${u.transfer} で まもられて いるよ` };
    return { ok: false, text: "まだ まもられて いないよ（この端末の ブラウザだけ）" };
  }
  const TRANSFER_ENABLED = false; // ひきつぎコード（いまは つかわない。true に すると ボタンが でる。コンソールで メール/パスワードを 有効に すること）
  function renderDataBox(){
    const st = protectState(), u = window.BMNet && BMNet.user;
    $("setDataStatus").textContent = st.text;
    $("setDataStatus").classList.toggle("ok", st.ok);
    $("btnSetGoogle").classList.toggle("hidden", !u || !!u.google);
    $("btnMakeCode").classList.toggle("hidden", !u || !TRANSFER_ENABLED);
    $("btnMakeCode").textContent = u && u.transfer ? "パスワードを つくりなおす" : "ひきつぎコードを つくる";
    $("btnUseCode").classList.toggle("hidden", !window.BMNet || !TRANSFER_ENABLED);
    $("btnWipe").classList.toggle("hidden", !window.BMNet);
  }
  function openSettings(){ renderSettings(); renderDataBox(); $("transferShow").classList.add("hidden"); $("transferInput").classList.add("hidden"); $("settingsModal").classList.remove("hidden"); }
  $("btnSetGoogle").addEventListener("click", () => { closeSettings(); $("btnGoogleLogin").click(); });
  $("btnMakeCode").addEventListener("click", async () => {
    const u = BMNet.user;
    if (u && u.transfer && !confirm("パスワードを あたらしく します。まえの パスワードは つかえなく なるよ。いい?")) return;
    $("btnMakeCode").disabled = true;
    try{
      const r = await BMNet.makeTransferCode();
      $("transferCode").textContent = r.code;
      $("transferPass").textContent = r.pass;
      $("transferShow").classList.remove("hidden");
      flushCloudSave();
      renderDataBox(); renderAccount();
    }catch(err){
      console.warn(err);
      showToast(err && err.code === "auth/requires-recent-login" ? "あんぜんの ため、ひきつぎコードで もう一度 ログインしてから つくりなおしてね"
        : err && err.code === "auth/operation-not-allowed" ? "いまは つかえないよ（うんえいの せっていまち）" : "つくれなかったよ");
    }finally{ $("btnMakeCode").disabled = false; }
  });
  $("btnUseCode").addEventListener("click", () => { $("transferInput").classList.toggle("hidden"); });
  $("btnUseCodeGo").addEventListener("click", async () => {
    const code = $("inputTransferCode").value, pass = $("inputTransferPass").value;
    if (code.replace(/[^0-9A-Za-z]/g, "").length !== 8 || !pass.trim()){ showToast("コード8もじと パスワードを いれてね"); return; }
    $("btnUseCodeGo").disabled = true;
    try{
      flushCloudSave();
      await BMNet.signInWithTransfer(code, pass);
      closeSettings();
      showToast("ひきつぎコードで ログインしたよ!"); // あとは onAuth → syncWithCloud が クラウドの 牧場を よむ
    }catch(err){
      console.warn(err);
      showToast("コードか パスワードが ちがうみたい");
    }finally{ $("btnUseCodeGo").disabled = false; }
  });
  $("btnPrivacy").addEventListener("click", () => $("privacyModal").classList.remove("hidden"));
  ["closePrivacy", "btnPrivacyClose"].forEach(id => $(id).addEventListener("click", () => $("privacyModal").classList.add("hidden")));
  $("btnWipe").addEventListener("click", async () => {
    if (!confirm("ほんとうに データを ぜんぶ けしますか?\n牧場の 仲間・コイン・いしょう・フレンド・ランキングの きろくが きえて、もとに もどせません")) return;
    if (!confirm("さいごの かくにん: けしたら もどせないよ。ほんとうに けす?")) return;
    $("btnWipe").disabled = true;
    dataWiped = true; cloudReady = false; clearTimeout(cloudTimer); // けしている あいだに ほぞんが はしらない ように
    try{
      await BMNet.deleteMyData();
    }catch(err){ console.warn(err); }
    dataWiped = true; cloudReady = false; clearTimeout(cloudTimer);
    localStorage.removeItem(STORAGE_KEY);
    alert("データを けしました。さいしょから はじまります");
    location.reload();
  });
  function closeSettings(){ $("settingsModal").classList.add("hidden"); }
  $("btnSettings").addEventListener("click", openSettings);
  $("closeSettings").addEventListener("click", closeSettings);
  $("btnSettingsClose").addEventListener("click", closeSettings);
  $("settingsModal").addEventListener("click", e => { if (e.target.id === "settingsModal") closeSettings(); });
  $("btnSetName").addEventListener("click", () => { closeSettings(); openNameModal(false); });
  $("btnRankPublic").addEventListener("click", () => {
    state.rankPublic = !state.rankPublic;
    saveData(); pushProfile(); renderSettings();
    showToast(state.rankPublic ? "つぎの ランキングの こうしんから みんなに のるよ" : "つぎの ランキングの こうしんから みんなに のらなく なるよ");
  });
  $("rankMonPicker").addEventListener("click", e => {
    const b = e.target.closest(".pick");
    if (!b) return;
    state.rankMonId = b.dataset.id;
    saveData(); pushProfile(); renderSettings();
  });
  $("btnSound").addEventListener("click", ()=>{ BMSound.toggle(); renderSoundButton(); });
  renderSoundButton();

  /* ---------- 新しいバージョンのお知らせ ----------
     ホーム画面のアプリやスマホのブラウザは、古いページを使い回すことがある。
     開いたとき・アプリに戻ってきたときに version.json を（使い回しなしで）確認し、
     自分（app.js?v=番号）より新しければ「こうしん」ボタンを出す */
  const APP_VERSION = (() => {
    const me = document.querySelector('script[src*="app.js"]');
    const m = me && me.getAttribute("src").match(/[?&]v=(\d+)/);
    return m ? m[1] : null;
  })();
  let updateShown = false;
  function checkForUpdate(){
    if (!APP_VERSION || updateShown || location.protocol === "file:") return;
    fetch("version.json?t=" + Date.now(), { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        if (!j || !j.version || j.version === APP_VERSION) return;
        if (Number(j.version) < Number(APP_VERSION)) return; // 配信側がまだ古い場合は何もしない
        updateShown = true;
        $("updateBar").classList.remove("hidden");
        $("btnUpdate").dataset.v = j.version;
      })
      .catch(() => {}); // オフラインなどは気にしない
  }
  $("btnUpdate").addEventListener("click", ()=>{
    saveData();
    flushCloudSave();
    // URLを変えて読み込むと、使い回しの古いページではなく最新のページを取りに行く
    const u = new URL(location.href);
    u.searchParams.set("v", $("btnUpdate").dataset.v || Date.now());
    location.replace(u.toString());
  });
  $("btnUpdateLater").addEventListener("click", ()=> $("updateBar").classList.add("hidden"));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
  setTimeout(checkForUpdate, 1500);

  /* =========================================================
     フレンド
     ・プレイヤー名（自分で決める。本名・誕生日は相手に見せない）
     ・フレンドコード（8けた）で申請 → 相手が承認して成立
     ・一覧で お気に入りの子が見える（最後に開いた時刻は、書きこみを へらすため やめた）
     ・一覧から オンライン対戦に さそえる（相手には「おさそい」バーが出る）
     ========================================================= */
  const FRIEND_MAX = 30;
  const INVITE_TTL_MS = 10 * 60 * 1000;     // おさそいの有効時間
  let myProfile = null;      // { code, name }
  let friendLinks = [];      // [{ other, from, to, status, invite }]
  const profileCache = {};   // uid → { name, fav }
  let friendsUnsub = null;
  let lastProfileJson = null; // 最後に送った内容（変わっていなければ送らない）
  let shownInvite = null;    // バーに出している届いたおさそい { uid, room, at }
  let friendsError = false;  // フレンドコードを用意できなかった
  const greetedRequests = new Set();

  function myUid(){ const u = window.BMNet && BMNet.user; return u ? u.uid : null; }
  function friendName(uid){ const p = profileCache[uid]; return (p && p.name) || "ななしさん"; }
  // ランキング・フレンドに でる 子（せっていで えらんだ子 → おきにいり → さいしょの子）
  function profileFav(){ const m = rankMon(); return m ? monSnapshot(m) : null; }
  /* ---------- しょうごう（ランキングと フレンドの 名前の よこに メダルが つく） ----------
     ガチャの コンプは きせかえ（どうぐ＝つかうと へる物は のぞく）を ぜんぶ もっていること */
  const TITLES = [
    { id: "cute",   mark: "か", name: "かわいいマスター",   how: "かわいいガチャの いしょうを ぜんぶ そろえる" },
    { id: "cool",   mark: "こ", name: "かっこいいマスター", how: "かっこいいガチャの いしょうを ぜんぶ そろえる" },
    { id: "mamori", mark: "ま", name: "まもりがみマスター", how: "まもりがみガチャの いしょうを ぜんぶ そろえる" },
    { id: "matsuri", mark: "祭", name: "おまつりマスター", how: "おまつりガチャの いしょうを ぜんぶ そろえる" },
    { id: "tower",  mark: "塔", name: "塔の はしゃ",        how: "ぼうけんの塔の 100かいに たどりつく" },
    { id: "ura",    mark: "う", name: "うら塔の はしゃ",    how: "うら塔の 150かいに たどりつく" },
    { id: "ura200", mark: "王", name: "うら塔の おう",      how: "うら塔の 200かいに たどりつく" },
    { id: "ranks",  mark: "S", name: "Sランクの ゆうしゃ",  how: "ランク戦で Sランクに なる" }
  ];
  const TITLE_BY_ID = {}; TITLES.forEach(t => { TITLE_BY_ID[t.id] = t; });
  function gachaComplete(series){
    const list = BMOutfits.ITEMS.filter(it => it.kind === "wear" && BMOutfits.inSeries(it, series));
    return list.length > 0 && list.every(it => state.wardrobe[it.id] > 0);
  }
  function myTitles(){
    const best = towerBest();
    return TITLES.filter(t => t.id === "tower" ? best >= TOWER_OMOTE_TOP : t.id === "ura" ? best >= URA_MID : t.id === "ura200" ? best >= TOWER_TOP : t.id === "ranks" ? !!(state.rank && state.rank.ever >= 3) : gachaComplete(t.id)).map(t => t.id);
  }
  function titleBadges(ids, rank){
    const list = (Array.isArray(ids) ? ids : []).map(id => TITLE_BY_ID[id]).filter(Boolean);
    return list.length || rkBadge(rank) ? `<span class="title-badges">${rkBadge(rank)}${list.map(t => `<i class="tbadge t-${t.id}" title="${t.name}" aria-label="${t.name}">${t.mark}</i>`).join("")}</span>` : "";
  }
  function renderMyTitles(){
    const mine = new Set(myTitles());
    $("myTitles").innerHTML = TITLES.map(t => `<div class="title-row${mine.has(t.id) ? " got" : ""}">
      <i class="tbadge t-${t.id}">${t.mark}</i><span><b>${mine.has(t.id) ? t.name : "？？？"}</b><small>${t.how}</small></span></div>`).join("");
    $("myTitleCount").textContent = `${mine.size} / ${TITLES.length}`;
  }
  function pushProfile(){
    if (!window.BMNet || !myProfile) return;
    const patch = { name: state.playerName || "", fav: profileFav(),
      tower: { f: towerBest(), at: (state.tower && state.tower.at) || 0 }, titles: myTitles(), showRank: !!state.rankPublic,
      rank: state.rank ? { s: state.rank.s, r: state.rank.r, p: state.rank.p } : null }; // みんなの ランキングは じぶんで オンに した 人だけ
    const json = JSON.stringify(patch);
    if (json === lastProfileJson) return;
    lastProfileJson = json;
    BMNet.updateProfile(patch).catch(err => { lastProfileJson = null; console.warn("[friends] profile", err); });
  }
  function fmtFriendCode(c){ return c ? c.slice(0, 4) + " " + c.slice(4) : ""; }

  async function startFriends(){
    if (!window.BMNet) return;
    if (friendsUnsub){ friendsUnsub(); friendsUnsub = null; }
    friendLinks = []; myProfile = null; friendsError = false;
    renderFriends();
    try{ myProfile = await BMNet.ensureProfile(); }
    catch(err){ console.warn("[friends] profile", err); friendsError = true; renderFriends(); return; }
    lastProfileJson = null;
    pushProfile();
    if ($("screen-rank").classList.contains("active")) loadGlobalRank(false, true); // つながる まえに ランク戦を ひらいて いた とき
    friendsUnsub = BMNet.watchFriendships(onFriendLinks);
    renderFriends();
  }

  // フレンドの プロフィールは 1時間に 1かいまで よみなおす。よんだ ものは 端末に とっておき、ひらきなおしても つかう
  // （Firebase の 1日の 読みこみ枠を へらす。2026/12/09。きせかえ・レベルが フレンドに みえるまで 最大 1時間 おくれる）
  const PROFILE_TTL_MS = 60 * 60 * 1000, PROFILE_CACHE_KEY = "bm_profiles";
  const profileAt = {};
  try{
    const c = JSON.parse(localStorage.getItem(PROFILE_CACHE_KEY) || "{}");
    Object.keys(c).forEach(uid => { if (c[uid] && c[uid].p){ profileCache[uid] = c[uid].p; profileAt[uid] = c[uid].at || 0; } });
  }catch(e){}
  function saveProfileCache(){
    const out = {};
    friendLinks.forEach(l => { const uid = l.other; if (profileCache[uid]) out[uid] = { p: profileCache[uid], at: profileAt[uid] || 0 }; });
    try{ localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(out)); }catch(e){}
  }
  async function loadProfiles(uids, force){
    uids = uids.filter(uid => force || !profileCache[uid] || Date.now() - (profileAt[uid] || 0) > PROFILE_TTL_MS);
    if (!uids.length) return;
    await Promise.all(uids.map(uid => BMNet.getProfile(uid)
      .then(p => { profileCache[uid] = p || { uid, name: "", fav: null }; profileAt[uid] = Date.now(); })
      .catch(err => console.warn("[friends] get profile", err))));
    saveProfileCache();
  }
  async function onFriendLinks(links){
    friendLinks = links;
    await loadProfiles(links.map(l => l.other).filter(uid => !profileCache[uid]));
    links.forEach(l => {
      // 新しく届いた申請をおしらせ
      if (l.status === "pending" && l.from === l.other && !greetedRequests.has(l.other)){
        greetedRequests.add(l.other);
        showToast(`${friendName(l.other)}から フレンドしんせいが きたよ`);
      }
      // 送ったおさそいを ことわられた
      if (sentInvite && l.other === sentInvite.uid && l.invite && l.invite.declined && l.invite.room === sentInvite.room){
        showToast(`${friendName(l.other)}は いま あそべないみたい`);
        cancelWaiting();
      }
    });
    renderFriends();
  }
  // 届いている有効なおさそい
  function activeInvites(){
    if (!myUid()) return [];
    return friendLinks.filter(l => l.status === "accepted" && l.invite && l.invite.from === l.other
      && !l.invite.declined && Date.now() - (l.invite.at || 0) < INVITE_TTL_MS)
      .map(l => ({ uid: l.other, room: l.invite.room, at: l.invite.at, kind: l.invite.kind || "battle" }));
  }
  function inOnlineBattle(){ return !!(battle && battle.online && !battle.over); }
  function updateInviteBar(invites){
    const inv = inOnlineBattle() ? null : invites[0];
    shownInvite = inv || null;
    $("inviteBar").classList.toggle("hidden", !inv);
    if (inv) $("inviteText").textContent = `${friendName(inv.uid)}から ${inv.kind === "raid" ? "レイドバトル" : "たいせん"}の おさそい!`;
  }

  function renderFriends(){
    const incoming = friendLinks.filter(l => l.status === "pending" && l.from === l.other);
    const sent = friendLinks.filter(l => l.status === "pending" && l.from !== l.other);
    const friends = friendLinks.filter(l => l.status === "accepted");
    const invites = activeInvites();
    const n = incoming.length + invites.length;
    ["tabFriendBadge"].forEach(id => { $(id).textContent = n; $(id).classList.toggle("hidden", !n); });
    updateInviteBar(invites);
    if (!$("screen-friends").classList.contains("active")) return;

    const ready = !!(window.BMNet && myProfile);
    $("myPlayerName").textContent = state.playerName || "（まだ ないよ）";
    renderMyTitles();
    $("myFriendCode").textContent = ready ? fmtFriendCode(myProfile.code) : (window.BMNet && !friendsError ? "よみこみちゅう…" : "----");
    $("btnCopyCode").disabled = !ready;
    $("btnAddFriend").disabled = !ready;
    $("friendsOffline").classList.toggle("hidden", !!window.BMNet && !friendsError);

    const row = (uid, sub, actions) => {
      const p = profileCache[uid] || {};
      const info = sub != null ? sub
        : (p.fav ? `${escapeHtml(p.fav.nickname)} Lv.${p.fav.level || 1}` : "まだ なかまが いないよ");
      return `<div class="friend-row">
        <span class="friend-mon">${p.fav ? renderMonsterSvg(p.fav, 52) : ""}</span>
        <span class="friend-info"><b>${escapeHtml(friendName(uid))}${titleBadges(p.titles)}</b><small>${info}</small></span>
        <span class="friend-acts">${actions}</span>
      </div>`;
    };
    $("friendRequestsCard").classList.toggle("hidden", !incoming.length);
    $("friendRequests").innerHTML = incoming.map(l => row(l.other, "フレンドに なりたいみたい",
      `<button type="button" class="chip-btn ok" data-act="accept" data-uid="${l.other}">OK</button>
       <button type="button" class="chip-btn" data-act="reject" data-uid="${l.other}">ことわる</button>`)).join("");

    friends.sort((a, b) => friendName(a.other).localeCompare(friendName(b.other), "ja"));
    $("friendCount").textContent = friends.length ? `${friends.length}/${FRIEND_MAX}` : "";
    $("friendEmpty").classList.toggle("hidden", friends.length > 0);
    $("friendList").innerHTML = friends.map(l => row(l.other, null,
      `<button type="button" class="chip-btn fight" data-act="invite" data-uid="${l.other}">たいせん</button>
       <button type="button" class="chip-btn x" data-act="remove" data-uid="${l.other}" aria-label="フレンドを やめる">×</button>`)).join("");

    renderTowerRanking("friendRanking");
    $("friendSentCard").classList.toggle("hidden", !sent.length);
    $("friendSent").innerHTML = sent.map(l => row(l.other, "へんじを まっています",
      `<button type="button" class="chip-btn" data-act="cancel" data-uid="${l.other}">とりけす</button>`)).join("");
  }

  async function openFriendsScreen(){
    renderFriends();
    pushProfile(); // きせかえ・いろかえも フレンドに見える姿に反映
    if (!window.BMNet || !myProfile) return;
    // フレンドの お気に入りを最新にする
    await loadProfiles(friendLinks.map(l => l.other));
    renderFriends();
  }


  $("btnCopyCode").addEventListener("click", () => {
    if (!myProfile) return;
    const code = myProfile.code;
    (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject())
      .then(() => showToast("フレンドコードを コピーしたよ"))
      .catch(() => showToast(`フレンドコード: ${fmtFriendCode(code)}`));
  });
  $("btnAddFriend").addEventListener("click", async () => {
    if (!window.BMNet || !myProfile){ showToast("オンラインに つながっていないよ"); return; }
    const code = $("inputFriendCode").value.replace(/\D/g, "");
    if (code.length !== 8){ showToast("8けたの フレンドコードを いれてね"); return; }
    if (code === myProfile.code){ showToast("それは じぶんの コードだよ"); return; }
    if (friendLinks.filter(l => l.status === "accepted").length >= FRIEND_MAX){ showToast(`フレンドは ${FRIEND_MAX}にん までだよ`); return; }
    const btn = $("btnAddFriend");
    btn.disabled = true;
    try{
      const p = await BMNet.findByCode(code);
      if (!p){ showToast("その コードの ひとは みつからないよ"); return; }
      profileCache[p.uid] = p;
      if (!confirm(`「${friendName(p.uid)}」に フレンドしんせいを おくる?`)) return;
      const r = await BMNet.sendFriendRequest(p.uid);
      showToast(r === "accepted" ? `${friendName(p.uid)}と フレンドに なったよ!`
        : r === "already" ? "もう フレンドだよ" : "しんせいを おくったよ");
      $("inputFriendCode").value = "";
    }catch(err){
      console.warn(err);
      showToast("おくれなかったよ");
    }finally{ btn.disabled = false; }
  });
  // 一覧のボタン（OK・ことわる・たいせん・やめる・とりけす）
  ["friendRequests", "friendList", "friendSent"].forEach(id => $(id).addEventListener("click", async e => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const uid = b.dataset.uid, name = friendName(uid);
    try{
      switch (b.dataset.act){
        case "accept":
          b.disabled = true;
          await BMNet.acceptFriend(uid);
          showToast(`${name}と フレンドに なったよ!`);
          break;
        case "reject":
        case "cancel":
          b.disabled = true;
          await BMNet.removeFriend(uid);
          break;
        case "remove":
          if (!confirm(`${name}と フレンドを やめますか?`)) return;
          await BMNet.removeFriend(uid);
          break;
        case "invite":
          if (!state.monsters.length){ showToast("まず「生み出す」で仲間を迎えてね"); return; }
          openOnlineModal({ friendUid: uid, name, mode: "invite" });
          break;
      }
    }catch(err){
      console.warn(err);
      b.disabled = false;
      showToast("うまく いかなかったよ");
    }
  }));

  // フレンドをさそう／おさそいを受けて対戦する
  $("btnFriendGo").addEventListener("click", async () => {
    const f = onlineFriend;
    if (!f) return;
    const team = pickedTeamSnaps();
    if (!team){ if (!isTeamRule(onlineRule)) showToast("たたかう仲間を えらんでね"); return; }
    const btn = $("btnFriendGo");
    btn.disabled = true;
    try{
      leaveOnlineBattle();
      if (f.mode === "join"){
        online = { code: f.room, role: "guest", myMonId: team[0].id, myTeamIds: team.map(t => t.id), unsub: null, timer: null };
        try{ await BMNet.joinRoom(f.room, team); }
        catch(err){
          online = null;
          if (/えらんでね/.test(err.message || "")){ showToast(err.message); return; }
          BMNet.clearInvite(f.friendUid).catch(() => {});
          closeOnlineModal();
          showToast("おさそいの へやは もう しまっていたよ");
          return;
        }
        online.unsub = BMNet.watchRoom(f.room, onRoomUpdate);
        BMNet.clearInvite(f.friendUid).catch(() => {});
      } else {
        state.onlineRule = Object.assign({}, onlineRule); saveData();
        const code = await BMNet.createRoom(team, onlineRule);
        online = { code, role: "host", myMonId: team[0].id, myTeamIds: team.map(t => t.id), unsub: null, timer: null };
        online.unsub = BMNet.watchRoom(code, onRoomUpdate);
        await BMNet.sendInvite(f.friendUid, code);
        sentInvite = { uid: f.friendUid, room: code };
        $("roomCodeBig").textContent = code;
        $("onlineWaitNote").textContent = `${f.name}に おさそいを おくったよ`;
        $("onlineFriend").classList.add("hidden");
        $("onlineWaiting").classList.remove("hidden");
      }
    }catch(err){
      console.warn(err);
      showToast("さそえなかったよ");
    }finally{ btn.disabled = false; }
  });

  // 届いたおさそいのバー
  $("btnInviteAccept").addEventListener("click", () => {
    const inv = shownInvite;
    $("inviteBar").classList.add("hidden");
    if (!inv) return;
    if (!state.monsters.length){ showToast("まず「生み出す」で仲間を迎えてね"); return; }
    if (inv.kind === "raid"){ joinRaidRoom(inv.room, inv.uid); return; }
    openOnlineModal({ friendUid: inv.uid, name: friendName(inv.uid), mode: "join", room: inv.room });
  });
  $("btnInviteLater").addEventListener("click", () => {
    const inv = shownInvite;
    $("inviteBar").classList.add("hidden");
    if (inv) BMNet.declineInvite(inv.uid).catch(err => console.warn(err));
  });
  // おさそいの有効時間が切れたらバーを消す
  setInterval(() => { if (friendLinks.length) renderFriends(); }, 30 * 1000);

  /* ---------- プレイヤー名 ---------- */
  let nameRequired = false, nameThenFriends = false;
  function openNameModal(required, thenFriends){
    nameRequired = required;
    nameThenFriends = !!thenFriends;
    $("inputPlayerName").value = state.playerName || "";
    $("btnNameCancel").classList.toggle("hidden", required);
    $("nameModal").classList.remove("hidden");
  }
  function closeNameModal(){ nameRequired = false; $("nameModal").classList.add("hidden"); }
  $("btnNameOk").addEventListener("click", () => {
    const v = $("inputPlayerName").value.replace(/\s+/g, " ").trim().slice(0, 10);
    if (!v){ showToast("なまえを いれてね"); return; }
    const first = !state.playerName;
    state.playerName = v;
    saveData();
    closeNameModal();
    pushProfile();
    renderFriends();
    showToast(first ? `よろしくね、${v}!` : "なまえを かえたよ");
    if (nameThenFriends){ nameThenFriends = false; showScreen("screen-friends"); }
  });
  $("inputPlayerName").addEventListener("keydown", e => { if (e.key === "Enter") $("btnNameOk").click(); });
  $("btnNameCancel").addEventListener("click", closeNameModal);
  $("btnEditName").addEventListener("click", () => openNameModal(false));

  /* ---------- こせい ずかん（個性の一覧） ----------
     全部の個性を種類べつに見られる。自分の牧場で その個性を持っている子の数も出す */
  const SKILL_CATS = [
    { id: "all",  label: "ぜんぶ" },
    { id: "atk",  label: "こうげき", types: ["doubleHit","crit","bonusFixedDamage","lowHpAtkBoost","everyNthBoost","ignoreDefense","wildVariance","stackingAtkBoost","instaKill","alwaysFirst"] },
    { id: "def",  label: "まもり",   types: ["surviveFatal","reflectDamage","defBonus","dodgeChance","critImmune"] },
    { id: "heal", label: "かいふく", types: ["lifesteal","regenOnTurn","healOnHitTaken"] },
    { id: "foe",  label: "じゃま",   types: ["poisonOnHit","debuffOnHit","spdDownOnHit"] }
  ];
  function skillCat(ind){ return SKILL_CATS.find(c => c.types && c.types.includes(ind.type)) || SKILL_CATS[0]; }
  let skillTab = "all", skillMark = [];
  function openSkills(mark){
    skillMark = mark || [];
    skillTab = "all";
    renderSkills();
    $("skillModal").classList.remove("hidden");
    const first = $("skillList").querySelector(".skill-row.mark");
    if (first) first.scrollIntoView({ block: "center" });
    else $("skillList").scrollTop = 0;
  }
  function renderSkills(){
    $("skillTabs").innerHTML = SKILL_CATS.map(c =>
      `<button type="button" class="gacha-tab${c.id === skillTab ? " on" : ""}" data-cat="${c.id}" role="tab" aria-selected="${c.id === skillTab}">${c.label}</button>`).join("");
    // 牧場で その個性を持っている子の数
    const owned = INDIVIDUALITIES.map(() => 0);
    state.monsters.forEach(m => {
      owned[m.individuality]++;
      if (m.individuality2 != null) owned[m.individuality2]++;
    });
    const rows = INDIVIDUALITIES.map((ind, i) => ({ ind, i, cat: skillCat(ind) }))
      .filter(r => skillTab === "all" || r.cat.id === skillTab);
    const have = INDIVIDUALITIES.filter((_, i) => owned[i] > 0).length;
    $("skillCount").textContent = `ぼくじょうで みつけた こせい ${have} / ${INDIVIDUALITIES.length}`;
    $("skillList").innerHTML = rows.map(({ ind, i, cat }) => `<div class="skill-row${skillMark.includes(i) ? " mark" : ""}${owned[i] ? "" : " none"}">
        <div class="skill-head"><b>${escapeHtml(ind.name)}</b><i class="skill-cat cat-${cat.id}">${cat.label}</i></div>
        <p>${escapeHtml(ind.desc)}</p>
        <small>${owned[i] ? `もっている子: ${owned[i]}ひき` : "まだ いない"}${skillMark.includes(i) ? " ・ この子の こせい" : ""}</small>
      </div>`).join("");
  }
  $("skillTabs").addEventListener("click", e => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    skillTab = b.dataset.cat;
    renderSkills();
    $("skillList").scrollTop = 0;
  });
  $("btnSkills").addEventListener("click", () => openSkills());
  $("btnDetailSkills").addEventListener("click", () => {
    const m = detailMon;
    openSkills(m ? [m.individuality, m.individuality2].filter(x => x != null) : []);
  });
  $("closeSkills").addEventListener("click", () => $("skillModal").classList.add("hidden"));
  $("skillModal").addEventListener("click", e => { if (e.target.id === "skillModal") $("skillModal").classList.add("hidden"); });

  /* ---------- おしらせ（バランス調整・ルール変更・新しい機能） ----------
     新しいものを先頭に足す。まだ読んでいないものは「はじめる」のあとに表示し、牧場の「おしらせ」でいつでも読める。
     はじめて遊ぶ人には、それまでのおしらせは既読あつかいにする */
  // まもりの 空ぶりの あと、つぎの ターン まもれなく なるか。
  // guardFree（ふくろうのれい）は 空ぶりを 1かいだけ ゆるす。2かい つづけて 空ぶると まもれなく なる（2026/12/09。まえは ずっと まもれた）
  // freeOnce ＝ うら塔の「かぜ」。おなじく 1かいだけ（2026/12/15。まえは ずっと まもれて、まもる だけで 勝てた）
  function guardLockAfter(c, whiffed, freeOnce){
    if (!whiffed){ c.guardFreeUsed = false; return false; }
    if ((freeOnce || hasSpecial(c, "guardFree")) && !c.guardFreeUsed){ c.guardFreeUsed = true; return false; }
    c.guardFreeUsed = false;
    return true;
  }
  const NEWS = [
    { id: "2026-12-21-rankfix", date: "2026/12/21", title: "みんなの ランキングを なおしました",
      items: [
        { tag: "fix", text: "ランキングを よみこめなかった とき、何度も よみなおし つづけて しまうのを なおしました" },
        { tag: "fix", text: "ランク戦の ランキングで、よみこみちゅう・よみこめなかった ときも「まだ 人が いない」と でて いたのを なおしました" }
      ] },
    { id: "2026-12-16-rankhard", date: "2026/12/16", title: "ランク戦の A・S を つよく しました",
      items: [
        { tag: "rule", text: "ランク戦の A・S ランクの あいてが つよく なりました。S は ゴールドの Lv.70 でも かんたんには 勝てません。いまの ランクは そのままです" }
      ] },
    { id: "2026-12-16-rankhourly", date: "2026/12/16", title: "みんなの ランキングが 1じかんごとに なりました",
      items: [
        { tag: "rule", text: "塔と ランク戦の みんなの ランキングが、1日1かい → 1じかんごとに こうしん されるように なりました" }
      ] },
    { id: "2026-12-15-bakuretsu", date: "2026/12/15", title: "ばくれつを つよく しました・ランク戦の A を つよく しました",
      items: [
        { tag: "up", text: "ばくれつ：ついかの ダメージが 100 → あいての さいだいHPの 10%（じぶんの こうげき力まで）に なりました" },
        { tag: "rule", text: "ランク戦の A ランクの あいてが つよく なり、こちらの くせを よく よむように なりました（おなじ ボタンばかり おすと 勝ちにくい）" }
      ] },
    { id: "2026-12-15-jaaku", date: "2026/12/15", title: "じゃあくを よわく しました",
      items: [
        { tag: "down", text: "じゃあく：あいての ぼうぎょを はんぶん むし → 3わり むし に なりました（ほかの 個性より 勝ちやすかったため）" }
      ] },
    { id: "2026-12-15-rankup", date: "2026/12/15", title: "ランク戦の C・B を つよく しました",
      items: [
        { tag: "rule", text: "ランク戦の C・B ランクの あいてが つよく なりました（C は Lv.28 くらいから、B は Lv.45 くらいから）。C ランクの あいても 個性が 2つ あります" }
      ] },
    { id: "2026-12-15-kaze", date: "2026/12/15", title: "うら塔の「かぜ」を なおしました",
      items: [
        { tag: "down", text: "うら塔の ふしぎな ちから「かぜ」：まもるの からぶりを ゆるすのは 1かいだけに なりました。2かい つづけて からぶると、つぎは まもれません（まえは ずっと まもれました）" },
        { tag: "rule", text: "いままでの 塔の きろくは そのままです" }
      ] },
    { id: "2026-12-15-rank", date: "2026/12/15", title: "ランク戦が はじまりました",
      items: [
        { tag: "new", text: "バトルに「ランク戦」が ふえました。C から はじまって B・A・S を めざします。ポイントは 0〜200。200に なると つぎの しあいが「しょうかくせん」で、勝つと 上の ランクの 30ポイントから はじまります" },
        { tag: "new", text: "3びきの チームで 1たい1を 3かい、先に 2しょうで 勝ち。なんかいでも あそべます。あいては コンピューターで、1戦ごとに かわります。ガチャの いしょうも きてきます" },
        { tag: "new", text: "1勝で C 20・B 30・A 40・S 50コイン（1日 5勝まで。そのあとは 10コイン）。ランクが あがると ごほうび（B 300・A 600・S 1000。シーズンごとに 1かい）。Sランクに なると しょうごうが もらえます" },
        { tag: "new", text: "シーズンは 1か月。月が かわると 1つ 下の ランクから また スタートします" }
      ] },
    { id: "2026-12-10-newgacha", date: "2026/12/10", title: "あたらしい ガチャが 2つ ふえました",
      items: [
        { tag: "new", text: "おまつりガチャ（80コイン）：ふく・あし・かお・てもちの そうびだけが でます。SSR は 6しゅるいで、大はなび・ねがいごと・ばけ返し・かみなり など あたらしい ちからつき" },
        { tag: "new", text: "こせいの たねガチャ（150コイン）：たねを つかうと、仲間の こせいを 1つ かえられます。たねは 2しゅるいで、N は ランダム、SSR は こせいが きまっています" },
        { tag: "new", text: "こせいの たねガチャの SSR（10%）は 6しゅるい。3日ごとに いれかわります（いまの SSR は ガチャの 画面で 見られます）" },
        { tag: "new", text: "たねの つかいかた：牧場の「くわしく」→「どうぐ」→「こせいの たね」。1つめ・2つめの どちらを かえるか えらべます。まえの こせいは なくなります" },
        { tag: "fix", text: "牧場や ずかんの 一覧を かるく しました（牧場で 動くのは えらんだ子だけ）" }
      ] },
    { id: "2026-12-10-guardpoison", date: "2026/12/10", title: "まもりと どくの ちょうせい",
      items: [
        { tag: "rule", text: "あいてが まもりに せいこうした ときは、どくのキバ・もうどく の どくが つかなく なりました" }
      ] },
    { id: "2026-12-10-reborn", date: "2026/12/10", title: "てんせいの ほし が できました",
      items: [
        { tag: "new", text: "ショップで「てんせいの ほし」が かえます。キラ 2000コイン（ノーマルの子を キラに）・ゴールド 4000コイン（キラの子を ゴールドに）。つかえるのは Lv.MAX に なった子だけ" },
        { tag: "new", text: "つかうと Lv.1 に もどって そだてなおしに なります。なまえ・見た目・個性・そうびは そのまま。キラ・ゴールドに なると 2つめの個性・Lv上限アップ・つよさアップが つきます" },
        { tag: "new", text: "つかいかた：牧場で 子を えらんで「くわしく」→「どうぐ」→「てんせい」" }
      ] },
    { id: "2026-12-10-shop", date: "2026/12/10", title: "ショップが できました",
      items: [
        { tag: "new", text: "いちばん 右の ボタンが「ガチャ＆ショップ」に なり、おすと ガチャか ショップを えらべます。コインで いしょう（N 100・R 300・SR 1000コイン）を えらんで かえます。SSR は うって いません" },
        { tag: "new", text: "「きょうの おかいどく」は 毎日 1つの いしょうが 3わりびき" },
        { tag: "new", text: "どうぐ：けいけんちキャンディ 80コイン、レベルアップだま 300コイン（1日 3こまで）" },
        { tag: "new", text: "とくべつな たまご：キラの たまご 1000コイン・ゴールドの たまご 2000コイン。「生み出す」で えらんで つかうと かならず キラ／ゴールドが うまれます（ふつうの たまごは へりません）" }
      ] },
    { id: "2026-12-09-dailyrank", date: "2026/12/09", title: "みんなの ランキングは 1日1かい こうしんに なりました",
      items: [
        { tag: "rule", text: "サーバーの 読みこみが ふえすぎて、レイド・オンライン対戦・フレンドが つかえなく なることが ありました。そのため「みんなの ランキング」は 1日1かいの こうしんに かわりました（いつの ランキングかは 上に でます）。じぶんの 行は いまの 記録で でます" },
        { tag: "rule", text: "フレンドの きせかえ・レベルが こちらに みえるまで、さいだい 1時間 かかるように なりました" }
      ] },
    { id: "2026-12-09-release", date: "2026/12/09", title: "まとめて てばなせるように なりました",
      items: [
        { tag: "new", text: "シール帳の「まとめて てばなす」で、何びきも いっしょに てばなせます（おきにいりの子は えらべません）" },
        { tag: "new", text: "生まれた ときの 画面で「むかえずに てばなす」が できます。たまごの たまも もらえます" }
      ] },
    { id: "2026-12-09-counter", date: "2026/12/09", title: "じゃあく・はんげきの 個性を かえました",
      items: [
        { tag: "down", text: "じゃあく：あいての ぼうぎょを ぜんぶ むし → はんぶん むし に なりました" },
        { tag: "rule", text: "まもりの はんげきでは、はんげきする 子の 個性（れんだ・かいしんのいちげき・どくのキバ・もうどく・きゅうけつ・じゃあく など）は でなく なりました" },
        { tag: "rule", text: "はんげきを うける 子の 個性（ちょうはんしゃ・みきり・しんぴのちから・きあい・てっぺき など）は でます。ちょうはんしゃは はんげきも はねかえすように なりました" }
      ] },
    { id: "2026-12-09-bossexp", date: "2026/12/09", title: "塔の ボスの けいけんちを わけるように しました",
      items: [
        { tag: "rule", text: "塔の ボス戦で もらえる けいけんちは、チームの 子で わけるように なりました（3びきなら 1ぴき 3ぶんの1）。まえは 全員が まるごと もらえました" }
      ] },
    { id: "2026-12-09-bossinsta", date: "2026/12/09", title: "塔の ボスに いちげきひっさつが きかなく なりました",
      items: [
        { tag: "rule", text: "ぼうけんの塔・うら塔の ボス（10かいごとの 階）には、個性「いちげきひっさつ」が きかなく なりました。ふつうの こうげきに なります" }
      ] },
    { id: "2026-12-09-owl", date: "2026/12/09", title: "ふくろうのれいを なおしました",
      items: [
        { tag: "fix", text: "ふくろうのれい（まもるが からぶりしても つぎも まもれる）が ずっと つづいて いたのを なおしました。からぶりを ゆるすのは 1かいだけ。2かい つづけて からぶると つぎは まもれません" }
      ] },
    { id: "2026-12-08-ura180", date: "2026/12/08", title: "うら塔 180かいを かえました",
      items: [
        { tag: "down", text: "うら塔 180かい（うらボス）の ふしぎな ちからを「しずけさ（個性が きかない）」から「きり（こうげきが 20%で はずれる）」に かえました。ボスの階には「しずけさ」が でなく なります" }
      ] },
    { id: "2026-12-08-logout", date: "2026/12/08", title: "ログアウトの しかたが かわりました",
      items: [
        { tag: "rule", text: "ログアウトすると、この端末の 牧場は けされます（クラウドに ほぞん されているので、おなじ Google で ログインすれば もどります）" },
        { tag: "fix",  text: "ログアウトを くりかえすと、みんなの ランキングに おなじ 人が いくつも でる もんだいを なおしました" }
      ] },
    { id: "2026-12-07-privacy", date: "2026/12/07", title: "フレンドの タブ・データを まもる",
      items: [
        { tag: "new", text: "「フレンド」が 下の タブ（バトルの よこ）に なりました" },
        { tag: "new", text: "せっていの「データを まもる」で Google に つないでおくと、スマホを かえても 牧場を もどせます。まだの 人は 牧場の 上に あんないが でるよ" },
        { tag: "new", text: "せっていに「プライバシーについて」と「データを ぜんぶ けす」を ふやしました" }
      ] },
    { id: "2026-12-07-onlinerule", date: "2026/12/07", title: "オンライン対戦の ルール・せってい画面",
      items: [
        { tag: "new",  text: "オンライン対戦で ルールを えらべます：1たい1・3たい3 かちぬき・3たい3 2ほんせんしゅ。「アイテムなし」も つけられるよ" },
        { tag: "new",  text: "右上の はぐるまで せってい：おと・プレイヤーめい・みんなの ランキングに のるか・ランキングに でる 子" },
        { tag: "rule", text: "みんなの ランキングは、せっていで オンに した 人だけ のります（さいしょは オフ）" },
        { tag: "rule", text: "オンライン対戦では コインが もらえなく なりました" }
      ] },
    { id: "2026-12-07-globalrank", date: "2026/12/07", title: "みんなの ランキング",
      items: [
        { tag: "new", text: "塔の ランキングに「みんな」が できました。フレンド いがいの 人とも きそえます（上位50人。プレイヤーめいは みんなに みえるよ）" },
        { tag: "new", text: "バトルで どく・やけどに なると、絵の 右上に しるしが でます" }
      ] },
    { id: "2026-12-07-skillfx", date: "2026/12/07", title: "個性が でたのが わかりやすく なった",
      items: [
        { tag: "new", text: "バトルで ダメージの 数字が とびだすように なりました。れんだは 1発ずつ 数字が でて ゆれます" },
        { tag: "new", text: "かいしん・みきり・きゅうけつ・きあい・ふっかつ など、個性や そうびの ちからが でたら 名前が 大きく でます" }
      ] },
    { id: "2026-12-07-born1", date: "2026/12/07", title: "おなじ 仲間は 1ぴきだけ",
      items: [
        { tag: "rule", text: "おなじ なまえと 誕生日の 仲間は、1つの 端末で 1ぴきだけ 生み出せます（手放しても もう一度は 生み出せません）。いま 牧場に いる子は そのままです" },
        { tag: "rule", text: "塔の ボスの階・3たいせんの 階では、おなじ なまえと 誕生日の 子を チームに 2ひき いじょう いれられません" }
      ] },
    { id: "2026-12-07-urastatus2", date: "2026/12/07", title: "うら塔 151かいからの ルール",
      items: [
        { tag: "rule", text: "うら塔の 151〜200かいでは、てきの どく・もうどく・やけどが 2ターンで なおります。みかたは なおらないので 気をつけて!" }
      ] },
    { id: "2026-12-07-ura200", date: "2026/12/07", title: "うら塔が 200かいまで のびた!",
      items: [
        { tag: "new", text: "うら塔が 151〜200かいまで のびました。上の 階は ぐんと つよく なります" },
        { tag: "new", text: "151かいから あたらしい ふしぎな ちから「あらし」（ダメージが 大きく ばらつく）・「しずけさ」（個性が きかない）" },
        { tag: "new", text: "175かい・200かいに うら塔だけの SSR そうび。200かいで しょうごう「うら塔の おう」!" }
      ] },
    { id: "2026-12-07-eggbuy", date: "2026/12/07", title: "コインで たまごが かえる",
      items: [
        { tag: "new", text: "「生み出す」画面で、たまごを 1こ 100コインで かえます（1日 5こまで。たまごが まんたんの ときは かえません）" }
      ] },
    { id: "2026-12-05-fxpick", date: "2026/12/05", title: "そうびの とくべつな ちからを えらべる",
      items: [
        { tag: "fix", text: "とくべつな ちからを もつ そうびを 2つ いじょう きると、せなかの そうび（ふくろうのれい・ふしちょうのれい など）の ちからが でないことが ありました" },
        { tag: "new", text: "モンスターの「くわしく」→「そうびの ちから」で、どの とくべつな ちからを つかうか えらべます（1ぴきに 1つ）" },
        { tag: "fix", text: "バトル画面で ながい 個性の なまえが さいごまで よめるように しました" }
      ] },
    { id: "2026-12-05-titles", date: "2026/12/05", title: "しょうごうが できた!",
      items: [
        { tag: "new", text: "ガチャを コンプしたり、塔の 100かい・うら塔の 150かいに 着くと「しょうごう」の メダルが もらえます" },
        { tag: "new", text: "メダルは ランキングと フレンドの 名前の よこに でるよ。フレンド画面で ぜんぶの しょうごうを 見られます" }
      ] },
    { id: "2026-12-05-ura", date: "2026/12/05", title: "うら塔 オープン!",
      items: [
        { tag: "new",  text: "100かいを クリアすると「うら塔」（101〜150かい）に いけます。7が つく階は 3たいせん、10かいごとに うらボス!" },
        { tag: "new",  text: "うら塔の 階には「ふしぎな ちから」が あります（きり・さかさ・ふういん など）。てきにも みかたにも はたらくよ" },
        { tag: "new",  text: "125かいと 150かいに うら塔だけの SSR そうび!" },
        { tag: "rule", text: "レイドの コインは むずかしさごとに 1日1回 もらえるように なりました（つよい 400・げきつよ 600）" }
      ] },
    { id: "2026-12-04-eggorb", date: "2026/12/04", title: "たまごの たま",
      items: [
        { tag: "new", text: "仲間を 手放すと「たまごの たま」が もらえます（ノーマル1こ・キラ2こ・ゴールド3こ）。「生み出す」で つかうと、つぎの たまごまでが 2分 ちぢみます" }
      ] },
    { id: "2026-12-04-raiddiff", date: "2026/12/04", title: "レイドが つよく なった・むずかしさを えらべる",
      items: [
        { tag: "rule", text: "りゅうおうが つよく なりました。毎ターン かならず こうげきし、おこると 2かい うごきます。毒などは ききません" },
        { tag: "new",  text: "へやで むずかしさを えらべます。「つよい」は 400コイン・20%、「げきつよ」は 600コイン・30%で りゅうおうの かんむり!" },
        { tag: "rule", text: "レイドの コインは 1日1回（その日の さいしょの 勝利）。かんむりは 勝つたびに チャンスが あります" },
        { tag: "new",  text: "ボスが「ちからを ためた」ら、つぎの ターンは すごい わざ。みんなで まもろう!" }
      ] },
    { id: "2026-12-04-raid", date: "2026/12/04", title: "レイドバトル オープン!",
      items: [
        { tag: "new", text: "バトルの「レイドバトル」で、フレンドと 2〜4人で つよい ボス「りゅうおう」に いどめます。かつと 400コイン ＋ 20%で「りゅうおうの かんむり」!" },
        { tag: "new", text: "ボスが「ちからを ためた」ら、つぎの ターンは みんなで まもろう!" }
      ] },
    { id: "2026-12-04-mamori", date: "2026/12/04", title: "まもりがみガチャ オープン!",
      items: [
        { tag: "new", text: "ちからの つく いしょうが でる「まもりがみガチャ」が できました（1かい 80コイン）。オーラや しゅごれい、せいふくや パーカーも!" },
        { tag: "new", text: "けいけんちキャンディ・レベルアップだまは「くわしく」→「どうぐ」で つかえます" }
      ] },
    { id: "2026-12-04-outfitfx", date: "2026/12/04", title: "いしょうに ちからが つきました",
      items: [
        { tag: "new", text: "R・SR の いしょうは ステータスが すこし アップ（R +3%・SR +5%）。SSR は +10% と とくべつな こうかつき! オンライン対戦でも はたらきます" },
        { tag: "rule", text: "ステータスアップは ぜんぶ あわせて +20% まで（ぼうぎょは +10 まで）。とくべつな こうかは 1つだけ はたらきます" },
        { tag: "rule", text: "「くび」の わくは「ふく」に なりました" }
      ] },
    { id: "2026-12-04-lvcap", date: "2026/12/04", title: "キラ・ゴールドの レベル上限アップ",
      items: [
        { tag: "up", text: "キラは Lv.60、ゴールドは Lv.70 まで そだつように なりました（ノーマルは これまでどおり Lv.50）。Lv.50 より上は ゆっくり つよく なります" },
        { tag: "rule", text: "オンライン対戦・なかま どうしの たたかいは これまでどおり みんな Lv.50 で たたかいます" },
        { tag: "new", text: "牧場の ならべかえに「たいりょく・こうげき・すばやさ・ぼうぎょ じゅん」を ふやしました" }
      ] },
    { id: "2026-12-03-bossup", date: "2026/12/03", title: "ぼうけんの塔の ボスが つよく なった",
      items: [
        { tag: "rule", text: "20かい いじょうの ボスが つよく なりました。HP が はんぶんを きると おこって こうげきが あがります。3びきの チームで ちからを あわせよう!" }
      ] },
    { id: "2026-12-03-towerfloors", date: "2026/12/03", title: "ぼうけんの塔に あたらしい かい",
      items: [
        { tag: "rule", text: "下1けたが 2・4・8 の かいは「レベル上限」: その かいの 数の レベルまでに そろえて たたかいます（41かいより上は Lv.40 まで）" },
        { tag: "new",  text: "下1けたが 7 の かいは「3たいせん」: ちがう子 3びきで 1たい1を 3かい。ぜんぶ 勝たないと すすめません" }
      ] },
    { id: "2026-12-03-towercoin", date: "2026/12/03", title: "ぼうけんの塔の コインを ちょうせい",
      items: [
        { tag: "down", text: "ぼうけんの塔で はじめて クリアした ときの コインを なくしました。コインは 5かいごとの たからばこで もらえます（20・50・100かいの いしょうは これまでどおり）" }
      ] },
    { id: "2026-12-03-tower", date: "2026/12/03", title: "ぼうけんの塔 オープン!",
      items: [
        { tag: "new", text: "ボスの かい（10・20・…100かい）は、ちがう子 3びきの チームで たたかう 勝ちぬき戦!" },
        { tag: "new", text: "5・15・25…95かいは「ノーマルの子だけ」などの ルールが ある かい。いろんな子を そだてて ちょうせん しよう" },
        { tag: "new", text: "バトルの「ぼうけんの塔」で、1かい〜100かいに ちょうせん できます。5かいごとに コインの たからばこ、20・50・100かいでは 塔でしか てに はいらない いしょう!" },
        { tag: "new", text: "上の かいの 敵は とても つよく、こちらの くせを よんで きます。こうげき・ためる・まもるを うまく つかおう" },
        { tag: "new", text: "フレンドと「何かいまで のぼったか」の ランキングが 見られます" }
      ] },
    { id: "2026-12-02-farmmax", date: "2026/12/02", title: "牧場の 上限 と フレンド一覧",
      items: [
        { tag: "rule", text: "牧場に いられるのは 100ぴき までに なりました（いっぱいの ときは、だれかを てばなすと 新しい子を むかえられます。いま 100ぴき より おおい人も、いる子は そのままです）" },
        { tag: "rule", text: "フレンド一覧の「オンライン」「◯ぷんまえ」の ひょうじを なくしました。かわりに フレンドの おきにいりの子の レベルが 見えます" }
      ] },
    { id: "2026-12-02-mikiri", date: "2026/12/02", title: "みきり の ちょうせい",
      items: [
        { tag: "up", text: "みきり: ためている ときに あいての こうげきを みきりで かわしたら、ためが くずれなく なりました" }
      ] },
    { id: "2026-12-02-p10fx", date: "2026/12/02", title: "10れんに カプセル演出",
      items: [
        { tag: "new", text: "10れんガチャは カプセル10こを 1こずつ ひらけるように なりました。SSR の ときは とくべつな 演出が あるよ!" }
      ] },
    { id: "2026-12-02-maxreward", date: "2026/12/02", title: "Lv.MAX ごほうび",
      items: [
        { tag: "new", text: "仲間が Lv.50（MAX）に なると、ごほうびに 400コイン もらえます（1ぴきにつき 1かい）。もう Lv.50 の子の ぶんも もらえます" }
      ] },
    { id: "2026-12-02-gacha10", date: "2026/12/02", title: "10れんガチャ と ならべかえ",
      items: [
        { tag: "new", text: "10れんガチャが できました! 10回ぶんの コインで、SR いじょうが 1つ かくてい" },
        { tag: "new", text: "牧場の「ならべかえ」で、むかえた じゅん・あたらしい じゅん・レベル じゅん・レア じゅん・なまえ じゅん に ならべられます" },
        { tag: "rule", text: "きかいで じどうで そうさしているような うごきを みつけたら、「ひとやすみ チェック」が でます（うごく モンスターを 3かい タッチすると つづけられます）" }
      ] },
    { id: "2026-12-02-favs", date: "2026/12/02", title: "おきにいりが なんびきでも",
      items: [
        { tag: "new", text: "おきにいりを なんびきでも つけられるように なりました。おきにいりの子は シール帳と なかまえらびで まえに ならびます" }
      ] },
    { id: "2026-12-02-wild", date: "2026/12/02", title: "やせいの モンスターが レベルに あった つよさに",
      items: [
        { tag: "rule", text: "やせいの モンスターは、たたかう子の レベル −2〜+1 で あらわれるように なりました（名前の よこに Lv. が でます）。つよさも たたかう子に あわせるので、つよすぎたり よわすぎたりする あいてが でにくく なります" },
        { tag: "rule", text: "Lv.15 いじょうの やせいの モンスターは、こせいを 2つ もっています" }
      ] },
    { id: "2026-12-02-nocap", date: "2026/12/02", title: "コインの 上限を なくしました",
      items: [
        { tag: "up", text: "やせいバトルの コインの「1日 300コイン まで」を なくしました。これまでどおり いくらでも もらえます" }
      ] },
    { id: "2026-12-02-coincap", date: "2026/12/02", title: "そうさの かいぜん",
      items: [
        { tag: "new",  text: "ダブルタップで 画面が 大きく ならないように しました" }
      ] },
    { id: "2026-12-02-skills", date: "2026/12/02", title: "こせい ずかん が できました",
      items: [
        { tag: "new", text: "牧場の上の「こせい ずかん」で、ぜんぶで 23しゅるいの こせいを 見られます。くわしく画面の「ほかの こせいも 見る」からも ひらけます" }
      ] },
    { id: "2026-12-02-balance", date: "2026/12/02", title: "バランス ちょうせい と あたらしい きのう",
      items: [
        { tag: "down", text: "ゴールドの「バトル開始から ため×2」を なくしました（ゴールドは HP・こうげき・すばやさ ×1.3 と 生まれつき個性2つ）" },
        { tag: "down", text: "きゅうけつ: 回復が 与えたダメージの 50% → 25% に。1回のこうげきで 回復できるのは 最大HPの 8% まで" },
        { tag: "down", text: "さいせいりょく: 毎ターンの回復が 最大HPの 10% → 6% に" },
        { tag: "rule", text: "まもるが 成功したら（あいてが こうげきしてきたら）、つぎの ターンも まもれるように なりました" },
        { tag: "new",  text: "フレンド: バトルの「フレンド」から フレンドコードで なかよくなって、たいせんに さそえます" }
      ] }
  ];
  const NEWS_TAG = { down: "ナーフ", up: "つよく", rule: "ルール", new: "あたらしい", fix: "なおした" };
  function unseenNews(){
    const seen = state.newsSeen || [];
    return NEWS.filter(n => !seen.includes(n.id));
  }
  function openNews(list){
    $("newsBody").innerHTML = list.map(n => `<section class="news-item">
      <p class="news-date">${n.date}</p><h3>${escapeHtml(n.title)}</h3>
      <ul>${n.items.map(it => `<li><i class="news-tag news-${it.tag}">${NEWS_TAG[it.tag] || ""}</i>${escapeHtml(it.text)}</li>`).join("")}</ul>
    </section>`).join("");
    $("newsModal").classList.remove("hidden");
  }
  function closeNews(){
    $("newsModal").classList.add("hidden");
    state.newsSeen = NEWS.map(n => n.id);
    saveData();
  }
  $("btnNewsClose").addEventListener("click", closeNews);
  $("closeNews").addEventListener("click", closeNews);
  $("btnNews").addEventListener("click", () => openNews(NEWS));
  function showNewsOnStart(){
    // はじめて遊ぶ人（まだ仲間がいない）には昔のおしらせは出さない
    if (!state.monsters.length && !state.newsSeen){ state.newsSeen = NEWS.map(n => n.id); saveData(); return; }
    const list = unseenNews();
    if (list.length) openNews(list);
  }

  /* ---------- Lv.MAX ごほうびの受けとり（この機能より前に Lv50 になった子のぶん） ---------- */
  function grantPastMaxRewards(){
    const list = state.monsters.filter(m => m.level >= MAX_LEVEL && !m.maxRewarded);
    if (!list.length) return;
    list.forEach(m => { m.maxRewarded = true; });
    const total = list.length * MAX_LEVEL_REWARD;
    state.coins = (state.coins || 0) + total;
    saveData();
    sfx("coin");
    showToast(`Lv.50 の子 ${list.length}ひき ぶんの ごほうび ${total}コイン!`);
  }

  /* =========================================================
     ぼうけんの塔（1〜100かい ＋ うら塔 101〜200かい）  ルールは SPEC.md「ぼうけんの塔」
     ========================================================= */
  const TOWER_TOP = 200, TOWER_OMOTE_TOP = 100, URA_MID = 150; // 100かいを クリアすると うら塔（101〜200かい）が ひらく
  function isUraFloor(f){ return f > TOWER_OMOTE_TOP; }
  /* うら塔の ふしぎな ちから: うら塔の すべての階に 1つ。てきにも みかたにも おなじように はたらく */
  const URA_FIELDS = [
    { id: "kiri",     name: "きり",     text: "こうげきが 20%で はずれる" },
    { id: "dokunuma", name: "どくぬま", text: "ターンの はじめに おたがい HPが 4% へる" },
    { id: "sakasa",   name: "さかさ",   text: "すばやさが ひくい ほうが 先に うごく" },
    { id: "fuuin",    name: "ふういん", text: "HPの かいふくが できない" },
    { id: "kaze",     name: "かぜ",     text: "まもるの からぶりを 1かいだけ ゆるす（2かい つづくと つぎは まもれない）" },
    { id: "gyakuten", name: "ぎゃくてん", text: "HPが はんぶん いかだと こうげき +20%" },
    // 151かいから
    { id: "arashi",   name: "あらし",   text: "ダメージの ばらつきが とても大きい（0.5〜1.5ばい）" },
    { id: "shizuka",  name: "しずけさ", text: "個性の ちからが きかない（おたがい）" }
  ];
  function uraField(f){
    if (!isUraFloor(f)) return null;
    const n = f > URA_MID ? URA_FIELDS.length : 6; // 101〜150かいは さいしょの 6つ、151かいからは 8つ
    let i = (f - 101) % n;
    // ボスは HPが とても多いので、わりあいで へる「どくぬま」は つけない。
    // 個性が きかない「しずけさ」も ボスでは 何も できなく なるので つけない（2026/12/08。180かいが これだった）→ つぎの ちからに する
    while (isBossFloor(f) && (URA_FIELDS[i].id === "dokunuma" || URA_FIELDS[i].id === "shizuka")) i = (i + 1) % n;
    return URA_FIELDS[i];
  }
  // うら塔 151かい〜: てきの どく・もうどく・やけどは 2ターン（ダメージ 2かい）で なおる（みかたは なおらない＝高なんいど）
  const STATUS_CURE_TURNS = 2;
  const STATUS_CURE_TEXT = "てきの どく・やけどは 2ターンで なおる";
  function statusCureOn(ctx){ return !!(battle && battle.tower && battle.tower.floor > URA_MID && ctx === battle.enemy); }
  function fieldIs(id){ return !!(battle && battle.tower && battle.tower.field === id); }
  const TOWER_STD = { hp: 500, atk: 250, spd: 250, defPct: 25 }; // ふつうの子（素のステータスの まんなか）
  const TOWER_ITEMS = { 20: "herobandana", 50: "herocape", 100: "skywings", 125: "moonmask", 150: "starwand", 175: "galaxyaura", 200: "uracrown" };
  // つよい個性（80かいから 2つめに出る）
  const STRONG_INDIV_TYPES = ["instaKill", "lifesteal", "crit", "doubleHit", "wildVariance", "stackingAtkBoost"];
  const COUNTER_CMD = { attack: "guard", guard: "charge", charge: "attack" };

  function towerBest(){ return (state.tower && state.tower.best) || 0; }
  function isBossFloor(f){ return f % 10 === 0; }
  /* 10かいごとの ならび: 1・3・6・9 ふつう ／ 2・4・8 レベル上限 ／ 5 ルール ／ 7 3たいせん ／ 0 ボス */
  function towerFloorType(f){
    const d = f % 10;
    return d === 0 ? "boss" : d === 5 ? "rule" : d === 7 ? "team3" : (d === 2 || d === 4 || d === 8) ? "cap" : "normal";
  }
  function isTeamFloor(f){ const t = towerFloorType(f); return t === "boss" || t === "team3"; }
  // レベル上限の階: その階の数まで（41かいより上は Lv.40 まで）
  function towerLevelCap(f){ return towerFloorType(f) === "cap" ? Math.min(f, 40) : null; }
  function towerPlayerLevel(mon, f){ const cap = towerLevelCap(f); return cap ? Math.min(mon.level, cap) : mon.level; }
  // HP・こうげき・すばやさ の倍率（1かいは やさしく、51かいから ぐんぐん強く）
  function towerPower(f){
    // 51〜70かいは 1かいごとに +4.5%、71かいからは +9%（100かいで 4.6倍）
    // うら塔（101かい〜）は 100かいの 4.6倍から 1かいごとに +URA_STEP
    let p = f <= 20 ? 0.76 + 0.24 * (f - 1) / 19 : (f <= 50 ? 1 : (f <= 70 ? 1 + (f - 50) * 0.045 : (f <= 100 ? 1.9 + (f - 70) * 0.09 : (f <= URA_MID ? 4.6 + (f - 100) * URA_STEP : 4.6 + 50 * URA_STEP + (f - URA_MID) * URA_STEP2))));
    if (isBossFloor(f)) p *= f >= 20 ? 1.6 : 1.3; // ボス（10かいは はじめての ボスなので やさしめ）
    if (towerRule(f)) p *= 0.85; // ルールのある階は 少し やさしく
    if (towerFloorType(f) === "cap" && f > 40) p *= 0.85; // Lv.40 までに おさえる かわりに 敵も 少し よわく
    if (towerFloorType(f) === "team3") p *= 0.9; // 3れんしょう しないと いけない かわりに 1ぴきずつは 少し よわく
    return p;
  }
  const URA_STEP = 0.025, URA_STEP2 = 0.05; // 150かいで 約5.85倍 → 200かいで 約8.35倍
  // k: 3たいせんの階の 何ひきめか（0〜2）
  function towerEnemy(f, k){
    k = k || 0;
    const rng = makeRng("tower|" + f + (k ? "|" + k : ""));
    const bd = `2000-${String(1 + ((f + k * 5) % 12)).padStart(2, "0")}-${String(1 + ((f + k * 7) % 28)).padStart(2, "0")}`;
    const mon = generateMonster("tower_" + f + (k ? "_" + k : ""), bd);
    mon.id = "tower_" + f + "_" + k;
    mon.level = Math.min(f, MAX_LEVEL);
    const v = () => 0.9 + rng() * 0.2;
    mon.baseStats = {
      hp: Math.round(TOWER_STD.hp * v()), atk: Math.round(TOWER_STD.atk * v()), spd: Math.round(TOWER_STD.spd * v()),
      defPct: Math.max(5, Math.round(TOWER_STD.defPct + (rng() * 10 - 5) + (f > 50 ? (f - 50) * 0.3 : 0)))
    };
    if (f >= 30 || isBossFloor(f)){
      let pool = INDIVIDUALITIES.map((_, i) => i).filter(i => i !== mon.individuality);
      if (f >= 80){
        const strong = pool.filter(i => STRONG_INDIV_TYPES.includes(INDIVIDUALITIES[i].type));
        if (strong.length) pool = strong;
      }
      mon.individuality2 = pool[Math.floor(rng() * pool.length)];
    }
    if (isBossFloor(f)) mon.nickname = (isUraFloor(f) ? "うらボス・" : "ボス・") + mon.nickname;
    return mon;
  }
  function towerEnemyStats(mon, f){
    const s = effectiveStats(mon);
    const p = towerPower(f);
    return { hp: Math.round(s.hp * p), atk: Math.round(s.atk * p), spd: Math.round(s.spd * p), defPct: s.defPct };
  }
  // 塔の敵の よみ（こちらの これまでの行動のくせ から、それに強いコマンドを返す）
  function towerAiCommand(base){
    const f = battle.rank ? RK_AI[battle.rank.r] : battle.tower.floor, hist = battle.pHist || [];
    const me = battle.enemy;
    const ok = c => c !== "guard" || !me.guardLocked;
    if (me.charge) return base; // ためていたら ふだんどおり撃つ
    if (f >= 50 && battle.player.charge && ok("guard") && Math.random() < 0.75) return "guard";
    if (f >= 50 && hist.length >= 3 && Math.random() < (f >= 80 ? 0.75 : 0.6)){
      const cnt = {};
      hist.slice(-6).forEach(c => { cnt[c] = (cnt[c] || 0) + 1; });
      const pred = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      const c = COUNTER_CMD[pred];
      if (ok(c)) return c;
    } else if (f >= 20 && f < 50 && hist.length >= 2 && hist[hist.length - 1] === hist[hist.length - 2] && Math.random() < 0.6){
      const c = COUNTER_CMD[hist[hist.length - 1]];
      if (ok(c)) return c;
    }
    return base;
  }
  /* ルールのある階（5・15・…95かい）: 出られる子に 条件がつく */
  const TOWER_RULES = [
    { label: "ノーマルの子だけ", ok: m => rarityOf(m) === "normal", why: "キラ・ゴールドは でられない" },
    { label: "こうげき系の 個性を もつ子だけ", ok: m => monSkillCats(m).includes("atk"), why: "こうげき系の 個性が ない" },
    { label: "まもり・かいふく・じゃま系の 個性を もつ子だけ", ok: m => monSkillCats(m).some(c => c !== "atk"), why: "まもり・かいふく・じゃま系の 個性が ない" },
    { label: "まだ 塔で 勝ったことのない子だけ", ok: m => !(m.towerWins > 0), why: "もう 塔で 勝ったことが ある" }
  ];
  function towerRule(f){ return f % 10 === 5 ? TOWER_RULES[((f - 5) / 10) % TOWER_RULES.length] : null; }
  function monSkillCats(m){ return [m.individuality, m.individuality2].filter(x => x != null).map(i => skillCat(INDIVIDUALITIES[i]).id); }
  const TOWER_TEAM_SIZE = 3;
  let towerTeam = []; // ボスの階で えらんだ順
  function towerEligible(f){ const r = towerRule(f); return state.monsters.filter(m => !r || r.ok(m)); }
  // ボスは いる数だけでも よい。3たいせんは かならず 3びき
  function towerTeamNeed(f){ return towerFloorType(f) === "team3" ? TOWER_TEAM_SIZE : Math.min(TOWER_TEAM_SIZE, towerEligible(f).length); }
  // おなじ なまえ＋誕生日の 子（＝おなじ キャラ）は チームに 1ぴきだけ
  function charKey(m){ return m.ownerName != null && m.birthday ? m.ownerName + "|" + m.birthday : "id|" + m.id; }
  function sameCharInTeam(m){
    const k = charKey(m);
    return towerTeam.some(id => id !== m.id && (state.monsters.find(x => x.id === id) || {}).ownerName != null && charKey(state.monsters.find(x => x.id === id)) === k);
  }
  function renderTowerPicker(){
    const f = towerFloor, boss = isTeamFloor(f), rule = towerRule(f), team3 = towerFloorType(f) === "team3";
    const list = favoritesFirst(state.monsters);
    const okIds = new Set(towerEligible(f).map(m => m.id));
    if (boss) towerTeam = towerTeam.filter(id => okIds.has(id));
    else if (!okIds.has(selectedId)) selectedId = (list.find(m => okIds.has(m.id)) || {}).id || selectedId;
    const need = towerTeamNeed(f);
    $("towerPickLabel").textContent = team3 ? "3たいせん! ちがう子を 3びき えらんでね（えらんだ じゅんに 1たい1で たたかうよ）"
      : boss ? `ボスの かいは 3びき チーム! ちがう子を ${need}ひき えらんでね（えらんだ じゅんに たたかうよ）` : "たたかう仲間を えらんでね";
    $("towerPicker").innerHTML = list.map(m => {
      const order = towerTeam.indexOf(m.id);
      const dup = boss && order < 0 && sameCharInTeam(m);
      const ok = okIds.has(m.id) && !dup;
      const on = boss ? order >= 0 : m.id === selectedId;
      return `<button type="button" class="pick${on ? " on" : ""}${ok ? "" : " ng"}" data-id="${m.id}" ${ok ? "" : "disabled"} aria-pressed="${on}">
        ${boss && order >= 0 ? `<span class="pick-order">${order + 1}</span>` : ""}${isFavorite(m) ? `<span class="fav-badge small">${HEART_SVG}</span>` : ""}
        ${renderMonsterSvg(m, 56)}<span class="pick-name">${escapeHtml(m.nickname)}</span>
        <span class="pick-lv">${towerLevelCap(f) && m.level > towerLevelCap(f) ? `Lv.${m.level}→<b>${towerLevelCap(f)}</b>` : `Lv.${m.level}`}</span>${ok ? "" : `<span class="pick-ng">${dup ? "おなじ子が もう チームに いる" : rule ? rule.why : ""}</span>`}</button>`;
    }).join("");
    const ready = boss ? (need > 0 && okIds.size >= need && towerTeam.length >= need) : okIds.has(selectedId);
    $("btnTowerGo").disabled = !ready;
    $("btnTowerGo").textContent = ready ? "ちょうせん!"
      : (team3 && okIds.size < TOWER_TEAM_SIZE) ? "なかまが 3びき ひつようだよ"
      : boss ? `あと ${need - towerTeam.length}ひき えらんでね` : (okIds.size ? "たたかう仲間を えらんでね" : "ルールに あう子が いないよ");
  }
  $("towerPicker").addEventListener("click", e => {
    const b = e.target.closest(".pick");
    if (!b || b.disabled) return;
    const id = b.dataset.id;
    if (isTeamFloor(towerFloor)){
      const i = towerTeam.indexOf(id);
      const mon = state.monsters.find(x => x.id === id);
      if (i >= 0) towerTeam.splice(i, 1);
      else if (mon && sameCharInTeam(mon)) showToast("おなじ子は チームに 1ぴきだけ だよ");
      else if (towerTeam.length < TOWER_TEAM_SIZE) towerTeam.push(id);
      else showToast("3びき まで だよ（はずしたい子を もう一度 タップ）");
    } else {
      selectedId = id;
    }
    renderTowerPicker();
  });
  // ボス戦（チーム）: 先頭が たおれたら、ターンの おわりに 次の子へ
  function battleTeam(){ return battle.tower && battle.tower.entered ? battle.tower.entered : [battle.player.mon]; }
  function switchTowerMember(){
    const t = battle.tower;
    battle.pendingSwitch = false;
    t.idx++;
    const mon = state.monsters.find(m => m.id === t.team[t.idx]);
    battle.player = makeCtx(mon, effectiveStats(mon));
    t.entered.push(mon);
    const stage = $("playerSvg");
    stage.innerHTML = renderMonsterSvg(mon, 112);
    stage.classList.remove("fainted", "attack-left", "attack-right", "hit-shake", "level-up");
    $("playerName").textContent = `${mon.nickname} Lv.${mon.level} (${t.idx + 1}/${t.team.length})`;
    $("playerIndiv").textContent = "個性: " + indivName(mon);
    logMsg(`${mon.nickname} が でてきた! (のこり ${t.team.length - t.idx - 1}ひき)`);
    updateBars();
  }

  // 3たいせん: 1せん 勝ったら、ターンの おわりに 次の ペアへ（HP は どちらも まんたんから）
  function nextTeam3Match(){
    const t = battle.tower;
    battle.pendingNext = false;
    t.eIdx++; t.idx++;
    const mon = state.monsters.find(m => m.id === t.team[t.idx]);
    const en = t.enemies[t.eIdx];
    const lv = towerPlayerLevel(mon, t.floor);
    battle.player = makeCtx(mon, effectiveStats(mon, lv));
    battle.enemy = makeCtx(en, towerEnemyStats(en, t.floor));
    t.entered.push(mon);
    battle.pHist = [];
    $("playerSvg").innerHTML = renderMonsterSvg(mon, 112);
    $("enemySvg").innerHTML = renderMonsterSvg(en, 112);
    ["playerSvg", "enemySvg"].forEach(id => $(id).classList.remove("fainted", "attack-left", "attack-right", "hit-shake", "level-up"));
    $("playerName").textContent = `${mon.nickname} Lv.${lv} (${t.idx + 1}/${t.team.length})`;
    $("enemyName").textContent = `${en.nickname} Lv.${en.level}`;
    $("playerIndiv").textContent = "個性: " + indivName(mon);
    $("enemyIndiv").textContent = "個性: " + indivName(en);
    logMsg(`${t.eIdx + 1}せんめ! ${mon.nickname} vs ${en.nickname}`);
    updateBars();
  }

  function towerReward(f){
    // はじめて クリアした ときの コインは なし（もらえすぎ防止）。5の倍数の階の たからばこと 塔の いしょうだけ
    // うら塔の たからばこは 1かいあたり ×4（420〜600コイン）
    return { chest: f % 5 === 0 ? f * (isUraFloor(f) ? 4 : 5) : 0, item: TOWER_ITEMS[f] || null };
  }

  // 勝ったとき（はじめての階なら ごほうび。たからばこは 塔の画面に もどったときに 発表）
  let pendingChest = null;
  function towerWin(){
    const f = battle.tower.floor;
    battleTeam().forEach(m => { m.towerWins = (m.towerWins || 0) + 1; });
    if (f !== towerBest() + 1){
      logMsg("この かいは クリアずみ（2かいめからは けいけんちだけ）");
      return;
    }
    state.tower = { best: f, at: Date.now() };
    towerFloor = Math.min(TOWER_TOP, f + 1); // 塔に もどったら つぎの かいを えらんでおく
    const r = towerReward(f);
    logMsg(`${f}かい クリア!`);
    if (r.chest || r.item){
      if (r.chest) state.coins += r.chest;
      if (r.item) state.wardrobe[r.item] = (state.wardrobe[r.item] || 0) + 1;
      pendingChest = { floor: f, coins: r.chest, item: r.item };
      logMsg("たからばこを みつけた! 塔に もどって あけよう");
    }
    if (f === TOWER_OMOTE_TOP) logMsg("てっぺん とうたつ!! おめでとう! …おや? うら塔への とびらが ひらいた!");
    if (f === URA_MID) logMsg("うら塔 150かい とうたつ!! …まだ うえに つづいている!");
    if (f === TOWER_TOP) logMsg("うら塔の てっぺん 200かい とうたつ!!! ほんとうに すごい!");
    pushProfile();
  }

  /* ---------- 塔の画面 ---------- */
  let towerFloor = 1;
  function renderTower(){
    const best = towerBest();
    const maxSel = Math.min(TOWER_TOP, best + 1);
    towerFloor = Math.max(1, Math.min(towerFloor, maxSel));
    const f = towerFloor;
    $("towerBest").textContent = best ? `さいこう ${best}かい` : "まだ 0かい";
    const ura = isUraFloor(f);
    $("towerFloorCard").classList.toggle("ura", ura);
    $("towerTitle").textContent = ura ? "うら塔" : "ぼうけんの塔";
    // おもて／うら の きりかえ（うらは 100かいを クリアしたら）
    const uraOpen = best >= TOWER_OMOTE_TOP;
    $("towerSide").innerHTML = `<button type="button" class="tside${ura ? "" : " on"}" data-side="omote">おもて 1〜100</button>`
      + `<button type="button" class="tside ura${ura ? " on" : ""}" data-side="ura" ${uraOpen ? "" : "disabled"}>${uraOpen ? "うら塔 101〜200" : "うら塔 ？？？"}</button>`;
    $("towerSideNote").classList.toggle("hidden", uraOpen);
    $("towerFloorNum").textContent = f;
    $("towerPrev").disabled = f <= 1;
    $("towerNext").disabled = f >= maxSel;
    const boss = isBossFloor(f), cleared = f <= best;
    $("towerBoss").classList.toggle("hidden", !boss);
    const mon = towerEnemy(f);
    const ftype = towerFloorType(f);
    $("towerEnemy").innerHTML = ftype === "team3" ? [0, 1, 2].map(k => renderMonsterSvg(towerEnemy(f, k), 70)).join("") : renderMonsterSvg(mon, boss ? 110 : 96);
    $("towerEnemy").classList.toggle("silhouette", !cleared);
    $("towerEnemyName").textContent = ftype === "team3" ? (cleared ? [0, 1, 2].map(k => towerEnemy(f, k).nickname).join("・") : "3びきが まちかまえている…")
      : cleared ? `${mon.nickname}（${indivName(mon)}）` : (boss ? "ボスが まちかまえている…" : "なにかが いる…");
    const uStars = Math.min(5, Math.ceil((f - 100) / 20));
    $("towerLevel").innerHTML = f <= 50 ? `おすすめ <b>Lv.${f}</b>`
      : ura ? `うらの むずかしさ <b class="stars ura-stars">${"★".repeat(uStars)}${"☆".repeat(5 - uStars)}</b>`
      : `むずかしさ <b class="stars">${"★".repeat(Math.min(5, Math.ceil((f - 50) / 10)))}${"☆".repeat(5 - Math.min(5, Math.ceil((f - 50) / 10)))}</b>`;
    const rule = towerRule(f);
    const cap = towerLevelCap(f);
    const ruleHtml = rule ? `<b>ルール</b> ${rule.label}`
      : boss ? `<b>ボス</b> 3びき チームで たたかう 勝ちぬき戦`
      : ftype === "team3" ? `<b>3たいせん</b> 1たい1を 3かい。ぜんぶ 勝てば クリア`
      : cap ? `<b>レベル</b> Lv.${cap} までに そろえて たたかう` + (f > 40 ? "（敵も すこし よわめ）" : "") : "";
    $("towerRule").classList.toggle("hidden", !ruleHtml);
    $("towerRule").innerHTML = ruleHtml;
    const uf = uraField(f);
    $("towerField").classList.toggle("hidden", !uf);
    $("towerField").innerHTML = uf ? `<b>ふしぎな ちから「${uf.name}」</b> ${uf.text}` + (f > URA_MID ? `<br><b>151かい〜</b> ${STATUS_CURE_TEXT}` : "") : "";
    const r = towerReward(f);
    $("towerReward").innerHTML = cleared ? "クリアずみ（けいけんちだけ もらえるよ）"
      : (r.chest ? `はじめて クリア: たからばこ <b>${r.chest}コイン</b>` : "つぎの たからばこは 5の ばいすうの かい")
        + (r.item ? ` ＋ <b class="tower-item-note">塔の いしょう!</b>` : "");
    // マップ（おもては 上が100かい、うらは 上が150かい）
    let cells = "";
    const base = ura ? TOWER_OMOTE_TOP : 0, rows = 10;
    $("towerMap").classList.toggle("ura", ura);
    for (let row = rows - 1; row >= 0; row--){
      for (let col = 0; col < 10; col++){
        const n = base + row * 10 + col + 1;
        const cls = ["tcell", n <= best ? "done" : (n === best + 1 ? "next" : "lock"), n === f ? "sel" : "", isBossFloor(n) ? "boss" : (n % 5 === 0 ? "chest" : ""), TOWER_ITEMS[n] ? "treasure" : "", "t-" + towerFloorType(n)].join(" ");
        cells += `<button type="button" class="${cls}" data-f="${n}" ${n > best + 1 ? "disabled" : ""} aria-label="${n}かい">${n}</button>`;
      }
    }
    $("towerMap").innerHTML = cells;
    // 塔の いしょう
    $("towerTreasures").innerHTML = Object.keys(TOWER_ITEMS).map(k => {
      const it = BMOutfits.BY_ID[TOWER_ITEMS[k]], has = !!state.wardrobe[it.id];
      return `<div class="witem${has ? "" : " locked"}">${itemVisual(it, 52, "witem-img")}${has ? "" : '<span class="q">?</span>'}
        <span class="wname">${has ? it.name : "？？？"}</span><span class="tower-floor-chip">${k}かい</span></div>`;
    }).join("");
    fitItemIcons($("towerTreasures"));
    // たたかう仲間
    const has = state.monsters.length > 0;
    $("towerPickWrap").classList.toggle("hidden", !has);
    $("btnTowerGo").disabled = !has;
    if (has){
      if (!state.monsters.some(m => m.id === selectedId)) selectedId = (favoriteMon() || state.monsters[0]).id;
      renderTowerPicker();
    }
    renderTowerRanking("towerRanking");
  }
  $("towerSide").addEventListener("click", e => {
    const b = e.target.closest(".tside");
    if (!b || b.disabled) return;
    const best = towerBest();
    towerFloor = b.dataset.side === "ura" ? Math.max(TOWER_OMOTE_TOP + 1, Math.min(TOWER_TOP, best + 1)) : Math.min(TOWER_OMOTE_TOP, best + 1);
    renderTower();
  });
  $("towerPrev").addEventListener("click", () => { towerFloor--; renderTower(); });
  $("towerNext").addEventListener("click", () => { towerFloor++; renderTower(); });
  $("towerMap").addEventListener("click", e => {
    const b = e.target.closest(".tcell");
    if (!b || b.disabled) return;
    towerFloor = Number(b.dataset.f);
    renderTower();
    $("towerFloorCard").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("btnTower").addEventListener("click", () => { towerFloor = Math.min(TOWER_TOP, towerBest() + 1); showScreen("screen-tower"); });
  $("btnTowerBack").addEventListener("click", () => showScreen("screen-battlemenu"));
  $("btnTowerGo").addEventListener("click", () => {
    const team = isTeamFloor(towerFloor) ? towerTeam.slice() : [selectedId];
    const keys = team.map(id => charKey(state.monsters.find(x => x.id === id) || { id }));
    if (new Set(keys).size !== keys.length){ showToast("おなじ子は チームに 1ぴきだけ だよ"); return; }
    if (!team.length || !team[0]){ showToast("たたかう仲間を えらんでね"); return; }
    startBattle(null, towerFloor, team);
    showScreen("screen-battle");
  });
  function openTowerScreen(){
    renderTower();
    if (window.BMNet && myProfile) loadProfiles(friendLinks.filter(l => l.status === "accepted").map(l => l.other)).then(() => renderTowerRanking("towerRanking"));
    loadGlobalRank();
    if (pendingChest) setTimeout(openChest, 300);
  }

  /* ---------- たからばこ ---------- */
  function openChest(){
    const c = pendingChest;
    if (!c) return;
    pendingChest = null;
    const it = c.item ? BMOutfits.BY_ID[c.item] : null;
    $("chestFloor").textContent = `${c.floor}かいの たからばこ`;
    $("chestBox").classList.remove("open"); void $("chestBox").offsetWidth;
    $("chestPrize").innerHTML = (it ? `<div class="chest-item">${itemVisual(it, 120, "chest-img")}</div><p class="chest-item-name">${escapeHtml(it.name)}<small>塔でしか てに はいらない いしょう!</small></p>` : "")
      + (c.coins ? `<p class="chest-coins"><i class="coin" aria-hidden="true"></i> ${c.coins}コイン</p>` : "");
    $("chestPrize").classList.add("hidden");
    $("chestOverlay").classList.remove("hidden");
    setTimeout(() => {
      $("chestBox").classList.add("open");
      sfx(it ? "pullSSR" : "coin");
      $("chestPrize").classList.remove("hidden");
      fitItemIcons($("chestPrize"));
    }, 600);
  }
  $("btnChestClose").addEventListener("click", () => { $("chestOverlay").classList.add("hidden"); renderTower(); });

  /* ---------- フレンドランキング（いちばん上の階が高い順。同じ階は 同じ順位で、ならびは 先に着いた順） ---------- */
  /* みんなの ランキング（上位 50人）
     2026/12/09 から 1日1かいの まとめ（運営が つくる public/ranking の 1けん）を 読む。まえは みんなの プロフィールを
     1かいで 100けん 読んでいて、Firebase の 1日の 読みこみ枠を つかいきった。まとめは 3時間に 1かいまで よみなおし、端末に とっておく */
  const GLOBAL_RANK_N = 50, GLOBAL_RANK_TTL_MS = 60 * 60 * 1000, /* 2026/12/16 に 3じかん → 1じかん（まとめも 1じかんごと） */ GLOBAL_RANK_KEY = "bm_dailyRank";
  const GLOBAL_RANK_ENABLED = true;
  let rankMode = GLOBAL_RANK_ENABLED ? "all" : "friends", globalRank = null, globalRankAt = 0, globalRankLoading = false, globalRankError = false;
  let globalRankRows = null; // ランク戦の ぶん
  let globalRankFailAt = 0; // しっぱいした 時刻（すぐ よみなおすと、しっぱい → 画面 → よみなおし が とまらなく なる。2026/12/21）
  let globalRankMadeAt = 0; // まとめを つくった 時刻
  try{
    localStorage.removeItem("bm_globalRank"); // まえの しくみの のこり
    const c = JSON.parse(localStorage.getItem(GLOBAL_RANK_KEY) || "null");
    if (c && Array.isArray(c.list) && Date.now() - c.at < GLOBAL_RANK_TTL_MS){ globalRank = c.list; globalRankAt = c.at; globalRankMadeAt = c.madeAt || 0; globalRankRows = c.rk || null; }
  }catch(e){}
  function loadGlobalRank(force, forRank){
    if (!window.BMNet || !myProfile || globalRankLoading || (rankMode !== "all" && !forRank)) return;
    if (!force && globalRank && Date.now() - globalRankAt < GLOBAL_RANK_TTL_MS) return;
    if (Date.now() - globalRankFailAt < 60 * 1000) return; // しっぱいの あとは 1分 まつ
    globalRankLoading = true;
    BMNet.getDailyRanking().then(doc => {
      const list = doc && Array.isArray(doc.rows) ? doc.rows.map(r => Object.assign({ showRank: true }, r)) : [];
      globalRankRows = doc && Array.isArray(doc.rankRows) ? doc.rankRows : [];
      globalRank = list; globalRankAt = Date.now(); globalRankMadeAt = (doc && doc.at) || 0; globalRankError = false;
      try{ localStorage.setItem(GLOBAL_RANK_KEY, JSON.stringify({ at: globalRankAt, madeAt: globalRankMadeAt, list, rk: globalRankRows })); }catch(e){}
    })
      .catch(err => { console.warn("[rank]", err); globalRankError = true; globalRankFailAt = Date.now(); })
      .finally(() => { globalRankLoading = false; renderTowerRanking("towerRanking"); renderTowerRanking("friendRanking"); if ($("screen-rank").classList.contains("active")) renderRankBoard(); });
  }
  function rankTabs(){
    if (!GLOBAL_RANK_ENABLED) return "";
    return `<div class="rank-tabs"><button type="button" class="rank-tab${rankMode === "all" ? " on" : ""}" data-rank="all">みんな</button><button type="button" class="rank-tab${rankMode === "friends" ? " on" : ""}" data-rank="friends">フレンド</button></div>`;
  }
  document.addEventListener("click", e => {
    const b = e.target.closest(".rank-tab");
    if (!b) return;
    rankMode = b.dataset.rank;
    renderTowerRanking("towerRanking"); renderTowerRanking("friendRanking");
    if (rankMode === "all") loadGlobalRank();
  });
  function renderTowerRanking(id){
    const box = $(id);
    if (!box) return;
    if (rankMode === "all") return renderGlobalRanking(box);
    const rows = [{ me: true, name: state.playerName || "あなた", f: towerBest(), at: (state.tower && state.tower.at) || 0, fav: profileFav(), titles: myTitles() }];
    friendLinks.filter(l => l.status === "accepted").forEach(l => {
      const p = profileCache[l.other] || {};
      const t = p.tower || {};
      rows.push({ me: false, name: friendName(l.other), f: t.f || 0, at: t.at || 0, fav: p.fav || null, titles: p.titles || [], rank: p.rank });
    });
    rows.sort((a, b) => (b.f - a.f) || ((a.at || Infinity) - (b.at || Infinity)));
    if (rows.length === 1){
      box.innerHTML = rankTabs() + `<p class="mini center">フレンドが いると ここに ランキングが でるよ</p>` + rankRow(rows[0], 1);
      return;
    }
    // おなじ階なら おなじ順位（100・100・74・74 → 1位・1位・3位・3位）
    box.innerHTML = rankTabs() + rows.map(r => rankRow(r, 1 + rows.filter(o => o.f > r.f).length)).join("");
  }
  function renderGlobalRanking(box){
    const made = globalRankMadeAt ? new Date(globalRankMadeAt) : null;
    const note = `<p class="mini center rank-note">${made ? `${made.getMonth() + 1}月${made.getDate()}日 ${made.getHours()}時の ランキング` : "まだ ランキングが できて いないよ"}<br>プレイヤーめいは みんなに みえるよ</p>`;
    if (!window.BMNet){ box.innerHTML = rankTabs() + `<p class="mini center">オンラインに つながると みんなの ランキングが みられるよ</p>`; return; }
    if (!globalRank){
      box.innerHTML = rankTabs() + `<p class="mini center">${globalRankError ? "よみこめなかった… また あとで みてね" : "よみこみちゅう…"}</p>`;
      loadGlobalRank();
      return;
    }
    const me = BMNet.uid;
    const myRow = { me: true, name: state.playerName || "あなた", f: towerBest(), at: (state.tower && state.tower.at) || 0, fav: profileFav(), titles: myTitles() };
    // じぶんの ぶんは いまの 記録で（サーバーより 新しい ことが ある）
    // おなじ 名前・階・着いた時刻の プロフィールは おなじ人（ログアウトで ふえた ぶん）なので 1つに まとめる
    const sameKey = r => `${r.name}|${r.f}|${r.at}`;
    // じぶんの ふえた ぶんも かくす（じぶんは のる せっていの ときだけ 下で 1かい だす）
    const seen = new Set([sameKey(myRow)]);
    let rows = [];
    globalRank.filter(p => p.uid !== me && p.tower && p.tower.f > 0 && p.showRank === true).forEach(p => {
      const r = { me: false, name: p.name || "ななしさん", f: p.tower.f, at: p.tower.at || 0, fav: p.fav, titles: p.titles, rank: p.rank };
      const k = sameKey(r);
      if (seen.has(k)) return;
      seen.add(k); rows.push(r);
    });
    if (state.rankPublic) rows.push(myRow);
    rows.sort((a, b) => (b.f - a.f) || ((a.at || Infinity) - (b.at || Infinity)));
    const rankOf = r => 1 + rows.filter(o => o.f > r.f).length;
    const top = rows.slice(0, GLOBAL_RANK_N);
    let html = top.map(r => rankRow(r, rankOf(r))).join("");
    // 50位に はいって いなければ さいごに じぶんを だす（順位は 「50位より下」）
    if (!state.rankPublic) html += `<p class="mini center rank-more">あなたは まだ みんなの ランキングに のって いないよ。のりたい ときは 右上の はぐるま →「みんなの ランキングに のる」を オンに してね</p>`;
    else if (!top.includes(myRow)) html += `<p class="mini center rank-more">⋮</p>` + rankRow(myRow, null);
    box.innerHTML = rankTabs() + note + html;
  }
  function rankRow(r, rank){
    return `<div class="rank-row${r.me ? " me" : ""}">
      <span class="rank-no r${rank && rank <= 3 ? rank : ""}">${rank && rank <= 3 ? `<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 17 L4 5 L9 10 L12 2 L15 10 L20 5 L22 17 Z"/></svg>` : ""}<b>${rank || "51〜"}</b></span>
      <span class="rank-mon">${r.fav ? renderMonsterSvg(r.fav, 40) : ""}</span>
      <span class="rank-name"><span class="rank-name-text">${escapeHtml(r.name)}${r.me ? " <small>(あなた)</small>" : ""}</span>${titleBadges(r.titles, r.me ? state.rank : r.rank)}</span>
      <span class="rank-floor">${r.f ? `<b>${r.f}</b>かい` : "まだ"}</span>
    </div>`;
  }

  /* =========================================================
     ランク戦（2026/12/15）  ルールは SPEC.md「ランク戦」
     ・あいては コンピューター。1戦ごとに ランダム（k.seed）。ガチャの いしょうを きて、能力も つく（Firebase は つかわない）
     ・1たい1を 3かい、先に 2しょうで 勝ち。回数の きまりは ない。勝つと ポイントが あがり、負けると さがる
     ・C・B・A は 200ポイントで とまり、つぎの 1戦が しょうかくせん。勝つと 上の ランクの 30から。0より さがると 下の ランクへ（たりない ぶんは つづけて ひく）
     ・月が かわると あたらしい シーズン（ランクが 1つ さがって 0ポイントから）
     ========================================================= */
  const RK_NAMES = ["C", "B", "A", "S"], RK_UP = 200, RK_START_P = 30;
  const rkIsUp = (r, p) => r < 3 && p >= RK_UP; // つぎが しょうかくせんか
  const RK_WIN = [30, 25, 20, 20], RK_LOSE = [10, 15, 20, 20];
  const RK_COIN = [20, 30, 40, 50], RK_COIN_WINS = 5, RK_COIN_AFTER = 10; // 1勝の コイン。1日 5勝まで。そのあとは やせいと おなじ 10
  const RK_REWARD = [0, 300, 600, 1000];    // その シーズンで はじめて そのランクに なった ときの ごほうび
  const RK_AI = [1, 50, 85, 85];            // 塔の 何かいの「よみ」を つかうか
  const RK_MUL = [0.85, 0.98, 1.3, 1.45];   // 素の ステータス（TOWER_STD の 何ばいか）
  /* あいての「たたかいかた」：pool ＝ えらばれやすい 個性の 番号、w ＝ コマンドの くせ（こうげき・ためる・まもる） */
  const RK_THEMES = [
    { tip: "こうげきが おおい",           pool: [1, 3, 15, 19, 20, 14], w: [1.5, 0.8, 0.6] },
    { tip: "どくと のろいで よわらせる",  pool: [9, 10, 18, 21],        w: [1.2, 0.7, 1.2] },
    { tip: "まもるが おおい",             pool: [7, 12, 16, 17, 8],     w: [0.8, 0.9, 1.9] },
    { tip: "なんども かいふくする",       pool: [2, 8, 16],             w: [1, 1, 1.2] },
    { tip: "すばやくて よく かわす",      pool: [11, 13, 21, 0],        w: [1.3, 1, 0.8], spd: 1.15 },
    { tip: "いちげきに かける",           pool: [22, 19, 14, 3],        w: [0.9, 1.8, 0.6] },
    { tip: "ピンチに なると つよい",      pool: [4, 5, 6],              w: [1, 1, 1.1] },
    { tip: "つづけて こうげきする",       pool: [0, 20, 1, 2],          w: [1.7, 0.6, 0.6] },
    { tip: "ためるが おおい",             pool: [14, 15, 12, 13],       w: [0.8, 2, 0.8] },
    { tip: "バランスが いい",             pool: [],                     w: [1, 1, 1] }
  ];
  // あいての 名前（コンピューター。ルールにも そう かいてある）
  const RK_FOES = ["ゆずまる", "こたろー", "みるくてぃ", "そらまめ", "ぽてち", "あんこ", "らいおん", "つきよ", "もちお", "ぴのこ", "くろねこ", "しらたま", "はやて", "こはく", "まっちゃ", "れもん", "ほたる", "だいふく", "きなこ", "ゆきんこ", "たんぽぽ", "かぼす", "ちくわ", "すずめ", "わたげ", "ころすけ", "みかづき", "あめんぼ", "くるみ", "おにぎり", "いなずま", "ひなた", "ぷりん", "さくらもち", "どんぐり", "ぺんぎん", "こんぺいとう", "うみかぜ", "とまと", "まめしば"];
  // あいての そうび：N・R・SR・SSR の レア度を なんこ つけるか（C は N・R 2つ、B は R と SR、A・S は SSR を 1つ。S は ほぼ ぜんぶの ばしょ）
  const RK_GEAR = [["N", "R", "R"], ["R", "R", "SR"], ["SSR", "SR", "R", "R"], ["SSR", "SR", "SR", "R", "R"]];
  function rkSeason(){ const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}`; }
  function rkShuffle(list, rng){
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // いまの きろく（シーズンが かわって いたら ランクを 1つ さげて はじめる）
  function rkState(){
    const s = rkSeason();
    if (!state.rank) state.rank = { s, r: 0, p: 0, got: [], ever: 0, team: [], w: 0, l: 0 };
    const k = state.rank;
    if (k.s !== s){
      k.last = { s: k.s, r: k.r, p: k.p };
      k.s = s; k.r = Math.max(0, k.r - 1); k.p = 0; k.got = []; k.w = 0; k.l = 0; k.isNew = true;
    }
    if (k.day !== todayKey()){ k.day = todayKey(); k.dw = 0; } // dw ＝ きょうの 勝ち（コインの がくに つかう）
    if (!k.seed) rkNewSeed(k);
    return k;
  }
  // つぎの あいての たね。とじて ひらきなおしても おなじ あいて（えりごのみ できない）。1戦 おわると かわる
  function rkNewSeed(k){
    const styleOf = s => Math.floor(makeRng("rank|" + s)() * RK_THEMES.length);
    const old = k.seed;
    do { k.seed = Math.random().toString(36).slice(2, 10); } while (old && styleOf(old) === styleOf(k.seed)); // おなじ たたかいかたが つづかない
  }
  // r ランク・p ポイントの あいて。ポイントが ふえるほど すこしずつ つよい（S は 上限なしなので +50% まで）
  function rkEnemyTeam(r, p, seed){
    const key = "rank|" + seed, rng = makeRng(key);
    const theme = RK_THEMES[Math.floor(rng() * RK_THEMES.length)];
    const pick = list => list[Math.floor(rng() * list.length)];
    const st = Math.min(1, p / RK_UP);
    const mul = RK_MUL[r] * (r === 3 ? 1 + Math.min(0.5, p / 100 * 0.04) : 1 + st * 0.08);
    const lv = [28 + st * 20, 45 + st * 10, 55 + st * 10, 70][r]; // C0 で Lv28 → B0 Lv45 → A0 Lv55（2026/12/15 に C・B を あげた）
    // ガチャで でる いしょうだけ（塔・レイドの ごほうびは きない）
    const gacha = BMOutfits.ITEMS.filter(it => it.slot && it.kind !== "consumable" && ["cute", "cool", "mamori", "matsuri"].some(s => BMOutfits.inSeries(it, s)));
    const all = INDIVIDUALITIES.map((_, i) => i), used = new Set();
    const mons = [0, 1, 2].map(k => {
      const m = generateMonster(`${key}|${k}`, "2000-01-01");
      m.id = `rk_${seed}_${k}`;
      m.rarity = r === 3 ? "gold" : r === 2 || (r === 1 && k === 2) ? "kira" : "normal";
      m.level = Math.min(Math.max(1, Math.round(lv + rng() * 4 - 2)), maxLevelOf(m));
      // 1つめは たたかいかたに あった 個性、2つめは なんでも
      m.individuality = pick(theme.pool.length ? theme.pool : all);
      m.individuality2 = pick((rng() < 0.4 && theme.pool.length > 1 ? theme.pool : all).filter(i => i !== m.individuality));
      const v = () => mul * (0.9 + rng() * 0.2);
      m.baseStats = { hp: Math.round(TOWER_STD.hp * v()), atk: Math.round(TOWER_STD.atk * v()), spd: Math.round(TOWER_STD.spd * v() * (theme.spd || 1)), defPct: [18, 25, 32, 40][r] };
      m.outfit = {};
      RK_GEAR[r].forEach(rar => {
        const list = gacha.filter(it => it.rarity === rar && !m.outfit[it.slot] && !(rar === "SSR" && used.has(it.id)));
        if (!list.length) return;
        const it = pick(list);
        m.outfit[it.slot] = it.id;
        if (rar === "SSR"){ used.add(it.id); m.fxPick = it.id; } // チームで おなじ SSR は きない
      });
      return m;
    });
    return { theme, name: pick(RK_FOES), mons: rkShuffle(mons, rng), show: mons }; // mons ＝ たたかう じゅん（画面では 見せない）
  }

  /* ---------- 画面 ---------- */
  function rkEmblem(r, size){
    const c = [["#d9f2dd", "#6fbf8b"], ["#d7efff", "#4f9df0"], ["#ffe0ec", "#ff5c93"], ["#fff3b0", "#f4b400"]][r];
    const u = "rke" + (svgRenderSeq++);
    const wing = `<path d="M30 62 Q8 60 4 38 Q14 44 20 42 Q8 34 8 20 Q20 32 30 34 Z" fill="${c[0]}"/>`;
    return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient></defs>
      <g stroke="#43305e" stroke-width="3.4" stroke-linejoin="round">
      ${r >= 2 ? wing + `<g transform="translate(120 0) scale(-1 1)">${wing}</g>` : ""}
      ${r === 3 ? `<path d="M40 22 L36 2 L50 12 L60 0 L70 12 L84 2 L80 22 Z" fill="#ffd84a"/><circle cx="60" cy="14" r="3.4" fill="#ff5c93" stroke-width="2"/>` : ""}
      <path d="M60 18 L94 28 V62 Q92 92 60 110 Q28 92 26 62 V28 Z" fill="#fff"/><path d="M60 27 L86 35 V62 Q84 85 60 99 Q36 85 34 62 V35 Z" fill="url(#${u})"/></g>
      <text x="60" y="78" font-size="44" font-weight="900" text-anchor="middle" fill="#fff" stroke="#43305e" stroke-width="7" paint-order="stroke" stroke-linejoin="round" font-family="sans-serif">${RK_NAMES[r]}</text></svg>`;
  }
  function rkBadge(k){ return k && k.s === rkSeason() && k.r > 0 && RK_NAMES[k.r] ? `<i class="rk-mini rk-${RK_NAMES[k.r]}" title="ランク戦 ${RK_NAMES[k.r]}ランク">${RK_NAMES[k.r]}</i>` : ""; }
  function rkBar(r, p){
    return r === 3 ? `<p class="rk-pt"><b>${p}</b> ポイント</p>`
      : `<div class="rk-bar${rkIsUp(r, p) ? " full" : ""}"><i style="width:${Math.min(100, p / RK_UP * 100)}%"></i></div><p class="rk-pt"><b>${p}</b> / ${RK_UP}　${rkIsUp(r, p) ? `つぎは ${RK_NAMES[r + 1]}への しょうかくせん!` : `あと ${RK_UP - p} で しょうかくせん`}</p>`;
  }
  let rkPushedAt = 0;
  let rkPending = null; // もどった ときに 見せる けっか
  const rkLive = () => !!(battle && battle.rank && !battle.over);
  function renderRank(){
    const k = rkState();
    // とちゅうで アプリを とじた・ほかの バトルを はじめた：その 1戦は まけ
    if (k.playing && !rkLive()) rkFinish(false, true);
    const isUp = rkIsUp(k.r, k.p), t = rkEnemyTeam(k.r, k.p, k.seed);
    const d = new Date(), left = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate();
    $("rkSeason").textContent = `${d.getMonth() + 1}月シーズン ・ ${left ? `あと ${left}日` : "きょうまで"}`;
    $("rkEmblem").innerHTML = rkEmblem(k.r, 132);
    $("rkName").textContent = RK_NAMES[k.r] + "ランク";
    $("rkBar").innerHTML = rkBar(k.r, k.p);
    $("rkRecord").textContent = `こんげつ ${k.w}しょう ${k.l}はい ／ つぎの 勝ちで ${rkWinCoins(k)}コイン`;
    $("rkNew").classList.toggle("hidden", !(k.isNew && k.last));
    if (k.isNew && k.last) $("rkNew").textContent = `あたらしい シーズン! まえは ${RK_NAMES[k.last.r]}ランク。${RK_NAMES[k.r]}ランクから スタート!`;
    $("rkFoe").classList.toggle("is-up", isUp);
    {
      $("rkFoeName").textContent = `${isUp ? "しょうかくせん：" : "あいて："}${t.name}`;
      $("rkFoeTip").innerHTML = `「${t.theme.tip}」<br>出てくる じゅんばんは ひみつ`;
      $("rkFoeMons").innerHTML = t.show.map(m => `<div class="rk-foe-mon">${renderMonsterSvg(m, 70)}<b>${escapeHtml(m.nickname)}</b><small>Lv.${m.level}</small><small>${indivName(m)}</small>${m.fxPick ? `<small class="rk-ssr">${escapeHtml(BMOutfits.BY_ID[m.fxPick].name)}</small>` : ""}</div>`).join("");
      renderRankPicker();
    }
    $("rkRules").innerHTML = `<li>1たい1を 3かい。<b>先に 2しょう</b>で 勝ち</li>
      <li>いまの ランク：勝ち <b>+${RK_WIN[k.r]}</b> ／ 負け <b>-${RK_LOSE[k.r]}</b></li>
      <li>コイン：1日 ${RK_COIN_WINS}勝まで 1勝 ${RK_COIN[k.r]}コイン、そのあとは ${RK_COIN_AFTER}コイン</li>
      <li>${RK_UP}ポイントに なると、つぎの しあいが <b>しょうかくせん</b></li>
      <li>しょうかくせんに 勝つと 上の ランクの ${RK_START_P}から。負けても いつもどおり へる だけ</li>
      <li>0より さがると 1つ 下の ランクへ。たりない ぶんは そこから ひくよ</li>
      <li>あいては コンピューター。1戦ごとに かわり、ポイントが ふえるほど つよい</li>
      <li>ごほうび：B ${RK_REWARD[1]}・A ${RK_REWARD[2]}・S ${RK_REWARD[3]}コイン（シーズンに 1かいずつ）</li>
      <li>シーズンは 1か月。つぎは 1つ 下の ランクから</li>
      <li>けいけんちは もらえないよ</li>`;
    renderRankBoard();
    if (rkPending) setTimeout(rkShowResult, 250);
  }
  function renderRankPicker(){
    const k = rkState(), mon = id => state.monsters.find(m => m.id === id);
    k.team = (k.team || []).filter(mon);
    $("rkPicker").innerHTML = favoritesFirst(state.monsters).map(m => {
      const order = k.team.indexOf(m.id), dup = order < 0 && k.team.some(id => charKey(mon(id)) === charKey(m));
      return `<button type="button" class="pick${order >= 0 ? " on" : ""}${dup ? " ng" : ""}" data-id="${m.id}" ${dup ? "disabled" : ""} aria-pressed="${order >= 0}">
        ${order >= 0 ? `<span class="pick-order">${order + 1}</span>` : ""}${isFavorite(m) ? `<span class="fav-badge small">${HEART_SVG}</span>` : ""}
        ${renderMonsterSvg(m, 56)}<span class="pick-name">${escapeHtml(m.nickname)}</span><span class="pick-lv">Lv.${m.level}</span>${dup ? '<span class="pick-ng">おなじ子が もう チームに いる</span>' : ""}</button>`;
    }).join("");
    const need = 3 - k.team.length;
    $("btnRankGo").disabled = need > 0;
    $("btnRankGo").textContent = state.monsters.length < 3 ? "なかまが 3びき ひつようだよ" : need > 0 ? `あと ${need}ひき えらんでね` : "しょうぶ!";
  }
  $("rkPicker").addEventListener("click", e => {
    const b = e.target.closest(".pick");
    if (!b || b.disabled) return;
    const k = rkState(), i = k.team.indexOf(b.dataset.id), x = $("rkPicker").scrollLeft;
    if (i >= 0) k.team.splice(i, 1);
    else if (k.team.length < 3) k.team.push(b.dataset.id);
    else { showToast("3びき まで だよ（はずしたい子を もう一度 タップ）"); return; }
    renderRankPicker();
    $("rkPicker").scrollLeft = x;
  });
  $("btnRank").addEventListener("click", () => showScreen("screen-rank"));
  $("btnRankBack").addEventListener("click", () => showScreen("screen-battlemenu"));
  $("btnRankGo").addEventListener("click", () => {
    const season = state.rank && state.rank.s, k = rkState();
    const team = k.team.map(id => state.monsters.find(m => m.id === id));
    // 画面を ひらいたまま 月が かわったら、ランクが かわるので 見せなおす
    if (season !== k.s || team.length !== 3 || team.some(m => !m) || rkLive()){ renderRank(); return; }
    const t = rkEnemyTeam(k.r, k.p, k.seed);
    k.playing = true; k.isNew = false;
    saveData();
    leaveOnlineBattle();
    battle = { player: null, enemy: null, over: false, vsOwn: false, tower: null, pHist: [],
      rank: { r: k.r, isUp: rkIsUp(k.r, k.p), theme: t.theme, team, enemies: t.mons, idx: 0, res: [], entered: [] } };
    setBattleLayout(false, null);
    closeLevelUp();
    $("btnBattleResult").textContent = "けっかを みる";
    $("battleLog").innerHTML = "";
    $("btnBattleResult").classList.add("hidden");
    setStamp(null);
    $("battleActions").style.display = "grid";
    $("rpsHint").classList.remove("hidden");
    logMsg(`${battle.rank.isUp ? "しょうかくせん" : "ランク戦"}! ${t.name} が しょうぶを しかけてきた!`);
    rkBout();
    setActionsEnabled(true);
    showScreen("screen-battle");
  });
  // つぎの 1たい1（HPは どちらも まんたんから）
  function rkBout(){
    const t = battle.rank, me = t.team[t.idx], en = t.enemies[t.idx];
    battle.pendingNext = false;
    battle.player = makeCtx(me, effectiveStats(me));
    battle.enemy = makeCtx(en, effectiveStats(en));
    battle.turnNo = 0; battle.pHist = [];
    t.entered.push(me);
    $("playerSvg").innerHTML = renderMonsterSvg(me, 112);
    $("enemySvg").innerHTML = renderMonsterSvg(en, 112);
    ["playerSvg", "enemySvg"].forEach(id => $(id).classList.remove("fainted", "attack-left", "attack-right", "hit-shake", "level-up"));
    $("playerName").textContent = `${me.nickname} Lv.${me.level}`;
    $("enemyName").textContent = `${en.nickname} Lv.${en.level}`;
    $("playerIndiv").textContent = "個性: " + indivName(me);
    $("enemyIndiv").textContent = "個性: " + indivName(en);
    rkScore();
    logMsg(`${t.idx + 1}せんめ! ${me.nickname} vs ${en.nickname}`);
    updateBars();
  }
  function rkNextBout(){ battle.rank.idx++; rkBout(); }
  function rkScore(){
    const t = battle.rank;
    $("battleUra").classList.remove("hidden");
    $("battleUra").innerHTML = `<b>${t.isUp ? `${RK_NAMES[t.r + 1]}への しょうかくせん` : `ランク戦 ${RK_NAMES[t.r]}`}</b><span class="rk-score">${[0, 1, 2].map(i =>
      `<i class="${t.res[i] === true ? "win" : t.res[i] === false ? "lose" : i === t.idx ? "now" : ""}">${t.res[i] === true ? "○" : t.res[i] === false ? "×" : i + 1}</i>`).join("")}</span>先に 2しょう`;
  }
  function checkEndRank(){
    const t = battle.rank;
    if (battle.over || battle.pendingNext || (battle.player.hp > 0 && battle.enemy.hp > 0)) return;
    const win = battle.enemy.hp <= 0; // あいうちは 勝ち（ほかの バトルと おなじ）
    t.res[t.idx] = win;
    const me = t.team[t.idx];
    if (win) me.wins++; else me.losses++;
    $(win ? "enemySvg" : "playerSvg").classList.add("fainted");
    logMsg(win ? `${battle.enemy.mon.nickname} に 勝った!` : `${me.nickname} は たおれた…`);
    rkScore();
    const w = t.res.filter(x => x === true).length, l = t.res.filter(x => x === false).length;
    if (w < 2 && l < 2){ battle.pendingNext = true; return; }
    battle.over = true;
    showBattleResult();
    setStamp(w >= 2 ? "win" : "lose");
    logMsg(w >= 2 ? `${w}しょう ${l}はい で ランク戦に 勝った!!` : `${w}しょう ${l}はい… ランク戦に 負けた`);
    rkFinish(w >= 2);
  }
  const rkWinCoins = k => (k.dw || 0) < RK_COIN_WINS ? RK_COIN[k.r] : RK_COIN_AFTER;
  // 日づけだけ なおす（たたかって いる あいだに 月が かわっても、その 1戦は たたかった ランクで かぞえる）
  function rkSameSeason(){
    const k = state.rank;
    if (k.day !== todayKey()){ k.day = todayKey(); k.dw = 0; }
    return k;
  }
  function rkFinish(win, quit){
    const k = rkSameSeason(), before = { r: k.r, p: k.p };
    k.playing = false;
    rkNewSeed(k);
    let coins = 0, up = 0, reward = 0;
    if (win){
      k.w++; coins = rkWinCoins(k); k.dw = (k.dw || 0) + 1;
      const promo = rkIsUp(k.r, k.p);
      k.p += RK_WIN[k.r];
      if (k.r < 3) k.p = Math.min(RK_UP, k.p);
      if (promo){
        k.r++; k.p = RK_START_P; up = 1;
        k.ever = Math.max(k.ever || 0, k.r);
        if (!k.got.includes(k.r)){ k.got.push(k.r); reward = RK_REWARD[k.r]; }
      }
    } else {
      k.l++;
      k.p -= RK_LOSE[k.r];
      if (k.p < 0){
        if (k.r > 0){ k.r--; k.p += RK_UP; up = -1; } else k.p = 0; // たりない ぶんは 下の ランクから ひく（B5 で -15 → C190）
      }
    }
    state.coins += coins + reward;
    rkPending = { win, quit, before, r: k.r, p: k.p, up, coins, reward };
    saveData();
    // 回数の きまりが ないので、Firebase の 書きこみを へらす：ランクが かわった ときは すぐ、ほかは 10分に 1かい（アプリを ひらいた ときにも おくる）
    if (up || Date.now() - rkPushedAt > 600000){ rkPushedAt = Date.now(); pushProfile(); }
  }
  function rkShowResult(){
    const x = rkPending;
    if (!x || !$("screen-rank").classList.contains("active")) return;
    rkPending = null;
    const d = x.p - x.before.p;
    const promo = rkIsUp(x.before.r, x.before.p), next = rkIsUp(x.r, x.p);
    $("rkResTitle").textContent = x.up > 0 ? "ランク アップ!!" : x.up < 0 ? "ランクが さがった…" : x.win ? "かち!" : promo ? "しょうかく ならず…" : "まけ…";
    $("rkResTitle").className = "rk-res-title " + (x.win ? "win" : "lose");
    $("rkResEmblem").innerHTML = rkEmblem(x.r, 150);
    $("rkResEmblem").className = "rk-emblem" + (x.up > 0 ? " up" : "");
    $("rkResName").innerHTML = `${RK_NAMES[x.r]}ランク` + (x.up ? "" : ` <i class="${x.win ? "up" : "down"}">${d > 0 ? "+" : ""}${d}</i>`);
    $("rkResBar").innerHTML = rkBar(x.r, x.p);
    $("rkResNote").textContent = x.quit ? "とちゅうで ぬけたので、まけに なったよ"
      : x.win ? `${x.coins}コイン もらった!` + (x.reward ? ` ランクアップの ごほうび ${x.reward}コイン!` : "") + (next ? " つぎは しょうかくせん!" : "") : "じゅんばんや そうびを かえて また いどもう!";
    $("rkResult").classList.remove("hidden");
    if (x.up > 0) sfx("pullSSR"); else if (x.win) sfx("coin");
  }
  $("btnRkResult").addEventListener("click", () => $("rkResult").classList.add("hidden"));
  // ランク戦の ランキング（1じかんごとの まとめ public/ranking の rankRows。じぶんは いまの 記録）
  function renderRankBoard(){
    const k = rkState(), s = rkSeason(), me = window.BMNet && BMNet.uid;
    const rows = (globalRankRows || []).filter(r => r.uid !== me && r.rank && r.rank.s === s && r.rank.r > 0 && RK_NAMES[r.rank.r]);
    if (state.rankPublic && k.r > 0) rows.push({ me: true, name: state.playerName || "あなた", fav: profileFav(), titles: myTitles(), rank: k });
    const val = r => r.rank.r * 100000 + (Number(r.rank.p) || 0);
    rows.sort((a, b) => val(b) - val(a));
    const made = globalRankMadeAt ? new Date(globalRankMadeAt) : null;
    $("rkBoard").innerHTML = `<p class="mini center rank-note">${made ? `${made.getMonth() + 1}月${made.getDate()}日 ${made.getHours()}時の ランキング` : ""}</p>`
      + (rows.slice(0, GLOBAL_RANK_N).map(r => {
        const no = 1 + rows.filter(o => val(o) > val(r)).length;
        return `<div class="rank-row${r.me ? " me" : ""}"><span class="rank-no r${no <= 3 ? no : ""}"><b>${no}</b></span><span class="rank-mon">${r.fav ? renderMonsterSvg(r.fav, 40) : ""}</span>
          <span class="rank-name"><span class="rank-name-text">${escapeHtml(r.name || "ななしさん")}${r.me ? " <small>(あなた)</small>" : ""}</span>${titleBadges(r.titles)}</span>
          <span class="rank-floor"><i class="rk-mini rk-${RK_NAMES[r.rank.r]}">${RK_NAMES[r.rank.r]}</i> <b>${Number(r.rank.p) || 0}</b></span></div>`;
      }).join("") || `<p class="mini center">${globalRankRows ? "まだ Bランク いじょうの 人が いないよ。いちばんのりを めざそう!" : ""}</p>`)
      + (globalRankRows ? "" : `<p class="mini center">${globalRankError ? "みんなの ランキングを よみこめなかったよ。すこし してから また ひらいてね" : window.BMNet ? "みんなの ランキングを よみこみちゅう…" : "オンラインに つながって いないので、みんなの ランキングは みられないよ"}</p>`)
      + (state.rankPublic ? "" : `<p class="mini center rank-more">のりたい ときは 右上の はぐるま →「みんなの ランキングに のる」を オンに してね</p>`);
  }

  /* =========================================================
     レイドバトル（フレンドと 2〜4人で ボスに いどむ）  ルールは SPEC.md「レイドバトル」
     ・結果は 部屋の seed と 全員の コマンド（moves）だけから、どの端末でも 同じように 計算する（raidSimulate）
     ・ふつうの バトルの 計算（resolveAttack・startOfTurn）を そのまま使う
     ========================================================= */
  const RAID_TURNS = 20, RAID_TIMEOUT_MS = 60 * 1000;
  // むずかしさ（ホストが へやで えらぶ）。ボスの つよさ と ごほうびが かわる
  const RAID_DIFFS = {
    hard:    { label: "つよい",   hpPerMember: 9000,  atk: 1800, defPct: 45, coin: 400, drop: 0.2 },
    extreme: { label: "げきつよ", hpPerMember: 11000, atk: 2000, defPct: 50, coin: 600, drop: 0.3 }
  };
  function raidDiff(room){ return RAID_DIFFS[room && room.diff] || RAID_DIFFS.hard; }
  const RAID_BOSSES = {
    ryuou: { name: "りゅうおう", item: "ryuoucrown",       spd: 650, indiv: 17 }   // HP・こうげき・ぼうぎょ は むずかしさ（RAID_DIFFS）で きまる
  };
  function raidBossMon(id){
    const b = RAID_BOSSES[id];
    return { id: "raid_" + id, nickname: b.name, individuality: b.indiv, individuality2: null, level: 50, rarity: "normal",
      body: { bodyType: 0, earType: 0, eyeType: 0, patternType: 0, mouthType: 0 }, hue: 0, color1: "#f66", color2: "#fff",
      baseStats: { hp: 1, atk: 1, spd: 1, defPct: 0 } };
  }
  // ボスの 絵（レイド用の 大きな 竜）
  function renderRaidBoss(id, size){
    const K = "#43305e";
    const u = "rb" + (svgRenderSeq++); // 絵が 2か所に あっても 色の定義が ぶつからないように
    return `<svg viewBox="0 0 200 170" width="${size}" height="${size * 0.85}" class="raid-boss-svg" aria-hidden="true">
      <defs><linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a59"/><stop offset="1" stop-color="#c2304a"/></linearGradient>
        <linearGradient id="${u}w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c5fe0"/><stop offset="1" stop-color="#43305e"/></linearGradient></defs>
      <g class="rb-wings" stroke="${K}" stroke-width="3" stroke-linejoin="round">
        <path d="M70 70 Q20 20 4 40 Q22 50 18 62 Q6 66 8 82 Q22 76 30 86 Q20 96 28 108 Q46 96 64 96 Z" fill="url(#${u}w)"/>
        <path d="M130 70 Q180 20 196 40 Q178 50 182 62 Q194 66 192 82 Q178 76 170 86 Q180 96 172 108 Q154 96 136 96 Z" fill="url(#${u}w)"/></g>
      <g stroke="${K}" stroke-width="3" stroke-linejoin="round">
        <path d="M60 160 Q52 110 70 84 Q100 64 130 84 Q148 110 140 160 Z" fill="url(#${u}b)"/>
        <path d="M84 160 Q80 120 100 110 Q120 120 116 160 Z" fill="#ffd28a"/>
        <path d="M100 112 L100 160 M86 128 L114 128 M84 144 L116 144" stroke="#e8a35a" stroke-width="2"/>
        <path d="M62 34 L50 2 L76 26 Z M138 34 L150 2 L124 26 Z" fill="#ffd84a"/>
        <path d="M58 60 Q56 26 100 22 Q144 26 142 60 Q142 92 100 96 Q58 92 58 60 Z" fill="url(#${u}b)"/>
        <path d="M76 74 Q100 102 124 74 Q122 92 100 96 Q78 92 76 74 Z" fill="#ffd28a"/>
        <path d="M70 46 L90 54 L70 58 Z M130 46 L110 54 L130 58 Z" fill="#fff6c2"/></g>
      <circle cx="78" cy="53" r="4" fill="${K}"/><circle cx="122" cy="53" r="4" fill="${K}"/>
      <circle cx="79" cy="52" r="1.4" fill="#ff6f4a"/><circle cx="121" cy="52" r="1.4" fill="#ff6f4a"/>
      <path d="M88 84 L92 90 L96 84 M104 84 L108 90 L112 84" fill="#fff" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="92" cy="72" r="2.4" fill="${K}"/><circle cx="108" cy="72" r="2.4" fill="${K}"/>
      <path d="M86 20 L92 8 L100 18 L108 8 L114 20 Z" fill="#ffd84a" stroke="${K}" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="100" cy="16" r="2.6" fill="#ff6f9f" stroke="${K}" stroke-width="1.4"/></svg>`;
  }

  /* ---------- 計算（seed と moves から 全部 やりなおす。どの端末でも 同じ結果） ---------- */
  function raidMembersOrdered(room){
    return room.memberIds.map(uid => Object.assign({ uid }, room.members[uid])).sort((a, b) => (a.order || 0) - (b.order || 0));
  }
  function raidSimulate(room){
    const boss = RAID_BOSSES[room.boss] || RAID_BOSSES.ryuou;
    const mems = raidMembersOrdered(room).filter(m => m.mon);
    const rng = mulberry32(room.seed || 1);
    const logs = [];
    const savedBattle = battle;
    battle = { rng, raid: true, tower: null };
    raidLogSink = logs;
    const party = mems.map(m => { const c = makeCtx(m.mon, effectiveStats(m.mon)); c.uid = m.uid; c.name = m.name; c.left = !!m.left; return c; });
    const df = raidDiff(room);
    const bossStats = { hp: df.hpPerMember * Math.max(2, party.length), atk: df.atk, spd: boss.spd, defPct: df.defPct };
    const B = makeCtx(raidBossMon(room.boss), bossStats);
    B.immune = true;                                  // 毒・やけど・のろい・すばやさダウンが きかない
    B.special = { type: "pierce", ratio: 0.5 };       // ボスの こうげきは ぼうぎょを はんぶん むしする
    let turn = 1, outcome = null, waitingFor = [];
    try{
      logMsg(`${boss.name} が あらわれた! (${party.length}にんで ちょうせん)`);
      for (; turn <= RAID_TURNS; turn++){
        const alive = party.filter(c => c.hp > 0);
        if (!alive.length){ outcome = "lose"; break; }
        // ボスの こうどうは コマンドを えらぶ 前に きめて 予告する
        if (!B.plan) B.plan = raidPlanBoss(B, alive, rng);
        const mv = (room.moves || {})[turn] || {};
        const need = alive.filter(c => !c.left && !mv[c.uid]);
        if (need.length){ waitingFor = need.map(c => c.uid); break; }
        logMsg(`── ${turn}ターンめ ──`);
        party.forEach(c => { c.turnStartHp = Math.max(0, c.hp); });
        raidTurn(boss, B, alive, uid => (party.find(c => c.uid === uid).left ? "guard" : mv[uid]) || "guard", B.plan);
        B.plan = null;
        B.eventsTurn = turn;
        if (B.hp <= 0){ outcome = "win"; break; }
        if (!party.some(c => c.hp > 0)){ outcome = "lose"; break; }
        if (turn === RAID_TURNS){ outcome = "lose"; logMsg(`${boss.name} は とびさって しまった…（${RAID_TURNS}ターン）`); }
      }
    } finally {
      battle = savedBattle;
      raidLogSink = null;
    }
    return { party, boss: B, turn: Math.min(turn, RAID_TURNS), outcome, waitingFor, logs,
      intent: !outcome && B.plan ? raidIntentText(boss, B.plan, party) : "" };
  }
  // ボスの つぎの こうどうを きめる（コマンドを えらぶ 前に 予告する）。おこったら 2かい うごく
  function raidPlanBoss(B, alive, rng){
    const one = () => {
      if (B.pendingBig){ B.pendingBig = false; return { act: "big" }; }
      const r = rng();
      const act = r < 0.45 ? "single" : r < 0.8 ? "all" : "charge";
      if (act === "charge"){ B.pendingBig = true; return { act }; }
      return act === "single" ? { act, target: alive[Math.floor(rng() * alive.length)].uid } : { act };
    };
    const plan = [one()];
    if (B.enraged && plan[0].act !== "charge") plan.push(one());
    return plan;
  }
  function raidIntentText(boss, plan, party){
    const name = uid => { const c = party.find(x => x.uid === uid); return c ? c.name : ""; };
    return plan.map(p => p.act === "single" ? `${name(p.target)} を ねらっている!`
      : p.act === "all" ? "みんなに ほのおを はこうと している!"
      : p.act === "charge" ? "ちからを ためようと している…"
      : "すごい わざ ドラゴン ブレスが くる!! みんな まもって!").join(" ／ つぎに ");
  }
  // 1ターン: ターンの はじめの 効果 → みんなが うごく → ボスが（予告どおりに）うごく
  function raidTurn(boss, B, alive, cmdOf, plan){
    const hpBefore = new Map([...alive, B].map(c => [c, c.hp]));
    raidFxSink = [];
    [...alive, B].forEach(c => startOfTurn(c));
    alive.forEach(c => tryRevive(c));
    const startFx = raidFxSink; raidFxSink = null;
    [...alive, B].forEach(c => { c.turnStartHp = Math.max(0, c.hp); });
    const live = alive.filter(c => c.hp > 0);
    B.lastActs = [];
    const events = B.events = [];   // えんしゅつ用（すばやい じゅんの みんな → さいごに ボス）
    // ターンの はじめの かいふく・どく などは 数字が ずれないよう ラベルだけ だす（HPは もう はんえい ずみ）
    const startLabels = startFx.filter(f => f.cls.includes("skill") || f.cls.includes("heal"));
    if (startLabels.length) events.push({ t: "fxonly", fx: startLabels });
    if (!live.length) return;
    const cmds = {};
    live.forEach(c => {
      let cmd = cmdOf(c.uid);
      if (cmd === "guard" && c.guardLocked) cmd = "attack";
      cmds[c.uid] = cmd;
      if (cmd !== "attack") c.chain = 0;
    });
    // みんなが うごく（すばやい じゅん。同じなら へやに 入った じゅん）
    live.slice().sort((a, b) => b.stats.spd - a.stats.spd).forEach(c => {
      if (B.hp <= 0 || c.hp <= 0) return;
      const cmd = cmds[c.uid];
      if (cmd === "attack"){
        const mult = c.charge || 1;
        const label = c.charge ? "ためこうげき" : "こうげき";
        c.charge = 0;
        const before = B.hp;
        raidFxSink = [];
        resolveAttack(c, B, mult, label, true, true, 0);
        events.push({ t: "atk", uid: c.uid, dmg: Math.max(0, before - B.hp), big: mult > 1, fx: raidFxSink });
        raidFxSink = null;
      } else if (cmd === "charge"){
        c.charge = CHARGE_MULT + (hasSpecial(c, "chargeUp") ? c.special.add : 0);
        logMsg(`${c.mon.nickname} は ちからを ためた! (×${c.charge})`);
        events.push({ t: "charge", uid: c.uid });
      } else {
        logMsg(`${c.mon.nickname} は みがまえた`);
        events.push({ t: "guard", uid: c.uid });
      }
    });
    // ボスが うごく（予告どおり）
    const hitBy = new Set();
    const hit = (c, power, label, hits) => {
      if (c.hp <= 0) return;
      const guarded = cmds[c.uid] === "guard";
      const before = c.hp;
      raidFxSink = [];
      resolveAttack(B, c, power, label, true, true, guarded ? GUARD_DAMAGE_MULT * (hasSpecial(c, "guardUp") ? c.special.mult : 1) : 0);
      // ボスへの はねかえし・プレイヤーの きあい など（ボスへの ダメージの 数字は のぞく）
      hits.push({ uid: c.uid, dmg: Math.max(0, before - c.hp), guarded, fx: raidFxSink });
      raidFxSink = null;
      hitBy.add(c.uid);
      if (!guarded && cmds[c.uid] === "charge" && c.charge){ c.charge = 0; logMsg(`${c.mon.nickname} の ためが くずれた…`); }
    };
    plan.forEach(p => {
      if (B.hp <= 0) return;
      const stillAlive = live.filter(c => c.hp > 0);
      if (!stillAlive.length) return;
      const hits = [];
      if (p.act === "single"){
        let t = live.find(c => c.uid === p.target && c.hp > 0) || stillAlive[0];
        B.lastActs.push(`かみつき → ${t.name}`);
        hit(t, 1.7, "かみつき", hits);
        events.push({ t: "bite", hits });
      } else if (p.act === "all"){
        B.lastActs.push("ほのおの いき → みんな");
        stillAlive.forEach(c => hit(c, 0.65, "ほのおの いき", hits));
        events.push({ t: "fire", hits });
      } else if (p.act === "big"){
        B.lastActs.push("ドラゴン ブレス!! → みんな");
        logMsg(`${boss.name} の ドラゴン ブレス!!`);
        stillAlive.forEach(c => hit(c, 2.4, "ドラゴン ブレス", hits));
        events.push({ t: "breath", hits });
      } else if (p.act === "charge"){
        events.push({ t: "bcharge" });
        B.lastActs.push("ちからを ためた");
        logMsg(`${boss.name} は ちからを ためている…! つぎの ターン すごい わざが くる! みんな まもって!`);
      }
    });
    live.forEach(c => {
      c.guardLocked = guardLockAfter(c, cmds[c.uid] === "guard" && !hitBy.has(c.uid), false);
      if (c.hp <= 0) logMsg(`${c.mon.nickname} は たおれた…`);
    });
    if (B.hp > 0 && !B.enraged && B.hp < B.maxHp / 2){
      B.enraged = true;
      B.stats = Object.assign({}, B.stats, { atk: Math.round(B.stats.atk * 1.25) });
      logMsg(`${boss.name} は おこった! こうげきが あがって 2かい うごくように なった!`);
    }
    // このターンの ダメージ（画面に「-1234」を出す）
    [...alive, B].forEach(c => { c.lastDmg = Math.max(0, hpBefore.get(c) - Math.max(0, c.hp)); });
    if (B.hp <= 0) logMsg(`${boss.name} を たおした!!`);
  }

  /* ---------- 画面 ---------- */
  let raid = null; // { code, unsub, room, turnSeenAt, turnSeen, rewarded }
  function raidMe(){ return myUid(); }
  function raidMemberMon(){ const m = state.monsters.find(x => x.id === selectedId) || favoriteMon() || state.monsters[0]; return m || null; }
  function openRaidScreen(){
    if (!window.BMNet || !myProfile){ showToast("オンラインに つながると あそべるよ"); return; }
    if (!state.monsters.length){ showToast("まず「生み出す」で仲間を迎えてね"); return; }
    showScreen("screen-raid");
    renderRaid();
  }
  function leaveRaidLocal(){
    if (raid && raid.unsub) raid.unsub();
    clearInterval(raid && raid.timer);
    raid = null;
  }
  async function createRaidRoom(){
    const mon = raidMemberMon();
    if (!mon) return;
    try{
      leaveRaidLocal();
      const code = await BMNet.createRaid("ryuou", { name: state.playerName || "ななしさん", mon: monSnapshot(mon) });
      watchRaidRoom(code);
    }catch(err){ console.warn(err); showToast(err.message || "部屋を作れなかったよ"); }
  }
  async function joinRaidRoom(code, fromUid){
    const mon = raidMemberMon();
    if (!mon){ showToast("まず「生み出す」で仲間を迎えてね"); return; }
    try{
      leaveRaidLocal();
      await BMNet.joinRaid(code, { name: state.playerName || "ななしさん", mon: monSnapshot(mon) });
      if (fromUid) BMNet.clearInvite(fromUid).catch(() => {});
      showScreen("screen-raid");
      watchRaidRoom(code);
    }catch(err){ console.warn(err); showToast(err.message || "入れなかったよ"); }
  }
  function watchRaidRoom(code){
    raid = { code, room: null, unsub: null, turnSeen: 0, turnSeenAt: 0, rewarded: false, timer: null };
    raid.unsub = BMNet.watchRaid(code, room => { if (!raid || raid.code !== code) return; raid.room = room; renderRaid(); });
    // 時間切れの 見はり（1秒ごと）
    raid.timer = setInterval(raidTimeoutCheck, 1000);
    renderRaid();
  }
  function raidTimeoutCheck(){
    if (!raid || !raid.room || raid.room.status !== "playing") return;
    const sim = raidSimulate(raid.room);
    if (sim.outcome || !sim.waitingFor.length){ $("raidTimer").textContent = ""; return; }
    if (raid.turnSeen !== sim.turn){ raid.turnSeen = sim.turn; raid.turnSeenAt = Date.now(); }
    const left = Math.max(0, Math.ceil((RAID_TIMEOUT_MS - (Date.now() - raid.turnSeenAt)) / 1000));
    const t = $("raidTimer"); if (t) t.textContent = `のこり ${left}びょう`;
    if (Date.now() - raid.turnSeenAt > RAID_TIMEOUT_MS){
      const cmds = {}; sim.waitingFor.forEach(uid => { cmds[uid] = "guard"; });
      raid.turnSeenAt = Date.now();
      BMNet.submitRaidMoves(raid.code, sim.turn, cmds).catch(console.warn);
    }
  }
  function renderRaid(){
    const room = raid && raid.room;
    const view = !raid ? "entry" : !room ? "wait" : room.status === "lobby" ? "lobby" : "battle";
    ["raidEntry", "raidLobby", "raidBattle"].forEach(id => $(id).classList.toggle("hidden", !(id === "raidEntry" ? view === "entry" || view === "wait" : id === "raidLobby" ? view === "lobby" : view === "battle")));
    $("raidBossArt").innerHTML = renderRaidBoss("ryuou", 220);
    if (view === "entry" || view === "wait"){
      const boss = RAID_BOSSES.ryuou, it = BMOutfits.BY_ID[boss.item];
      $("raidBossInfo").innerHTML = `<b>${boss.name}</b><span>むずかしさは へやで えらべるよ ・ コインは むずかしさごとに 1日1回</span>
        ${Object.values(RAID_DIFFS).map(d => `<span class="raid-reward"><i>${d.label}</i> かつと ${d.coin}コイン ＋ ${Math.round(d.drop * 100)}%で「${it.name}」</span>`).join("")}`;
      return;
    }
    if (view === "lobby") return renderRaidLobby(room);
    renderRaidBattle(room);
  }
  function renderRaidLobby(room){
    const me = raidMe(), host = room.host === me;
    const mems = raidMembersOrdered(room);
    const active = mems.filter(m => !m.left);
    $("raidCode").textContent = room.code;
    $("raidMembers").innerHTML = [0, 1, 2, 3].map(i => {
      const m = active[i];
      if (!m) return `<div class="raid-slot empty"><span>あき</span></div>`;
      return `<div class="raid-slot${m.ready ? " ready" : ""}${m.uid === me ? " me" : ""}">${renderMonsterSvg(m.mon, 54)}
        <b>${escapeHtml(m.name)}${m.uid === room.host ? " <i>ホスト</i>" : ""}</b><small>${escapeHtml(m.mon.nickname)} Lv.${m.mon.level}</small>
        <span class="raid-ok">${m.ready ? "じゅんびOK" : "えらびちゅう"}</span></div>`;
    }).join("");
    const mine = room.members[me] || {};
    onlinePickId = mine.mon ? mine.mon.id : (raidMemberMon() || {}).id;
    renderPicker("raidPicker", m => {
      selectedId = m.id;
      BMNet.updateRaidMember(room.code, { mon: monSnapshot(m), ready: false }).catch(console.warn);
    });
    $("btnRaidReady").textContent = mine.ready ? "じゅんびOK を とりけす" : "じゅんびOK!";
    $("btnRaidReady").classList.toggle("on", !!mine.ready);
    const canStart = host && active.length >= 2 && active.every(m => m.ready);
    $("btnRaidStart").classList.toggle("hidden", !host);
    $("btnRaidStart").disabled = !canStart;
    $("btnRaidStart").textContent = canStart ? "スタート!" : (active.length < 2 ? "2人 いじょうで スタート できるよ" : "みんなの じゅんびOK を まってね");
    $("raidLobbyNote").textContent = host ? "フレンドを さそってね（2〜4人）" : "ホストが スタートするのを まってね";
    const df = raidDiff(room);
    $("raidDiff").innerHTML = Object.keys(RAID_DIFFS).map(k => {
      const d = RAID_DIFFS[k], on = d === df;
      return `<button type="button" class="raid-diff-btn diff-${k}${on ? " on" : ""}" data-diff="${k}" ${host ? "" : "disabled"}>
        <b>${d.label}</b><small>${d.coin}コイン ・ ${Math.round(d.drop * 100)}%</small></button>`;
    }).join("");
    // さそう（ホスト・メンバー だれでも）
    const friends = friendLinks.filter(l => l.status === "accepted" && !room.memberIds.includes(l.other));
    $("raidInvite").innerHTML = active.length >= 4 ? `<p class="mini center">いっぱい（4人）だよ</p>` : friends.length
      ? friends.map(l => `<div class="friend-row small"><span class="friend-info"><b>${escapeHtml(friendName(l.other))}</b></span>
          <button type="button" class="chip-btn fight" data-raid-invite="${l.other}">さそう</button></div>`).join("")
      : `<p class="mini center">さそえる フレンドが いないよ（合言葉 ${room.code} を おしえても 入れるよ）</p>`;
  }
  function renderRaidBattle(room){
    const sim = raidSimulate(room);
    if (raid.animBusy) return; // えんしゅつ中は おわってから かきなおす
    const evTurn = sim.boss.eventsTurn || 0;
    if (raid.animTurn == null) raid.animTurn = evTurn; // とちゅうから 見た ときは えんしゅつ しない
    if (evTurn > raid.animTurn){
      raid.animTurn = evTurn;
      drawRaidBattle(room, sim, true);
      playRaidEvents(sim);
      return;
    }
    drawRaidBattle(room, sim, false);
  }
  // atStart: ターンの はじめの HP で かく（えんしゅつの まえ）
  function drawRaidBattle(room, sim, atStart){
    const me = raidMe();
    const B = sim.boss, boss = RAID_BOSSES[room.boss] || RAID_BOSSES.ryuou;
    const hpOf = c => atStart && c.turnStartHp != null ? c.turnStartHp : Math.max(0, c.hp);
    $("raidBossHp").style.width = Math.max(0, hpOf(B) / B.maxHp * 100) + "%";
    $("raidBossHpText").textContent = `${hpOf(B)} / ${B.maxHp}`;
    $("raidBossArtB").innerHTML = renderRaidBoss(room.boss, 180);
    $("raidBossArtB").classList.toggle("enraged", !!B.enraged);
    const big = !sim.outcome && B.plan && B.plan.some(p => p.act === "big");
    $("raidWarn").classList.toggle("hidden", !big);
    // ボスの つぎの こうどうは 見せない（大わざの まえぶれ＝ちからを ためた ときだけ 赤い 警告）
    $("raidIntent").classList.add("hidden");
    $("raidLastAct").classList.toggle("hidden", atStart || !(B.lastActs && B.lastActs.length));
    $("raidLastAct").textContent = B.lastActs && B.lastActs.length ? `さっきの ${boss.name}: ${B.lastActs.join(" ／ ")}` : "";
    if (atStart) $("raidWarn").classList.add("hidden");
    $("raidTurn").textContent = sim.outcome ? raidDiff(room).label : `${raidDiff(room).label} ・ ${sim.turn} / ${RAID_TURNS} ターン`;
    const mv = (room.moves || {})[sim.turn] || {};
    $("raidParty").innerHTML = sim.party.map(c => `<div class="raid-mem${hpOf(c) <= 0 ? " down" : ""}${c.uid === me ? " me" : ""}" data-uid="${c.uid}">
        ${renderMonsterSvg(c.mon, 50)}<b>${escapeHtml(c.name)}</b>
        <span class="raid-hp"><i style="width:${Math.max(0, hpOf(c) / c.maxHp * 100)}%"></i></span><small class="raid-hptext">${hpOf(c)}/${c.maxHp}${!atStart && c.charge ? ` ・ ため×${c.charge}` : ""}</small>
        <span class="raid-cmd">${c.hp <= 0 ? "たおれた" : c.left ? "ぬけた" : sim.outcome ? "" : (mv[c.uid] ? "えらんだ!" : "えらびちゅう…")}</span></div>`).join("");
    $("raidLog").innerHTML = sim.logs.map(l => `<div${l.startsWith("──") ? ' class="turn"' : ""}>${escapeHtml(l)}</div>`).join("");
    $("raidLog").scrollTop = $("raidLog").scrollHeight;
    const myCtx = sim.party.find(c => c.uid === me);
    const canAct = !atStart && !sim.outcome && myCtx && myCtx.hp > 0 && !mv[me];
    $("raidActions").classList.toggle("hidden", !!sim.outcome && !atStart);
    ["raidAttack", "raidCharge", "raidGuard"].forEach(id => { $(id).disabled = !canAct; });
    if (myCtx && myCtx.guardLocked) $("raidGuard").disabled = true;
    $("raidGuard").innerHTML = myCtx && myCtx.guardLocked ? "まもる<small>からぶりで やすみ</small>" : "まもる";
    $("raidStatus").textContent = sim.outcome ? "" : !myCtx || myCtx.hp <= 0 ? "たおれて しまった… みんなを おうえん しよう" : mv[me] ? "みんなを まっています…" : "コマンドを えらんでね";
    if (atStart){ $("raidStatus").textContent = "…"; $("raidResult").classList.add("hidden"); return; }
    // 決着
    $("raidResult").classList.toggle("hidden", !sim.outcome);
    if (sim.outcome){
      $("raidTimer").textContent = "";
      if (room.host === me && room.status === "playing") BMNet.finishRaid(room.code).catch(() => {});
      raidReward(room, sim.outcome);
    }
  }
  /* えんしゅつ: すばやい じゅんに みんなの こうげき → さいごに ボス（かみつき・ほのおの いき・ドラゴン ブレス） */
  function raidFloat(el, text, cls){
    if (!el) return;
    const f = document.createElement("span");
    f.className = "raid-float " + (cls || "");
    f.style.setProperty("--dy", (el.querySelectorAll(".raid-float").length * 22) + "px");
    f.textContent = text;
    el.appendChild(f);
    setTimeout(() => f.remove(), 1100);
  }
  // ほのおの え（ほのおの いき は 小さめ、ドラゴン ブレス は 大きく たくさん）
  function raidFlames(big){
    const n = big ? 9 : 6, u = "fl" + (svgRenderSeq++);
    let flames = "";
    for (let i = 0; i < n; i++){
      const x = 8 + i * (384 / (n - 1)) * 0.95, h = (big ? 120 : 86) * (0.8 + ((i * 37) % 10) / 25), w = big ? 52 : 40;
      flames += `<path class="flame" style="animation-delay:${(i % 3) * 0.08}s" d="M${x} 200 Q${x - w / 2} ${200 - h * 0.45} ${x - w * 0.12} ${200 - h * 0.7} Q${x - w * 0.05} ${200 - h * 0.85} ${x + w * 0.08} ${200 - h} Q${x + w * 0.18} ${200 - h * 0.7} ${x + w / 2} ${200 - h * 0.5} Q${x + w * 0.42} ${200 - h * 0.15} ${x} 200 Z" fill="url(#${u})"/>
        <path class="flame" style="animation-delay:${(i % 3) * 0.08}s" d="M${x} 200 Q${x - w * 0.25} ${200 - h * 0.3} ${x} ${200 - h * 0.55} Q${x + w * 0.25} ${200 - h * 0.3} ${x} 200 Z" fill="#fff6c2" opacity=".9"/>`;
    }
    return `<svg viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${u}" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="${big ? "#e8364f" : "#ff6f4a"}"/><stop offset=".55" stop-color="#ff9f43"/><stop offset="1" stop-color="#ffd84a"/></linearGradient></defs>${flames}</svg>`;
  }
  function raidReplay(el, cls){ if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  async function playRaidEvents(sim){
    raid.animBusy = true;
    const B = sim.boss;
    const card = uid => $("raidParty").querySelector(`[data-uid="${uid}"]`);
    const disp = new Map(sim.party.map(c => [c.uid, c.turnStartHp != null ? c.turnStartHp : Math.max(0, c.hp)]));
    let bossHp = B.turnStartHp != null ? B.turnStartHp : Math.max(0, B.hp);
    const setMemHp = (uid, hp) => {
      const c = sim.party.find(x => x.uid === uid), el = card(uid);
      if (!c || !el) return;
      el.querySelector(".raid-hp i").style.width = Math.max(0, hp / c.maxHp * 100) + "%";
      el.querySelector(".raid-hptext").textContent = `${Math.max(0, hp)}/${c.maxHp}`;
      el.classList.toggle("down", hp <= 0);
    };
    const setBossHp = hp => {
      $("raidBossHp").style.width = Math.max(0, hp / B.maxHp * 100) + "%";
      $("raidBossHpText").textContent = `${Math.max(0, hp)} / ${B.maxHp}`;
    };
    const art = $("raidBossArtB");
    const fxEl = who => who === "boss" ? $("raidBossFx") : card(who);
    // 個性・そうびの ラベル（skill / heal / miss）を じゅんに だす
    const showLabels = async (list) => {
      for (const f of (list || [])){
        if (!/skill|heal|miss/.test(f.cls)) continue;
        raidFloat(fxEl(f.who), f.text, "fx " + f.cls);
        await wait(170);
      }
    };
    const hurt = (hits) => hits.forEach(h => {
      const el = card(h.uid);
      if (h.dmg > 0 || !(h.fx || []).some(f => f.cls.includes("miss"))){
        raidReplay(el, "hurt");
        raidFloat(el, h.guarded ? `-${h.dmg} まもった!` : `-${h.dmg}`, h.guarded ? "guarded" : "");
      }
      const hp = Math.max(0, disp.get(h.uid) - h.dmg); disp.set(h.uid, hp); setMemHp(h.uid, hp);
    });
    const afterHurt = async (hits) => {
      for (const h of hits){
        await showLabels(h.fx);
        // はねかえし・ほのおの いき などで ボスが うけた ダメージ
        for (const f of (h.fx || []).filter(f => f.who === "boss" && f.cls.includes("dmg"))){
          raidReplay(art, "hit"); raidFloat($("raidBossFx"), "-" + f.text.replace(/[^0-9]/g, ""), "");
          await wait(200);
        }
      }
    };
    try{
      for (const ev of (B.events || [])){
        if (!raid) return;
        if (ev.t === "fxonly"){
          await showLabels(ev.fx);
          await wait(300);
        } else if (ev.t === "atk"){
          raidReplay(card(ev.uid), "act-atk");
          sfx(ev.big ? "bigHit" : "attack");
          const fx = ev.fx || [];
          // じぶんの 個性（れんだ・かいしん など）を 先に
          await showLabels(fx.filter(f => f.who !== "boss"));
          await wait(160);
          // ボスへの 1発ずつの ダメージ（れんだは 1発ずつ ゆれる）
          const hitsOnBoss = fx.filter(f => f.who === "boss" && f.cls.includes("dmg"));
          if (hitsOnBoss.length > 1){
            for (const f of hitsOnBoss){
              raidReplay(art, "hit"); sfx("hit");
              raidFloat($("raidBossFx"), "-" + f.text.replace(/[^0-9]/g, ""), f.cls.includes("crit") ? "big" : "");
              await wait(240);
            }
          } else {
            raidReplay(art, "hit");
            const crit = hitsOnBoss.some(f => f.cls.includes("crit"));
            if (ev.dmg > 0 || !fx.some(f => f.cls.includes("miss"))) raidFloat($("raidBossFx"), `-${ev.dmg}`, ev.big || crit ? "big" : "");
          }
          await showLabels(fx.filter(f => f.who === "boss"));
          bossHp = Math.max(0, bossHp - ev.dmg); setBossHp(bossHp);
          await wait(460);
        } else if (ev.t === "charge"){
          raidReplay(card(ev.uid), "act-charge"); sfx("charge");
          raidFloat(card(ev.uid), "ためた!", "info");
          await wait(500);
        } else if (ev.t === "guard"){
          card(ev.uid) && card(ev.uid).classList.add("act-guard"); sfx("guard");
          await wait(260);
        } else if (ev.t === "bite"){
          await wait(200);
          raidReplay(art, "lunge"); sfx("bigHit");
          await wait(280);
          ev.hits.forEach(h => { const el = card(h.uid); if (el){ const bite = document.createElement("span"); bite.className = "raid-bite"; el.appendChild(bite); setTimeout(() => bite.remove(), 800); } });
          hurt(ev.hits);
          await afterHurt(ev.hits);
          await wait(700);
        } else if (ev.t === "fire" || ev.t === "breath"){
          await wait(200);
          raidReplay(art, "roar");
          const fx = $("raidPartyFx");
          fx.innerHTML = raidFlames(ev.t === "breath");
          raidReplay(fx, ev.t === "breath" ? "breath" : "fire");
          if (ev.t === "breath") raidReplay($("raidBattle"), "flash");
          sfx(ev.t === "breath" ? "bigHit" : "hit");
          await wait(380);
          hurt(ev.hits);
          await afterHurt(ev.hits);
          await wait(ev.t === "breath" ? 900 : 700);
        } else if (ev.t === "bcharge"){
          raidReplay(art, "charging"); sfx("charge");
          raidFloat($("raidBossFx"), "ちからを ためている…", "info");
          await wait(900);
        }
      }
      await wait(300);
    } finally {
      if (raid){
        raid.animBusy = false;
        $("raidParty").querySelectorAll(".act-guard").forEach(el => el.classList.remove("act-guard"));
        renderRaid();
      }
    }
  }

  // ごほうび（1つの レイドで 1回だけ）
  function raidReward(room, outcome){
    const key = room.code + "_" + room.seed;
    state.raidDone = state.raidDone || [];
    const boss = RAID_BOSSES[room.boss] || RAID_BOSSES.ryuou;
    const it = BMOutfits.BY_ID[boss.item];
    if (!state.raidDone.includes(key)){
      state.raidDone = state.raidDone.concat(key).slice(-30);
      let got = false, coin = 0;
      if (outcome === "win"){
        // コインは むずかしさごとに 1日1回（その日の さいしょの 勝利だけ）。かんむりの 確率は 毎回
        const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
        const dk = RAID_DIFFS[room.diff] ? room.diff : "hard";
        state.raidCoinDays = state.raidCoinDays || {};
        // まえの きろく（むずかしさを 分けていなかった ころ）は「つよい」で もらった ことに する
        if (state.raidCoinDay){ if (!state.raidCoinDays.hard) state.raidCoinDays.hard = state.raidCoinDay; delete state.raidCoinDay; }
        if (state.raidCoinDays[dk] !== today){ coin = raidDiff(room).coin; state.raidCoinDays[dk] = today; state.coins = (state.coins || 0) + coin; }
        got = Math.random() < raidDiff(room).drop;
        if (got) state.wardrobe[boss.item] = (state.wardrobe[boss.item] || 0) + 1;
        sfx(got ? "pullSSR" : "win");
      } else sfx("lose");
      raid.lastResult = { outcome, got, coin };
      saveData();
    }
    const r = raid.lastResult || { outcome, got: false, coin: 0 };
    $("raidResultTitle").textContent = outcome === "win" ? "やったー! かった!!" : "まけちゃった…";
    $("raidResultBody").innerHTML = outcome === "win"
      ? (r.coin ? `<p class="raid-coin"><i class="coin" aria-hidden="true"></i> ${r.coin}コイン ゲット!</p>` : `<p class="mini">きょうの「${raidDiff(room).label}」の コインは もう もらったよ（あした また もらえる）</p>`)
        + (r.got ? `<div class="raid-drop">${itemVisual(it, 90, "raid-drop-img")}<p><b>${it.name}</b> を てに いれた!</p></div>` : `<p class="mini">「${it.name}」は でなかった… また ちょうせん しよう!</p>`)
      : `<p class="mini">もう いちど みんなで ちょうせん しよう!</p>`;
    fitItemIcons($("raidResultBody"));
  }
  // ボタン
  $("btnRaid").addEventListener("click", openRaidScreen);
  $("btnRaidCreate").addEventListener("click", createRaidRoom);
  $("btnRaidJoin").addEventListener("click", () => {
    const code = $("inputRaidCode").value.replace(/[^0-9]/g, "");
    if (code.length !== 4){ showToast("4けたの 合言葉を いれてね"); return; }
    joinRaidRoom(code);
  });
  $("btnRaidReady").addEventListener("click", () => {
    const room = raid && raid.room; if (!room) return;
    const mine = room.members[raidMe()] || {};
    const mon = state.monsters.find(m => m.id === (mine.mon && mine.mon.id)) || raidMemberMon();
    BMNet.updateRaidMember(room.code, { ready: !mine.ready, mon: monSnapshot(mon) }).catch(console.warn);
  });
  $("raidDiff").addEventListener("click", e => {
    const b = e.target.closest("[data-diff]");
    const room = raid && raid.room;
    if (!b || !room || room.host !== raidMe() || b.disabled) return;
    BMNet.setRaidDiff(room.code, b.dataset.diff).catch(console.warn);
  });
  $("btnRaidStart").addEventListener("click", () => { const room = raid && raid.room; if (room) BMNet.startRaid(room.code).catch(console.warn); });
  $("raidInvite").addEventListener("click", e => {
    const b = e.target.closest("[data-raid-invite]");
    if (!b || !raid || !raid.room) return;
    b.disabled = true;
    BMNet.sendInvite(b.dataset.raidInvite, raid.room.code, "raid").then(() => showToast("さそったよ!")).catch(() => { b.disabled = false; showToast("さそえなかったよ"); });
  });
  ["raidAttack", "raidCharge", "raidGuard"].forEach(id => $(id).addEventListener("click", () => {
    const room = raid && raid.room; if (!room) return;
    const sim = raidSimulate(room);
    if (sim.outcome) return;
    const cmd = { raidAttack: "attack", raidCharge: "charge", raidGuard: "guard" }[id];
    ["raidAttack", "raidCharge", "raidGuard"].forEach(x => { $(x).disabled = true; });
    BMNet.submitRaidMoves(room.code, sim.turn, { [raidMe()]: cmd }).catch(err => { console.warn(err); showToast("おくれなかったよ"); renderRaid(); });
  }));
  function raidLeave(){
    const room = raid && raid.room;
    if (room && room.status !== "finished") BMNet.updateRaidMember(room.code, { left: true, ready: false }).catch(() => {});
    leaveRaidLocal();
    showScreen("screen-battlemenu");
  }
  $("btnRaidLeave").addEventListener("click", () => {
    if (raid && raid.room && raid.room.status === "playing" && !confirm("レイドを ぬけますか? ぬけた あとは ずっと「まもる」に なります")) return;
    raidLeave();
  });
  $("btnRaidLeave2").addEventListener("click", raidLeave);
  $("btnRaidBack").addEventListener("click", () => { leaveRaidLocal(); showScreen("screen-battlemenu"); });
  $("btnRaidResultClose").addEventListener("click", () => { leaveRaidLocal(); showScreen("screen-battlemenu"); });
  // テスト用（ファイルで ひらいた ときだけ）
  if (location.protocol === "file:"){ window.__raidSim = raidSimulate; window.__raidBosses = RAID_BOSSES; window.__raidDiffs = RAID_DIFFS; }

  /* ---------- 初期化 ---------- */
  function renderTitleHero(){
    // お気に入り → いちばん新しい仲間 → まだいなければその場限りのデモ
    const heroMon = favoriteMon()
      || state.monsters[state.monsters.length - 1]
      || generateMonster("titledemo_" + Date.now(), randomBirthday());
    $("titleHero").innerHTML = renderMonsterSvg(heroMon, 160);
  }
  renderTitleHero();
  if (window.BMNet){
    let lastUid = null;
    BMNet.onAuth(user => {
      if (user.uid === lastUid) return;
      lastUid = user.uid;
      syncWithCloud(user).then(() => startFriends());
    });
  }
  renderAccount();
  // 生み出す画面の「だれが うまれるかな?」シルエット（毎回同じ3匹）
  function renderMysteryRow(){
    const seeds = [["mystery_a","2001-04-01"],["mystery_b","1999-08-08"],["mystery_c","2012-11-23"]];
    $("mysteryRow").innerHTML = seeds.map(([n,b]) =>
      `<div class="mystery-mon">${renderMonsterSvg(generateMonster(n,b), 72)}<span class="q" aria-hidden="true">?</span></div>`
    ).join("");
  }
  renderMysteryRow();
  showScreen(state.monsters.length ? "screen-home" : "screen-create");
  $("btnTitleStart").addEventListener("click", ()=>{
    $("titleScreen").classList.add("hidden");
    applyIdleGrowth();
    grantPastMaxRewards();
    showNewsOnStart();
    // プレイヤー名がまだない人（はじめての人・前から遊んでいる人）は最初に決めてもらう
    if (!state.playerName) openNameModal(true);
  });
})();
