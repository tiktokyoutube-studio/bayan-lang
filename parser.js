/* ============================================================
   الملف ٢ من ٣: المحلل النحوي (Parser)
   ------------------------------------------------------------
   شغلته: ياخد قايمة الرموز من الملف الأول ويبني منها "شجرة" (AST)
   بتوضح بنية البرنامج: إيه جملة شرط، إيه حلقة، إيه عملية جمع.
   مثال: ١ + ٢ × ٣  ->  جمع( ١ ، ضرب(٢ ، ٣) )   (الضرب قبل الجمع)
   كل دالة هنا اسمها parseحاجة وبتفهم نوع واحد من الجمل.
   ============================================================ */
(function () {
  const Bayan = (globalThis.Bayan = globalThis.Bayan || {});
  const BayanError = Bayan.BayanError;

  function parse(tokens) {
    let pos = 0; // احنا واقفين على أنهي رمز

    // ---------- أدوات صغيرة بنستخدمها في كل مكان ----------
    const peek = () => tokens[pos];                    // بص على الرمز الحالي من غير ما تعدّي عليه
    const next = () => tokens[pos++];                  // خد الرمز الحالي وعدّي
    const isOp = (v) => peek().type === "OP" && peek().value === v;
    const isKw = (v) => peek().type === "KW" && peek().value === v;
    function expectOp(v, why) {
      if (!isOp(v)) fail("متوقع '" + v + "' " + (why || "") + "لكن لقيت " + describe(peek()));
      return next();
    }
    function fail(msg) { throw new BayanError(msg, peek().line); }
    function describe(t) {
      if (t.type === "EOF") return "نهاية البرنامج";
      if (t.type === "NEWLINE") return "سطر جديد";
      return "'" + t.value + "'";
    }
    function skipNewlines() { while (peek().type === "NEWLINE") pos++; }

    // ---------- البرنامج كله = مجموعة جمل ----------
    function parseProgram() {
      const body = [];
      skipNewlines();
      while (peek().type !== "EOF") { body.push(parseStatement()); skipNewlines(); }
      return { type: "Program", body };
    }

    // { جملة  جملة ... }
    function parseBlock() {
      skipNewlines();
      expectOp("{", "عشان تبدأ الكتلة ");
      const body = [];
      skipNewlines();
      while (!isOp("}")) {
        if (peek().type === "EOF") fail("الكتلة مفتوحة ومفيهاش '}' في الآخر");
        body.push(parseStatement());
        skipNewlines();
      }
      expectOp("}");
      return { type: "Block", body };
    }

    // ---------- الجمل ----------
    function parseStatement() {
      const line = peek().line;
      let node;
      if (isKw("اذا")) node = parseIf();
      else if (isKw("طالما")) node = parseWhile();
      else if (isKw("كرر")) node = parseRepeat();
      else if (isKw("لكل")) node = parseForEach();
      else if (isKw("دالة")) node = parseFunction();
      else if (isKw("ارجع")) {
        next();
        let value = null;
        if (peek().type !== "NEWLINE" && peek().type !== "EOF" && !isOp("}")) value = parseExpression();
        node = { type: "Return", value };
      } else if (isKw("اكسر")) { next(); node = { type: "Break" }; }
      else if (isKw("استمر")) { next(); node = { type: "Continue" }; }
      else node = parseSimple();
      node.line = line;
      // بعد كل جملة لازم سطر جديد أو } أو نهاية
      if (peek().type !== "NEWLINE" && peek().type !== "EOF" && !isOp("}")) {
        const compound = ["If", "While", "Repeat", "ForEach", "Function"].includes(node.type);
        if (!compound) fail("متوقع نهاية الجملة لكن لقيت " + describe(peek()));
      }
      return node;
    }

    // جملة بسيطة: تعيين قيمة (س = ٥) أو مجرد تعبير (اطبع("hi"))
    function parseSimple() {
      const expr = parseExpression();
      const t = peek();
      if (t.type === "OP" && ["=", "+=", "-=", "*=", "/="].includes(t.value)) {
        if (expr.type !== "Name" && expr.type !== "Index") fail("ماينفعش تحط قيمة هنا، لازم اسم متغير");
        next();
        const value = parseExpression();
        return { type: "Assign", target: expr, op: t.value, value };
      }
      return { type: "ExprStmt", expr };
    }

    // اذا شرط { ... } والا اذا شرط { ... } والا { ... }
    function parseIf() {
      next(); // اذا
      const test = parseExpression();
      const then = parseBlock();
      let otherwise = null;
      const save = pos;
      skipNewlines();
      if (isKw("والا")) {
        next();
        if (isKw("اذا")) otherwise = { type: "Block", body: [parseIf()] };
        else otherwise = parseBlock();
      } else pos = save;
      return { type: "If", test, then, otherwise };
    }

    // طالما شرط { ... }
    function parseWhile() {
      next();
      const test = parseExpression();
      return { type: "While", test, body: parseBlock() };
    }

    // كرر س من ١ الى ١٠ خطوة ٢ { ... }
    function parseRepeat() {
      next();
      const nameTok = next();
      if (nameTok.type !== "IDENT") fail("بعد 'كرر' لازم اسم متغير، مثلا: كرر س من ١ الى ٥");
      if (!isKw("من")) fail("متوقع 'من' بعد اسم المتغير");
      next();
      const from = parseExpression();
      if (!isKw("الى")) fail("متوقع 'الى' (او 'إلى') بعد رقم البداية");
      next();
      const to = parseExpression();
      let step = null;
      if (isKw("خطوة")) { next(); step = parseExpression(); }
      return { type: "Repeat", name: nameTok.value, from, to, step, body: parseBlock() };
    }

    // لكل عنصر في قائمة { ... }
    function parseForEach() {
      next();
      const nameTok = next();
      if (nameTok.type !== "IDENT") fail("بعد 'لكل' لازم اسم متغير");
      if (!isKw("في")) fail("متوقع 'في' بعد اسم المتغير");
      next();
      const iterable = parseExpression();
      return { type: "ForEach", name: nameTok.value, iterable, body: parseBlock() };
    }

    // دالة جمع(أ، ب) { ارجع أ + ب }
    function parseFunction() {
      next();
      const nameTok = next();
      if (nameTok.type !== "IDENT") fail("بعد 'دالة' لازم اسم للدالة");
      expectOp("(", "بعد اسم الدالة ");
      const params = [];
      skipNewlines();
      while (!isOp(")")) {
        const p = next();
        if (p.type !== "IDENT") fail("اسم الباراميتر لازم يكون اسم عادي");
        params.push(p.value);
        skipNewlines();
        if (isOp(",")) { next(); skipNewlines(); } else break;
      }
      expectOp(")", "بعد الباراميترات ");
      return { type: "Function", name: nameTok.value, params, body: parseBlock() };
    }

    // ---------- التعبيرات (حسابات وقيم) ----------
    // الترتيب من الأضعف للأقوى: او < و < ليس < المقارنة < + - < * / % < ** < النداء
    // كل مستوى بيستدعي اللي أقوى منه، وده اللي بيخلي الضرب قبل الجمع.
    function parseExpression() { return parseOr(); }

    function parseOr() {
      let left = parseAnd();
      while (isKw("او")) { next(); left = { type: "Logic", op: "او", left, right: parseAnd() }; }
      return left;
    }
    function parseAnd() {
      let left = parseNot();
      while (isKw("و")) { next(); left = { type: "Logic", op: "و", left, right: parseNot() }; }
      return left;
    }
    function parseNot() {
      if (isKw("ليس")) { next(); return { type: "Not", value: parseNot() }; }
      return parseCompare();
    }
    function parseCompare() {
      let left = parseAdd();
      while (peek().type === "OP" && ["==", "!=", "<", ">", "<=", ">="].includes(peek().value)) {
        const op = next().value;
        left = { type: "Binary", op, left, right: parseAdd(), line: peek().line };
      }
      return left;
    }
    function parseAdd() {
      let left = parseMul();
      while (isOp("+") || isOp("-")) {
        const t = next();
        left = { type: "Binary", op: t.value, left, right: parseMul(), line: t.line };
      }
      return left;
    }
    function parseMul() {
      let left = parseUnary();
      while (isOp("*") || isOp("/") || isOp("%")) {
        const t = next();
        left = { type: "Binary", op: t.value, left, right: parseUnary(), line: t.line };
      }
      return left;
    }
    function parseUnary() {
      if (isOp("-")) { const t = next(); return { type: "Neg", value: parseUnary(), line: t.line }; }
      return parsePower();
    }
    function parsePower() {
      const base = parsePostfix();
      if (isOp("**")) { const t = next(); return { type: "Binary", op: "**", left: base, right: parseUnary(), line: t.line }; }
      return base;
    }

    // نداء دالة: اسم(...)   وفهرس: قائمة[٠]
    function parsePostfix() {
      let node = parsePrimary();
      while (true) {
        if (isOp("(")) {
          const t = next();
          const args = parseList(")");
          node = { type: "Call", callee: node, args, line: t.line };
        } else if (isOp("[")) {
          const t = next();
          skipNewlines();
          const index = parseExpression();
          skipNewlines();
          expectOp("]");
          node = { type: "Index", object: node, index, line: t.line };
        } else break;
      }
      return node;
    }

    // بيقرا عناصر مفصولة بفاصلة لحد علامة القفل (للنداء والقوائم)
    function parseList(closer) {
      const items = [];
      skipNewlines();
      while (!isOp(closer)) {
        items.push(parseExpression());
        skipNewlines();
        if (isOp(",")) { next(); skipNewlines(); } else break;
      }
      expectOp(closer, "في الآخر ");
      return items;
    }

    // أصغر وحدات: رقم، نص، اسم، صح/خطأ، قائمة، قوس
    function parsePrimary() {
      const t = next();
      if (t.type === "NUM") return { type: "Num", value: t.value };
      if (t.type === "STR") return { type: "Str", value: t.value };
      if (t.type === "IDENT") return { type: "Name", name: t.value, line: t.line };
      if (t.type === "KW") {
        if (t.value === "صح") return { type: "Bool", value: true };
        if (t.value === "خطا") return { type: "Bool", value: false };
        if (t.value === "فارغ") return { type: "Null" };
      }
      if (t.type === "OP" && t.value === "(") {
        skipNewlines();
        const e = parseExpression();
        skipNewlines();
        expectOp(")");
        return e;
      }
      if (t.type === "OP" && t.value === "[") return { type: "List", items: parseList("]") };
      pos--; // رجّع الرمز عشان رسالة الغلط تتكلم عنه
      fail("مش فاهم الجزء ده: " + describe(t));
    }

    return parseProgram();
  }

  Bayan.parse = parse;
  if (typeof module !== "undefined") module.exports = Bayan;
})();
