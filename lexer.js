/* ============================================================
   الملف ١ من ٣: المحلل اللفظي (Tokenizer / Lexer)
   ------------------------------------------------------------
   شغلته: ياخد الكود كنص طويل ويقطّعه لقطع صغيرة اسمها "رموز" (tokens).
   مثال: اطبع("hello")  ->  [ اسم:اطبع ] [ رمز:( ] [ نص:hello ] [ رمز:) ]
   الملف ده مش بيفهم المعنى، بس بيعرف كل قطعة نوعها إيه.
   ============================================================ */
(function () {
  const Bayan = (globalThis.Bayan = globalThis.Bayan || {});

  // الكلمات المحجوزة: دي كلمات اللغة نفسها، ماينفعش تسميها متغيرات.
  // (بنكتبها بعد "التطبيع" يعني من غير همزات: إذا -> اذا)
  const KEYWORDS = new Set([
    "اذا", "والا", "طالما", "كرر", "من", "الى", "خطوة", "لكل", "في",
    "دالة", "ارجع", "صح", "خطا", "فارغ", "و", "او", "ليس", "اكسر", "استمر",
    // كلمات الإصدار ٢: معالجة الأخطاء والأصناف (الكلاسات)
    "حاول", "التقط", "اخيرا", "ارم", "صنف", "يرث", "هذا",
  ]);

  // التطبيع: بنوحّد شكل الكلمة عشان إذا / اذا / إذا كلهم يبقوا نفس الكلمة
  // وبنشيل التشكيل (فتحة، ضمة...) والتطويل (ـ).
  function normalize(word) {
    return word
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")   // التشكيل والتطويل
      .replace(/[أإآٱ]/g, "ا");                       // الهمزات
  }

  // الأرقام العربية الهندية ٠١٢٣ والفارسية ۰۱۲ بتتحول لأرقام عادية
  function digitValue(ch) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30 && code <= 0x39) return code - 0x30;      // 0-9
    if (code >= 0x660 && code <= 0x669) return code - 0x660;   // ٠-٩
    if (code >= 0x6f0 && code <= 0x6f9) return code - 0x6f0;   // ۰-۹
    return -1;
  }
  const isDigit = (ch) => ch !== undefined && digitValue(ch) >= 0;
  // أول حرف في الاسم: أي حرف (عربي أو إنجليزي) أو _
  const isIdentStart = (ch) => ch !== undefined && /[\p{L}_]/u.test(ch);
  // باقي الاسم: حروف أو أرقام أو تشكيل
  const isIdentPart = (ch) =>
    ch !== undefined && /[\p{L}\p{N}_\u064B-\u065F\u0670\u0640]/u.test(ch);

  // خطأ بيحمل رقم السطر عشان نقول للمستخدم الغلط فين
  class BayanError extends Error {
    constructor(message, line) {
      super(message);
      this.line = line;
      this.name = "BayanError";
    }
  }

  function tokenize(source) {
    const tokens = [];
    let i = 0;          // مكاننا الحالي في الكود
    let line = 1;       // رقم السطر الحالي
    const add = (type, value) => tokens.push({ type, value, line });

    while (i < source.length) {
      const ch = source[i];

      // ١) مسافات (نتجاهلها) -- وعلامات اتجاه الكتابة الخفية كمان
      if (ch === " " || ch === "\t" || ch === "\r" || /[\u200e\u200f\u202a-\u202e\u2066-\u2069\u200c\u200d]/.test(ch)) { i++; continue; }

      // ٢) سطر جديد: بيفصل بين الجمل
      if (ch === "\n") { add("NEWLINE", "\n"); line++; i++; continue; }

      // ٣) تعليق: من # لحد آخر السطر (الكمبيوتر بيتجاهله)
      if (ch === "#") { while (i < source.length && source[i] !== "\n") i++; continue; }

      // ٤) رقم: ١٢٣ أو 123 أو ٣٫١٤ أو 3.14
      if (isDigit(ch)) {
        let text = "";
        while (isDigit(source[i])) text += digitValue(source[i++]);
        if ((source[i] === "." || source[i] === "٫") && isDigit(source[i + 1])) {
          i++; text += ".";
          while (isDigit(source[i])) text += digitValue(source[i++]);
        }
        add("NUM", parseFloat(text));
        continue;
      }

      // ٥) نص: "hello" أو 'hello' أو «مرحبا» أو “مرحبا”
      if (ch === '"' || ch === "'" || ch === "«" || ch === "“") {
        const closer = ch === "«" ? "»" : ch === "“" ? "”" : ch;
        i++;
        let text = "";
        while (i < source.length && source[i] !== closer) {
          if (source[i] === "\n") line++;
          if (source[i] === "\\" && i + 1 < source.length) {   // \n = سطر جديد، \t = مسافة كبيرة
            const next = source[i + 1];
            text += next === "n" ? "\n" : next === "t" ? "\t" : next;
            i += 2;
          } else { text += source[i++]; }
        }
        if (i >= source.length) throw new BayanError("النص مفتوح ومالوش قفلة (ناقص علامة التنصيص)", line);
        i++; // نعدّي علامة القفل
        add("STR", text);
        continue;
      }

      // ٦) اسم أو كلمة محجوزة: اطبع، س، اسم_الطالب، if...
      if (isIdentStart(ch)) {
        let word = "";
        while (isIdentPart(source[i])) word += source[i++];
        const raw = word.replace(/[\u064B-\u065F\u0670\u0640]/g, "");  // الكلمة زي ما اتكتبت (من غير تشكيل)
        word = normalize(word);
        add(KEYWORDS.has(word) ? "KW" : "IDENT", word);
        tokens[tokens.length - 1].raw = raw;   // بنستخدمها لمفاتيح القواميس وأسماء الخصائص
        continue;
      }

      // ٧) رموز من حرفين: == != <= >= ** += -= *= /=
      const two = source.slice(i, i + 2);
      if (["==", "!=", "<=", ">=", "**", "+=", "-=", "*=", "/="].includes(two)) {
        add("OP", two); i += 2; continue;
      }

      // ٨) رموز من حرف واحد. بنقبل الرموز العربية كمان: ، ؛ × ÷ ٪
      const aliases = { "،": ",", "؛": ";", "×": "*", "÷": "/", "٪": "%" };
      const sym = aliases[ch] || ch;
      if ("+-*/%=<>(){}[],;:.".includes(sym)) {
        if (sym === ";") add("NEWLINE", ";");   // الفاصلة المنقوطة = سطر جديد
        else add("OP", sym);
        i++; continue;
      }

      throw new BayanError("رمز غريب مش فاهمه: " + ch, line);
    }
    add("EOF", null);
    return tokens;
  }

  Bayan.KEYWORDS = KEYWORDS;
  Bayan.tokenize = tokenize;
  Bayan.BayanError = BayanError;
  Bayan.normalize = normalize;
  if (typeof module !== "undefined") module.exports = Bayan;
})();
