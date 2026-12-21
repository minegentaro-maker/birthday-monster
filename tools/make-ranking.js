// みんなの ランキングを つくる（GitHub Actions で 自動。運営用/ranking-admin.html と おなじ 中身）
// ひつようなもの：GitHub の Secrets に FIREBASE_SERVICE_ACCOUNT（Firebase の サービスアカウントの 鍵 JSON を まるごと）
// 時刻は 日本時間（ワークフローで TZ=Asia/Tokyo）。シーズンの 月が アプリと そろう
// しっぱいの わけを Actions の 画面の 上に だす（鍵の 中身は ぜったいに 出さない）
const fail = m => { console.log("::error::" + m); process.exit(1); };
const key = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!key) fail("鍵が 登録されて いない。GitHub の Settings → Secrets and variables → Actions に FIREBASE_SERVICE_ACCOUNT を 入れてね");
let cert;
try{ cert = JSON.parse(key); }catch(e){ fail("鍵の 貼りかたが ちがう。JSON ファイルの 中身を { から } まで ぜんぶ 貼ってね"); }
if (!cert || !cert.private_key || !cert.client_email) fail("サービスアカウントの 鍵では ない JSON が 入っている。Firebase の「新しい秘密鍵を生成」の ファイルを 使ってね");
if (cert.project_id !== "birthday-monster-badaa") fail("べつの Firebase プロジェクトの 鍵が 入っている");
const admin = require("firebase-admin");
try{ admin.initializeApp({ credential: admin.credential.cert(cert) }); }catch(e){ fail("鍵が こわれている。もう一度 つくって 貼りなおしてね"); }
const db = admin.firestore();
const RANK_N = 50, READ_MAX = 200;

(async () => {
  const snap = await db.collection("profiles").where("showRank", "==", true).limit(READ_MAX).get();
  let rows = snap.docs.map(d => {
    const p = d.data();
    return { uid: d.id, name: p.name || "", fav: p.fav || null, tower: p.tower || null, titles: Array.isArray(p.titles) ? p.titles : [], rank: p.rank || null };
  });
  // ランク戦（いまの 月の シーズンで B いじょうの 人。上位 50人）
  const dn = new Date(), season = `${dn.getFullYear()}-${dn.getMonth() + 1}`;
  const rkVal = r => r.rank.r * 100000 + (Number(r.rank.p) || 0), rkSeen = new Set();
  const rankRows = rows.filter(r => r.rank && r.rank.s === season && r.rank.r > 0).sort((a, b) => rkVal(b) - rkVal(a))
    .filter(r => { const k = `${r.name}|${rkVal(r)}|${(r.tower && r.tower.at) || 0}`; if (rkSeen.has(k)) return false; rkSeen.add(k); return true; })
    .slice(0, RANK_N).map(r => ({ uid: r.uid, name: r.name, fav: r.fav, titles: r.titles, rank: r.rank }));
  // 塔
  rows = rows.filter(r => r.tower && r.tower.f > 0);
  rows.sort((a, b) => (b.tower.f - a.tower.f) || ((a.tower.at || Infinity) - (b.tower.at || Infinity)));
  const seen = new Set(); // おなじ 名前・階・着いた時刻は おなじ人（ログアウトで ふえた ぶん）
  rows = rows.filter(r => { const k = `${r.name}|${r.tower.f}|${r.tower.at || 0}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, RANK_N);
  const day = `${dn.getFullYear()}-${String(dn.getMonth() + 1).padStart(2, "0")}-${String(dn.getDate()).padStart(2, "0")}`;
  await db.collection("public").doc("ranking").set({ day, at: Date.now(), rows, rankRows, n: snap.size });
  console.log(`できた ${day} ${dn.getHours()}時：のる人 ${snap.size}人 → 塔 ${rows.length}人・ランク戦 ${rankRows.length}人`);
})().catch(e => fail("Firebase で しっぱい（code " + (e.code || "?") + "）。16 か 7 なら 鍵が 無効、8 なら 1日の 枠ぎれ"));
