/* ============================================================
   الملف ٣ من ٣: المنفّذ (Evaluator / Interpreter)
   ------------------------------------------------------------
   شغلته: يمشي على الشجرة اللي عملها الملف التاني ويشغّل كل عقدة فعلا:
   يحسب الأرقام، يخزّن المتغيرات، ينفّذ الشروط والحلقات والدوال.
   فيه كمان "الدوال الجاهزة" (اطبع، الطول، ...) في أسفل الملف.
   ============================================================ */
(function () {
  const Bayan = (globalThis.Bayan = globalThis.Bayan || {});
  const { tokenize, parse, BayanError } = Bayan;

  // ---------- إشارات التحكم ----------
  // ارجع / اكسر / استمر بنطبّقها بـ throw وبنمسكها في المكان المناسب
  class ReturnSignal { constructor(value) { this.value = value; } }
  class BreakSignal {}
  class ContinueSignal {}

  // ---------- البيئة: مكان تخزين المتغيرات ----------
  // كل دالة وكل تشغيل ليه بيئة، ولكل بيئة "أب" نبحث فيه لو مالقيناش الاسم.
  class Env {
    constructor(parent) { this.vars = new Map(); this.parent = parent || null; }
    find(name) {
      for (let e = this; e; e = e.parent) if (e.vars.has(name)) return e;
      return null;
    }
    get(name, line) {
      const e = this.find(name);
      if (!e) throw new BayanError("المتغير '" + name + "' مش معرّف. اديله قيمة الأول.", line);
      return e.vars.get(name);
    }
    // لو الاسم موجود في بيئة أعلى بنعدّله هناك، وإلا بنعمله جديد هنا
    set(name, value) { (this.find(name) || this).vars.set(name, value); }
    define(name, value) { this.vars.set(name, value); }   // دايما جديد هنا (باراميترات الدوال)
  }

  // دالة المستخدم (اللي اتعرفت بكلمة "دالة")
  class UserFunction {
    constructor(node, closure) { this.node = node; this.closure = closure; }
  }

  // ---------- تحويل القيم لنص للعرض ----------
  const WEST_TO_INDIC = "٠١٢٣٤٥٦٧٨٩";
  function toIndic(text) { return String(text).replace(/[0-9]/g, (d) => WEST_TO_INDIC[+d]); }

  function show(v, inner) {
    if (v === null || v === undefined) return "فارغ";
    if (v === true) return "صح";
    if (v === false) return "خطأ";
    if (typeof v === "number") return String(parseFloat(v.toPrecision(12))); // 0.1+0.2 تبقى 0.3
    if (typeof v === "string") return inner ? '"' + v + '"' : v;
    if (Array.isArray(v)) return "[" + v.map((x) => show(x, true)).join("، ") + "]";
    if (v instanceof UserFunction || typeof v === "function") return "<دالة>";
    return String(v);
  }

  // الصح والغلط: خطأ وفارغ و٠ والنص الفاضي = غلط. أي حاجة تانية = صح
  function truthy(v) { return !(v === false || v === null || v === 0 || v === ""); }

  function typeName(v) {
    if (typeof v === "number") return "رقم";
    if (typeof v === "string") return "نص";
    if (typeof v === "boolean") return "منطقي";
    if (Array.isArray(v)) return "قائمة";
    if (v === null) return "فارغ";
    return "دالة";
  }

  // ---------- المنفّذ نفسه ----------
  function makeInterpreter(out, maxSteps) {
    const globals = new Env();
    let steps = 0;
    const tick = (line) => {   // حماية: لو البرنامج لف للأبد نوقفه
      if (++steps > maxSteps) throw new BayanError("البرنامج اشتغل أكتر من اللازم (يمكن حلقة مالهاش نهاية). اتوقف.", line);
    };
    let depth = 0;

    // بيستدعي أي دالة (دالة مستخدم أو جاهزة)
    function callFunction(fn, args, line) {
      if (typeof fn === "function") {
        try { return fn(args, line); }
        catch (e) { if (e instanceof BayanError) throw e; throw new BayanError(e.message, line); }
      }
      if (!(fn instanceof UserFunction)) throw new BayanError("ده مش دالة ينفع تناديها", line);
      const { params, body } = fn.node;
      if (args.length !== params.length)
        throw new BayanError("الدالة '" + fn.node.name + "' عايزة " + params.length + " قيمة لكن اتبعتلها " + args.length, line);
      if (++depth > 200) { depth = 0; throw new BayanError("الدالة بتنادي نفسها كتير قوي (تكرار ذاتي مالوش نهاية؟)", line); }
      const env = new Env(fn.closure);
      params.forEach((p, i) => env.define(p, args[i]));
      try {
        execBlock(body, env);
      } catch (s) {
        if (s instanceof ReturnSignal) return s.value;
        throw s;
      } finally { depth--; }
      return null;
    }

    function execBlock(block, env) { for (const st of block.body) exec(st, env); }

    // تنفيذ جملة
    function exec(node, env) {
      tick(node.line);
      switch (node.type) {
        case "ExprStmt": evaluate(node.expr, env); return;

        case "Assign": {
          let value = evaluate(node.value, env);
          if (node.op !== "=") {   // += -= *= /=
            const old = evaluate(node.target, env);
            value = binary(node.op[0], old, value, node.line);
          }
          if (node.target.type === "Name") env.set(node.target.name, value);
          else {
            const list = evaluate(node.target.object, env);
            const idx = evaluate(node.target.index, env);
            if (!Array.isArray(list)) throw new BayanError("التعيين بالفهرس شغال على القوائم بس", node.line);
            list[checkIndex(list, idx, node.line)] = value;
          }
          return;
        }

        case "If":
          if (truthy(evaluate(node.test, env))) execBlock(node.then, env);
          else if (node.otherwise) execBlock(node.otherwise, env);
          return;

        case "While":
          while (truthy(evaluate(node.test, env))) {
            tick(node.line);
            try { execBlock(node.body, env); }
            catch (s) { if (s instanceof BreakSignal) break; if (s instanceof ContinueSignal) continue; throw s; }
          }
          return;

        case "Repeat": {
          const from = evaluate(node.from, env), to = evaluate(node.to, env);
          const step = node.step ? evaluate(node.step, env) : 1;
          if (typeof from !== "number" || typeof to !== "number" || typeof step !== "number")
            throw new BayanError("بعد 'كرر' لازم تكون الأرقام أرقام فعلا", node.line);
          if (step === 0) throw new BayanError("الخطوة ماينفعش تبقى صفر", node.line);
          for (let n = from; step > 0 ? n <= to : n >= to; n += step) {
            tick(node.line);
            env.set(node.name, n);
            try { execBlock(node.body, env); }
            catch (s) { if (s instanceof BreakSignal) break; if (s instanceof ContinueSignal) continue; throw s; }
          }
          return;
        }

        case "ForEach": {
          let items = evaluate(node.iterable, env);
          if (typeof items === "string") items = Array.from(items);
          if (!Array.isArray(items)) throw new BayanError("'لكل' شغالة على قوائم أو نصوص بس", node.line);
          for (const item of items.slice()) {
            tick(node.line);
            env.set(node.name, item);
            try { execBlock(node.body, env); }
            catch (s) { if (s instanceof BreakSignal) break; if (s instanceof ContinueSignal) continue; throw s; }
          }
          return;
        }

        case "Function": env.define(node.name, new UserFunction(node, env)); return;
        case "Return": throw new ReturnSignal(node.value ? evaluate(node.value, env) : null);
        case "Break": throw new BreakSignal();
        case "Continue": throw new ContinueSignal();
        default: throw new BayanError("نوع جملة غير معروف: " + node.type, node.line);
      }
    }

    function checkIndex(list, idx, line) {
      if (typeof idx !== "number" || !Number.isInteger(idx)) throw new BayanError("الفهرس لازم يكون رقم صحيح", line);
      if (idx < 0 || idx >= list.length)
        throw new BayanError("الفهرس " + idx + " برا القائمة (القائمة طولها " + list.length + " والعد بيبدأ من ٠)", line);
      return idx;
    }

    // حساب تعبير وإرجاع قيمته
    function evaluate(node, env) {
      switch (node.type) {
        case "Num": case "Str": case "Bool": return node.value;
        case "Null": return null;
        case "Name": return env.get(node.name, node.line);
        case "List": return node.items.map((n) => evaluate(n, env));
        case "Neg": {
          const v = evaluate(node.value, env);
          if (typeof v !== "number") throw new BayanError("علامة السالب بتشتغل على الأرقام بس", node.line);
          return -v;
        }
        case "Not": return !truthy(evaluate(node.value, env));
        case "Logic": {   // و / او بتقف بدري لو النتيجة اتحددت
          const left = evaluate(node.left, env);
          if (node.op === "و") return truthy(left) ? evaluate(node.right, env) : left;
          return truthy(left) ? left : evaluate(node.right, env);
        }
        case "Binary": return binary(node.op, evaluate(node.left, env), evaluate(node.right, env), node.line);
        case "Index": {
          const obj = evaluate(node.object, env), idx = evaluate(node.index, env);
          if (typeof obj === "string") return Array.from(obj)[checkIndex(Array.from(obj), idx, node.line)];
          if (!Array.isArray(obj)) throw new BayanError("الفهرس [ ] شغال على القوائم والنصوص بس", node.line);
          return obj[checkIndex(obj, idx, node.line)];
        }
        case "Call": {
          const fn = evaluate(node.callee, env);
          const args = node.args.map((a) => evaluate(a, env));
          return callFunction(fn, args, node.line);
        }
        default: throw new BayanError("نوع تعبير غير معروف: " + node.type, node.line);
      }
    }

    function binary(op, a, b, line) {
      if (op === "==") return equal(a, b);
      if (op === "!=") return !equal(a, b);
      if (op === "+" && (typeof a === "string" || typeof b === "string")) return show(a) + show(b); // دمج نصوص
      if (op === "+" && Array.isArray(a) && Array.isArray(b)) return a.concat(b);
      if (["<", ">", "<=", ">="].includes(op) && typeof a === "string" && typeof b === "string")
        return op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b;
      if (op === "*" && typeof a === "string" && typeof b === "number") return a.repeat(Math.max(0, b)); // "ـ" * ٢٠
      if (typeof a !== "number" || typeof b !== "number")
        throw new BayanError("ماينفعش تعمل '" + op + "' بين " + typeName(a) + " و" + typeName(b), line);
      switch (op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": if (b === 0) throw new BayanError("ماينفعش تقسم على صفر", line); return a / b;
        case "%": if (b === 0) throw new BayanError("ماينفعش تقسم على صفر", line); return a % b;
        case "**": return Math.pow(a, b);
        case "<": return a < b;
        case ">": return a > b;
        case "<=": return a <= b;
        case ">=": return a >= b;
      }
      throw new BayanError("عملية غير معروفة: " + op, line);
    }

    function equal(a, b) {
      if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
      return a === b;
    }

    // ---------- الدوال الجاهزة ----------
    const need = (args, n, name, line) => {
      if (args.length !== n) throw new BayanError("'" + name + "' عايزة " + n + " قيمة لكن اتبعتلها " + args.length, line);
    };
    const num = (v, name, line) => {
      if (typeof v !== "number") throw new BayanError("'" + name + "' عايزة رقم", line);
      return v;
    };
    const builtins = {
      "اطبع": (args) => { out(args.map((a) => show(a)).join(" ")); return null; },
      "الطول": (args, l) => { need(args, 1, "الطول", l); const v = args[0];
        if (typeof v === "string") return Array.from(v).length;
        if (Array.isArray(v)) return v.length;
        throw new BayanError("'الطول' شغالة على نص أو قائمة", l); },
      "اضف": (args, l) => { need(args, 2, "اضف", l);
        if (!Array.isArray(args[0])) throw new BayanError("'اضف' عايزة قائمة", l);
        args[0].push(args[1]); return null; },
      "نص": (args, l) => { need(args, 1, "نص", l); return show(args[0]); },
      "رقم": (args, l) => { need(args, 1, "رقم", l);
        if (typeof args[0] === "number") return args[0];
        const t = Bayan.tokenize(String(args[0]).trim()).filter((x) => x.type !== "EOF");
        const neg = t.length === 2 && t[0].value === "-" && t[1].type === "NUM";
        if (t.length === 1 && t[0].type === "NUM") return t[0].value;
        if (neg) return -t[1].value;
        throw new BayanError("مش قادر أحوّل '" + args[0] + "' لرقم", l); },
      "جذر": (args, l) => { need(args, 1, "جذر", l); return Math.sqrt(num(args[0], "جذر", l)); },
      "مقرب": (args, l) => { need(args, 1, "مقرب", l); return Math.round(num(args[0], "مقرب", l)); },
      "مطلق": (args, l) => { need(args, 1, "مطلق", l); return Math.abs(num(args[0], "مطلق", l)); },
      "اكبر": (args, l) => Math.max(...(args.length === 1 && Array.isArray(args[0]) ? args[0] : args).map((v) => num(v, "اكبر", l))),
      "اصغر": (args, l) => Math.min(...(args.length === 1 && Array.isArray(args[0]) ? args[0] : args).map((v) => num(v, "اصغر", l))),
      "مدى": (args, l) => {   // مدى(٥) = [٠،١،٢،٣،٤]   مدى(٢،٥) = [٢،٣،٤]
        const a = args.length === 1 ? 0 : num(args[0], "مدى", l);
        const b = num(args[args.length - 1], "مدى", l);
        const r = []; for (let n = a; n < b; n++) { r.push(n); if (r.length > 100000) break; } return r; },
      "عشوائي": (args, l) => { need(args, 2, "عشوائي", l);   // رقم عشوائي بين قيمتين (شاملين)
        const a = num(args[0], "عشوائي", l), b = num(args[1], "عشوائي", l);
        return a + Math.floor(Math.random() * (b - a + 1)); },
      "مرتب": (args, l) => { need(args, 1, "مرتب", l);
        return args[0].slice().sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)); },
      "عكس": (args, l) => { need(args, 1, "عكس", l);
        return typeof args[0] === "string" ? Array.from(args[0]).reverse().join("") : args[0].slice().reverse(); },
      "نوع": (args, l) => { need(args, 1, "نوع", l); return typeName(args[0]); },
      "بالعربي": (args, l) => { need(args, 1, "بالعربي", l); return toIndic(show(args[0])); },  // 123 -> ١٢٣
    };
    for (const [name, fn] of Object.entries(builtins)) globals.define(name, fn);

    return {
      run(program) { for (const st of program.body) exec(st, globals); },
    };
  }

  // ---------- نقطة الدخول: شغّل كود مكتوب ----------
  // run("اطبع(١)", مخرجات) : بيعدّي على المراحل التلاتة بالترتيب
  function run(source, out, maxSteps) {
    try {
      const tokens = tokenize(source);          // ١) قطّع الكود لرموز   (lexer.js)
      const tree = parse(tokens);               // ٢) ابني الشجرة       (parser.js)
      makeInterpreter(out || console.log, maxSteps || 2000000).run(tree); // ٣) نفّذ (هنا)
      return { ok: true };
    } catch (e) {
      if (e instanceof BayanError) return { ok: false, error: e.message, line: e.line };
      if (e instanceof ReturnSignal) return { ok: false, error: "'ارجع' ماينفعش تتكتب برا دالة" };
      if (e instanceof BreakSignal || e instanceof ContinueSignal) return { ok: false, error: "'اكسر' و'استمر' ليهم مكان جوه الحلقات بس" };
      return { ok: false, error: "خطأ داخلي: " + e.message };
    }
  }

  Bayan.run = run;
  if (typeof module !== "undefined") module.exports = Bayan;
})();
