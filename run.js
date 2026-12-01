#!/usr/bin/env node
/* ============================================================
   مشغّل سطر الأوامر: بيشغّل ملف بيان (.by) في التيرمنال
   الاستخدام:   node run.js برنامج.by
   أو بعد التثبيت:   bayan برنامج.by
   ============================================================ */
const fs = require("fs");
const path = require("path");
require("./lexer.js"); require("./parser.js"); require("./interpreter.js");
const { run } = globalThis.Bayan;

process.stdout.on("error", (e) => { if (e.code === "EPIPE") process.exit(0); });
const file = process.argv[2];
if (!file || file === "-h" || file === "--help") {
  console.log("بيان: لغة برمجة عربية\nالاستخدام: bayan <ملف.by>\nمثال:     bayan examples/calculator.by");
  process.exit(file ? 0 : 1);
}
if (!fs.existsSync(file)) { console.error("الملف مش موجود: " + file); process.exit(1); }

// قراءة سطر من لوحة المفاتيح (بشكل متزامن) علشان ادخل() تستنى الإجابة
let buffer = "";
function readLine(message) {
  process.stdout.write(message);
  const chunk = Buffer.alloc(1);
  const bytes = [];
  while (true) {
    let n = 0;
    try { n = fs.readSync(0, chunk, 0, 1, null); } catch (e) { if (e.code === "EAGAIN") continue; if (e.code === "EOF") n = 0; else throw e; }
    if (n === 0) return bytes.length ? Buffer.from(bytes).toString("utf8") : null;  // خلصت المدخلات
    if (chunk[0] === 10) break;                                                    // سطر جديد = خلصت الإجابة
    bytes.push(chunk[0]);
  }
  return Buffer.from(bytes).toString("utf8").replace(/\r$/, "");
}

let source = fs.readFileSync(path.resolve(file), "utf8").replace(/^\uFEFF/, "");
const result = run(source, (line) => process.stdout.write(line + "\n"), { input: readLine });
if (!result.ok) {
  console.error("خطأ" + (result.line ? " في السطر " + result.line : "") + ": " + result.error);
  process.exit(1);
}
