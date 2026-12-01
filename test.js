// تشغيل: node test.js
require("./lexer.js"); require("./parser.js"); require("./interpreter.js");
const { run } = globalThis.Bayan;
let fail = 0;
function t(name, code, expected) {
  const lines = []; const r = run(code, (s) => lines.push(s));
  const got = r.ok ? lines.join("\n") : "ERR:" + r.error + "@" + r.line;
  const ok = got === expected;
  if (!ok) fail++;
  console.log((ok ? "OK   " : "FAIL ") + name + (ok ? "" : "\n  expected: " + expected + "\n  got:      " + got));
}
t("hello", 'اطبع("hello")', "hello");
t("arabic digits", "اطبع(٢ + ٣ × ٤)", "14");
t("mixed digits", "س = ١٠\nاطبع(س * 2 + ٥)", "25");
t("decimal", "اطبع(٣٫٥ + 1.5)", "5");
t("float", "اطبع(0.1 + 0.2)", "0.3");
t("if/else", 'س = ٥\nاذا س > ١٠ {\n اطبع("كبير")\n} والا اذا س > ٣ {\n اطبع("متوسط")\n} والا {\n اطبع("صغير")\n}', "متوسط");
t("hamza alt", 'إذا صح { اطبع("ok") } وإلا { اطبع("no") }', "ok");
t("while", "ع = ٠\nطالما ع < ٣ {\n ع += ١\n}\nاطبع(ع)", "3");
t("repeat", "كرر س من ١ الى ٣ { اطبع(س) }", "1\n2\n3");
t("repeat step down", "كرر س من ٥ إلى ١ خطوة -٢ { اطبع(س) }", "5\n3\n1");
t("function", "دالة جمع(أ، ب) {\n ارجع أ + ب\n}\nاطبع(جمع(٢، ٣))", "5");
t("recursion", "دالة مضروب(ن) {\n اذا ن <= ١ { ارجع ١ }\n ارجع ن * مضروب(ن - ١)\n}\nاطبع(مضروب(٥))", "120");
t("list+foreach", 'ق = ["أ", "ب"]\nاضف(ق, "ج")\nلكل ح في ق { اطبع(ح) }\nاطبع(الطول(ق))', "أ\nب\nج\n3");
t("string concat mixed", 'اسم = "Ali"\nاطبع("اهلا " + اسم + " عمرك " + ٢٠)', "اهلا Ali عمرك 20");
t("print multi", 'اطبع("a", ١, صح, فارغ)', "a 1 صح فارغ");
t("break/continue", "كرر س من ١ الى ١٠ {\n اذا س == ٢ { استمر }\n اذا س == ٤ { اكسر }\n اطبع(س)\n}", "1\n3");
t("bool logic", "اطبع(صح و خطأ، صح او خطأ، ليس خطأ)", "خطأ صح صح");
t("indic out", "اطبع(بالعربي(١٢٣))", "١٢٣");
t("comment", "# تعليق\nاطبع(١) # كمان", "1");
t("arabic comma/semicolon", "اطبع(١، ٢)؛ اطبع(٣)", "1 2\n3");
t("string times", 'اطبع("-" * 5)', "-----");
t("err undefined", "اطبع(س)", "ERR:المتغير 'س' مش معرّف. اديله قيمة الأول.@1");
t("err div0", "اطبع(١ / ٠)", "ERR:ماينفعش تقسم على صفر@1");
t("err infinite", "طالما صح { }", "ERR:البرنامج اشتغل أكتر من اللازم (يمكن حلقة مالهاش نهاية). اتوقف.@1");
t("err syntax line", "اطبع(١)\nاذا {", "ERR:مش فاهم الجزء ده: '{'@2");
console.log(fail ? fail + " FAILED" : "ALL PASSED");
process.exit(fail ? 1 : 0);
