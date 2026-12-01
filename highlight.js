/* ============================================================
   تلوين الكود في المحرر (بيستخدمه index.html بس، مش جزء من اللغة)
   بياخد نص الكود ويرجّع HTML فيه <span> بألوان: كلمات اللغة، نصوص، أرقام، تعليقات
   ============================================================ */
(function () {
  const BUILTINS = new Set(["اطبع","ادخل","الطول","اضف","احذف","يحتوي","المفاتيح","القيم","عناصر","شريحة","قسم","انضم","استبدل","قص","كبيرة","صغيرة","ابحث","مرتب","عكس","مدى","حول","صفي","مجموع","نص","رقم","جذر","مقرب","ارض","سقف","مطلق","اكبر","اصغر","عشوائي","نوع","بالعربي"]);
  const CONSTS = new Set(["صح", "خطا", "فارغ"]);
  const DECL = new Set(["دالة", "صنف"]);
  const SELF = new Set(["هذا"]);
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const norm = (w) => w.replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا");
  const span = (c, t) => '<span class="t-' + c + '">' + esc(t) + "</span>";

  // ترتيب البحث: تعليق، نص، رقم، كلمة، أي حاجة تانية
  const re = /(#[^\n]*)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|«[^»\n]*»?|“[^”\n]*”?)|([0-9٠-٩۰-۹]+(?:[.٫][0-9٠-٩۰-۹]+)?)|([\p{L}_][\p{L}\p{N}_\u064B-\u065F\u0670\u0640]*)|([\s\S])/gu;

  function highlight(code) {
    const KW = (globalThis.Bayan && globalThis.Bayan.KEYWORDS) || new Set();
    let html = "", m, prevDot = false;
    re.lastIndex = 0;
    while ((m = re.exec(code))) {
      if (m[1]) html += span("comment", m[1]);
      else if (m[2]) html += span("string", m[2]);
      else if (m[3]) html += span("number", m[3]);
      else if (m[4]) {
        const w = norm(m[4]);
        let c = null;
        if (prevDot) c = "prop";
        else if (CONSTS.has(w)) c = "const";
        else if (SELF.has(w) || w === "الاصل") c = "self";
        else if (DECL.has(w)) c = "decl";
        else if (KW.has(w)) c = "kw";
        else if (BUILTINS.has(w)) c = "builtin";
        html += c ? span(c, m[4]) : esc(m[4]);
      } else html += esc(m[5]);
      prevDot = !!m[5] && m[5] === ".";
    }
    return html;
  }
  globalThis.BayanHighlight = highlight;
})();
