// 公開用のバージョン番号をまとめて上げる
//   node tools/bump-version.js
// index.html の ?v=番号 と version.json を、同じ新しい番号（日時）に書きかえる。
// アプリは自分の読み込まれた app.js?v=番号 と version.json を比べて、
// 新しい版があれば「あたらしいバージョンがあるよ」を出す。
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const d = new Date();
const pad = n => String(n).padStart(2, "0");
const v = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;
const htmlPath = path.join(root, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");
const next = html.replace(/\?v=\d+/g, "?v=" + v);
fs.writeFileSync(htmlPath, next);
fs.writeFileSync(path.join(root, "version.json"), JSON.stringify({ version: v }) + "\n");
console.log("version:", v, "(index.html の置きかえ:", (html.match(/\?v=\d+/g) || []).length, "か所)");
