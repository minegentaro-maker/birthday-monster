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

  if (!window.firebase){ window.BMNet = null; return; }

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
    return {
      uid: user.uid,
      isAnonymous: user.isAnonymous,
      name: google ? (google.displayName || "Google アカウント") : null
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
       rematch: { host: mon, guest: mon }  もういっかい希望（両方そろったらホストが次の試合を始める）
       status: "finished" は1試合終わって連戦待ち、"ended" はどちらかが部屋を出た */
  const ROOM_STALE_MS = 60 * 60 * 1000;
  function roomRef(code){ return db.collection("rooms").doc(code); }
  function randomCode(){ return String(Math.floor(1000 + Math.random() * 9000)); }

  async function createRoom(monSnapshot){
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
          host: { uid, mon: monSnapshot }, guest: null,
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

  async function joinRoom(code, monSnapshot){
    const uid = auth.currentUser.uid;
    const ref = roomRef(code);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Error("その合言葉の部屋は見つからないよ");
      const r = snap.data();
      if (r.host && r.host.uid === uid) throw new Error("自分の部屋には入れないよ");
      if (r.status !== "waiting" || r.guest) throw new Error("その部屋はもう対戦中だよ");
      tx.update(ref, { guest: { uid, mon: monSnapshot }, status: "playing", updatedAt: FieldValue.serverTimestamp() });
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
      "host.mon": room.rematch.host, "guest.mon": room.rematch.guest,
      updatedAt: FieldValue.serverTimestamp()
    });
  }
  // 部屋を出る
  function endRoom(code, result){
    const patch = { status: "ended", updatedAt: FieldValue.serverTimestamp() };
    if (result) patch.result = result;
    return roomRef(code).update(patch);
  }

  window.BMNet = {
    onAuth(fn){ authListeners.push(fn); if (currentUser) fn(currentUser); },
    get user(){ return describeUser(auth.currentUser); },
    signInWithGoogle, signOut,
    loadCloud, saveCloud,
    createRoom, joinRoom, watchRoom, submitMove, finishRoom, requestRematch, startRematch, endRoom
  };
})();
