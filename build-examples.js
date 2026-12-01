// بيجمّع ملفات examples/*.by في ملف examples.js اللي صفحة التجربة بتقراه.
// التشغيل: node build-examples.js
const fs = require("fs");
const list = [
  ["⭐ برنامج: آلة حاسبة", "calculator.by"],
  ["⭐ برنامج: لعبة تخمين الرقم", "guess.by"],
  ["⭐ برنامج: قائمة المهام", "todo.by"],
  ["أول برنامج", "hello.by"],
  ["متغيرات وشروط", "basics.by"],
  ["حلقات", "loops.by"],
  ["دوال وتكرار ذاتي", "functions.by"],
  ["قوائم", "lists.by"],
  ["قواميس وأصناف وأخطاء", "features.by"],
];
const out = list.map(([title, file]) => ({ title, file, code: fs.readFileSync("examples/" + file, "utf8") }));
fs.writeFileSync("examples.js", "// ملف مولّد تلقائيا من examples/*.by (node build-examples.js)\nwindow.BAYAN_EXAMPLES = " + JSON.stringify(out, null, 1) + ";\n");
console.log("examples.js:", out.length, "examples");
