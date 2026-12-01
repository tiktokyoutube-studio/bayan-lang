/* ============================================================
   الملف ٣ من ٣: المنفّذ (Evaluator / Interpreter)
   ------------------------------------------------------------
   شغلته: يمشي على الشجرة اللي عملها الملف التاني ويشغّل كل عقدة فعلا:
   يحسب الأرقام، يخزّن المتغيرات، ينفّذ الشروط والحلقات والدوال والأصناف.
   الترتيب جوه الملف:
     ١) أنواع القيم (قاموس، صنف، كائن، خطأ)   ٢) عرض القيم كنص
     ٣) تنفيذ الجمل (exec)                    ٤) حساب التعبيرات (evaluate)
     ٥) الدوال الجاهزة (اطبع، ادخل، ...)       ٦) نقطة الدخول run
   ============================================================ */
(function () {
  const Bayan = (globalThis.Bayan = globalThis.Bayan || {});
  const { tokenize, parse, BayanError } = Bayan;

  // ---------- إشارات التحكم ----------
  // ارجع / اكسر / استمر بنطبّقها بـ throw وبنمسكها في المكان المناسب
  class ReturnSignal { constructor(value) { this.value = value; } }
  class BreakSignal {}
  class ContinueSignal {}

  // ---------- ١) أنواع القيم ----------
  // القاموس بنخزنه في Map جاهزة من جافاسكربت: مفتاح -> قيمة.
  // القائمة = Array، النص = string، الرقم = number، صح/خطأ = boolean، فارغ = null.

  // دالة كتبها المستخدم (مع البيئة اللي اتعرفت فيها)
  class UserFunction {
    constructor(node, closure) { this.node = node; this.closure = closure; }
  }
  // صنف (class): اسم + دوال + الصنف الأب لو في وراثة
  class BClass {
    constructor(name, methods, parent, closure) { Object.assign(this, { name, methods, parent, closure }); }
    // بيدور على الدالة في الصنف ولو مالقاهاش بيدور في الأب
    find(name) {
      for (let c = this; c; c = c.parent) if (c.methods.has(name)) return { fn: c.methods.get(name), owner: c };
      return null;
    }
  }
  // كائن (object): نسخة من صنف، وليه خصائص بتتخزن في fields
  class BObject { constructor(cls) { this.cls = cls; this.fields = new Map(); } }
  // دالة تابعة لكائن معين (علشان "هذا" تفضل تشاور على الكائن)
  class BoundMethod { constructor(fn, self, owner) { Object.assign(this, { fn, self, owner }); } }
  // "الاصل": بيخليك تنادي دوال الأب من جوه الابن
  class BSuper { constructor(parent, self) { this.parent = parent; this.self = self; } }
  // قيمة الخطأ اللي بتوصل لـ "التقط": ليها رسالة وسطر
  class BError {
    constructor(message, line) { this.message = message; this.line = line === undefined ? null : line; }
  }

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

  // ---------- ٢) تحويل القيم لنص للعرض ----------
  const WEST_TO_INDIC = "٠١٢٣٤٥٦٧٨٩";
  function toIndic(text) { return String(text).replace(/[0-9]/g, (d) => WEST_TO_INDIC[+d]); }

  function show(v, inner) {
    if (v === null || v === undefined) return "فارغ";
    if (v === true) return "صح";
    if (v === false) return "خطأ";
    if (typeof v === "number") return String(parseFloat(v.toPrecision(12))); // 0.1+0.2 تبقى 0.3
    if (typeof v === "string") return inner ? '"' + v + '"' : v;
    if (Array.isArray(v)) return "[" + v.map((x) => show(x, true)).join("، ") + "]";
    if (v instanceof Map) return "{" + [...v].map(([k, x]) => show(k, true) + ": " + show(x, true)).join("، ") + "}";
    if (v instanceof BObject) return "<كائن " + v.cls.name + ">";
    if (v instanceof BClass) return "<صنف " + v.name + ">";
    if (v instanceof BError) return v.message;
    if (v instanceof UserFunction || v instanceof BoundMethod || typeof v === "function") return "<دالة>";
    return String(v);
  }

  // الصح والغلط: خطأ وفارغ و٠ والنص الفاضي = غلط. أي حاجة تانية = صح
  function truthy(v) { return !(v === false || v === null || v === 0 || v === ""); }

  function typeName(v) {
    if (typeof v === "number") return "رقم";
    if (typeof v === "string") return "نص";
    if (typeof v === "boolean") return "منطقي";
    if (Array.isArray(v)) return "قائمة";
    if (v instanceof Map) return "قاموس";
    if (v instanceof BObject) return v.cls.name;
    if (v instanceof BClass) return "صنف";
    if (v instanceof BError) return "خطأ";
    if (v === null) return "فارغ";
    return "دالة";
  }

  function equal(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
    if (a instanceof Map && b instanceof Map) return a.size === b.size && [...a].every(([k, x]) => b.has(k) && equal(x, b.get(k)));
    return a === b;
  }

  // ---------- المنفّذ نفسه ----------
  // io = { input(رسالة) } هي اللي بتقرا من المستخدم (المتصفح أو التيرمنال)
  function makeInterpreter(out, maxSteps, io) {
    const globals = new Env();
    let steps = 0;
    const tick = (line) => {   // حماية: لو البرنامج لف للأبد نوقفه
      if (++steps > maxSteps) {
        const e = new BayanError("البرنامج اشتغل أكتر من اللازم (يمكن حلقة مالهاش نهاية). اتوقف.", line);
        e.fatal = true; throw e;   // fatal: مش بيتمسك بـ "التقط"
      }
    };
    let depth = 0;

    // بيستدعي أي حاجة قابلة للنداء: دالة جاهزة، دالة مستخدم، دالة كائن، أو صنف (بيعمل كائن)
    function callFunction(fn, args, line) {
      if (typeof fn === "function") {
        try { return fn(args, line); }
        catch (e) { if (e instanceof BayanError) throw e; throw new BayanError(e.message, line); }
      }
      if (fn instanceof BClass) {                       // حيوان("قط")  ->  كائن جديد
        const obj = new BObject(fn);
        const init = fn.find("انشئ");
        if (init) callFunction(new BoundMethod(init.fn, obj, init.owner), args, line);
        else if (args.length) throw new BayanError("الصنف '" + fn.name + "' مفيهوش دالة 'انشئ' علشان تاخد قيم", line);
        return obj;
      }
      let self = null, owner = null;
      if (fn instanceof BoundMethod) { self = fn.self; owner = fn.owner; fn = fn.fn; }
      if (!(fn instanceof UserFunction)) throw new BayanError("ده مش دالة ينفع تناديها", line);
      const { params, body } = fn.node;
      const fname = fn.node.name || "(دالة بدون اسم)";
      if (args.length !== params.length)
        throw new BayanError("الدالة '" + fname + "' عايزة " + params.length + " قيمة لكن اتبعتلها " + args.length, line);
      if (++depth > 300) {
        depth = 0;
        const e = new BayanError("الدالة بتنادي نفسها كتير قوي (تكرار ذاتي مالوش نهاية؟)", line);
        e.fatal = true; throw e;
      }
      const env = new Env(fn.closure);
      if (self) {
        env.define("هذا", self);
        if (owner && owner.parent) env.define("الاصل", new BSuper(owner.parent, self));
      }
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

    // الخطأ اللي اتمسك بـ "التقط" بيتحول لقيمة خطأ (رسالة + سطر)
    function toErrorValue(e) {
      if (e instanceof BayanError && !e.fatal) return new BError(e.message, e.line);
      return null;   // إشارات التحكم والأخطاء القاتلة بتعدّي من غير ما نمسكها
    }

    // ---------- ٣) تنفيذ جملة ----------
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
          const t = node.target;
          if (t.type === "Name") env.set(t.name, value);
          else if (t.type === "Member") setMember(evaluate(t.object, env), t.raw || t.name, value, node.line);
          else setIndex(evaluate(t.object, env), evaluate(t.index, env), value, node.line);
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
          else if (items instanceof Map) items = [...items.keys()];   // لكل مفتاح في قاموس
          if (!Array.isArray(items)) throw new BayanError("'لكل' شغالة على قوائم أو نصوص أو قواميس بس", node.line);
          for (const item of items.slice()) {
            tick(node.line);
            env.set(node.name, item);
            try { execBlock(node.body, env); }
            catch (s) { if (s instanceof BreakSignal) break; if (s instanceof ContinueSignal) continue; throw s; }
          }
          return;
        }

        case "Function": env.define(node.name, new UserFunction(node, env)); return;

        case "Class": {   // تعريف صنف
          let parent = null;
          if (node.parent) {
            parent = env.get(node.parent, node.line);
            if (!(parent instanceof BClass)) throw new BayanError("'" + node.parent + "' مش صنف علشان ترثه", node.line);
          }
          const methods = new Map();
          for (const m of node.methods) methods.set(m.name, new UserFunction(m, env));
          env.define(node.name, new BClass(node.name, methods, parent, env));
          return;
        }

        case "Try": {   // حاول / التقط / اخيرا
          try {
            execBlock(node.body, env);
          } catch (e) {
            const err = node.catchBlock ? toErrorValue(e) : null;
            if (!err) throw e;
            if (node.catchName) env.set(node.catchName, err);
            execBlock(node.catchBlock, env);
          } finally {
            if (node.finallyBlock) execBlock(node.finallyBlock, env);   // بيتنفذ في كل الأحوال
          }
          return;
        }

        case "Throw": {   // ارم "رسالة"
          const v = evaluate(node.value, env);
          throw new BayanError(show(v), node.line);
        }

        case "Return": throw new ReturnSignal(node.value ? evaluate(node.value, env) : null);
        case "Break": throw new BreakSignal();
        case "Continue": throw new ContinueSignal();
        default: throw new BayanError("نوع جملة غير معروف: " + node.type, node.line);
      }
    }

    // ---------- أدوات الفهرس والخصائص ----------
    function checkIndex(list, idx, line) {
      if (typeof idx !== "number" || !Number.isInteger(idx)) throw new BayanError("الفهرس لازم يكون رقم صحيح", line);
      if (idx < 0 || idx >= list.length)
        throw new BayanError("الفهرس " + idx + " برا القائمة (القائمة طولها " + list.length + " والعد بيبدأ من ٠)", line);
      return idx;
    }
    function getIndex(obj, idx, line) {
      if (typeof obj === "string") { const a = Array.from(obj); return a[checkIndex(a, idx, line)]; }
      if (Array.isArray(obj)) return obj[checkIndex(obj, idx, line)];
      if (obj instanceof Map) {
        if (!obj.has(idx)) throw new BayanError("المفتاح " + show(idx, true) + " مش موجود في القاموس (استخدم يحتوي() تتأكد الأول)", line);
        return obj.get(idx);
      }
      throw new BayanError("الفهرس [ ] شغال على القوائم والنصوص والقواميس بس", line);
    }
    function setIndex(obj, idx, value, line) {
      if (Array.isArray(obj)) { obj[checkIndex(obj, idx, line)] = value; return; }
      if (obj instanceof Map) { obj.set(idx, value); return; }
      throw new BayanError("التعيين بالفهرس شغال على القوائم والقواميس بس", line);
    }
    // كائن.خاصية  أو  قاموس.مفتاح
    // name = الاسم الموحّد (للدوال والخطأ)، raw = الاسم زي ما اتكتب (للخصائص ومفاتيح القواميس)
    function getMember(obj, name, line, raw) {
      raw = raw || name;
      if (obj instanceof BObject) {
        if (obj.fields.has(raw)) return obj.fields.get(raw);
        const m = obj.cls.find(name);
        if (m) return new BoundMethod(m.fn, obj, m.owner);
        throw new BayanError("الكائن من نوع '" + obj.cls.name + "' مفيهوش '" + name + "'", line);
      }
      if (obj instanceof BSuper) {
        const m = obj.parent.find(name);
        if (!m) throw new BayanError("الصنف الأب مفيهوش دالة '" + name + "'", line);
        return new BoundMethod(m.fn, obj.self, m.owner);
      }
      if (obj instanceof Map) return getIndex(obj, raw, line);
      if (obj instanceof BError) {
        if (name === "رسالة") return obj.message;
        if (name === "سطر") return obj.line;
        throw new BayanError("قيمة الخطأ ليها 'رسالة' و'سطر' بس", line);
      }
      throw new BayanError("النقطة (.) شغالة على الكائنات والقواميس بس، مش على " + typeName(obj), line);
    }
    function setMember(obj, name, value, line) {
      if (obj instanceof BObject) { obj.fields.set(name, value); return; }
      if (obj instanceof Map) { obj.set(name, value); return; }
      throw new BayanError("ماينفعش تحط خاصية على " + typeName(obj), line);
    }

    // ---------- ٤) حساب تعبير وإرجاع قيمته ----------
    function evaluate(node, env) {
      switch (node.type) {
        case "Num": case "Str": case "Bool": return node.value;
        case "Null": return null;
        case "Name": return env.get(node.name, node.line);
        case "List": return node.items.map((n) => evaluate(n, env));
        case "Dict": {
          const d = new Map();
          for (const [k, v] of node.pairs) d.set(evaluate(k, env), evaluate(v, env));
          return d;
        }
        case "FuncExpr": return new UserFunction(node, env);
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
        case "Index": return getIndex(evaluate(node.object, env), evaluate(node.index, env), node.line);
        case "Member": return getMember(evaluate(node.object, env), node.name, node.line, node.raw);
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

    // ---------- ٥) الدوال الجاهزة ----------
    const need = (args, n, name, line) => {
      if (args.length !== n) throw new BayanError("'" + name + "' عايزة " + n + " قيمة لكن اتبعتلها " + args.length, line);
    };
    const num = (v, name, line) => {
      if (typeof v !== "number") throw new BayanError("'" + name + "' عايزة رقم", line);
      return v;
    };
    const str = (v, name, line) => {
      if (typeof v !== "string") throw new BayanError("'" + name + "' عايزة نص", line);
      return v;
    };
    const dict = (v, name, line) => {
      if (!(v instanceof Map)) throw new BayanError("'" + name + "' عايزة قاموس", line);
      return v;
    };
    const builtins = {
      // --- طباعة وإدخال ---
      "اطبع": (args) => { out(args.map((a) => show(a)).join(" ")); return null; },
      "ادخل": (args, l) => {   // ادخل("اسمك؟ ")  بتستنى المستخدم يكتب وترجع اللي كتبه كنص
        if (args.length > 1) throw new BayanError("'ادخل' بتاخد رسالة واحدة بس (اختيارية)", l);
        if (!io || !io.input) throw new BayanError("الإدخال مش متاح هنا", l);
        const answer = io.input(args.length ? show(args[0]) : "");
        if (answer === null || answer === undefined) {   // الإدخال خلص أو اتلغى: بنوقف البرنامج (مش بيتمسك بـ "التقط")
          const e = new BayanError("مفيش مدخلات تانية (الإدخال اتلغى أو خلص)، البرنامج اتوقف", l);
          e.fatal = true; throw e;
        }
        return String(answer);
      },
      // --- قوائم ونصوص ---
      "الطول": (args, l) => { need(args, 1, "الطول", l); const v = args[0];
        if (typeof v === "string") return Array.from(v).length;
        if (Array.isArray(v)) return v.length;
        if (v instanceof Map) return v.size;
        throw new BayanError("'الطول' شغالة على نص أو قائمة أو قاموس", l); },
      "اضف": (args, l) => { need(args, 2, "اضف", l);
        if (!Array.isArray(args[0])) throw new BayanError("'اضف' عايزة قائمة", l);
        args[0].push(args[1]); return null; },
      "احذف": (args, l) => { need(args, 2, "احذف", l);   // احذف(قائمة، فهرس)  او  احذف(قاموس، مفتاح)
        const [c, k] = args;
        if (Array.isArray(c)) return c.splice(checkIndex(c, k, l), 1)[0];
        if (c instanceof Map) {
          if (!c.has(k)) throw new BayanError("المفتاح " + show(k, true) + " مش موجود علشان يتحذف", l);
          const v = c.get(k); c.delete(k); return v;
        }
        throw new BayanError("'احذف' شغالة على قائمة أو قاموس", l); },
      "يحتوي": (args, l) => { need(args, 2, "يحتوي", l);   // هل العنصر موجود؟
        const [c, x] = args;
        if (typeof c === "string") return c.includes(show(x));
        if (Array.isArray(c)) return c.some((y) => equal(y, x));
        if (c instanceof Map) return c.has(x);
        throw new BayanError("'يحتوي' شغالة على نص أو قائمة أو قاموس", l); },
      "المفاتيح": (args, l) => { need(args, 1, "المفاتيح", l); return [...dict(args[0], "المفاتيح", l).keys()]; },
      "القيم": (args, l) => { need(args, 1, "القيم", l); return [...dict(args[0], "القيم", l).values()]; },
      "عناصر": (args, l) => { need(args, 1, "عناصر", l); return [...dict(args[0], "عناصر", l)].map(([k, v]) => [k, v]); },
      "شريحة": (args, l) => {   // شريحة(قائمة او نص، من، الى)  (الى مش داخلة)
        if (args.length < 2 || args.length > 3) throw new BayanError("'شريحة' عايزة (حاجة، من، الى)", l);
        const c = args[0];
        const a = num(args[1], "شريحة", l), b = args.length === 3 ? num(args[2], "شريحة", l) : undefined;
        if (typeof c === "string") return Array.from(c).slice(a, b).join("");
        if (Array.isArray(c)) return c.slice(a, b);
        throw new BayanError("'شريحة' شغالة على نص أو قائمة", l); },
      "قسم": (args, l) => str(args[0], "قسم", l).split(args.length > 1 ? str(args[1], "قسم", l) : " ").filter((x, i, a) => args.length > 1 || x !== ""),
      "انضم": (args, l) => { if (!Array.isArray(args[0])) throw new BayanError("'انضم' عايزة قائمة", l);
        return args[0].map((x) => show(x)).join(args.length > 1 ? str(args[1], "انضم", l) : ""); },
      "استبدل": (args, l) => { need(args, 3, "استبدل", l); return str(args[0], "استبدل", l).split(str(args[1], "استبدل", l)).join(str(args[2], "استبدل", l)); },
      "قص": (args, l) => { need(args, 1, "قص", l); return str(args[0], "قص", l).trim(); },   // يشيل المسافات من الأطراف
      "كبيرة": (args, l) => { need(args, 1, "كبيرة", l); return str(args[0], "كبيرة", l).toUpperCase(); },
      "صغيرة": (args, l) => { need(args, 1, "صغيرة", l); return str(args[0], "صغيرة", l).toLowerCase(); },
      "ابحث": (args, l) => { need(args, 2, "ابحث", l); return str(args[0], "ابحث", l).indexOf(str(args[1], "ابحث", l)); }, // -1 لو مش موجود
      "مرتب": (args, l) => { need(args, 1, "مرتب", l);
        return args[0].slice().sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)); },
      "عكس": (args, l) => { need(args, 1, "عكس", l);
        return typeof args[0] === "string" ? Array.from(args[0]).reverse().join("") : args[0].slice().reverse(); },
      "مدى": (args, l) => {   // مدى(٥) = [٠،١،٢،٣،٤]   مدى(٢،٥) = [٢،٣،٤]
        const a = args.length === 1 ? 0 : num(args[0], "مدى", l);
        const b = num(args[args.length - 1], "مدى", l);
        const r = []; for (let n = a; n < b; n++) { r.push(n); if (r.length > 100000) break; } return r; },
      // دوال بتاخد دالة: حول(قائمة، دالة) بتطبّق الدالة على كل عنصر، صفي بتختار اللي الدالة ترجّع له صح
      "حول": (args, l) => { need(args, 2, "حول", l); return args[0].map((x) => callFunction(args[1], [x], l)); },
      "صفي": (args, l) => { need(args, 2, "صفي", l); return args[0].filter((x) => truthy(callFunction(args[1], [x], l))); },
      "مجموع": (args, l) => { need(args, 1, "مجموع", l); return args[0].reduce((s, x) => s + num(x, "مجموع", l), 0); },
      // --- أرقام ---
      "نص": (args, l) => { need(args, 1, "نص", l); return show(args[0]); },
      "رقم": (args, l) => { need(args, 1, "رقم", l);
        if (typeof args[0] === "number") return args[0];
        let t;
        try { t = Bayan.tokenize(String(args[0]).trim()).filter((x) => x.type !== "EOF"); } catch (e) { t = []; }
        if (t.length === 1 && t[0].type === "NUM") return t[0].value;
        if (t.length === 2 && t[0].value === "-" && t[1].type === "NUM") return -t[1].value;
        throw new BayanError("مش قادر أحوّل '" + args[0] + "' لرقم", l); },
      "جذر": (args, l) => { need(args, 1, "جذر", l); return Math.sqrt(num(args[0], "جذر", l)); },
      "مقرب": (args, l) => { need(args, 1, "مقرب", l); return Math.round(num(args[0], "مقرب", l)); },
      "ارض": (args, l) => { need(args, 1, "ارض", l); return Math.floor(num(args[0], "ارض", l)); },
      "سقف": (args, l) => { need(args, 1, "سقف", l); return Math.ceil(num(args[0], "سقف", l)); },
      "مطلق": (args, l) => { need(args, 1, "مطلق", l); return Math.abs(num(args[0], "مطلق", l)); },
      "اكبر": (args, l) => Math.max(...(args.length === 1 && Array.isArray(args[0]) ? args[0] : args).map((v) => num(v, "اكبر", l))),
      "اصغر": (args, l) => Math.min(...(args.length === 1 && Array.isArray(args[0]) ? args[0] : args).map((v) => num(v, "اصغر", l))),
      "عشوائي": (args, l) => { need(args, 2, "عشوائي", l);   // رقم عشوائي بين قيمتين (شاملين)
        const a = num(args[0], "عشوائي", l), b = num(args[1], "عشوائي", l);
        return a + Math.floor(Math.random() * (b - a + 1)); },
      "نوع": (args, l) => { need(args, 1, "نوع", l); return typeName(args[0]); },
      "بالعربي": (args, l) => { need(args, 1, "بالعربي", l); return toIndic(show(args[0])); },  // 123 -> ١٢٣
    };
    for (const [name, fn] of Object.entries(builtins)) globals.define(name, fn);

    return {
      run(program) { for (const st of program.body) exec(st, globals); },
    };
  }

  // ---------- ٦) نقطة الدخول: شغّل كود مكتوب ----------
  // run(كود، دالة_المخرجات، خيارات)
  // الخيارات (اختيارية): { maxSteps: عدد، input: دالة بتقرا إجابة المستخدم }
  function run(source, out, options) {
    const opts = typeof options === "number" ? { maxSteps: options } : options || {};
    try {
      const tokens = tokenize(source);          // ١) قطّع الكود لرموز   (lexer.js)
      const tree = parse(tokens);               // ٢) ابني الشجرة       (parser.js)
      makeInterpreter(out || console.log, opts.maxSteps || 2000000, opts).run(tree); // ٣) نفّذ (هنا)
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
