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
    { id: "neck", label: "ふく" },   // むかしの「くび」。服も ここに入る（id は neck のまま）
    { id: "back", label: "せなか" },
    { id: "hand", label: "てもち" },
    { id: "feet", label: "あし" }
  ];
  /* ガチャは2台。値段と、レア度ごとの確率がちがう */
  // おまつり SSR の 絵の ぶひん：大きな はなび（2色の 花びら ＋ 外がわの つぶ）・四つ星
  function bigBurst(x, y, r, c1, c2, line){
    const ink = `stroke="#43305e" stroke-width="${line || 1.6}" stroke-linejoin="round"`;
    const petal = (a, len, w, c) => `<path transform="rotate(${a} ${x} ${y})" d="M${x} ${y - r * 0.18} Q${x - w} ${y - len * 0.75} ${x} ${y - len} Q${x + w} ${y - len * 0.75} ${x} ${y - r * 0.18} Z" fill="${c}" ${ink}/>`;
    return Array.from({ length: 8 }, (_, i) => petal(i * 45 + 22.5, r * 0.74, r * 0.2, c2)).join("")
      + Array.from({ length: 8 }, (_, i) => petal(i * 45, r, r * 0.3, c1)).join("")
      + `<circle cx="${x}" cy="${y}" r="${r * 0.2}" fill="#fff" ${ink}/>`;
  }
  function fourStar(x, y, r){
    const k = r * 0.28;
    return `<path d="M${x} ${y-r} L${x+k} ${y-k} L${x+r} ${y} L${x+k} ${y+k} L${x} ${y+r} L${x-k} ${y+k} L${x-r} ${y} L${x-k} ${y-k} Z" fill="#fff" stroke="#43305e" stroke-width="1.2" stroke-linejoin="round"/>`;
  }
  const GACHAS = {
    cute: { label: "かわいい",   cost: 30, rates: { N: 0.60, R: 0.28, SR: 0.09, SSR: 0.03 } },
    cool: { label: "かっこいい", cost: 50, rates: { N: 0.45, R: 0.40, SR: 0.10, SSR: 0.05 } },
    // まもりがみ: 能力つき。値段は かり（80）。10れんの 確定は なし
    mamori: { label: "まもりがみ", cost: 80, rates: { N: 0.55, R: 0.32, SR: 0.10, SSR: 0.03 }, sure: false },
    // おまつり: ふく・あし・かお・てもちだけ（SSR が せなかに かたよっていたので。2026/12/10）
    matsuri: { label: "おまつり", cost: 80, rates: { N: 0.54, R: 0.32, SR: 0.10, SSR: 0.04 } },
    // こせいの たね: 中身は app.js で 個性の 表から つくる
    seed: { label: "こせいの たね", cost: 150, rates: { N: 0.90, R: 0, SR: 0, SSR: 0.10 }, sure: false }
  };
  const RARITY = {
    N:   { label: "N",   rate: 0.60, color: "#e6deff" },
    R:   { label: "R",   rate: 0.28, color: "#a9d8ff" },
    SR:  { label: "SR",  rate: 0.09, color: "#ffb3cc" },
    SSR: { label: "SSR", rate: 0.03, color: "#ffd84a" }
  };

  // 体型ごとの頭のてっぺん（app.js の bodyShape と対応）
  const HEAD_TOP = { 0: 32, 1: 32, 2: 26, 3: 26, 5: 26, 6: 28, 7: 34 };
  // 体型ごとの足元（体のいちばん下）の高さと、左右の足の間かく
  const FOOT = { 0: [108, 16], 1: [108, 18], 2: [110, 13], 3: [110, 12], 5: [106, 20], 6: [106, 14], 7: [112, 6] };
  function foot(mon){
    const f = mon && mon.body ? FOOT[mon.body.bodyType] : undefined;
    return f || [102, 18];
  }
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
      } },
    /* =========================================================
       かっこいいガチャ（series: "cool"）
       ========================================================= */
    /* ---------- てもち（体の右横に浮かせて持つ。前に重ねる） ---------- */
    { id: "woodsword", slot: "hand", series: "cool", rarity: "N", name: "きのけん",
      draw: () => `<g transform="translate(100 92) rotate(22)">
        <rect x="-4" y="-44" width="8" height="38" rx="3" fill="#e9b97c" ${S}/>
        <rect x="-11" y="-7" width="22" height="5" rx="2" fill="#b8814a" ${S}/>
        <rect x="-2.5" y="-2" width="5" height="13" rx="2" fill="#8a5a3a" ${S}/>
        <circle cy="13" r="3" fill="#b8814a" ${S}/></g>` },
    { id: "knightsword", slot: "hand", series: "cool", rarity: "R", name: "ナイトソード",
      draw: () => `<g transform="translate(100 92) rotate(22)">
        <path d="M-4.5 -6 L-4.5 -42 L0 -50 L4.5 -42 L4.5 -6 Z" fill="#eef3fb" ${S}/>
        <path d="M0 -44 L0 -9" stroke="#b9c6dd" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M-13 -7 Q0 -11 13 -7 L13 -3 Q0 -6 -13 -3 Z" fill="#ffd84a" ${S}/>
        <rect x="-2.5" y="-3" width="5" height="13" rx="2" fill="#6c7bd6" ${S}/>
        <circle cy="12" r="3.4" fill="#ffd84a" ${S}/></g>` },
    { id: "hammer", slot: "hand", series: "cool", rarity: "R", name: "ビッグハンマー",
      draw: () => `<g transform="translate(101 94) rotate(18)">
        <rect x="-2.8" y="-34" width="5.6" height="48" rx="2.5" fill="#b8814a" ${S}/>
        <rect x="-17" y="-50" width="34" height="19" rx="5" fill="#9b84f5" ${S}/>
        <rect x="-17" y="-45" width="5" height="9" fill="#ffd84a"/><rect x="12" y="-45" width="5" height="9" fill="#ffd84a"/>
        <path d="M-12 -47 L6 -47" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/></g>` },
    { id: "blaster", slot: "hand", series: "cool", rarity: "R", name: "ブラスター",
      draw: () => `<g transform="translate(98 86) rotate(-12)">
        <path d="M-4 2 L-7 16 L1 16 L4 4 Z" fill="#6c7bd6" ${S}/>
        <rect x="-8" y="-8" width="26" height="12" rx="5" fill="#5fd3ae" ${S}/>
        <rect x="16" y="-5" width="10" height="6" rx="2" fill="#a9d8ff" ${S}/>
        <circle cx="4" cy="-2" r="2.6" fill="#ff6f9f"/>
        <path d="M30 -2 h6 M31 -7 l5 -3 M31 3 l5 3" stroke="#ffd84a" stroke-width="2.2" stroke-linecap="round"/></g>` },
    { id: "cannon", slot: "hand", series: "cool", rarity: "SR", name: "かたのたいほう",
      draw: () => `<g transform="translate(92 50) rotate(-35)">
        <rect x="-6" y="-2" width="14" height="12" rx="3" fill="#7a6a93" ${S}/>
        <rect x="-4" y="-34" width="12" height="34" rx="4" fill="#43305e" stroke="#43305e" stroke-width="2.4"/>
        <rect x="-5.5" y="-36" width="15" height="6" rx="2" fill="#ffd84a" ${S}/>
        <rect x="-5.5" y="-16" width="15" height="4" rx="1.5" fill="#ffd84a" ${S}/>
        <path d="M-1 -28 L-1 -6" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".35"/></g>` },
    { id: "flamesword", slot: "hand", series: "cool", rarity: "SSR", name: "ほのおのけん",
      draw: () => `<g transform="translate(100 92) rotate(22)">
        <g class="fx-flicker"><path d="M0 -62 Q-14 -40 -8 -20 Q-4 -10 0 -6 Q4 -10 8 -20 Q14 -40 0 -62 Z" fill="#ffd84a" opacity=".55"/></g>
        <path d="M-4.5 -6 L-4.5 -42 L0 -51 L4.5 -42 L4.5 -6 Z" fill="#ff6b3d" ${S}/>
        <path d="M0 -44 L0 -10" stroke="#ffd84a" stroke-width="2" stroke-linecap="round"/>
        <path d="M-13 -7 L13 -7 L10 -2 L-10 -2 Z" fill="#43305e" ${S}/>
        <rect x="-2.5" y="-2" width="5" height="12" rx="2" fill="#e8457d" ${S}/>
        <circle cy="12" r="3.4" fill="#ffd84a" ${S}/></g>` },

    /* ---------- あたま ---------- */
    { id: "ghosthood", slot: "head", series: "cool", rarity: "R", name: "おばけフード",
      draw: t => `<path d="M34 ${t+18} Q32 ${t-14} 60 ${t-16} Q88 ${t-14} 86 ${t+18} Q81 ${t+13} 77 ${t+19} Q72 ${t+13} 66 ${t+19} Q60 ${t+13} 54 ${t+19} Q48 ${t+13} 43 ${t+19} Q39 ${t+13} 34 ${t+18} Z" fill="#fbfaff" ${S}/>
        <ellipse cx="54" cy="${t-3}" rx="2.4" ry="3.2" fill="${INK}"/><ellipse cx="66" cy="${t-3}" rx="2.4" ry="3.2" fill="${INK}"/>
        <ellipse cx="60" cy="${t+4}" rx="3" ry="2" fill="${INK}" opacity=".7"/>` },
    { id: "devilhorns", slot: "head", series: "cool", rarity: "N", name: "デビルのツノ",
      draw: t => `<path d="M44 ${t+6} Q36 ${t-4} 40 ${t-16} Q46 ${t-6} 51 ${t+2} Z" fill="#e8457d" ${S}/>
        <path d="M76 ${t+6} Q84 ${t-4} 80 ${t-16} Q74 ${t-6} 69 ${t+2} Z" fill="#e8457d" ${S}/>
        <path d="M42 ${t-4} Q41 ${t-9} 42 ${t-12}" stroke="#ff9ec4" stroke-width="1.6" fill="none" stroke-linecap="round"/>
        <path d="M78 ${t-4} Q79 ${t-9} 78 ${t-12}" stroke="#ff9ec4" stroke-width="1.6" fill="none" stroke-linecap="round"/>` },
    { id: "hornhelm", slot: "head", series: "cool", rarity: "SR", name: "ツノかぶと",
      draw: t => `<path d="M42 ${t+2} Q36 ${t-16} 26 ${t-22} Q36 ${t-10} 44 ${t-6}" fill="#ffd84a" ${S}/>
        <path d="M78 ${t+2} Q84 ${t-16} 94 ${t-22} Q84 ${t-10} 76 ${t-6}" fill="#ffd84a" ${S}/>
        <path d="M38 ${t+8} Q38 ${t-16} 60 ${t-16} Q82 ${t-16} 82 ${t+8} Z" fill="#8c95b8" ${S}/>
        <rect x="36" y="${t+3}" width="48" height="7" rx="3" fill="#6c7398" ${S}/>
        <path d="M60 ${t-15} L60 ${t+3}" stroke="${INK}" stroke-width="2"/>
        <path d="M46 ${t-8} Q50 ${t-12} 54 ${t-12}" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none" opacity=".6"/>` },

    /* ---------- かお ---------- */
    { id: "heromask", slot: "face", series: "cool", rarity: "N", name: "ヒーローマスク",
      draw: () => `<path fill-rule="evenodd" d="M30 58 Q46 52 60 58 Q74 52 90 58 Q92 66 86 72 Q74 76 60 69 Q46 76 34 72 Q28 66 30 58 Z
        M39 64 a7 5.5 0 1 0 14 0 a7 5.5 0 1 0 -14 0 Z M67 64 a7 5.5 0 1 0 14 0 a7 5.5 0 1 0 -14 0 Z" fill="#e8457d" ${S}/>
        <path d="M90 60 L98 56 M90 64 L99 66" ${S}/>` },
    { id: "onimask", slot: "face", series: "cool", rarity: "SR", name: "おにのめん",
      draw: () => `<g transform="translate(28 44) rotate(-22)">
        <path d="M-6 -12 L-9 -22 L-1 -13 Z M6 -12 L9 -22 L1 -13 Z" fill="#ffd84a" ${S}/>
        <path d="M-14 -8 Q-15 -16 0 -16 Q15 -16 14 -8 Q15 8 0 13 Q-15 8 -14 -8 Z" fill="#ff5a5a" ${S}/>
        <path d="M-10 -6 L-3 -3 M10 -6 L3 -3" ${S}/>
        <circle cx="-6" cy="-1" r="1.8" fill="${INK}"/><circle cx="6" cy="-1" r="1.8" fill="${INK}"/>
        <path d="M-7 6 Q0 2 7 6 L5 9 L2 7 L0 9 L-2 7 L-5 9 Z" fill="#fff" ${S}/></g>` },

    /* ---------- せなか: オーラ（ゆらゆら動く） ---------- */
    { id: "fireaura", slot: "back", series: "cool", rarity: "SR", name: "ほのおのオーラ",
      draw: () => `<g class="fx-aura"><ellipse cx="60" cy="72" rx="52" ry="50" fill="#ff9f43" opacity=".28"/>
        ${[[20,70,-30],[28,40,-15],[46,22,0],[74,22,0],[92,40,15],[100,70,30]].map(([x,y,r]) =>
          `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 -16 Q9 -4 6 6 Q3 12 0 12 Q-3 12 -6 6 Q-9 -4 0 -16 Z" fill="#ff8a3d" opacity=".85" stroke="#e8457d" stroke-width="1.6"/>
           <path transform="translate(${x} ${y+3}) rotate(${r})" d="M0 -8 Q4 -2 3 3 Q0 7 -3 3 Q-4 -2 0 -8 Z" fill="#ffd84a"/>`).join("")}</g>` },
    { id: "thunderaura", slot: "back", series: "cool", rarity: "SR", name: "いかずちオーラ",
      draw: () => `<g class="fx-blink"><ellipse cx="60" cy="72" rx="52" ry="50" fill="#fff3b8" opacity=".55"/>
        ${[[14,56,-20],[30,22,10],[92,24,-10],[106,60,20]].map(([x,y,r]) =>
          `<path transform="translate(${x} ${y}) rotate(${r})" d="M2 -14 L-6 1 L0 1 L-3 14 L7 -3 L1 -3 Z" fill="#ffd84a" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`).join("")}</g>` },
    { id: "darkaura", slot: "back", series: "cool", rarity: "SSR", name: "やみのオーラ",
      draw: () => `<g class="fx-aura"><ellipse cx="60" cy="72" rx="56" ry="54" fill="#43305e" opacity=".22"/>
        <ellipse cx="60" cy="72" rx="47" ry="45" fill="#7c5fe0" opacity=".28"/>
        ${[[16,64],[30,26],[60,12],[90,26],[104,64]].map(([x,y]) =>
          `<path transform="translate(${x} ${y})" d="M0 10 Q-8 2 -2 -6 Q2 -12 0 -18 Q10 -8 6 2 Q4 8 0 10 Z" fill="#5b3fa0" opacity=".85"/>`).join("")}
        <circle cx="22" cy="40" r="2" fill="#d4c2ff"/><circle cx="98" cy="44" r="2.4" fill="#d4c2ff"/><circle cx="60" cy="8" r="1.8" fill="#d4c2ff"/></g>` },

    /* ---------- せなか: 背後霊シリーズ（後ろにふわふわ浮かぶ） ---------- */
    { id: "ghost", slot: "back", series: "cool", rarity: "SR", name: "しろいおばけ",
      draw: () => `<g class="fx-float"><g transform="translate(18 24)" opacity=".92">
        <path d="M-15 14 Q-17 -16 0 -17 Q17 -16 15 14 Q11 10 8 15 Q4 10 0 15 Q-4 10 -8 15 Q-11 10 -15 14 Z" fill="#fbfaff" ${S}/>
        <ellipse cx="-5" cy="-3" rx="2.2" ry="3" fill="${INK}"/><ellipse cx="5" cy="-3" rx="2.2" ry="3" fill="${INK}"/>
        <ellipse cx="-8" cy="3" rx="3" ry="1.8" fill="#ffb3cc" opacity=".8"/><ellipse cx="8" cy="3" rx="3" ry="1.8" fill="#ffb3cc" opacity=".8"/>
        <path d="M-2 4 Q0 6 2 4" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/></g></g>` },
    { id: "samuraispirit", slot: "back", series: "cool", rarity: "SSR", name: "ぶしのれい",
      draw: () => `<g class="fx-float"><g transform="translate(14 22)" opacity=".85">
        <path d="M-20 26 Q-24 -6 0 -10 Q24 -6 20 26 Q12 18 6 28 Q0 18 -6 28 Q-12 18 -20 26 Z" fill="#a9d8ff" ${S}/>
        <path d="M-17 -6 Q0 -26 17 -6 Z" fill="#43305e" ${S}/>
        <path d="M-10 -14 Q-18 -30 -8 -36 M10 -14 Q18 -30 8 -36" fill="none" stroke="#ffd84a" stroke-width="3" stroke-linecap="round"/>
        <path d="M-8 4 L-3 6 M8 4 L3 6" ${S}/>
        <path d="M18 8 L44 -22" stroke="#eef3fb" stroke-width="4" stroke-linecap="round"/><path d="M18 8 L44 -22" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
        <path d="M14 13 L22 4" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></g></g>` },
    { id: "dragonspirit", slot: "back", series: "cool", rarity: "SSR", name: "ドラゴンのれい",
      // 右手の武器とぶつからないよう、左右反転して左側に出す
      draw: () => `<g class="fx-float"><g opacity=".85" transform="translate(120 0) scale(-1 1)">
        <path d="M104 96 Q118 70 100 52 Q86 38 94 18" fill="none" stroke="#5fd3ae" stroke-width="14" stroke-linecap="round"/>
        <path d="M104 96 Q118 70 100 52 Q86 38 94 18" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round" opacity=".5"/>
        <g transform="translate(92 14)">
          <path d="M-14 2 Q-14 -14 2 -14 Q16 -14 18 -2 L24 2 L16 6 Q12 14 0 12 Q-14 12 -14 2 Z" fill="#5fd3ae" ${S}/>
          <path d="M-8 -12 L-14 -24 L-2 -14 M4 -14 L4 -27 L10 -13" fill="#d3f6e9" ${S}/>
          <circle cx="4" cy="-3" r="2.4" fill="${INK}"/><circle cx="4.8" cy="-3.8" r=".8" fill="#fff"/>
          <path d="M18 2 L24 2" ${S}/></g></g></g>` },

    /* ---------- あし（足元。体の前に重ねる） ---------- */
    // y = 足元の高さ、gap = 体の中心から左右の足までの距離
    { id: "sneakers", slot: "feet", series: "cool", rarity: "N", name: "スニーカー",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const shoe = (x, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
          <path d="M-9 -4 Q-9 -10 -2 -10 L3 -10 Q4 -4 10 -3 Q14 -2 14 2 Q14 5 10 5 L-7 5 Q-10 5 -10 2 Z" fill="#fff" ${S}/>
          <path d="M-10 2 L14 2" stroke="#6cc3ff" stroke-width="3"/>
          <path d="M-3 -8 L2 -4 M-1 -9 L4 -6" stroke="#ff6f9f" stroke-width="1.6" stroke-linecap="round"/></g>`;
        return shoe(60 - g, true) + shoe(60 + g, false);
      } },
    { id: "loafers", slot: "feet", series: "cool", rarity: "N", name: "ローファー",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const shoe = (x, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
          <path d="M-9 -3 Q-9 -9 -2 -9 L4 -8 Q6 -3 11 -2 Q14 -1 14 2 Q14 5 10 5 L-7 5 Q-10 5 -10 2 Z" fill="#8a5a3a" ${S}/>
          <path d="M-2 -6 Q3 -6 6 -3" stroke="#c99466" stroke-width="2.6" fill="none" stroke-linecap="round"/>
          <circle cx="2" cy="-5.5" r="1.6" fill="#ffd84a"/>
          <path d="M-4 -7 Q-3 -8 0 -8" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".5"/></g>`;
        return shoe(60 - g, true) + shoe(60 + g, false);
      } },
    { id: "geta", slot: "feet", series: "cool", rarity: "N", name: "げた",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const geta = x => `<g transform="translate(${x} ${y})">
          <rect x="-4.5" y="3" width="3.4" height="6" rx="1" fill="#b8814a" ${S}/>
          <rect x="4" y="3" width="3.4" height="6" rx="1" fill="#b8814a" ${S}/>
          <rect x="-8" y="-1" width="19" height="5" rx="2" fill="#e9b97c" ${S}/>
          <path d="M-6 -1 Q1.5 -9 9 -1 M1.5 -6 L1.5 -1" stroke="#e8457d" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
        return geta(60 - g - 1) + geta(60 + g - 2);
      } },
    { id: "rollerskates", slot: "feet", series: "cool", rarity: "R", name: "ローラースケート",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const skate = (x, flip) => `<g transform="translate(${x} ${y - 4}) scale(${flip ? -1 : 1} 1)">
          <path d="M-8 -9 Q-8 -14 -2 -14 L3 -14 Q4 -6 10 -5 Q13 -4 13 0 L13 3 L-9 3 L-9 -2 Z" fill="#ffb3cc" ${S}/>
          <path d="M-8 -6 L3 -6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
          <rect x="-10" y="2" width="24" height="3.5" rx="1.5" fill="#43305e"/>
          <circle cx="-5" cy="8" r="3.4" fill="#ffd84a" ${S}/><circle cx="9" cy="8" r="3.4" fill="#ffd84a" ${S}/></g>`;
        return skate(60 - g, true) + skate(60 + g, false);
      } },

    /* ---------- どうぐ（使うとなくなる） ---------- */
    { id: "colorspray", slot: null, kind: "consumable", series: "cool", alsoIn: ["mamori"], rarity: "N", name: "いろかえスプレー",
      icon: null,
      drawIcon: () => `<svg viewBox="0 0 120 120" class="spray-icon">
        <rect x="40" y="38" width="40" height="66" rx="10" fill="#9b84f5" ${S}/>
        <rect x="40" y="56" width="40" height="22" fill="#ffd84a" ${S}/>
        <circle cx="52" cy="67" r="4" fill="#ff6f9f"/><circle cx="62" cy="64" r="3.4" fill="#5fd3ae"/><circle cx="70" cy="70" r="3.4" fill="#6cc3ff"/>
        <rect x="50" y="24" width="20" height="16" rx="4" fill="#fbfaff" ${S}/>
        <rect x="68" y="28" width="10" height="6" rx="2" fill="#7a6a93" ${S}/>
        <circle cx="90" cy="24" r="4" fill="#ff6f9f" opacity=".8"/><circle cx="98" cy="32" r="3" fill="#ffd84a" opacity=".8"/><circle cx="96" cy="16" r="2.6" fill="#5fd3ae" opacity=".8"/>
      </svg>` },
    /* =========================================================
       まもりがみガチャ（series: "mamori"）
       ========================================================= */
    /* ---------- どうぐ ---------- */
    { id: "expcandy", slot: null, kind: "consumable", series: "mamori", rarity: "N", name: "けいけんちキャンディ",
      use: { exp: 300 }, icon: null,
      drawIcon: () => `<svg viewBox="0 0 120 120">
        <path d="M30 60 L10 44 L12 76 Z" fill="#ffb3cc" ${S}/><path d="M90 60 L110 44 L108 76 Z" fill="#ffb3cc" ${S}/>
        <circle cx="60" cy="60" r="30" fill="#ff8fb4" ${S}/>
        <path d="M38 50 Q60 34 82 50 M36 66 Q60 50 84 66 M42 80 Q60 68 78 80" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".85"/>
        <text x="60" y="68" font-size="18" font-weight="900" text-anchor="middle" fill="#43305e" font-family="sans-serif">EXP</text></svg>` },
    { id: "levelorb", slot: null, kind: "consumable", series: "mamori", rarity: "SR", name: "レベルアップだま",
      use: { level: 1 }, icon: null,
      drawIcon: () => `<svg viewBox="0 0 120 120">
        <circle cx="60" cy="62" r="40" fill="#fff6c2" opacity=".7"/>
        <circle cx="60" cy="62" r="32" fill="#9b84f5" ${S}/>
        <circle cx="48" cy="48" r="9" fill="#fff" opacity=".6"/>
        <path d="M60 42 L76 60 L66 60 L66 80 L54 80 L54 60 L44 60 Z" fill="#ffd84a" ${S}/>
        <path d="M18 30 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 Z M100 92 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" fill="#ffd84a" ${S}/></svg>` },

    /* ---------- ふく（体の形で 切りぬいて描く。b = 体の いちばん下の 高さ） ---------- */
    { id: "tshirt", slot: "neck", clothes: true, series: "mamori", rarity: "N", name: "Tシャツ",
      draw: b => `<path d="M0 ${b-22} Q60 ${b-30} 120 ${b-22} L120 130 L0 130 Z" fill="#fbfaff" ${S}/>
        <path d="M50 ${b-26} Q60 ${b-18} 70 ${b-26}" fill="none" ${S}/>
        <circle cx="60" cy="${b-8}" r="5" fill="#ff8fb4" ${S}/>` },
    { id: "parka", slot: "neck", clothes: true, series: "mamori", rarity: "N", name: "パーカー",
      draw: b => `<path d="M0 ${b-24} Q60 ${b-32} 120 ${b-24} L120 130 L0 130 Z" fill="#9b84f5" ${S}/>
        <path d="M40 ${b-27} Q60 ${b-14} 80 ${b-27}" fill="#b9a8ff" ${S}/>
        <path d="M54 ${b-20} L53 ${b-8} M66 ${b-20} L67 ${b-8}" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="53" cy="${b-7}" r="1.8" fill="#fff"/><circle cx="67" cy="${b-7}" r="1.8" fill="#fff"/>
        <rect x="44" y="${b-4}" width="32" height="10" rx="4" fill="#8a72ea" ${S}/>` },
    { id: "blazer", slot: "neck", clothes: true, series: "mamori", rarity: "R", name: "ブレザー",
      draw: b => `<path d="M0 ${b-26} Q60 ${b-34} 120 ${b-26} L120 130 L0 130 Z" fill="#33467a" ${S}/>
        <path d="M48 ${b-30} L60 ${b-6} L72 ${b-30} Z" fill="#fbfaff" ${S}/>
        <path d="M57 ${b-24} L63 ${b-24} L65 ${b-10} L60 ${b-4} L55 ${b-10} Z" fill="#e8364f" ${S}/>
        <circle cx="48" cy="${b-4}" r="2" fill="#ffd84a" ${S}/><circle cx="72" cy="${b-4}" r="2" fill="#ffd84a" ${S}/>` },
    { id: "sailor", slot: "neck", clothes: true, series: "mamori", rarity: "R", name: "セーラーふく",
      draw: b => `<path d="M0 ${b-24} Q60 ${b-32} 120 ${b-24} L120 130 L0 130 Z" fill="#fbfaff" ${S}/>
        <path d="M30 ${b-27} L60 ${b-10} L90 ${b-27} L90 ${b-20} L60 ${b-3} L30 ${b-20} Z" fill="#33467a" ${S}/>
        <path d="M52 ${b-12} L60 ${b-7} L68 ${b-12} L66 ${b} L60 ${b-4} L54 ${b} Z" fill="#e8364f" ${S}/>` },
    { id: "jersey", slot: "neck", clothes: true, series: "mamori", rarity: "R", name: "ジャージ",
      draw: b => `<path d="M0 ${b-24} Q60 ${b-32} 120 ${b-24} L120 130 L0 130 Z" fill="#e8457d" ${S}/>
        <path d="M60 ${b-28} L60 130" stroke="#fbfaff" stroke-width="2.6"/>
        <path d="M24 ${b-22} L24 130 M96 ${b-22} L96 130" stroke="#fbfaff" stroke-width="4"/>
        <rect x="57" y="${b-24}" width="6" height="8" rx="2" fill="#ffd84a" ${S}/>` },

    /* ---------- せいふくの こもの ---------- */
    { id: "schoolcap", slot: "head", series: "mamori", rarity: "N", name: "がくせいぼう",
      draw: t => `<path d="M40 ${t+4} Q42 ${t-16} 60 ${t-17} Q78 ${t-16} 80 ${t+4} Z" fill="#2f3550" ${S}/>
        <path d="M58 ${t+3} Q74 ${t+1} 86 ${t+8} Q74 ${t+11} 58 ${t+8} Z" fill="#1d2238" ${S}/>
        <circle cx="60" cy="${t-6}" r="3.6" fill="#ffd84a" ${S}/>` },
    { id: "uwabaki", slot: "feet", series: "mamori", rarity: "N", name: "うわばき",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const shoe = (x, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
          <path d="M-10 -3 Q-10 -9 -3 -9 L8 -9 Q14 -8 14 -2 Q14 5 9 5 L-7 5 Q-10 5 -10 2 Z" fill="#fbfaff" ${S}/>
          <path d="M6 -9 Q14 -8 14 -2 Q14 5 9 5 L6 5 Z" fill="#ff6f9f" ${S}/>
          <path d="M-6 -6 L3 -6" stroke="#ff6f9f" stroke-width="2" stroke-linecap="round"/></g>`;
        return shoe(60 - g, true) + shoe(60 + g, false);
      } },
    { id: "schoolbag", slot: "hand", series: "mamori", rarity: "N", name: "がっこうの かばん",
      draw: () => `<g transform="translate(102 86) rotate(8)">
        <path d="M-8 -14 Q-8 -24 0 -24 Q8 -24 8 -14" fill="none" stroke="#43305e" stroke-width="3.4"/>
        <rect x="-15" y="-15" width="30" height="26" rx="4" fill="#8a5a3c" ${S}/>
        <rect x="-15" y="-15" width="30" height="9" rx="3" fill="#a8693a" ${S}/>
        <rect x="-3" y="-9" width="6" height="6" rx="1.5" fill="#ffd84a" ${S}/></g>` },

    /* ---------- せなか: オーラ ---------- */
    { id: "windaura", slot: "back", series: "mamori", rarity: "R", name: "かぜのオーラ",
      draw: () => `<g class="fx-aura"><ellipse cx="60" cy="72" rx="52" ry="50" fill="#9fe8cf" opacity=".3"/>
        ${[[16,60,0],[26,30,30],[94,30,-30],[104,62,180]].map(([x,y,r]) =>
          `<path transform="translate(${x} ${y}) rotate(${r})" d="M-8 0 Q-8 -8 0 -8 Q8 -8 8 0 Q8 6 2 6 Q-3 6 -3 1" fill="none" stroke="#3bbd8f" stroke-width="3" stroke-linecap="round"/>`).join("")}</g>` },
    { id: "iceaura", slot: "back", series: "mamori", rarity: "SR", name: "こおりのオーラ",
      draw: () => `<g class="fx-blink"><ellipse cx="60" cy="72" rx="52" ry="50" fill="#d7efff" opacity=".6"/>
        ${[[14,58],[30,22],[90,22],[106,58]].map(([x,y]) =>
          `<g transform="translate(${x} ${y})"><path d="M0 -10 L0 10 M-9 -5 L9 5 M-9 5 L9 -5" stroke="#6cc3ff" stroke-width="3" stroke-linecap="round"/>
           <path d="M0 -10 L0 10 M-9 -5 L9 5 M-9 5 L9 -5" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></g>`).join("")}</g>` },
    { id: "lightaura", slot: "back", series: "mamori", rarity: "SR", name: "ひかりのオーラ",
      draw: () => `<g class="fx-aura"><ellipse cx="60" cy="70" rx="54" ry="52" fill="#fff6c2" opacity=".75"/>
        ${[0,40,80,120,160,200,240,280,320].map(a => `<path transform="rotate(${a} 60 70)" d="M60 14 L64 26 L56 26 Z" fill="#ffd84a" opacity=".9"/>`).join("")}</g>` },
    { id: "rainbowaura", slot: "back", series: "mamori", rarity: "SSR", name: "にじいろオーラ",
      fx: { stat: { hp: 0.05, atk: 0.05, spd: 0.05 }, special: { type: "chargeUp", add: 0.5, normalOnly: true, text: "ためる の ばいりつ ×2 → ×2.5" } },
      draw: () => {
        const cols = ["#ff6f9f", "#ff9f43", "#ffd84a", "#5fd3ae", "#6cc3ff", "#9b84f5"];
        return `<defs><radialGradient id="rbw-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".6" stop-color="#fff6c2" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
        <circle cx="60" cy="68" r="62" fill="url(#rbw-glow)"/>
        <g class="fx-spin">${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 60 68)" d="M60 68 L54 0 L66 0 Z" fill="${cols[i % 6]}" opacity=".55"/>`).join("")}</g>
        ${cols.map((c, i) => `<circle cx="60" cy="68" r="${54 - i * 3.2}" fill="none" stroke="${c}" stroke-width="3.4" opacity=".95"/>`).join("")}
        <g class="fx-blink">${[[12, 22, 7], [108, 26, 6], [8, 100, 5], [112, 98, 6], [60, 2, 6]].map(([x, y, r]) =>
          `<path d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z" fill="#fff" ${S}/>`).join("")}</g>`;
      } },
    /* ---------- せなか: 守護霊（左うしろに ふわふわ） ---------- */
    { id: "turtlespirit", slot: "back", series: "mamori", rarity: "R", name: "かめのれい",
      draw: () => `<g class="fx-float"><g transform="translate(18 28)" opacity=".92">
        <ellipse cx="0" cy="2" rx="16" ry="11" fill="#7fcf9a" ${S}/>
        <path d="M-9 -4 L0 -8 L9 -4 L9 6 L0 10 L-9 6 Z" fill="#5aa874" stroke="#43305e" stroke-width="1.4"/>
        <circle cx="17" cy="-3" r="6" fill="#a8e6b8" ${S}/><circle cx="19" cy="-4" r="1.5" fill="#43305e"/>
        <path d="M-10 12 l-2 5 M10 12 l2 5" ${S}/></g></g>` },
    { id: "foxspirit", slot: "back", series: "mamori", rarity: "SR", name: "きつねのれい",
      draw: () => `<g class="fx-float"><g transform="translate(18 26)" opacity=".9">
        <path d="M-14 -6 L-12 -20 L-4 -11 L4 -11 L12 -20 L14 -6 Q14 8 0 12 Q-14 8 -14 -6 Z" fill="#ffc69e" ${S}/>
        <path d="M-6 4 Q0 10 6 4 Q0 6 -6 4 Z" fill="#fff"/>
        <path d="M-7 -2 L-3 0 M7 -2 L3 0" ${S}/><circle cx="0" cy="5" r="1.6" fill="#43305e"/>
        <path d="M10 10 Q26 14 24 28 Q16 22 8 16" fill="#ffc69e" ${S}/><path d="M22 24 Q24 27 24 28 Q20 26 19 24 Z" fill="#fff"/></g></g>` },
    { id: "bearspirit", slot: "back", series: "mamori", rarity: "SR", name: "くまのれい",
      draw: () => `<g class="fx-float"><g transform="translate(18 26)" opacity=".9">
        <circle cx="-11" cy="-12" r="6" fill="#b98a62" ${S}/><circle cx="11" cy="-12" r="6" fill="#b98a62" ${S}/>
        <circle cx="0" cy="0" r="15" fill="#c99a70" ${S}/>
        <ellipse cx="0" cy="5" rx="7" ry="5" fill="#f1dcc4"/><circle cx="0" cy="3" r="2" fill="#43305e"/>
        <circle cx="-6" cy="-3" r="1.8" fill="#43305e"/><circle cx="6" cy="-3" r="1.8" fill="#43305e"/></g></g>` },
    { id: "owlspirit", slot: "back", series: "mamori", rarity: "SSR", name: "ふくろうのれい",
      fx: { stat: { spd: 0.10 }, special: { type: "guardFree", text: "まもるが からぶりしても 1かいだけ つぎも まもれる" } },
      // 大きな ふくろうが うしろから つばさを ひろげ、頭の上から 金色の目で のぞく
      draw: () => {
        const wing = flip => `<g transform="${flip ? "translate(120 0) scale(-1 1)" : ""}">
          <path d="M44 52 Q16 40 2 66 Q10 66 12 72 Q2 80 6 92 Q14 86 20 88 Q14 98 22 106 Q32 94 42 84 Z" fill="#5b4a8a" ${S}/>
          <path d="M40 60 Q22 56 12 70 M38 70 Q22 70 14 84 M38 78 Q28 84 24 96" fill="none" stroke="#9b84f5" stroke-width="2.2" stroke-linecap="round"/></g>`;
        return `<g class="fx-aura"><circle cx="60" cy="58" r="58" fill="#cdbcff" opacity=".35"/>
          <path d="M100 6 A10 10 0 1 0 110 22 A8 8 0 1 1 100 6 Z" fill="#ffe27a" ${S}/>
          <path d="M14 14 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 l4 -2 Z M92 30 l1.5 3 l3 1.5 l-3 1.5 l-1.5 3 l-1.5 -3 l-3 -1.5 l3 -1.5 Z" fill="#fff6c2" ${S}/></g>
          ${wing(false)}${wing(true)}
          <g class="fx-float">
            <path d="M38 14 L42 -2 L50 10 Z M82 14 L78 -2 L70 10 Z" fill="#4a3b73" ${S}/>
            <ellipse cx="60" cy="18" rx="25" ry="17" fill="#6b58a8" ${S}/>
            <path d="M44 14 Q60 26 76 14 Q60 34 44 14 Z" fill="#8a76c9" opacity=".7"/>
            <circle cx="50" cy="14" r="8.5" fill="#fff6c2" ${S}/><circle cx="70" cy="14" r="8.5" fill="#fff6c2" ${S}/>
            <circle cx="50" cy="14" r="5.4" fill="#ffd84a"/><circle cx="70" cy="14" r="5.4" fill="#ffd84a"/>
            <circle cx="50" cy="14" r="2.8" fill="#43305e"/><circle cx="70" cy="14" r="2.8" fill="#43305e"/>
            <circle cx="51.4" cy="12.6" r="1.1" fill="#fff"/><circle cx="71.4" cy="12.6" r="1.1" fill="#fff"/>
            <path d="M57 22 L60 28 L63 22 Z" fill="#ffb347" ${S}/></g>`;
      } },
    { id: "phoenixspirit", slot: "back", series: "mamori", rarity: "SSR", name: "ふしちょうのれい",
      fx: { stat: { atk: 0.10 }, special: { type: "revive", ratio: 0.3, text: "1かいだけ たおれても HP 30% で ふっかつ" } },
      // ほのおの つばさを 大きく ひろげて うしろから つつむ。頭の上に 不死鳥の頭と とさか、下に ほのおの尾
      draw: () => {
        const wing = flip => `<g transform="${flip ? "translate(120 0) scale(-1 1)" : ""}">
          <path d="M46 60 Q22 58 6 34 Q14 38 20 36 Q6 24 6 8 Q20 22 28 24 Q24 10 30 0 Q38 18 42 28 Q46 18 54 14 Q50 34 52 46 Z" fill="url(#phx-g)" ${S}/>
          <path d="M44 56 Q26 52 16 36 M44 48 Q32 38 26 22 M48 42 Q44 30 40 14" fill="none" stroke="#fff6c2" stroke-width="2.4" stroke-linecap="round" opacity=".9"/></g>`;
        return `<defs><linearGradient id="phx-g" x1="0" y1="1" x2="0.3" y2="0"><stop offset="0" stop-color="#e8364f"/><stop offset=".5" stop-color="#ff8a3d"/><stop offset="1" stop-color="#ffe27a"/></linearGradient></defs>
          <g class="fx-aura"><ellipse cx="60" cy="62" rx="60" ry="56" fill="#ff9f43" opacity=".3"/></g>
          <g class="fx-flicker">${wing(false)}${wing(true)}
            <path d="M48 98 Q40 112 30 118 Q42 116 50 108 Q50 118 46 124 Q56 116 60 104 Q64 116 74 124 Q70 118 70 108 Q78 116 90 118 Q80 112 72 98 Z" fill="url(#phx-g)" ${S}/></g>
          <g class="fx-float">
            <path d="M54 8 Q50 -4 56 -10 Q58 -2 60 0 Q62 -8 68 -10 Q66 0 66 8 Z" fill="url(#phx-g)" ${S}/>
            <ellipse cx="60" cy="16" rx="12" ry="10" fill="#ff6f4a" ${S}/>
            <circle cx="56" cy="14" r="3" fill="#fff6c2"/><circle cx="64" cy="14" r="3" fill="#fff6c2"/>
            <circle cx="56" cy="14" r="1.6" fill="#43305e"/><circle cx="64" cy="14" r="1.6" fill="#43305e"/>
            <path d="M57 20 L60 26 L63 20 Z" fill="#ffd84a" ${S}/></g>`;
      } },
    /* =========================================================
       おまつりガチャ（series: "matsuri"。ふく・あし・かお・てもち）
       ========================================================= */
    /* ---------- ふく ---------- */
    { id: "tenugui", slot: "neck", series: "matsuri", rarity: "N", name: "まめしぼり",
      draw: () => `<path d="M36 95 Q60 106 84 95 L85 102 Q60 113 35 102 Z" fill="#fbfaff" ${S}/>
        <path d="M62 105 L74 117 L80 111 L68 102 Z" fill="#fbfaff" ${S}/>
        ${[[42,101],[50,104],[58,106],[78,102],[73,110]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#3d5fc4"/>`).join("")}` },
    { id: "yukata", slot: "neck", clothes: true, series: "matsuri", rarity: "R", name: "あさがおの ゆかた",
      draw: b => `<path d="M0 ${b-26} Q60 ${b-34} 120 ${b-26} L120 130 L0 130 Z" fill="#dcebff" ${S}/>
        <path d="M44 ${b-31} L62 ${b-11} M76 ${b-31} L55 ${b-11}" stroke="#6b7fd6" stroke-width="5" stroke-linecap="round"/>
        <rect x="-4" y="${b-12}" width="128" height="8" fill="#ff8fb4" ${S}/>
        ${[[32, b-20, "#9b84f5"], [89, b-19, "#6cc3ff"], [46, b+2, "#6cc3ff"], [76, b+2, "#9b84f5"]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="${c}"/><circle cx="${x}" cy="${y}" r="1.7" fill="#fff"/>`).join("")}` },
    { id: "jinbei", slot: "neck", clothes: true, series: "matsuri", rarity: "SR", name: "なみの じんべえ",
      draw: b => `<path d="M0 ${b-26} Q60 ${b-34} 120 ${b-26} L120 130 L0 130 Z" fill="#2f5fa8" ${S}/>
        ${[24, 42, 60, 78, 96].map(x => `<path d="M${x-9} ${b+3} a9 9 0 0 1 18 0 M${x-5} ${b+3} a5 5 0 0 1 10 0" fill="none" stroke="#bfe3ff" stroke-width="2"/>`).join("")}
        <path d="M44 ${b-31} L64 ${b-8} M76 ${b-31} L56 ${b-12}" stroke="#fbfaff" stroke-width="5" stroke-linecap="round"/>
        <path d="M64 ${b-9} l8 -3 M64 ${b-9} l7 4" stroke="#ffd84a" stroke-width="2.4" stroke-linecap="round"/>` },
    { id: "hanabihappi", slot: "neck", clothes: true, series: "matsuri", rarity: "SSR", name: "はなびの はっぴ",
      fx: { stat: { atk: 0.07 }, special: { type: "firework", every: 3, ratio: 0.8, text: "こうげきが 3かい 当たるたび 大はなび（こうげきの 80%の 追加ダメージ）" } },
      // うしろの 夜空に 大きな はなび
      drawBack: () => `<defs><radialGradient id="hnb-g"><stop offset="0" stop-color="#7a4fe0" stop-opacity=".7"/><stop offset="1" stop-color="#7a4fe0" stop-opacity="0"/></radialGradient></defs>
        <circle cx="60" cy="60" r="60" fill="url(#hnb-g)"/>
        ${[[22, 25, 21, "#ff5c93", "#ffd84a", 0], [98, 23, 21, "#35c9a0", "#fff6c2", -1.7], [107, 74, 13, "#ff8a3d", "#ffd84a", -0.8], [13, 76, 13, "#6cb8ff", "#fff6c2", -2.5]].map(([x, y, r, c1, c2, d]) =>
          // 玉が 下から のぼる → ひらく → きえる（時間を ずらして くりかえす）
          `<g class="fx-shell${r < 15 ? " fx-sub" : ""}" style="--rise:${118 - y}px; animation-delay:${d}s"><path d="M${x} ${y + 3} V${y + 17}" stroke="#ffb347" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 5"/><circle cx="${x}" cy="${y}" r="3.2" fill="#fff6c2" ${S}/></g>
           <g class="fx-burst${r < 15 ? " fx-sub" : ""}" style="animation-delay:${d}s"><circle cx="${x}" cy="${y}" r="${r * 1.1}" fill="${c1}" opacity=".22"/>${bigBurst(x, y, r, c1, c2, r < 15 ? 0.8 : 1.1)}</g>`).join("")}`,
      draw: b => `<defs><linearGradient id="hnb-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f1a52"/><stop offset="1" stop-color="#6a3fb5"/></linearGradient></defs>
          <path d="M0 ${b-27} Q60 ${b-35} 120 ${b-27} L120 130 L0 130 Z" fill="url(#hnb-c)" ${S}/>
          <path d="M50 ${b-34} L60 ${b-22} L70 ${b-34} L73 ${b-34} L73 130 L47 130 L47 ${b-34} Z" fill="#e8364f" ${S}/>
          <path d="M51 ${b-31} V130 M69 ${b-31} V130" stroke="#ffd84a" stroke-width="2"/>
          <g class="fx-blink">${bigBurst(35, b - 15, 10, "#ff6f9f", "#ffd84a", 0.8)}${bigBurst(85, b - 15, 10, "#5fd3ae", "#fff6c2", 0.8)}</g>
          <path d="M0 ${b-7} Q60 ${b-1} 120 ${b-7} L120 ${b+1} Q60 ${b+7} 0 ${b+1} Z" fill="#ffd84a" ${S}/>
          <path d="M28 ${b-5} l5 7 M40 ${b-4} l5 7 M74 ${b-3} l5 7 M86 ${b-4} l5 7" stroke="#e09a1a" stroke-width="2.2"/>
          <circle cx="60" cy="${b-1}" r="6" fill="#fff6c2" ${S}/><circle cx="60" cy="${b-1}" r="2.4" fill="#e8364f"/>` },
    { id: "amanogawa", slot: "neck", clothes: true, series: "matsuri", rarity: "SSR", name: "あまのがわの ゆかた",
      fx: { stat: { hp: 0.07 }, special: { type: "wish", every: 3, ratio: 0.35, text: "3ターンごとに ほしに ねがって、その間に へった HPの 35%を とりもどす" } },
      // うしろに 銀河の わ・三日月・ながれる はごろも
      drawBack: () => `<defs><linearGradient id="ama-b" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#5fd8ff"/><stop offset=".5" stop-color="#8f7bff"/><stop offset="1" stop-color="#ff8fcf"/></linearGradient>
          <radialGradient id="ama-h"><stop offset=".35" stop-color="#3b3fb0" stop-opacity=".6"/><stop offset="1" stop-color="#7c5fe0" stop-opacity="0"/></radialGradient></defs>
        <circle cx="60" cy="62" r="60" fill="url(#ama-h)"/>
        <g class="fx-aura"><path d="M4 104 Q-6 74 22 42 Q50 10 88 6 Q116 4 116 18 Q112 34 92 52 Q104 30 98 24 Q84 20 52 42 Q18 68 18 88 Q18 98 30 98 Q14 110 4 104 Z" fill="url(#ama-b)" ${S}/>
          <path d="M12 94 Q8 72 34 44 Q60 18 92 14" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="1 6" stroke-linecap="round"/></g>
        <g class="fx-float"><path d="M22 6 A15 15 0 1 0 35 28 A12 12 0 1 1 22 6 Z" fill="#ffe27a" ${S}/></g>
        <path d="M88 96 Q116 92 110 72 Q106 58 116 48 Q122 64 118 78 Q116 108 92 112 Z" fill="#ffc4e6" opacity=".95" ${S}/><path d="M96 103 Q114 98 114 74" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
        <g class="fx-blink">${fourStar(50, 11, 6)}${fourStar(106, 42, 6)}${fourStar(8, 54, 5)}${fourStar(108, 14, 4)}</g>`,
      draw: b => `<defs><linearGradient id="ama-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b3f9e"/><stop offset=".55" stop-color="#7c5fe0"/><stop offset="1" stop-color="#ff9ec4"/></linearGradient></defs>
        <path d="M0 ${b-27} Q60 ${b-35} 120 ${b-27} L120 130 L0 130 Z" fill="url(#ama-g)" ${S}/>
        <path d="M18 ${b-26} Q44 ${b-18} 60 ${b-2} T100 130" fill="none" stroke="#bff0ff" stroke-width="7" opacity=".55"/>
        <path d="M42 ${b-33} L63 ${b-11} M78 ${b-33} L56 ${b-11}" stroke="${INK}" stroke-width="8.4" stroke-linecap="round"/><path d="M42 ${b-33} L63 ${b-11} M78 ${b-33} L56 ${b-11}" stroke="#fff6c2" stroke-width="5" stroke-linecap="round"/>
        <rect x="-4" y="${b-12}" width="128" height="10" fill="#ffd84a" ${S}/><path d="M0 ${b-7} H120" stroke="#ff8fb4" stroke-width="2.4"/>
        <path d="M60 ${b-7} l-11 -6 v12 Z M60 ${b-7} l11 -6 v12 Z" fill="#ff8fcf" ${S}/><circle cx="60" cy="${b-7}" r="3" fill="#fff" ${S}/>
        <g class="fx-blink">${fourStar(33, b-19, 5)}${fourStar(88, b-18, 5)}${fourStar(40, b+1, 3.6)}${fourStar(80, b+2, 3.6)}</g>` },

    /* ---------- あし ---------- */
    { id: "beachsandal", slot: "feet", series: "matsuri", rarity: "N", name: "ビーチサンダル",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const shoe = (x, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
          <rect x="-10" y="0" width="23" height="5.5" rx="2.7" fill="#6cc3ff" ${S}/>
          <path d="M-5 0 Q1 -8 8 0" fill="none" stroke="#ffd84a" stroke-width="3" stroke-linecap="round"/></g>`;
        return shoe(60 - g, true) + shoe(60 + g, false);
      } },
    { id: "waraji", slot: "feet", series: "matsuri", rarity: "R", name: "わらじ",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const shoe = (x, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
          <path d="M-7 -7 L6 -2 M6 -8 L-6 -1" stroke="#e8364f" stroke-width="2.4" stroke-linecap="round"/>
          <rect x="-10" y="-1" width="23" height="6" rx="3" fill="#e8c87a" ${S}/>
          <path d="M-5 -1 l2 6 M1 -1 l2 6 M7 -1 l2 6" stroke="#b8904a" stroke-width="1.5"/></g>`;
        return shoe(60 - g, true) + shoe(60 + g, false);
      } },
    { id: "suzugeta", slot: "feet", series: "matsuri", rarity: "SR", name: "すずの げた",
      draw: (y, gap) => {
        const g = gap != null ? gap : 16;
        const shoe = (x, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -1 : 1} 1)">
          <rect x="-5.5" y="3" width="3.4" height="6" rx="1" fill="#d98a5a" ${S}/><rect x="5" y="3" width="3.4" height="6" rx="1" fill="#d98a5a" ${S}/>
          <rect x="-11" y="-1" width="25" height="5" rx="2.4" fill="#ffc69e" ${S}/>
          <path d="M-7 -1 Q0 -10 8 -1" stroke="#ff6f9f" stroke-width="3.2" fill="none" stroke-linecap="round"/>
          <circle cx="12" cy="-4" r="3.2" fill="#ffd84a" stroke="${INK}" stroke-width="1.6"/><circle cx="12" cy="-3.2" r=".9" fill="${INK}"/></g>`;
        return shoe(60 - g, true) + shoe(60 + g, false);
      } },
    { id: "hayategeta", slot: "feet", series: "matsuri", rarity: "SSR", name: "はやての げた",
      fx: { stat: { spd: 0.07 }, special: { type: "gale", ratio: 0.15, text: "すばやさの 15%を こうげきに たして たたかう" } },
      // うしろに 大きな つむじ風と 白い つばさ
      drawBack: () => {
        const wing = flip => `<g transform="${flip ? "translate(120 0) scale(-1 1)" : ""}">
          <path d="M44 108 Q22 110 2 92 Q10 92 14 89 Q2 82 1 66 Q10 74 18 75 Q8 64 10 48 Q24 66 40 76 Z" fill="url(#hyt-w)" ${S}/>
          <path d="M38 102 Q24 100 14 89 M38 94 Q26 88 18 75 M38 86 Q26 78 18 64" fill="none" stroke="#35c9a0" stroke-width="2.2" stroke-linecap="round"/></g>`;
        return `<defs><linearGradient id="hyt-w" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#9ff0d8"/><stop offset=".6" stop-color="#fff"/></linearGradient></defs>
          <g class="fx-aura"><circle cx="60" cy="60" r="56" fill="#7fe8cc" opacity=".28"/>
            ${["M8 40 Q16 2 62 4 Q104 6 112 34 Q98 16 64 16 Q28 16 8 40 Z", "M112 46 Q118 78 100 100 Q108 74 104 52 Z"].map(d => `<path d="${d}" fill="#35c9a0" ${S}/>`).join("")}
            <path d="M22 22 Q60 -8 100 18" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>
          <g class="fx-float">${wing(false)}${wing(true)}</g>
          <g class="fx-blink"><path d="M14 22 q8 -8 12 0 q-6 6 -12 0 Z M98 8 q9 -5 11 3 q-7 5 -11 -3 Z" fill="#ffd84a" ${S}/></g>`;
      },
      draw: (y, gap) => {
        const g = Math.max(13, gap != null ? gap : 16);
        const shoe = (x, flip) => `<g transform="translate(${x} ${Math.min(y - 3, 106)}) scale(${flip ? -1 : 1} 1)">
          <path d="M-2 3 L6 3 L5 12 L-1 12 Z" fill="#ffd84a" ${S}/>
          <path d="M-12 -2 Q-13 5 -8 5 H13 Q18 5 17 -2 Z" fill="#1f9d80" ${S}/><path d="M-10 1.5 H15" stroke="#ffd84a" stroke-width="1.8"/>
          <path d="M-8 -2 Q2 -14 12 -2" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-8 -2 Q2 -14 12 -2" stroke="#ff5c7a" stroke-width="3.6" fill="none" stroke-linecap="round"/>
          <circle cx="2" cy="-7.6" r="3" fill="#ffd84a" stroke="${INK}" stroke-width="1.5"/></g>`;
        return shoe(60 - g, true) + shoe(60 + g, false);
      } },
    { id: "higuruma", slot: "feet", series: "matsuri", rarity: "SSR", name: "ひの くるま",
      fx: { stat: { atk: 0.07 }, special: { type: "accel", step: 0.15, max: 0.30, text: "こうげきを つづけるほど かそく（1かいごとに +15%、さいだい +30%。ためる・まもるで もどる）" } },
      // うしろで もえさかる 大車輪が まわる
      drawBack: () => `<defs><radialGradient id="hgr-g"><stop offset=".55" stop-color="#ffe27a"/><stop offset=".8" stop-color="#ff8a3d"/><stop offset="1" stop-color="#e8364f"/></radialGradient></defs>
        <circle cx="60" cy="60" r="59" fill="#ff9f43" opacity=".3"/>
        <g class="fx-wheel"><circle cx="60" cy="60" r="60" fill="none"/>
          <path d="${Array.from({ length: 12 }, (_, i) => { const p = (a, r) => { const t = (i * 30 + a) * Math.PI / 180; return `${(60 + r * Math.cos(t)).toFixed(1)} ${(60 + r * Math.sin(t)).toFixed(1)}`; }; return `${i ? "L" : "M"}${p(0, 46)} Q${p(4, 56)} ${p(20, 59)} Q${p(16, 51)} ${p(30, 46)}`; }).join(" ")} Z" fill="url(#hgr-g)" ${S}/>
          <circle cx="60" cy="60" r="44" fill="#8a2438" ${S}/><circle cx="60" cy="60" r="36" fill="#ffd84a" ${S}/>
          ${Array.from({ length: 8 }, (_, i) => `<rect x="57" y="18" width="6" height="84" rx="2" fill="#e8364f" ${S} transform="rotate(${i * 22.5} 60 60)"/>`).join("")}
          ${Array.from({ length: 8 }, (_, i) => `<circle cx="60" cy="20" r="2.6" fill="#ffe27a" stroke="${INK}" stroke-width="1.2" transform="rotate(${i * 45 + 11} 60 60)"/>`).join("")}</g>`,
      draw: (y, gap) => {
        const g = Math.max(15, gap != null ? gap : 16);
        const wheel = x => `<g transform="translate(${x} ${y - 5})">
          <g class="fx-flicker"><path d="M-12 6 Q-18 -4 -11 -13 Q-10 -7 -6 -9 Q-7 -18 2 -22 Q1 -14 6 -11 Q9 -13 9 -17 Q17 -6 12 6 Z" fill="#ff8a3d" stroke="#e8364f" stroke-width="2" stroke-linejoin="round"/></g>
          <circle r="11" fill="#ffd84a" ${S}/><circle r="7" fill="#e8364f" stroke="${INK}" stroke-width="1.6"/>
          <path d="M-11 0 H11 M0 -11 V11 M-7.8 -7.8 L7.8 7.8 M7.8 -7.8 L-7.8 7.8" stroke="${INK}" stroke-width="1.4"/><circle r="3" fill="#fff6c2" stroke="${INK}" stroke-width="1.2"/></g>`;
        return wheel(60 - g) + wheel(60 + g);
      } },

    /* ---------- かお ---------- */
    { id: "gohantsubu", slot: "face", series: "matsuri", rarity: "N", name: "ほっぺの ごはんつぶ",
      draw: () => `<ellipse cx="84" cy="80" rx="3.6" ry="2.4" transform="rotate(-30 84 80)" fill="#fff" ${S}/><ellipse cx="77" cy="87" rx="3.4" ry="2.3" transform="rotate(20 77 87)" fill="#fff" ${S}/>` },
    { id: "uzuhoppe", slot: "face", series: "matsuri", rarity: "R", name: "うずまき ほっぺ",
      draw: () => [34, 86].map(x => `<circle cx="${x}" cy="78" r="7.5" fill="#ffb3cc" ${S}/><path d="M${x} 78 q2 -3 4 0 q0 5 -5 4 q-5 -2 -3 -7" fill="none" stroke="#e8364f" stroke-width="2" stroke-linecap="round"/>`).join("") },
    { id: "hyottoko", slot: "face", series: "matsuri", rarity: "SR", name: "ひょっとこの めん",
      draw: () => `<g transform="translate(28 43) rotate(-20)">
        <path d="M-15 -9 Q0 -22 15 -9 L13 -4 Q0 -13 -13 -4 Z" fill="#fbfaff" ${S}/>
        ${[[-8, -11], [0, -14], [8, -11]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#3d5fc4"/>`).join("")}
        <path d="M-13 -5 Q0 -13 13 -5 Q15 8 0 14 Q-15 8 -13 -5 Z" fill="#ffd9b8" ${S}/>
        <circle cx="-5.5" cy="-1" r="2" fill="${INK}"/><circle cx="5.5" cy="-1" r="2" fill="${INK}"/>
        <path d="M-9 -5 L-3 -6 M9 -5 L3 -6" ${S}/><ellipse cx="-1" cy="7" rx="4" ry="3.2" fill="#ff8f6b" ${S}/></g>` },
    { id: "kitsunemen", slot: "face", series: "matsuri", rarity: "SSR", name: "しろぎつねの おめん",
      fx: { stat: { hp: 0.07 }, special: { type: "foxTrick", threshold: 0.5, ratio: 0.5, text: "HPが はんぶん いかに なると、1かいだけ かならず こうげきを かわして ばけ返し（こうげきの 50%）" } },
      // うしろに 九つの しっぽと 青い きつね火
      drawBack: () => {
        const fire = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 11 Q-10 8 -8 -3 Q-5 0 -4 -2 Q-5 -10 2 -15 Q2 -8 7 -4 Q11 8 0 11 Z" fill="#4aa8ff" ${S}/><path d="M0 8 Q-5 5 -2 -1 Q1 -2 2 -5 Q7 5 0 8 Z" fill="#e6f9ff"/></g>`;
        return `<defs><linearGradient id="ktn-t" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".62" stop-color="#fff"/><stop offset=".78" stop-color="#ffb3cc"/><stop offset="1" stop-color="#e8364f"/></linearGradient></defs>
          <circle cx="60" cy="64" r="58" fill="#8fd0ff" opacity=".32"/>
          <g class="fx-float">${[-100, 100, -76, 76, -52, 52, -27, 27, 0].map(a => `<path transform="rotate(${a} 60 82)" d="M56 82 Q44 52 47 34 Q49 20 60 ${Math.abs(a) > 90 ? 26 : Math.abs(a) > 60 ? 22 : 12} Q71 20 73 34 Q76 52 64 82 Z" fill="url(#ktn-t)" ${S}/>`).join("")}</g>
          <g class="fx-flicker">${fire(10, 26, 0.85)}${fire(110, 28, 0.85)}</g>`;
      },
      draw: () => `<g transform="translate(31 40) rotate(-16) scale(1.12)">
        <path d="M14 -2 Q30 -8 44 4" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M14 -2 Q30 -8 44 4" fill="none" stroke="#e8364f" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M-17 -3 L-19 -27 L-6 -15 Q0 -17 6 -15 L19 -27 L17 -3 Q14 10 0 19 Q-14 10 -17 -3 Z" fill="#fff" ${S}/>
        <path d="M-14.5 -11 L-16 -21 L-9 -14 Z M14.5 -11 L16 -21 L9 -14 Z" fill="#e8364f"/>
        <path d="M-13 -4 Q-8 -9 -3 -1 Q-9 2 -13 -4 Z M13 -4 Q8 -9 3 -1 Q9 2 13 -4 Z" fill="#ffd84a" ${S}/><path d="M-8 -5.4 V-1 M8 -5.4 V-1" stroke="${INK}" stroke-width="2"/>
        <path d="M-14 4 L-7 5 M-12 9 L-7 8 M14 4 L7 5 M12 9 L7 8" stroke="#e8364f" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M0 -15 Q5 -11 0 -5 Q-5 -11 0 -15 Z" fill="#e8364f" stroke="#ffd84a" stroke-width="1.4"/>
        <path d="M-3 9 H3 L0 12 Z" fill="${INK}"/><path d="M0 12 Q-3 15 -5 13 M0 12 Q3 15 5 13" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M-17 2 q-5 5 -3 12 M-17 2 q1 7 4 12" stroke="#e8364f" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="-17" cy="2" r="3" fill="#ffd84a" ${S}/></g>` },

    /* ---------- てもち ---------- */
    { id: "wataame", slot: "hand", series: "matsuri", rarity: "N", name: "わたあめ",
      draw: () => `<g transform="translate(93 88) rotate(12)"><rect x="-1.6" y="-14" width="3.4" height="28" rx="1.6" fill="#e9c79a" ${S}/>
        <path d="M-11 -14 Q-19 -20 -12 -28 Q-12 -38 -1 -37 Q10 -41 13 -30 Q20 -23 12 -15 Q2 -9 -11 -14 Z" fill="#ffd0e2" ${S}/>
        <path d="M-6 -24 q4 -6 9 -2 M0 -18 q5 0 7 -4" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>` },
    { id: "yoyo", slot: "hand", series: "matsuri", rarity: "N", name: "みずヨーヨー",
      draw: () => `<path d="M100 78 V92" ${S}/><circle cx="100" cy="103" r="11" fill="#6cc3ff" ${S}/>
        <path d="M90 100 Q100 106 110 100" stroke="#ff6f9f" stroke-width="3" fill="none"/><path d="M91 106 Q100 112 109 106" stroke="#ffd84a" stroke-width="2.4" fill="none"/>
        <path d="M94 96 q2 -2 4 -2" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/>` },
    { id: "uchiwa", slot: "hand", series: "matsuri", rarity: "R", name: "まつりの うちわ",
      draw: () => `<g transform="translate(94 90) rotate(14)"><rect x="-2" y="-12" width="4" height="25" rx="2" fill="#e9c79a" ${S}/>
        <path d="M-15 -24 Q-15 -40 0 -40 Q15 -40 15 -24 Q13 -12 0 -11 Q-13 -12 -15 -24 Z" fill="#fbfaff" ${S}/>
        <circle cy="-26" r="7.5" fill="#e8364f"/><path d="M0 -11 V-18 M-5 -12 L-7 -17 M5 -12 L7 -17" stroke="#c9a06a" stroke-width="1.5"/></g>` },
    { id: "ringoame", slot: "hand", series: "matsuri", rarity: "SR", name: "りんごあめ",
      draw: () => `<g transform="translate(94 90) rotate(12)"><rect x="-1.7" y="-12" width="3.6" height="26" rx="1.6" fill="#e9c79a" ${S}/>
        <path d="M0 -36 Q14 -42 16 -27 Q16 -12 0 -10 Q-16 -12 -16 -27 Q-14 -42 0 -36 Z" fill="#e8243f" ${S}/>
        <path d="M-10 -28 Q-10 -34 -5 -34" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-13 -18 Q0 -8 13 -18" stroke="#ffb347" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>` },
    { id: "raijinuchiwa", slot: "hand", series: "matsuri", rarity: "SSR", name: "らいじんの おうぎ",
      fx: { stat: { atk: 0.07 }, special: { type: "thunder", ratio: 0.8, text: "ためこうげきに かみなりが おちる（こうげきの 80%。まもりでも ふせげない）" } },
      // うしろに 雷雲と、わに ならんだ いかずちだいこ
      drawBack: () => `<defs><linearGradient id="rjn-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a78"/><stop offset="1" stop-color="#8f6bea"/></linearGradient></defs>
        <circle cx="60" cy="62" r="58" fill="#b9a8ff" opacity=".35"/>
        <g class="fx-blink"><path d="M8 48 L22 48 L15 64 L27 64 L4 96 L10 73 L1 73 Z M112 44 L98 44 L104 60 L93 60 L117 92 L110 69 L119 69 Z" fill="#ffe14a" ${S}/></g>
        <path d="M16 70 A46 46 0 1 1 104 70" fill="none" stroke="${INK}" stroke-width="8"/><path d="M16 70 A46 46 0 1 1 104 70" fill="none" stroke="#ffd84a" stroke-width="4"/>
        ${[-78, -47, -16, 16, 47, 78].map(a => { const t = (a - 90) * Math.PI / 180, x = (60 + 47 * Math.cos(t)).toFixed(1), y = (60 + 47 * Math.sin(t)).toFixed(1);
          return `<g transform="translate(${x} ${y}) rotate(${a})"><circle r="11.5" fill="#e8364f" ${S}/><circle r="8" fill="#fff6c2" stroke="${INK}" stroke-width="1.6"/>${[0, 120, 240].map(r => `<path transform="rotate(${r})" d="M0 -5.6 a2.9 2.9 0 1 1 -2 4.8 q3 0 2 -4.8 Z" fill="#5b3fa0"/>`).join("")}</g>`; }).join("")}
        <path d="M14 112 Q2 112 4 102 Q6 94 16 96 Q20 86 32 90 H88 Q100 86 104 96 Q115 94 116 103 Q117 112 106 112 Z" fill="url(#rjn-c)" ${S}/>`,
      draw: () => `<defs><linearGradient id="rjn-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c4fe0"/><stop offset="1" stop-color="#2f1f70"/></linearGradient></defs>
        <g transform="translate(95 104) rotate(8) scale(.8)">
        <path d="M0 2 L-27 -22 Q-18 -46 0 -46 Q18 -46 27 -22 Z" fill="url(#rjn-f)" ${S}/>
        <path d="M0 2 L-19 -35 M0 2 L-8 -42 M0 2 L8 -42 M0 2 L19 -35" stroke="#ffd84a" stroke-width="1.8"/>
        <path d="M-27 -22 Q-18 -46 0 -46 Q18 -46 27 -22" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M-27 -22 Q-18 -46 0 -46 Q18 -46 27 -22" fill="none" stroke="#ffd84a" stroke-width="4.4" stroke-linecap="round"/>
        <g class="fx-blink"><path d="M6 -43 L-11 -22 L-1 -22 L-6 -5 L13 -28 L3 -28 Z" fill="#fff06a" ${S}/></g>
        <circle cy="3" r="4" fill="#ffd84a" ${S}/><path d="M0 6 q-5 5 -2 10 M0 6 q5 4 3 10" stroke="#e8364f" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>` },

    /* =========================================================
       レイドの ごほうび（series: "raid"。ガチャには出ない）
       ========================================================= */
    { id: "ryuoucrown", slot: "head", series: "raid", rarity: "SSR", name: "りゅうおうの かんむり",
      fx: { stat: { atk: 0.10 }, special: { type: "fireBreath", chance: 0.25, ratio: 0.3, text: "こうげきの時 25%で ほのおの いき（こうげきの30%の 追加ダメージ）" } },
      draw: t => `<path d="M40 ${t+4} L36 ${t-18} L46 ${t-8} L50 ${t-22} L56 ${t-10} L60 ${t-26} L64 ${t-10} L70 ${t-22} L74 ${t-8} L84 ${t-18} L80 ${t+4} Z" fill="#ffd84a" ${S}/>
        <path d="M36 ${t-18} Q30 ${t-26} 34 ${t-32} M84 ${t-18} Q90 ${t-26} 86 ${t-32}" fill="none" stroke="#c2304a" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M42 ${t+1} L78 ${t+1}" stroke="#e8a316" stroke-width="2.4"/>
        <circle cx="60" cy="${t-6}" r="4.2" fill="#e8364f" ${S}/><circle cx="48" cy="${t-3}" r="2.4" fill="#5fd3ae" ${S}/><circle cx="72" cy="${t-3}" r="2.4" fill="#6cc3ff" ${S}/>` },
    /* =========================================================
       ぼうけんの塔の ごほうび（series: "tower"。ガチャには出ない）
       ========================================================= */
    { id: "herobandana", slot: "head", series: "tower", rarity: "SSR", name: "ゆうしゃの はちまき",
      draw: t => `<path d="M84 ${t+11} Q96 ${t+8} 104 ${t+18} Q96 ${t+16} 90 ${t+17} Q99 ${t+22} 101 ${t+31} Q90 ${t+24} 84 ${t+17} Z" fill="#e8364f" ${S}/>
        <path d="M36 ${t+12} Q60 ${t+3} 86 ${t+12} L86 ${t+19} Q60 ${t+10} 36 ${t+19} Z" fill="#ff4d6d" ${S}/>
        <path d="M54 ${t+9.5} L66 ${t+9.5} L66 ${t+16} L54 ${t+16} Z" fill="#dfe6f2" ${S}/>
        <path d="M60 ${t+10.5} l1.6 2.6 l-1.6 2.2 l-1.6 -2.2 Z" fill="#ffd84a"/>` },
    { id: "herocape", slot: "back", series: "tower", rarity: "SSR", name: "ゆうしゃの マント",
      draw: () => `<path d="M30 52 Q10 92 16 120 Q38 110 60 120 Q82 110 104 120 Q110 92 90 52 Z" fill="#2f5fd0" ${S}/>
        <path d="M24 108 Q60 118 96 108" fill="none" stroke="#ffd84a" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M30 52 Q60 62 90 52 L94 46 Q60 56 26 46 Z" fill="#ffd84a" ${S}/>
        <circle cx="30" cy="52" r="4.2" fill="#ffd84a" ${S}/><circle cx="90" cy="52" r="4.2" fill="#ffd84a" ${S}/>` },
    { id: "skywings", slot: "back", series: "tower", rarity: "SSR", name: "てんくうの つばさ",
      draw: () => {
        const cols = ["#ff8fb4", "#ffc69e", "#ffe27a", "#9fe8cf", "#a9d8ff", "#cdbcff"];
        const wing = flip => `<g transform="${flip ? "translate(120 0) scale(-1 1)" : ""}">
          ${cols.map((c, i) => `<path d="M34 ${58 + i * 3} Q${10 - i * 2} ${30 + i * 9} ${-4 + i * 2} ${44 + i * 10} Q${12 - i} ${56 + i * 6} 34 ${70 + i * 2} Z" fill="${c}" ${S}/>`).join("")}
          <circle cx="8" cy="40" r="2.2" fill="#fff"/><circle cx="2" cy="66" r="1.8" fill="#fff"/></g>`;
        return `<g>${wing(false)}${wing(true)}</g>`;
      } },
    /* うら塔の ごほうび（125かい・150かい） */
    { id: "moonmask", slot: "face", series: "tower", rarity: "SSR", name: "つきよの かめん",
      draw: () => `<path fill-rule="evenodd" d="M28 58 Q44 50 60 57 Q76 50 92 58 Q94 68 86 74 Q72 78 60 70 Q48 78 34 74 Q26 68 28 58 Z
        M39 64 a7 5.5 0 1 0 14 0 a7 5.5 0 1 0 -14 0 Z M67 64 a7 5.5 0 1 0 14 0 a7 5.5 0 1 0 -14 0 Z" fill="#3b2a6b" ${S}/>
        <path d="M31 60 Q44 54 58 59 M62 59 Q76 54 89 60" fill="none" stroke="#b48cff" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M60 46 a7 7 0 1 0 6 10 a5.5 5.5 0 1 1 -6 -10 Z" fill="#ffe27a" ${S}/>
        <circle cx="92" cy="52" r="1.8" fill="#ffe27a"/><circle cx="26" cy="54" r="1.5" fill="#ffe27a"/>` },
    { id: "starwand", slot: "hand", series: "tower", rarity: "SSR", name: "ほしぞらの つえ",
      draw: () => `<g transform="translate(100 92) rotate(18)">
        <g class="fx-aura"><circle cy="-50" r="16" fill="#b48cff" opacity=".35"/></g>
        <rect x="-3" y="-40" width="6" height="52" rx="3" fill="#3b2a6b" ${S}/>
        <path d="M-3 -30 L3 -26 M-3 -18 L3 -14 M-3 -6 L3 -2" stroke="#ffe27a" stroke-width="1.6"/>
        <g class="fx-float"><path d="M0 -64 L4.6 -54 L15 -53 L7 -46 L9.5 -35.5 L0 -41 L-9.5 -35.5 L-7 -46 L-15 -53 L-4.6 -54 Z" fill="#ffe27a" ${S}/>
        <circle cy="-48" r="3" fill="#fff"/></g>
        <circle cx="12" cy="-64" r="1.8" fill="#fff"/><circle cx="-13" cy="-60" r="1.4" fill="#fff"/></g>` },
    /* うら塔の ごほうび（175かい・200かい） */
    { id: "galaxyaura", slot: "back", series: "tower", rarity: "SSR", name: "ぎんがの オーラ",
      draw: () => `<defs><radialGradient id="glx-g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#b48cff" stop-opacity=".75"/><stop offset=".6" stop-color="#3b2a6b" stop-opacity=".55"/><stop offset="1" stop-color="#1c1638" stop-opacity="0"/></radialGradient></defs>
        <circle cx="60" cy="66" r="62" fill="url(#glx-g)"/>
        <g class="fx-spin"><ellipse cx="60" cy="66" rx="58" ry="20" fill="none" stroke="#cdbcff" stroke-width="2.4" opacity=".8" transform="rotate(-20 60 66)"/>
          <ellipse cx="60" cy="66" rx="50" ry="14" fill="none" stroke="#ffe27a" stroke-width="1.8" opacity=".7" transform="rotate(25 60 66)"/></g>
        <g class="fx-blink">${[[14, 30, 5], [104, 22, 6], [10, 96, 4], [110, 100, 5], [60, 4, 5], [36, 116, 3.5]].map(([x, y, r]) =>
          `<path d="M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z" fill="#fff6c2" ${S}/>`).join("")}</g>` },
    { id: "uracrown", slot: "head", series: "tower", rarity: "SSR", name: "うら塔の おうかん",
      draw: t => `<g class="fx-aura"><ellipse cx="60" cy="${t - 8}" rx="30" ry="16" fill="#b48cff" opacity=".35"/></g>
        <path d="M38 ${t + 4} L34 ${t - 16} L45 ${t - 6} L52 ${t - 22} L60 ${t - 8} L68 ${t - 22} L75 ${t - 6} L86 ${t - 16} L82 ${t + 4} Z" fill="#3b2a6b" ${S}/>
        <path d="M40 ${t + 1} L80 ${t + 1}" stroke="#ffe27a" stroke-width="2.6"/>
        <circle cx="34" cy="${t - 17}" r="3" fill="#ffe27a" ${S}/><circle cx="52" cy="${t - 23}" r="3" fill="#ffe27a" ${S}/><circle cx="68" cy="${t - 23}" r="3" fill="#ffe27a" ${S}/><circle cx="86" cy="${t - 17}" r="3" fill="#ffe27a" ${S}/>
        <path d="M60 ${t - 10} a5 5 0 1 0 4 7 a4 4 0 1 1 -4 -7 Z" fill="#ffe27a" ${S}/>
        <circle cx="47" cy="${t - 3}" r="2.2" fill="#ff8fb4" ${S}/><circle cx="73" cy="${t - 3}" r="2.2" fill="#6cc3ff" ${S}/>` }
  ];
  /* ---------- 装備の ちから（どこでも効く） ----------
     stat: ステータスアップ（hp/atk/spd は 割合、def は ぼうぎょ に たす数）
     special: SSR だけの とくべつな こうか（type で 戦いの中の しょりが きまる） */
  const FX = {
    // SSR
    halo:          { stat: { hp: 0.10 },  special: { type: "regen", ratio: 0.03, text: "毎ターン HPを 3% かいふく" } },
    wings:         { stat: { spd: 0.10 }, special: { type: "dodge", chance: 0.15, text: "15%で こうげきを かわす" } },
    flamesword:    { stat: { atk: 0.10 }, special: { type: "burn", chance: 0.2, ratio: 0.03, text: "当てると 20%で やけど（毎ターン HP 3%）" } },
    darkaura:      { stat: { atk: 0.10 }, special: { type: "pierce", ratio: 0.10, text: "あいての ぼうぎょを 10% むしする" } },
    samuraispirit: { stat: { atk: 0.10 }, special: { type: "chargeUp", add: 0.5, text: "ためこうげきの ばいりつ +0.5" } },
    dragonspirit:  { stat: { hp: 0.10 },  special: { type: "rage", threshold: 0.5, mult: 1.15, text: "HPが はんぶん いかで こうげき +15%" } },
    herobandana:   { stat: { atk: 0.10 }, special: { type: "firstStrike", text: "さいしょの ターンは かならず 先に うごく" } },
    herocape:      { stat: { def: 5 },    special: { type: "guardUp", mult: 0.5, text: "まもるで うける ダメージが さらに はんぶん" } },
    skywings:      { stat: { hp: 0.06, atk: 0.06, spd: 0.06 }, special: { type: "regen", ratio: 0.02, text: "毎ターン HPを 2% かいふく" } },
    moonmask:      { stat: { spd: 0.10 }, special: { type: "dodge", chance: 0.12, text: "12%で こうげきを かわす" } },
    galaxyaura:    { stat: { hp: 0.08, atk: 0.08 }, special: { type: "rage", threshold: 0.5, mult: 1.2, text: "HPが はんぶん いかで こうげき +20%" } },
    uracrown:      { stat: { hp: 0.08, atk: 0.08, spd: 0.08 }, special: { type: "revive", ratio: 0.5, text: "1かいだけ たおれても HP 50% で ふっかつ" } },
    starwand:      { stat: { hp: 0.07, atk: 0.07, spd: 0.07 }, special: { type: "pierce", ratio: 0.2, text: "あいての ぼうぎょを 20% むしする" } },
    // SR（+5%）
    witch: { stat: { atk: 0.05 } }, cannon: { stat: { atk: 0.05 } }, onimask: { stat: { atk: 0.05 } }, fireaura: { stat: { atk: 0.05 } },
    cape: { stat: { spd: 0.05 } }, thunderaura: { stat: { spd: 0.05 } },
    crown: { stat: { hp: 0.05 } }, heartglasses: { stat: { hp: 0.05 } }, ghost: { stat: { hp: 0.05 } },
    hornhelm: { stat: { def: 5 } },
    // R（+3%）
    sunglasses: { stat: { atk: 0.03 } }, medal: { stat: { atk: 0.03 } }, knightsword: { stat: { atk: 0.03 } }, hammer: { stat: { atk: 0.03 } },
    catears: { stat: { spd: 0.03 } }, blaster: { stat: { spd: 0.03 } }, ghosthood: { stat: { spd: 0.03 } }, rollerskates: { stat: { spd: 0.03 } },
    party: { stat: { hp: 0.03 } }, flower: { stat: { hp: 0.03 } },
    scarf: { stat: { def: 3 } },
    // まもりがみガチャ（SSR は アイテムの中に 書いてある）
    blazer: { stat: { def: 3 } }, sailor: { stat: { spd: 0.03 } }, jersey: { stat: { spd: 0.03 } },
    windaura: { stat: { spd: 0.03 } }, turtlespirit: { stat: { def: 3 } },
    iceaura: { stat: { def: 5 } }, lightaura: { stat: { hp: 0.05 } }, foxspirit: { stat: { spd: 0.05 } }, bearspirit: { stat: { hp: 0.05 } },
    // おまつりガチャ（SSR は アイテムの中に 書いてある）
    yukata: { stat: { spd: 0.03 } }, waraji: { stat: { hp: 0.03 } }, uzuhoppe: { stat: { hp: 0.03 } }, uchiwa: { stat: { atk: 0.03 } },
    jinbei: { stat: { def: 5 } }, suzugeta: { stat: { spd: 0.05 } }, hyottoko: { stat: { hp: 0.05 } }, ringoame: { stat: { atk: 0.05 } }
  };
  const STAT_LABEL = { hp: "HP", atk: "こうげき", spd: "すばやさ", def: "ぼうぎょ" };
  // 「こうげき +3%」「ぼうぎょ +5」のような 説明
  function fxText(it){
    const fx = it && it.fx;
    if (!fx) return "";
    const st = Object.keys(fx.stat || {}).map(k => k === "def" ? `${STAT_LABEL[k]} +${fx.stat[k]}` : `${STAT_LABEL[k]} +${Math.round(fx.stat[k] * 100)}%`);
    if (st.length === 3) st.splice(0, 3, `HP・こうげき・すばやさ +${Math.round(fx.stat.hp * 100)}%`);
    return st.join(" ・ ") + (fx.special ? ` ／ ${fx.special.text}` : "");
  }
  let idSeq = 0;
  function uniqueIds(svg){
    if (!svg.includes(' id="')) return svg;
    const n = "-u" + (idSeq++);
    return svg.replace(/ id="([^"]+)"/g, ` id="$1${n}"`).replace(/url\(#([^)]+)\)/g, `url(#$1${n})`);
  }
  const BY_ID = {};
  // アイテムのイラスト（Geminiで作ったシール画像を切り出したもの。ガチャの発表・ずかんで使う）
  ITEMS.forEach(it => {
    BY_ID[it.id] = it;
    if (FX[it.id] && !it.fx) it.fx = FX[it.id];
    if (!it.series) it.series = "cute";
    if (!it.kind) it.kind = "wear";
    // かわいいシリーズは Gemini のイラストあり。かっこいいシリーズはまだ（なければ着た見本で表示）
    // グラデーションの id は 描くたびに かえる（同じ id が かくれた 画面に あると、色が ぬけて しまう）
    ["draw", "drawBack"].forEach(k => { const f = it[k]; if (f) it[k] = (...args) => uniqueIds(f(...args)); });
    if (it.icon === undefined) it.icon = it.series === "cute" ? `icons/items/${it.id}.png` : null;
  });

  // モンスターに着せている衣装を、後ろ（back）と前（その他）に分けてSVG文字列で返す
  function renderLayers(mon){
    const out = { back: "", front: "", clothes: "" };
    const o = mon && mon.outfit;
    if (!o) return out;
    const t = headTop(mon);
    let far = "";
    ["back", "feet", "neck", "face", "head", "hand"].forEach(slot => {
      const it = BY_ID[o[slot]];
      if (!it || it.slot !== slot) return;
      // おまつり SSR：体の うしろに 大きく ひろがる 絵（せなかの そうびより さらに うしろ）
      if (it.drawBack) far += `<g class="outfit outfit-far">${it.drawBack()}</g>`;
      // あしは足元の高さ、それ以外は頭のてっぺんを基準に描く
      const svg = `<g class="outfit outfit-${slot}">${slot === "feet" ? it.draw(foot(mon)[0], foot(mon)[1]) : it.draw(t)}</g>`;
      // 服（clothes）は 体の形で 切りぬいて 描くので べつにする
      if (it.clothes) out.clothes += `<g class="outfit outfit-${slot}">${it.draw(foot(mon)[0])}</g>`;
      else if (slot === "back") out.back += svg; else out.front += svg;
    });
    out.back = far + out.back;
    return out;
  }

  // そのガチャに 入っているか（いろかえスプレーは かっこいい と まもりがみ の 両方）
  function inSeries(it, series){ return it.series === series || (it.alsoIn || []).includes(series); }
  // ガチャ: レア度を確率で決めてから、そのガチャのそのレア度の中で均等に選ぶ
  // 10れんの 確定枠（SR以上 確定）の SSR の確率。のこりは SR
  const SURE_SSR_RATE = 0.10;
  // minSR: true なら SR以上が確定（SSR 10%・SR 90%）
  function rollItem(series, opts){
    const g = GACHAS[series] || GACHAS.cute;
    let rarity = "N";
    if (opts && opts.minSR){
      rarity = Math.random() < SURE_SSR_RATE ? "SSR" : "SR";
    } else {
      let r = Math.random();
      for (const k of ["SSR", "SR", "R", "N"]){
        if (r < g.rates[k]){ rarity = k; break; }
        r -= g.rates[k];
      }
    }
    const s = GACHAS[series] ? series : "cute";
    let pool = ITEMS.filter(it => inSeries(it, s) && it.rarity === rarity);
    if (!pool.length) pool = ITEMS.filter(it => inSeries(it, s));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  window.BMOutfits = { SLOTS, RARITY, GACHAS, ITEMS, BY_ID, renderLayers, rollItem, SURE_SSR_RATE, fxText, STAT_LABEL, inSeries };
})();
