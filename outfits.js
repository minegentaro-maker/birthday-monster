/* =========================================================
   衣装（着せ替え）のカタログと描画
   モンスターのSVG（viewBox 0 0 120 120）の上に重ねる部品。
   部位は4つ: head（あたま）/ face（かお）/ neck（くび）/ back（せなか）
   ・head は体型ごとの「頭のてっぺん」の高さ t に合わせて描く
   ・face は目の高さ（y=64、x=46/74）に合わせて描く（全体型共通）
   ・back は体より後ろ、それ以外は体より前に描く
   SSR の特別な効果は今後追加予定（effect: null のまま）
   ========================================================= */
(function(){
  "use strict";
  const INK = "#43305e";
  const S = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;

  const SLOTS = [
    { id: "head", label: "あたま" },
    { id: "face", label: "かお" },
    { id: "neck", label: "くび" },
    { id: "back", label: "せなか" }
  ];
  const RARITY = {
    N:   { label: "N",   rate: 0.60, color: "#e6deff" },
    R:   { label: "R",   rate: 0.28, color: "#a9d8ff" },
    SR:  { label: "SR",  rate: 0.09, color: "#ffb3cc" },
    SSR: { label: "SSR", rate: 0.03, color: "#ffd84a" }
  };

  // 体型ごとの頭のてっぺん（app.js の bodyShape と対応）
  const HEAD_TOP = { 0: 32, 1: 32, 2: 26, 3: 26, 5: 26, 6: 28, 7: 34 };
  function headTop(mon){
    const t = mon && mon.body ? HEAD_TOP[mon.body.bodyType] : undefined;
    return t != null ? t : 28;
  }

  const ITEMS = [
    /* ---------- あたま ---------- */
    { id: "sprout", slot: "head", rarity: "N", name: "ふたば",
      draw: t => `<path d="M60 ${t+3} Q59 ${t-6} 60 ${t-12}" fill="none" ${S}/>
        <path d="M60 ${t-10} Q49 ${t-20} 44 ${t-10} Q52 ${t-6} 60 ${t-10} Z" fill="#8fe0a4" ${S}/>
        <path d="M60 ${t-12} Q72 ${t-24} 77 ${t-13} Q68 ${t-8} 60 ${t-12} Z" fill="#8fe0a4" ${S}/>` },
    { id: "beret", slot: "head", rarity: "N", name: "ベレーぼう",
      draw: t => `<g transform="rotate(-12 60 ${t})"><ellipse cx="60" cy="${t}" rx="24" ry="9" fill="#9b84f5" ${S}/>
        <path d="M60 ${t-9} l0 -6" ${S}/></g>` },
    { id: "ribbon", slot: "head", rarity: "N", name: "リボン",
      draw: t => `<g transform="translate(80 ${t+6}) rotate(18)">
        <path d="M0 0 L-13 -9 L-13 9 Z" fill="#ff8fb4" ${S}/><path d="M0 0 L13 -9 L13 9 Z" fill="#ff8fb4" ${S}/>
        <circle r="4" fill="#ff6f9f" ${S}/></g>` },
    { id: "party", slot: "head", rarity: "R", name: "パーティーぼうし",
      draw: t => `<g transform="rotate(-10 60 ${t})">
        <path d="M47 ${t+3} L60 ${t-26} L73 ${t+3} Z" fill="#a9d8ff" ${S}/>
        <circle cx="56" cy="${t-6}" r="2.4" fill="#ff6f9f"/><circle cx="64" cy="${t-12}" r="2.2" fill="#ffd84a"/><circle cx="59" cy="${t-17}" r="1.8" fill="#5fd3ae"/>
        <circle cx="60" cy="${t-27}" r="4.5" fill="#ffd84a" ${S}/></g>` },
    { id: "catears", slot: "head", rarity: "R", name: "ねこみみ",
      draw: t => `<path d="M36 ${t+10} L38 ${t-12} L54 ${t+2} Z" fill="#fff" ${S}/><path d="M40 ${t+4} L41 ${t-5} L48 ${t+1} Z" fill="#ffb3cc"/>
        <path d="M84 ${t+10} L82 ${t-12} L66 ${t+2} Z" fill="#fff" ${S}/><path d="M80 ${t+4} L79 ${t-5} L72 ${t+1} Z" fill="#ffb3cc"/>` },
    { id: "flower", slot: "head", rarity: "R", name: "はなかざり",
      draw: t => `<g transform="translate(79 ${t+5})">
        ${[0,72,144,216,288].map(a => `<circle cx="${(Math.cos(a*Math.PI/180)*6).toFixed(1)}" cy="${(Math.sin(a*Math.PI/180)*6).toFixed(1)}" r="5" fill="#ffd0e2" ${S}/>`).join("")}
        <circle r="4" fill="#ffd84a" ${S}/></g>` },
    { id: "witch", slot: "head", rarity: "SR", name: "まじょのぼうし",
      draw: t => `<g transform="rotate(-8 60 ${t})">
        <path d="M46 ${t+1} Q54 ${t-14} 62 ${t-32} Q66 ${t-20} 74 ${t+1} Z" fill="#7c5fe0" ${S}/>
        <path d="M49 ${t-4} Q60 ${t-8} 71 ${t-4} L72 ${t} Q60 ${t-4} 48 ${t} Z" fill="#ffd84a"/>
        <ellipse cx="60" cy="${t+2}" rx="27" ry="6" fill="#7c5fe0" ${S}/></g>` },
    { id: "crown", slot: "head", rarity: "SR", name: "おうかん",
      draw: t => `<path d="M43 ${t+4} L45 ${t-13} L53 ${t-4} L60 ${t-17} L67 ${t-4} L75 ${t-13} L77 ${t+4} Z" fill="#ffd84a" ${S}/>
        <circle cx="60" cy="${t-3}" r="2.6" fill="#ff6f9f" ${S}/><circle cx="50" cy="${t}" r="1.8" fill="#6cc3ff"/><circle cx="70" cy="${t}" r="1.8" fill="#5fd3ae"/>` },
    { id: "halo", slot: "head", rarity: "SSR", name: "てんしのわ",
      draw: t => `<ellipse cx="60" cy="${t-12}" rx="19" ry="5.5" fill="none" stroke="#fff6c2" stroke-width="9" opacity=".7"/>
        <ellipse cx="60" cy="${t-12}" rx="19" ry="5.5" fill="none" stroke="${INK}" stroke-width="6.5"/>
        <ellipse cx="60" cy="${t-12}" rx="19" ry="5.5" fill="none" stroke="#ffd84a" stroke-width="3.6"/>` },

    /* ---------- かお ---------- */
    { id: "roundglasses", slot: "face", rarity: "N", name: "まるメガネ",
      draw: () => `<circle cx="46" cy="64" r="9.5" fill="#fff" fill-opacity=".25" ${S}/><circle cx="74" cy="64" r="9.5" fill="#fff" fill-opacity=".25" ${S}/>
        <path d="M55.5 63 Q60 60 64.5 63" fill="none" ${S}/>` },
    { id: "bandage", slot: "face", rarity: "N", name: "ばんそうこう",
      draw: () => `<g transform="rotate(-25 34 78)"><rect x="25" y="74" width="18" height="8" rx="3" fill="#ffe0c2" ${S}/>
        <rect x="31" y="74" width="6" height="8" fill="#f2c39b"/></g>` },
    { id: "starsticker", slot: "face", rarity: "N", name: "ほしのシール",
      draw: () => `<path d="M86 70 L88.4 75 L94 75.6 L89.8 79.2 L91 84.6 L86 81.8 L81 84.6 L82.2 79.2 L78 75.6 L83.6 75 Z" fill="#ffd84a" ${S}/>` },
    { id: "sunglasses", slot: "face", rarity: "R", name: "サングラス",
      draw: () => `<path d="M35 58 H57 V65 Q57 72 49 72 H43 Q35 72 35 65 Z" fill="${INK}"/><path d="M63 58 H85 V65 Q85 72 77 72 H71 Q63 72 63 65 Z" fill="${INK}"/>
        <path d="M57 61 H63" ${S}/><path d="M38 61 L44 61" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/><path d="M66 61 L72 61" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>` },
    { id: "heartglasses", slot: "face", rarity: "SR", name: "ハートメガネ",
      draw: () => {
        const heart = (x, y) => `<path d="M${x} ${y+8} C${x-13} ${y} ${x-11} ${y-10} ${x} ${y-5} C${x+11} ${y-10} ${x+13} ${y} ${x} ${y+8} Z" fill="#ff6f9f" fill-opacity=".85" ${S}/>`;
        return heart(46, 64) + heart(74, 64) + `<path d="M56 62 Q60 59 64 62" fill="none" ${S}/>`;
      } },

    /* ---------- くび ---------- */
    { id: "bowtie", slot: "neck", rarity: "N", name: "ちょうネクタイ",
      draw: () => `<path d="M60 104 L48 97 L48 111 Z" fill="#ff6f9f" ${S}/><path d="M60 104 L72 97 L72 111 Z" fill="#ff6f9f" ${S}/>
        <rect x="56.5" y="100.5" width="7" height="7" rx="2" fill="#ff8fb4" ${S}/>` },
    { id: "medal", slot: "neck", rarity: "R", name: "きんメダル",
      draw: () => `<path d="M52 92 L60 106 L68 92" fill="none" stroke="#6cc3ff" stroke-width="5" stroke-linejoin="round"/>
        <circle cx="60" cy="108" r="7" fill="#ffd84a" ${S}/><path d="M60 104.5 L61.2 107 L64 107.3 L62 109.1 L62.5 111.8 L60 110.4 L57.5 111.8 L58 109.1 L56 107.3 L58.8 107 Z" fill="#fff6c2"/>` },
    { id: "scarf", slot: "neck", rarity: "R", name: "マフラー",
      draw: () => `<path d="M36 96 Q60 106 84 96 L85 104 Q60 114 35 104 Z" fill="#ff8f6b" ${S}/>
        <path d="M70 104 L74 118 L82 116 L78 102 Z" fill="#ff8f6b" ${S}/>
        <path d="M44 100 L44 107 M54 102 L54 109 M66 102 L66 109" stroke="#ffd0bd" stroke-width="2.4" stroke-linecap="round"/>` },

    /* ---------- せなか（体の後ろ） ---------- */
    { id: "cape", slot: "back", rarity: "SR", name: "ヒーローマント",
      draw: () => `<path d="M34 54 Q16 92 22 118 Q40 110 60 118 Q80 110 98 118 Q104 92 86 54 Z" fill="#e8457d" ${S}/>
        <path d="M30 100 Q60 108 90 100" fill="none" stroke="#ff8fb4" stroke-width="2.4" stroke-linecap="round"/>` },
    { id: "wings", slot: "back", rarity: "SSR", name: "てんしのはね",
      draw: () => {
        const wing = flip => `<g transform="${flip ? "translate(120 0) scale(-1 1)" : ""}">
          <path d="M32 58 Q6 40 2 60 Q8 64 4 70 Q12 74 8 82 Q20 84 34 76 Z" fill="#fff" ${S}/>
          <path d="M28 62 Q16 60 10 64 M28 68 Q18 70 12 74" fill="none" stroke="#d4c2ff" stroke-width="2" stroke-linecap="round"/></g>`;
        return `<g opacity=".95">${wing(false)}${wing(true)}</g>`;
      } }
  ];
  const BY_ID = {};
  // アイテムのイラスト（Geminiで作ったシール画像を切り出したもの。ガチャの発表・ずかんで使う）
  ITEMS.forEach(it => { BY_ID[it.id] = it; it.icon = `icons/items/${it.id}.png`; });

  // モンスターに着せている衣装を、後ろ（back）と前（その他）に分けてSVG文字列で返す
  function renderLayers(mon){
    const out = { back: "", front: "" };
    const o = mon && mon.outfit;
    if (!o) return out;
    const t = headTop(mon);
    ["back", "neck", "face", "head"].forEach(slot => {
      const it = BY_ID[o[slot]];
      if (!it || it.slot !== slot) return;
      const svg = `<g class="outfit outfit-${slot}">${it.draw(t)}</g>`;
      if (slot === "back") out.back += svg; else out.front += svg;
    });
    return out;
  }

  // ガチャ: レア度を確率で決めてから、そのレア度の中で均等に選ぶ
  function rollItem(){
    let r = Math.random(), rarity = "N";
    for (const k of ["SSR", "SR", "R", "N"]){
      if (r < RARITY[k].rate){ rarity = k; break; }
      r -= RARITY[k].rate;
    }
    const pool = ITEMS.filter(it => it.rarity === rarity);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  window.BMOutfits = { SLOTS, RARITY, ITEMS, BY_ID, renderLayers, rollItem };
})();
