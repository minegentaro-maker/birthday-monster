/* =========================================================
   効果音（Web Audio でその場で合成する。音声ファイルは使わない）
   使い方: BMSound.play("hit") など。オン/オフは BMSound.toggle()
   スマホのブラウザは、最初のタップまで音を鳴らせないので、
   最初の操作で AudioContext を起こす
   ========================================================= */
(function(){
  "use strict";
  const KEY = "bmSoundOn";
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null;
  let enabled = localStorage.getItem(KEY) !== "0";

  function ensure(){
    if (!AC) return null;
    if (!ctx){
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  ["pointerdown", "touchstart", "keydown"].forEach(ev =>
    window.addEventListener(ev, () => { if (enabled) ensure(); }, { once: false, passive: true }));

  // 1音: 周波数 f（slide があれば途中で変化）、長さ dur、波形 type、音量 vol、開始 at（秒後）
  function tone(f, dur, opt){
    const o = Object.assign({ type: "triangle", vol: 0.6, at: 0, slide: null, attack: 0.005 }, opt || {});
    const c = ctx, t0 = c.currentTime + o.at;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type;
    osc.frequency.setValueAtTime(f, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol, t0 + o.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  // ざっという音（打撃・カリカリ）
  function noise(dur, opt){
    const o = Object.assign({ vol: 0.5, at: 0, freq: 1200, q: 0.8 }, opt || {});
    const c = ctx, t0 = c.currentTime + o.at;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = o.freq; bp.Q.value = o.q;
    const g = c.createGain(); g.gain.value = o.vol;
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0);
  }
  const N = { C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784.0, A5: 880.0, B5: 987.8,
              C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568.0, C7: 2093.0, G4: 392.0, E4: 329.6, C4: 261.6 };
  function arp(notes, step, opt){ notes.forEach((f, i) => tone(f, (opt && opt.len) || 0.18, Object.assign({}, opt, { at: ((opt && opt.at) || 0) + i * step }))); }
  function sparkle(at, n){ for (let i = 0; i < (n || 6); i++) tone(N.C7 * (1 + Math.random() * 0.5), 0.08, { type: "sine", vol: 0.18, at: at + i * 0.05 }); }

  const SOUNDS = {
    tap:      () => tone(900, 0.06, { type: "sine", vol: 0.25, slide: 1300 }),
    hatch:    () => { arp([N.C5, N.E5, N.G5, N.C6], 0.07, { len: 0.22 }); sparkle(0.3, 5); },
    hatchRare:() => { arp([N.C5, N.E5, N.G5, N.C6, N.E6, N.G6], 0.07, { len: 0.25, type: "square", vol: 0.25 }); sparkle(0.45, 10); tone(N.C6, 0.6, { at: 0.45, vol: 0.3 }); },
    attack:   () => noise(0.12, { freq: 2400, q: 0.6, vol: 0.35 }),
    hit:      () => { tone(220, 0.14, { type: "square", vol: 0.35, slide: 90 }); noise(0.08, { freq: 700, vol: 0.4 }); },
    bigHit:   () => { tone(160, 0.3, { type: "sawtooth", vol: 0.4, slide: 50 }); noise(0.18, { freq: 500, vol: 0.6 }); },
    guard:    () => { tone(1800, 0.18, { type: "triangle", vol: 0.4 }); tone(2700, 0.12, { type: "sine", vol: 0.25 }); },
    charge:   () => tone(220, 0.4, { type: "sine", vol: 0.45, slide: 880, attack: 0.05 }),
    counter:  () => { tone(1200, 0.06, { type: "square", vol: 0.25 }); tone(300, 0.12, { type: "square", vol: 0.3, at: 0.05, slide: 120 }); },
    win:      () => { arp([N.G5, N.G5, N.G5], 0.11, { len: 0.1, type: "square", vol: 0.28 }); tone(N.C6, 0.5, { type: "square", vol: 0.3, at: 0.36 }); tone(N.E6, 0.5, { type: "triangle", vol: 0.25, at: 0.36 }); },
    lose:     () => arp([N.G5, N.E5, N.C5, N.G4], 0.16, { len: 0.22, type: "triangle", vol: 0.4 }),
    levelUp:  () => { arp([N.C5, N.E5, N.G5, N.C6, N.E6], 0.08, { len: 0.16, type: "square", vol: 0.25 }); tone(N.G6, 0.5, { at: 0.42, vol: 0.3 }); sparkle(0.45, 6); },
    coin:     () => { tone(N.B5, 0.07, { type: "square", vol: 0.22 }); tone(N.E6, 0.3, { type: "square", vol: 0.22, at: 0.07 }); },
    spin:     () => { for (let i = 0; i < 7; i++) noise(0.03, { freq: 3000, vol: 0.4, at: i * 0.12 }); },
    pullN:    () => tone(N.E6, 0.35, { type: "sine", vol: 0.45 }),
    pullR:    () => { tone(N.C6, 0.15, { vol: 0.4 }); tone(N.G6, 0.4, { vol: 0.4, at: 0.12 }); },
    pullSR:   () => { arp([N.C6, N.E6, N.G6], 0.08, { len: 0.2, vol: 0.4 }); sparkle(0.25, 6); },
    pullSSR:  () => { arp([N.C5, N.G5, N.C6, N.E6, N.G6, N.C7], 0.07, { len: 0.25, type: "square", vol: 0.25 }); tone(N.C6, 0.9, { at: 0.45, vol: 0.3 }); tone(N.E6, 0.9, { at: 0.45, vol: 0.22 }); tone(N.G6, 0.9, { at: 0.45, vol: 0.2 }); sparkle(0.5, 14); },
    error:    () => tone(180, 0.18, { type: "square", vol: 0.25 })
  };

  function play(name){
    if (!enabled || !SOUNDS[name]) return;
    if (!ensure()) return;
    try{ SOUNDS[name](); }catch(e){ /* 音が鳴らなくてもゲームは続ける */ }
  }
  function setEnabled(on){
    enabled = !!on;
    localStorage.setItem(KEY, enabled ? "1" : "0");
    if (enabled){ ensure(); play("tap"); }
  }

  window.BMSound = {
    play,
    get enabled(){ return enabled; },
    toggle(){ setEnabled(!enabled); return enabled; }
  };
})();
