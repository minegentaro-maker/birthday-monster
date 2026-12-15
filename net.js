/* =========================================================
   Firebase との通信（アカウント・クラウド保存・オンライン対戦の部屋）
   app.js からは window.BMNet だけを通して使う。
   Firebase が読み込めない環境（オフライン・ブロック）では BMNet = null となり、
   アプリはこれまで通り端末の中だけで動く。
   ========================================================= */
(function(){
  "use strict";
  // ブラウザで動くアプリに埋め込む前提の公開設定値（パスワードではない）。
  // データの保護は Firestore のセキュリティルール（firestore.rules）で行う
  const firebaseConfig = {
    apiKey: "AIzaSyCyA95i6MxmieQQTnyK7NMXsuxzuRmnfiE",
    authDomain: "birthday-monster-badaa.firebaseapp.com",
    projectId: "birthday-monster-badaa",
    storageBucket: "birthday-monster-badaa.firebasestorage.app",
    messagingSenderId: "452917934557",
    appId: "1:452917934557:web:a585cd1254514942259e34"
  };

  // ファイルを ちょくせつ ひらいた とき（テストなど）は 本番の Firebase に つながない
  if (!window.firebase || location.protocol === "file:"){ window.BMNet = null; return; }

  firebase.initializeApp(firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();
  const FieldValue = firebase.firestore.FieldValue;

  const authListeners = [];
  let currentUser = null;

  auth.onAuthStateChanged(user => {
    if (!user){
      // 初めて開いた人は、登録なしの匿名アカウントで自動ログイン
      auth.signInAnonymously().catch(err => console.warn("[BMNet] anonymous sign-in failed", err));
      return;
    }
    currentUser = user;
    authListeners.forEach(fn => { try{ fn(user); }catch(e){ console.error(e); } });
  });

  /* ---------- アカウント ---------- */
  function describeUser(user){
    if (!user) return null;
    const google = (user.providerData || []).find(p => p.providerId === "google.com");
    const pass = (user.providerData || []).find(p => p.providerId === "password");
    return {
      uid: user.uid,
      isAnonymous: user.isAnonymous,
      google: !!google,
      transfer: pass ? transferCodeOf(pass.email || user.email) : null,
      name: google ? (google.displayName || "Google アカウント") : (pass ? "ひきつぎコード" : null)
    };
  }
  // 匿名アカウントに Google をつなげる（データはそのまま引き継がれる）。
  // その Google アカウントが別の端末ですでに使われていた場合は、そちらに切り替える
  async function signInWithGoogle(){
    const provider = new firebase.auth.GoogleAuthProvider();
    const user = auth.currentUser;
    try{
      if (user && user.isAnonymous){
        const r = await user.linkWithPopup(provider);
        return { user: describeUser(r.user), switched: false };
      }
      const r = await auth.signInWithPopup(provider);
      return { user: describeUser(r.user), switched: true };
    }catch(err){
      if (err && err.code === "auth/credential-already-in-use" && err.credential){
        const r = await auth.signInWithCredential(err.credential);
        return { user: describeUser(r.user), switched: true };
      }
      throw err;
    }
  }
  /* ひきつぎコード（Google が ない 人むけ）: コード8もじ＋パスワード8けた。
     Firebase の メール/パスワード ログインを つかう（メールは とどかない ダミーの アドレス）。
     コンソールで「メール/パスワード」を 有効に しておく ひつようが ある */
  const TRANSFER_DOMAIN = "hikitsugi.example.com";
  const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function transferCodeOf(email){ return email && email.endsWith("@" + TRANSFER_DOMAIN) ? email.split("@")[0].toUpperCase() : null; }
  function randomTransferCode(){ let c = ""; for (let i = 0; i < 8; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return c; }
  function randomPass(){ let p = ""; for (let i = 0; i < 8; i++) p += Math.floor(Math.random() * 10); return p; }
  async function makeTransferCode(){
    const user = auth.currentUser;
    if (!user) throw new Error("つながって いないよ");
    const pass = randomPass();
    const existing = (user.providerData || []).find(p => p.providerId === "password");
    if (existing){
      await user.updatePassword(pass); // つくりなおし（コードは おなじ、パスワードだけ かわる）
      return { code: transferCodeOf(existing.email || user.email), pass };
    }
    for (let attempt = 0; attempt < 5; attempt++){
      const code = randomTransferCode();
      const cred = firebase.auth.EmailAuthProvider.credential(code.toLowerCase() + "@" + TRANSFER_DOMAIN, pass);
      try{ await user.linkWithCredential(cred); return { code, pass }; }
      catch(err){ if (err && err.code === "auth/email-already-in-use") continue; throw err; }
    }
    throw new Error("コードを つくれなかったよ");
  }
  async function signInWithTransfer(code, pass){
    code = String(code || "").replace(/[^0-9A-Za-z]/g, "").toLowerCase();
    await auth.signInWithEmailAndPassword(code + "@" + TRANSFER_DOMAIN, String(pass || "").trim());
    return describeUser(auth.currentUser);
  }
  /* じぶんの データを けす: クラウドの セーブ・フレンド関係を けし、プロフィールは からっぽに する */
  async function deleteMyData(){
    const user = auth.currentUser;
    if (!user) return;
    const uid = user.uid;
    const fs = await db.collection("friendships").where("users", "array-contains", uid).get();
    await Promise.all(fs.docs.map(d => d.ref.delete().catch(() => {})));
    await profileRef(uid).set({ name: "", fav: null, tower: null, titles: [], showRank: false }, { merge: true }).catch(() => {});
    await db.collection("users").doc(uid).delete().catch(() => {});
    try{ await user.delete(); }catch(err){ await auth.signOut(); }
  }
  async function signOut(){
    await auth.signOut(); // onAuthStateChanged が匿名で入り直す
  }

  /* ---------- クラウド保存 ---------- */
  function userDoc(){ return db.collection("users").doc(auth.currentUser.uid); }
  async function loadCloud(){
    if (!auth.currentUser) return null;
    const snap = await userDoc().get();
    if (!snap.exists) return null;
    const d = snap.data();
    try{ return { state: JSON.parse(d.data), savedAt: d.savedAt || 0 }; }
    catch(e){ return null; }
  }
  async function saveCloud(stateJson, savedAt){
    if (!auth.currentUser) return;
    await userDoc().set({ data: stateJson, savedAt: savedAt, updatedAt: FieldValue.serverTimestamp() });
  }

  /* ---------- オンライン対戦の部屋 ----------
     rooms/{4桁の合言葉}
       status: "waiting" → "playing" → "ended"
       host / guest: { uid, mon }   mon は見た目とステータスだけ（名前・誕生日は送らない）
       seed: 乱数の種（両方の端末で同じ乱数を使い、同じ結果を計算する）
       moves: { "1": { host: "attack", guest: "guard" }, ... }   ※試合ごとにリセット
       result: { winner: "host"|"guest", reason: "run"|"timeout" }  (KO以外の決着)
       round: 何試合目か（連戦のたびに+1）
       rule: { mode: "single"|"kachinuki"|"bo3", noItems: bool }  ホストが きめる ルール
       host.team / guest.team: 3たい3 の ときの チーム（でる じゅん）。host.mon / guest.mon は 1ぴきめ
       rematch: { host: mon, guest: mon }  もういっかい希望（両方そろったらホストが次の試合を始める）
       status: "finished" は1試合終わって連戦待ち、"ended" はどちらかが部屋を出た */
  const ROOM_STALE_MS = 60 * 60 * 1000;
  function roomRef(code){ return db.collection("rooms").doc(code); }
  function randomCode(){ return String(Math.floor(1000 + Math.random() * 9000)); }

  async function createRoom(team, rule){
    team = Array.isArray(team) ? team : [team];
    const monSnapshot = team[0];
    const uid = auth.currentUser.uid;
    for (let attempt = 0; attempt < 12; attempt++){
      const code = randomCode();
      const ref = roomRef(code);
      const ok = await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (snap.exists){
          const r = snap.data();
          const updated = r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : 0;
          const reusable = r.status === "ended" || (Date.now() - updated > ROOM_STALE_MS);
          if (!reusable) return false;
        }
        tx.set(ref, {
          code, status: "waiting",
          host: { uid, mon: monSnapshot, team }, guest: null,
          rule: rule || { mode: "single", noItems: false },
          seed: Math.floor(Math.random() * 2147483647),
          moves: {}, result: null, round: 1, rematch: null,
          createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
        });
        return true;
      });
      if (ok) return code;
    }
    throw new Error("部屋を作れませんでした。もう一度ためしてね");
  }

  async function getRoom(code){
    const snap = await roomRef(code).get();
    return snap.exists ? snap.data() : null;
  }
  async function joinRoom(code, team){
    team = Array.isArray(team) ? team : [team];
    const monSnapshot = team[0];
    const uid = auth.currentUser.uid;
    const ref = roomRef(code);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("その合言葉の部屋は見つからないよ");
      const r = snap.data();
      if (r.host && r.host.uid === uid) throw new Error("自分の部屋には入れないよ");
      if (r.status !== "waiting" || r.guest) throw new Error("その部屋はもう対戦中だよ");
      const need = r.rule && r.rule.mode && r.rule.mode !== "single" ? 3 : 1;
      if (team.length !== need) throw new Error(need === 3 ? "この へやは 3たい3 だよ。3びき えらんでね" : "この へやは 1たい1 だよ。1ぴき えらんでね");
      tx.update(ref, { guest: { uid, mon: monSnapshot, team }, status: "playing", updatedAt: FieldValue.serverTimestamp() });
      return true;
    });
  }

  function watchRoom(code, cb){
    return roomRef(code).onSnapshot(snap => cb(snap.exists ? snap.data() : null),
      err => console.warn("[BMNet] room watch error", err));
  }
  function submitMove(code, turn, role, cmd){
    return roomRef(code).update({ ["moves." + turn + "." + role]: cmd, updatedAt: FieldValue.serverTimestamp() });
  }
  // 1試合の決着（部屋は残して連戦できるようにする）
  function finishRoom(code, result){
    const patch = { status: "finished", updatedAt: FieldValue.serverTimestamp() };
    if (result) patch.result = result;
    return roomRef(code).update(patch);
  }
  function requestRematch(code, role, monSnapshot){
    return roomRef(code).update({ ["rematch." + role]: monSnapshot, updatedAt: FieldValue.serverTimestamp() });
  }
  // 両者の希望がそろったら、ホストが次の試合を始める
  function startRematch(code, room){
    return roomRef(code).update({
      status: "playing",
      round: (room.round || 1) + 1,
      seed: Math.floor(Math.random() * 2147483647),
      moves: {}, result: null, rematch: null,
      // rematch は チームの はいれつ（むかしの 版は 1ぴきの スナップショット）
      "host.mon": [].concat(room.rematch.host)[0], "guest.mon": [].concat(room.rematch.guest)[0],
      "host.team": [].concat(room.rematch.host), "guest.team": [].concat(room.rematch.guest),
      updatedAt: FieldValue.serverTimestamp()
    });
  }
  // 部屋を出る
  function endRoom(code, result){
    const patch = { status: "ended", updatedAt: FieldValue.serverTimestamp() };
    if (result) patch.result = result;
    return roomRef(code).update(patch);
  }

  /* ---------- フレンド ----------
     profiles/{uid}       だれでも読める自己紹介: { name, code, fav, tower: { f: 塔の最高の階, at: 着いた時刻 }, titles: [しょうごうの id] }（書きこみを へらすため、最後に開いた時刻は もう送らない）
                          fav はお気に入りの見た目だけ（名前の元になった本名・誕生日は入れない）
     friendCodes/{code}   フレンドコード（8けた）→ { uid }
     friendships/{a_b}    2人の関係（uid を小さい順に _ でつなぐ）
       users: [a, b], from: 申請した人, to: 申請された人, status: "pending" | "accepted"
       invite: { from, room, at } 対戦のおさそい（room はオンライン対戦の合言葉） */
  function myUid(){ return auth.currentUser && auth.currentUser.uid; }
  function profileRef(uid){ return db.collection("profiles").doc(uid); }
  function pairId(a, b){ return a < b ? a + "_" + b : b + "_" + a; }
  function friendshipRef(other){ return db.collection("friendships").doc(pairId(myUid(), other)); }
  function randomFriendCode(){ return String(Math.floor(10000000 + Math.random() * 90000000)); }

  // 自分のプロフィールを用意して返す（フレンドコードがなければ新しく決める）
  async function ensureProfile(){
    const uid = myUid();
    if (!uid) return null;
    const snap = await profileRef(uid).get();
    if (snap.exists && snap.data().code) return snap.data();
    for (let attempt = 0; attempt < 10; attempt++){
      const code = randomFriendCode();
      const codeRef = db.collection("friendCodes").doc(code);
      const made = await db.runTransaction(async tx => {
        const c = await tx.get(codeRef);
        if (c.exists) return null;
        const prof = { name: "", code, fav: null };
        tx.set(codeRef, { uid });
        tx.set(profileRef(uid), prof, { merge: true });
        return prof;
      });
      if (made) return made;
    }
    throw new Error("フレンドコードを作れませんでした");
  }
  // 名前・お気に入りを更新する
  function updateProfile(patch){
    if (!myUid()) return Promise.resolve();
    return profileRef(myUid()).set(patch, { merge: true });
  }
  async function getProfile(uid){
    const snap = await profileRef(uid).get();
    if (!snap.exists) return null;
    const d = snap.data();
    return { uid, name: d.name || "", code: d.code || "", fav: d.fav || null, tower: d.tower || null, titles: Array.isArray(d.titles) ? d.titles : [], rank: d.rank || null };
  }
  async function findByCode(code){
    const snap = await db.collection("friendCodes").doc(code).get();
    if (!snap.exists) return null;
    return getProfile(snap.data().uid);
  }
  // 申請する。相手からの申請がすでに来ていたら、そのまま承認する
  async function sendFriendRequest(toUid){
    const me = myUid();
    if (toUid === me) throw new Error("じぶんの コードだよ");
    const ref = friendshipRef(toUid);
    const snap = await ref.get();
    if (snap.exists){
      const f = snap.data();
      if (f.status === "accepted") return "already";
      if (f.from === me) return "sent";
      await ref.update({ status: "accepted", updatedAt: FieldValue.serverTimestamp() });
      return "accepted";
    }
    const users = me < toUid ? [me, toUid] : [toUid, me];
    await ref.set({ users, from: me, to: toUid, status: "pending", invite: null,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    return "sent";
  }
  function acceptFriend(otherUid){
    return friendshipRef(otherUid).update({ status: "accepted", updatedAt: FieldValue.serverTimestamp() });
  }
  // ことわる・申請をとりけす・フレンドをやめる
  function removeFriend(otherUid){ return friendshipRef(otherUid).delete(); }
  function watchFriendships(cb){
    return db.collection("friendships").where("users", "array-contains", myUid())
      .onSnapshot(qs => {
        const me = myUid();
        cb(qs.docs.map(d => {
          const f = d.data();
          return { other: f.users[0] === me ? f.users[1] : f.users[0],
            from: f.from, to: f.to, status: f.status, invite: f.invite || null };
        }));
      }, err => console.warn("[BMNet] friends watch error", err));
  }
  // kind: "raid" なら レイドの おさそい（なければ ふつうの 対戦）
  function sendInvite(otherUid, roomCode, kind){
    return friendshipRef(otherUid).update({ invite: { from: myUid(), room: roomCode, at: Date.now(), kind: kind || "battle" } });
  }
  function clearInvite(otherUid){
    return friendshipRef(otherUid).update({ invite: null });
  }
  // ことわった印をつける（さそった側はこれを見て待つのをやめる）
  function declineInvite(otherUid){
    return friendshipRef(otherUid).update({ "invite.declined": true });
  }

  /* ---------- レイド（2〜4人で ボスに いどむ） ----------
     raids/{4けたの合言葉}
       host: 部屋を 作った人の uid, boss: ボスの id, status: "lobby" → "playing" → "finished"
       memberIds: [uid...]（4人まで）, members: { uid: { name, mon, ready, left, order } }
       seed: 乱数の種, moves: { "1": { uid: "attack" }, ... }  ※結果は 全員の端末が seed と moves から 同じように 計算する */
  const RAID_MAX = 4;
  function raidRef(code){ return db.collection("raids").doc(code); }
  async function createRaid(boss, member){
    const uid = myUid();
    for (let attempt = 0; attempt < 12; attempt++){
      const code = randomCode();
      const ref = raidRef(code);
      const ok = await db.runTransaction(async tx => {
        const snap = await tx.get(ref);
        if (snap.exists){
          const r = snap.data();
          const updated = r.updatedAt && r.updatedAt.toMillis ? r.updatedAt.toMillis() : 0;
          if (!(r.status === "finished" || r.status === "ended" || Date.now() - updated > ROOM_STALE_MS)) return false;
        }
        tx.set(ref, { code, host: uid, boss, diff: "hard", status: "lobby", memberIds: [uid],
          members: { [uid]: Object.assign({ ready: false, left: false, order: 0 }, member) },
          seed: 0, moves: {}, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
        return true;
      });
      if (ok) return code;
    }
    throw new Error("部屋を作れませんでした。もう一度ためしてね");
  }
  async function joinRaid(code, member){
    const uid = myUid();
    const ref = raidRef(code);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("その レイドは 見つからないよ");
      const r = snap.data();
      if (r.memberIds.includes(uid)) return true;
      if (r.status !== "lobby") throw new Error("その レイドは もう はじまっているよ");
      if (r.memberIds.length >= RAID_MAX) throw new Error("その レイドは もう いっぱいだよ");
      tx.update(ref, { memberIds: r.memberIds.concat(uid),
        ["members." + uid]: Object.assign({ ready: false, left: false, order: r.memberIds.length }, member),
        updatedAt: FieldValue.serverTimestamp() });
      return true;
    });
  }
  function watchRaid(code, cb){
    return raidRef(code).onSnapshot(snap => cb(snap.exists ? snap.data() : null),
      err => console.warn("[BMNet] raid watch error", err));
  }
  function updateRaidMember(code, patch){
    const up = { updatedAt: FieldValue.serverTimestamp() };
    Object.keys(patch).forEach(k => { up["members." + myUid() + "." + k] = patch[k]; });
    return raidRef(code).update(up);
  }
  function startRaid(code){
    return raidRef(code).update({ status: "playing", seed: Math.floor(Math.random() * 2147483647), moves: {},
      startedAt: Date.now(), updatedAt: FieldValue.serverTimestamp() });
  }
  // cmds: { uid: "attack" }（自分の分、または 時間切れの人の「まもる」）
  function submitRaidMoves(code, turn, cmds){
    const up = { updatedAt: FieldValue.serverTimestamp() };
    Object.keys(cmds).forEach(uid => { up["moves." + turn + "." + uid] = cmds[uid]; });
    return raidRef(code).update(up);
  }
  function setRaidDiff(code, diff){ return raidRef(code).update({ diff, updatedAt: FieldValue.serverTimestamp() }); }
  // みんなの 塔ランキング（いちばん上の 階が 高い じゅんに limit 人。profiles は ログインして いれば だれでも 読める）
  // 2026/12/09: 「のる」を オンに した 人（showRank == true）だけを 読む。まえは 上位 100人を 読んでから けしていたので
  // 1かいで 100けん 読みこみ枠を つかっていた。ならべかえは 端末で する（Firestore の 複合インデックスが いらない）
  const TOP_TOWER_READ_MAX = 200;
  async function topTower(){
    const snap = await db.collection("profiles").where("showRank", "==", true).limit(TOP_TOWER_READ_MAX).get();
    return snap.docs.map(doc => {
      const d = doc.data();
      return { uid: doc.id, name: d.name || "", fav: d.fav || null, tower: d.tower || null, titles: Array.isArray(d.titles) ? d.titles : [], showRank: d.showRank === true };
    }).sort((a, b) => ((b.tower && b.tower.f) || 0) - ((a.tower && a.tower.f) || 0)
      || (((a.tower && a.tower.at) || Infinity) - ((b.tower && b.tower.at) || Infinity)));
  }
  // 1日1かいの みんなの ランキング（運営が つくる public/ranking の 1けんだけ 読む。2026/12/09）
  async function getDailyRanking(){
    const snap = await db.collection("public").doc("ranking").get();
    return snap.exists ? snap.data() : null;
  }
  function finishRaid(code){ return raidRef(code).update({ status: "finished", updatedAt: FieldValue.serverTimestamp() }); }

  window.BMNet = {
    onAuth(fn){ authListeners.push(fn); if (currentUser) fn(currentUser); },
    get user(){ return describeUser(auth.currentUser); },
    signInWithGoogle, signOut, makeTransferCode, signInWithTransfer, deleteMyData,
    loadCloud, saveCloud,
    createRoom, joinRoom, getRoom, watchRoom, submitMove, finishRoom, requestRematch, startRematch, endRoom,
    ensureProfile, updateProfile, getProfile, findByCode, topTower, getDailyRanking, get uid(){ return myUid(); },
    sendFriendRequest, acceptFriend, removeFriend, watchFriendships, sendInvite, clearInvite, declineInvite,
    createRaid, joinRaid, watchRaid, updateRaidMember, startRaid, submitRaidMoves, finishRaid, setRaidDiff
  };
})();
