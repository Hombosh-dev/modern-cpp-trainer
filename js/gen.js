(function (root) {
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, lo, hi) {
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function fmtNum(x) {
    return Number.isInteger(x) ? String(x) : x.toFixed(1).replace(/\.0$/, "");
  }

  function makeQ1Deduction(seed) {
    const rng = mulberry32(seed * 2654435761 + 17);
    const opKind = pick(rng, ["max", "sum"]);
    const a = randInt(rng, 2, 12);
    let b = randInt(rng, 2, 12);
    if (b === a) b = a + 1;
    const half = pick(rng, [0.5, 1.5, 2.5, 3.5, 4.5]);
    const d = Math.min(14.5, randInt(rng, 2, 10) + (half % 1));
    const k = randInt(rng, 3, 19);
    const n1 = randInt(rng, 2, 4);
    let n2 = randInt(rng, 2, 5);
    if (n2 === n1) n2 = n1 + 1;
    const mode = (seed - 1) % 4; // deterministic coverage of all 4 modes

    const opExpr = opKind === "max" ? "a < b ? b : a" : "a + b";
    const opLabel = opKind === "max" ? "max(a, b)" : "a + b";
    const fn = (x, y) => (opKind === "max" ? (x < y ? y : x) : x + y);

    const r1 = fn(a, b);
    const r3 = fn(a, d);
    const r3Str = fmtNum(r3);

    const dLit = d.toFixed(1);
    const dCpp = dLit.endsWith(".0") ? dLit : dLit;

    let call4Code = "";
    let call4Row = null;
    let call4Meta = null;
    let call4Check = null;
    let extraDefs = "";
    let call4Step = "";

    if (mode === 0) {
      extraDefs = `template <class T> void by_val(T x) { (void)x; }`;
      call4Code = `const int c = ${k};\nby_val(c);               // (4)`;
      call4Row = ["(4)", "Так", "int", "x: int"];
      call4Meta = { ok: true, mode: "by_val", T: "int", k };
      call4Step = "(4) `by_val(T)`: передача за значенням відкидає top-level `const` → `T = int`.";
      call4Check = {
        label: "row4_by_val",
        expect: "compile_run",
        expectedStdout: String(k),
        code: `#include <iostream>
#include <type_traits>
template <class T> void by_val(T x) {
  static_assert(std::is_same_v<T, int>);
  static_assert(std::is_same_v<decltype(x), int>);
  std::cout << x;
}
int main() { const int c = ${k}; by_val(c); }`
      };
    } else if (mode === 1) {
      extraDefs = `template <class T> void by_ref(T& x) { (void)x; }`;
      call4Code = `const int c = ${k};\nby_ref(c);               // (4)`;
      call4Row = ["(4)", "Так", "const int", "x: const int&"];
      call4Meta = { ok: true, mode: "by_ref", T: "const int", k };
      call4Step = "(4) `by_ref(T&)`: посилання зберігає `const` усередині `T` → `T = const int`, `x: const int&`.";
      call4Check = {
        label: "row4_by_ref",
        expect: "compile_run",
        expectedStdout: String(k),
        code: `#include <iostream>
#include <type_traits>
template <class T> void by_ref(T& x) {
  static_assert(std::is_same_v<T, const int>);
  static_assert(std::is_same_v<decltype(x), const int&>);
  std::cout << x;
}
int main() { const int c = ${k}; by_ref(c); }`
      };
    } else if (mode === 2) {
      extraDefs = `template <class T> void by_fwd(T&& x) { (void)x; }`;
      call4Code = `int v = ${k};\nby_fwd(v);               // (4)`;
      call4Row = ["(4)", "Так", "int&", "x: int&"];
      call4Meta = { ok: true, mode: "by_fwd", T: "int&", k };
      call4Step = "(4) `by_fwd(T&&)`: для lvalue `v` виводиться `T = int&`, а колапс `int& &&` дає `x: int&`.";
      call4Check = {
        label: "row4_by_fwd",
        expect: "compile_run",
        expectedStdout: String(k),
        code: `#include <iostream>
#include <type_traits>
template <class T> void by_fwd(T&& x) {
  static_assert(std::is_same_v<T, int&>);
  static_assert(std::is_same_v<decltype(x), int&>);
  std::cout << x;
}
int main() { int v = ${k}; by_fwd(v); }`
      };
    } else {
      extraDefs = `template <class T, std::size_t N> struct Buf { T d[N]{}; };`;
      call4Code = `Buf<int, ${n1}> b1{}; Buf<int, ${n2}> b2{};\nb1 = b2;                 // (4)`;
      call4Row = ["(4)", "Ні (diag)", "—", "різні типи"];
      call4Meta = { ok: false, mode: "buf_mismatch", n1, n2 };
      call4Step = `(4) \`Buf<int, ${n1}>\` і \`Buf<int, ${n2}>\` — різні типи через нетиповий параметр \`N\`.`;
      call4Check = {
        label: "row4_buf_mismatch",
        expect: "diagnostic",
        code: `#include <cstddef>
template <class T, std::size_t N> struct Buf { T d[N]{}; };
int main() { Buf<int, ${n1}> b1{}; Buf<int, ${n2}> b2{}; b1 = b2; }`
      };
    }

    const code = `template <class T>
T choose(T a, T b) { return ${opExpr}; }

${extraDefs}

auto r1 = choose(${a}, ${b});         // (1)
auto r2 = choose(${a}, ${dCpp});       // (2)
auto r3 = choose<double>(${a}, ${dCpp}); // (3)
${call4Code}`;

    return {
      genId: "q1_deduction",
      topicId: "Q1",
      caseRef: "q1_deduction",
      seed,
      title: "Виведення аргументів шаблонів функцій",
      prompt: "Для кожного рядка (1)–(4) визнач: чи скомпілюється виклик, який тип `T` виведеться і який буде результат.",
      code,
      tableHeaders: ["Рядок", "Коректне?", "Тип T", "Результат / тип x"],
      tableRows: [
        ["(1)", "Так", "int", String(r1)],
        ["(2)", "Ні (diag)", "—", "конфлікт int vs double"],
        ["(3)", "Так", "double", r3Str],
        call4Row
      ],
      answerSummary: `(1) int → ${r1} · (2) diag · (3) double → ${r3Str} · (4) ${call4Row[1]} (${call4Row[2]})`,
      steps: [
        `(1) Обидва аргументи \`int\`: виводиться \`T = int\`, операція \`${opLabel}\` дає \`${r1}\`.`,
        `(2) Перший аргумент \`int\`, другий \`double\`: неявні перетворення під час deduction заборонені → помилка компіляції.`,
        `(3) Явний \`<double>\` вимикає виведення й дозволяє \`${a} → ${a}.0\`: результат \`${r3Str}\`.`,
        call4Step
      ],
      pitfall: "Якщо для (2) написати «виведеться `double`», це базова помилка і штрафні бали на іспиті.",
      meta: {
        opKind,
        a,
        b,
        d,
        r1,
        r3,
        call4: call4Meta
      },
      cppChecks: [
        {
          label: "row1_choose_int",
          expect: "compile_run",
          expectedStdout: String(r1),
          code: `#include <iostream>
#include <type_traits>
template <class T> T choose(T a, T b) { return ${opExpr}; }
int main() {
  auto r1 = choose(${a}, ${b});
  static_assert(std::is_same_v<decltype(r1), int>);
  std::cout << r1;
}`
        },
        {
          label: "row2_choose_conflict",
          expect: "diagnostic",
          code: `template <class T> T choose(T a, T b) { return ${opExpr}; }
int main() { auto r2 = choose(${a}, ${dCpp}); (void)r2; }`
        },
        {
          label: "row3_choose_explicit_double",
          expect: "compile_run",
          expectedStdout: r3Str,
          code: `#include <iostream>
#include <type_traits>
template <class T> T choose(T a, T b) { return ${opExpr}; }
int main() {
  auto r3 = choose<double>(${a}, ${dCpp});
  static_assert(std::is_same_v<decltype(r3), double>);
  std::cout << r3;
}`
        },
        call4Check
      ]
    };
  }

  function makeQ1Fold(seed) {
    const rng = mulberry32(seed * 2246822519 + 31);
    const len = randInt(rng, 3, 4);
    const nums = [];
    for (let i = 0; i < len; i++) nums.push(randInt(rng, 1, 12));
    const init = randInt(rng, 5, 18);
    const thr = randInt(rng, 2, 6);
    const modes = [
      "unary_left_sub",
      "unary_right_sub",
      "binary_left_sub",
      "binary_right_sub",
      "unary_and_empty"
    ];
    const mode = modes[(seed - 1) % modes.length];

    let fnBody = "";
    let fnName = "fold_fn";
    let result = null;
    let expansion = "";
    let emptyOk = false;
    let emptyDesc = "";
    let callLine = "";
    let cppChecks = [];

    if (mode === "unary_left_sub") {
      fnName = "sub_left";
      fnBody = "return (... - args);";
      result = nums.reduce((acc, x) => acc - x);
      expansion = nums.slice(1).reduce((acc, x) => `(${acc} - ${x})`, String(nums[0]));
      emptyOk = false;
      emptyDesc = "Ні (помилка компіляції: unary `-` не має значення для порожнього пакета)";
      callLine = `${fnName}(${nums.join(", ")})`;
      cppChecks = [
        {
          label: "unary_left_sub_run",
          expect: "compile_run",
          expectedStdout: `${nums.length} ${result}`,
          code: `#include <iostream>
template <class... Ts> int ${fnName}(Ts... args) {
  std::cout << sizeof...(Ts) << ' ';
  ${fnBody}
}
int main() { std::cout << ${callLine}; }`
        },
        {
          label: "unary_left_sub_empty_diag",
          expect: "diagnostic",
          code: `template <class... Ts> int ${fnName}(Ts... args) { ${fnBody} }
int main() { return ${fnName}(); }`
        }
      ];
    } else if (mode === "unary_right_sub") {
      fnName = "sub_right";
      fnBody = "return (args - ...);";
      result = nums.reduceRight((acc, x) => x - acc);
      expansion = nums.slice(0, -1).reduceRight((acc, x) => `(${x} - ${acc})`, String(nums[nums.length - 1]));
      emptyOk = false;
      emptyDesc = "Ні (помилка компіляції: unary `-` не має значення для порожнього пакета)";
      callLine = `${fnName}(${nums.join(", ")})`;
      cppChecks = [
        {
          label: "unary_right_sub_run",
          expect: "compile_run",
          expectedStdout: `${nums.length} ${result}`,
          code: `#include <iostream>
template <class... Ts> int ${fnName}(Ts... args) {
  std::cout << sizeof...(Ts) << ' ';
  ${fnBody}
}
int main() { std::cout << ${callLine}; }`
        },
        {
          label: "unary_right_sub_empty_diag",
          expect: "diagnostic",
          code: `template <class... Ts> int ${fnName}(Ts... args) { ${fnBody} }
int main() { return ${fnName}(); }`
        }
      ];
    } else if (mode === "binary_left_sub") {
      fnName = "bleft_sub";
      fnBody = `return (${init} - ... - args);`;
      result = nums.reduce((acc, x) => acc - x, init);
      expansion = nums.reduce((acc, x) => `(${acc} - ${x})`, String(init));
      emptyOk = true;
      emptyDesc = `Так → поверне init = ${init}`;
      callLine = `${fnName}(${nums.join(", ")})`;
      cppChecks = [
        {
          label: "binary_left_sub_run",
          expect: "compile_run",
          expectedStdout: `${nums.length} ${result} ${init}`,
          code: `#include <iostream>
template <class... Ts> int ${fnName}(Ts... args) { ${fnBody} }
int main() { std::cout << ${nums.length} << ' ' << ${callLine} << ' ' << ${fnName}(); }`
        }
      ];
    } else if (mode === "binary_right_sub") {
      fnName = "bright_sub";
      fnBody = `return (args - ... - ${init});`;
      result = nums.reduceRight((acc, x) => x - acc, init);
      expansion = nums.reduceRight((acc, x) => `(${x} - ${acc})`, String(init));
      emptyOk = true;
      emptyDesc = `Так → поверне init = ${init}`;
      callLine = `${fnName}(${nums.join(", ")})`;
      cppChecks = [
        {
          label: "binary_right_sub_run",
          expect: "compile_run",
          expectedStdout: `${nums.length} ${result} ${init}`,
          code: `#include <iostream>
template <class... Ts> int ${fnName}(Ts... args) { ${fnBody} }
int main() { std::cout << ${nums.length} << ' ' << ${callLine} << ' ' << ${fnName}(); }`
        }
      ];
    } else {
      fnName = "all_gt";
      fnBody = `return (... && (args > ${thr}));`;
      const allGt = nums.every((x) => x > thr);
      result = allGt ? 1 : 0;
      expansion = nums.slice(1).reduce((acc, x) => `(${acc} && (${x} > ${thr}))`, `(${nums[0]} > ${thr})`);
      emptyOk = true;
      emptyDesc = "Так → порожній unary `&&` дає `true` (1)";
      callLine = `${fnName}(${nums.join(", ")})`;
      cppChecks = [
        {
          label: "unary_and_empty_run",
          expect: "compile_run",
          expectedStdout: `${nums.length} ${result} 1`,
          code: `#include <iostream>
template <class... Ts> bool ${fnName}(Ts... args) { ${fnBody} }
int main() { std::cout << ${nums.length} << ' ' << ${callLine} << ' ' << ${fnName}(); }`
        }
      ];
    }

    const retType = mode === "unary_and_empty" ? "bool" : "int";
    const code = `template <class... Ts>
${retType} ${fnName}(Ts... args) {
  ${fnBody}
}

auto res = ${callLine};
// Також перевір: чи скомпілюється ${fnName}() ?`;

    return {
      genId: "q1_fold",
      topicId: "Q1",
      caseRef: "q1_fold",
      seed,
      title: "Розгортання виразів згортання (Fold Expressions)",
      prompt: "Запиши повне розгортання з дужками, значення `sizeof...(Ts)`, результат виклику та поведінку для порожнього пакета `()`.",
      code,
      tableHeaders: ["Питання", "Відповідь"],
      tableRows: [
        ["sizeof...(Ts)", String(nums.length)],
        ["Розгортання", expansion],
        ["Результат", mode === "unary_and_empty" ? `${result ? "true" : "false"} (${result})` : String(result)],
        [`${fnName}()`, emptyDesc]
      ],
      answerSummary: `sizeof=${nums.length} · ${expansion} = ${mode === "unary_and_empty" ? (result ? "true" : "false") : result} · empty: ${emptyOk ? "OK" : "diag"}`,
      steps: [
        `Кількість елементів у пакеті: \`sizeof...(Ts) = ${nums.length}\`.`,
        `Форма згортання \`${mode}\` розгортається як: \`${expansion}\`.`,
        `Покрокове обчислення дає \`${result}\`.`,
        `Для порожнього виклику \`${fnName}()\`: ${emptyDesc}.`
      ],
      pitfall: "Unary fold для `-`, `+`, `*` при порожньому пакеті — помилка компіляції; порожні значення мають лише `&&` (`true`), `||` (`false`), `,` (`void()`).",
      meta: {
        mode,
        nums,
        init,
        thr,
        sizeof: nums.length,
        result,
        emptyOk
      },
      cppChecks
    };
  }

  function makeQ1Box(seed) {
    const rng = mulberry32(seed * 3266489917 + 7);
    const v = randInt(rng, 2, 15);
    const variant = (seed - 1) % 3; // 0: doubled missing, 1: is_pos missing, 2: explicit instantiation
    const useAddItem = variant === 1;
    const explicitInst = variant === 2;

    const itemDef = useAddItem
      ? `struct Item {\n  int x;\n  Item operator+(const Item& o) const { return {x + o.x}; }\n};`
      : `struct Item {\n  int x;\n};`;

    const call1Expr = useAddItem ? `a.is_pos()` : `a.doubled()`;
    const call1Out = useAddItem ? (v > 0 ? "1" : "0") : String(v + v);
    const call1Type = useAddItem ? "bool" : "int";

    const badLine = explicitInst
      ? `template struct Box<Item>;   // (2)`
      : useAddItem
      ? `bool bad = b.is_pos();       // (2)`
      : `Item bad = b.doubled();      // (2)`;

    const badReason = explicitInst
      ? "Явне інстанціювання генерує ВСІ нешаблонні методи, включно з `doubled()` (`operator+` відсутній)."
      : useAddItem
      ? "`Item` має `operator+`, але НЕ має `operator>` — виклик `is_pos()` падає при інстанціюванні."
      : "`Item` не має `operator+` — виклик `doubled()` падає при інстанціюванні.";

    const goodLine = useAddItem
      ? `Item ok = b.doubled();       // (3)`
      : `Item ok = b.get();           // (3)`;

    const goodReason = useAddItem
      ? "`b.doubled()` використовує лише `operator+`, який є у `Item`; `is_pos()` ліниво НЕ інстанціюється."
      : "`b.get()` не потребує `operator+` чи `operator>`; невикликані методи ліниво НЕ інстанціюються.";

    const code = `template <class T>
struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
  bool is_pos() const { return value > T{}; }
};

${itemDef}

// Розглянь незалежно:
Box<int> a{${v}};
auto r1 = ${call1Expr};        // (1)

Box<Item> b{{${v}}};
${badLine}

Box<Item> c{{${v}}};
${goodLine}`;

    return {
      genId: "q1_box",
      topicId: "Q1",
      caseRef: "q1_box_1..3",
      seed,
      title: "Ліниве інстанціювання методів Box<T>",
      prompt: "Для незалежних фрагментів (1), (2), (3) визнач: чи скомпілюється код і чому (згадай ліниве / явне інстанціювання).",
      code,
      tableHeaders: ["Кейс", "Компілюється?", "Результат / причина"],
      tableRows: [
        ["(1)", "Так", `${call1Type} → ${call1Out}`],
        ["(2)", "Ні (diag)", badReason],
        ["(3)", "Так", goodReason]
      ],
      answerSummary: `(1) OK → ${call1Out} · (2) diag · (3) OK (ліниве інстанціювання)`,
      steps: [
        `(1) \`Box<int>\`: \`int\` підтримує обидва оператори, тому \`${call1Expr}\` повертає \`${call1Out}\`.`,
        `(2) ${badReason}`,
        `(3) ${goodReason}`
      ],
      pitfall: "Оголошення `Box<Item> c{{...}};` НЕ інстанціює тіла всіх методів класу — помилка виникає лише при виклику проблемного методу або при явному `template struct Box<Item>;`.",
      meta: {
        v,
        variant,
        useAddItem,
        explicitInst,
        call1Out,
        ok1: true,
        ok2: false,
        ok3: true
      },
      cppChecks: [
        {
          label: "q1_box_1",
          expect: "compile_run",
          expectedStdout: call1Out,
          code: `#include <iostream>
template <class T> struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
  bool is_pos() const { return value > T{}; }
};
int main() { Box<int> a{${v}}; std::cout << ${call1Expr}; }`
        },
        {
          label: "q1_box_2_diag",
          expect: "diagnostic",
          code: `template <class T> struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
  bool is_pos() const { return value > T{}; }
};
${itemDef}
${explicitInst ? "template struct Box<Item>;\nint main() {}" : `int main() {\n  Box<Item> b{{${v}}};\n  ${badLine}\n  (void)bad;\n}`}`
        },
        {
          label: "q1_box_3",
          expect: "compile_run",
          expectedStdout: String(useAddItem ? v + v : v),
          code: `#include <iostream>
template <class T> struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
  bool is_pos() const { return value > T{}; }
};
${itemDef}
int main() {
  Box<Item> c{{${v}}};
  ${useAddItem ? "Item ok = c.doubled();" : "Item ok = c.get();"}
  std::cout << ok.x;
}`
        }
      ]
    };
  }

  function makeQ2OverloadTraits(seed) {
    const rng = mulberry32(seed * 1597334677 + 11);
    const k = randInt(rng, 2, 12);
    const d = (randInt(rng, 1, 9) + 0.5).toFixed(1);
    const mode = (seed - 1) % 3;
    const tagCode = mode === 0
      ? `Tag<int>::v`
      : mode === 1
      ? `Tag<double*>::v`
      : `Tag<const int*>::v`;
    const tagVal = mode === 0 ? 3 : mode === 1 ? 2 : 4;
    const code = `template <class T> struct Tag { static constexpr int v = 1; };
template <class T> struct Tag<T*> { static constexpr int v = 2; };
template <> struct Tag<int> { static constexpr int v = 3; };
template <> struct Tag<const int*> { static constexpr int v = 4; };

int pick(int) { return 10; }
template <class T> int pick(T) { return 20; }
template <class T> int pick(T*) { return 30; }

// (1) ${tagCode}
// (2) pick(${k})
// (3) pick(${d})
// (4) pick(&x)   // int x = ${k};`;
    return {
      genId: "q2_overload_traits",
      topicId: "Q2",
      caseRef: "q2_traits q2_overloads",
      seed,
      title: "Спеціалізація traits і вибір перевантаження",
      prompt: "Визнач значення (1) та яке перевантаження обере компілятор у (2)–(4).",
      code,
      tableHeaders: ["Рядок", "Результат", "Причина"],
      tableRows: [
        ["(1)", String(tagVal), mode === 0 ? "повна спеціалізація Tag<int>" : mode === 1 ? "часткова спеціалізація Tag<T*>" : "повна спеціалізація Tag<const int*>"],
        ["(2)", "10", "нешаблонна pick(int) перемагає шаблон при exact match"],
        ["(3)", "20", "шаблон pick<double> дає exact match (краще за double→int)"],
        ["(4)", "30", "шаблон pick(T*) вужчий за pick(T)"]
      ],
      answerSummary: `(1) ${tagVal} · (2) 10 · (3) 20 · (4) 30`,
      steps: [
        `(1) \`${tagCode}\` → \`${tagVal}\` (пріоритет: повна > часткова > первинний).`,
        `(2) \`pick(${k})\`: exact match у обох → виграє нешаблонна (\`10\`).`,
        `(3) \`pick(${d})\`: exact match у шаблону \`double\` (\`20\`).`,
        `(4) \`pick(&x)\`: частковий порядок обирає \`pick(T*)\` (\`30\`).`
      ],
      pitfall: "Думаючи, що нешаблонна завжди виграє, обрати `10` для `pick(double)`.",
      meta: { mode, k, d: Number(d), tagVal, out: `${tagVal} 10 20 30` },
      cppChecks: [
        {
          label: "q2_run",
          expect: "compile_run",
          expectedStdout: `${tagVal} 10 20 30`,
          code: `#include <iostream>
template <class T> struct Tag { static constexpr int v = 1; };
template <class T> struct Tag<T*> { static constexpr int v = 2; };
template <> struct Tag<int> { static constexpr int v = 3; };
template <> struct Tag<const int*> { static constexpr int v = 4; };
int pick(int) { return 10; }
template <class T> int pick(T) { return 20; }
template <class T> int pick(T*) { return 30; }
int main() {
  int x = ${k};
  std::cout << ${tagCode} << ' ' << pick(${k}) << ' ' << pick(${d}) << ' ' << pick(&x);
}`
        }
      ]
    };
  }

  function makeQ3Concepts(seed) {
    const rng = mulberry32(seed * 2038074743 + 19);
    const n = randInt(rng, 2, 9);
    const neg = -randInt(rng, 1, 9);
    const mode = (seed - 1) % 3;
    const callCode = mode === 0
      ? `pick(${neg})`
      : mode === 1
      ? `pick(${n}u)`
      : `pick(${n}.5)`;
    const callRes = mode === 0 ? 2 : mode === 1 ? 1 : 0;
    const reason = mode === 0
      ? "signed_integral поглинає integral"
      : mode === 1
      ? "unsigned не задовольняє signed_integral → обирається integral"
      : "double не задовольняє integral → необмежений шаблон";
    const code = `template <class T> concept Clearable = requires(T& x) { x.clear(); };
template <class T> int pick(T) { return 0; }
template <std::integral T> int pick(T) { return 1; }
template <std::signed_integral T> int pick(T) { return 2; }

// (1) ${callCode}
// (2) Clearable<std::vector<int>>
// (3) Clearable<int>`;
    return {
      genId: "q3_concepts",
      topicId: "Q3",
      caseRef: "q3_concepts q3_clearable",
      seed,
      title: "Концепції: subsumption і Clearable",
      prompt: "Визнач, яке перевантаження обере (1), і значення концепції для (2) та (3).",
      code,
      tableHeaders: ["Рядок", "Результат", "Причина"],
      tableRows: [
        ["(1)", String(callRes), reason],
        ["(2)", "true (1)", "vector має не-const метод clear()"],
        ["(3)", "false (0)", "int не має методу clear()"]
      ],
      answerSummary: `(1) ${callRes} · (2) 1 · (3) 0`,
      steps: [
        `(1) \`${callCode}\` → \`${callRes}\`: ${reason}.`,
        "(2) `std::vector<int>` підтримує `x.clear()` → `true`.",
        "(3) `int` не має `x.clear()` → `false`."
      ],
      pitfall: "Передати `const T&` у `Clearable` — тоді навіть `Clearable<std::vector<int>>` стане `false`.",
      meta: { mode, n, neg, callRes, out: `${callRes} 1 0` },
      cppChecks: [
        {
          label: "q3_run",
          expect: "compile_run",
          expectedStdout: `${callRes} 1 0`,
          code: `#include <concepts>
#include <iostream>
#include <vector>
template <class T> concept Clearable = requires(T& x) { x.clear(); };
template <class T> int pick(T) { return 0; }
template <std::integral T> int pick(T) { return 1; }
template <std::signed_integral T> int pick(T) { return 2; }
int main() {
  std::cout << ${callCode} << ' ' << Clearable<std::vector<int>> << ' ' << Clearable<int>;
}`
        }
      ]
    };
  }

  function makeQ4OopCasts(seed) {
    const rng = mulberry32(seed * 2654435761 + 29);
    const valB = randInt(rng, 1, 9);
    const valD = valB + randInt(rng, 1, 9);
    const mode = (seed - 1) % 3;
    const diagLine = mode === 0
      ? `class Priv : private Base {}; Priv pv; Base* p_bad = &pv;`
      : mode === 1
      ? `Base b0; Derived* d_bad = &b0;`
      : `struct Abs { virtual ~Abs() = default; virtual void g() = 0; }; Abs a;`;
    const diagReason = mode === 0
      ? "private успадкування забороняє неявний upcast"
      : mode === 1
      ? "неявний downcast заборонений"
      : "не можна створити об’єкт абстрактного класу";
    const code = `struct Base {
  virtual ~Base() = default;
  virtual int f() const { return ${valB}; }
};
struct Derived : Base {
  int f() const override { return ${valD}; }
};

Derived d;
Base b_slice = d;       // (1) slicing
const Base& b_ref = d;  // (2) ref upcast
// (3) ${diagLine}`;
    return {
      genId: "q4_oop_casts",
      topicId: "Q4",
      caseRef: "q4_a4 q4_b1 q4_b2",
      seed,
      title: "Перетворення в ООП, slicing і diag",
      prompt: "Визнач значення `b_slice.f()`, `b_ref.f()` і чи скомпілюється рядок (3).",
      code,
      tableHeaders: ["Рядок", "Коректне?", "Результат / причина"],
      tableRows: [
        ["(1)", "Так", `${valB} (slicing: скопійовано лише Base)`],
        ["(2)", "Так", `${valD} (динамічна диспетчеризація через посилання)`],
        ["(3)", "Ні (diag)", diagReason]
      ],
      answerSummary: `(1) ${valB} · (2) ${valD} · (3) diag`,
      steps: [
        `(1) \`Base b_slice = d;\` відсікає \`Derived\` → \`vptr\` вказує на \`Base\` → \`${valB}\`.`,
        `(2) \`const Base& b_ref = d;\` зберігає поліморфізм → \`${valD}\`.`,
        `(3) Помилка компіляції: ${diagReason}.`
      ],
      pitfall: "Думаючи про `virtual`, очікувати `${valD}` навіть після копіювання за значенням.",
      meta: { valB, valD, mode },
      cppChecks: [
        {
          label: "q4_slice_ref",
          expect: "compile_run",
          expectedStdout: `${valB} ${valD}`,
          code: `#include <iostream>
struct Base {
  virtual ~Base() = default;
  virtual int f() const { return ${valB}; }
};
struct Derived : Base {
  int f() const override { return ${valD}; }
};
int main() {
  Derived d;
  Base b_slice = d;
  const Base& b_ref = d;
  std::cout << b_slice.f() << ' ' << b_ref.f();
}`
        },
        {
          label: "q4_diag",
          expect: "diagnostic",
          code: `struct Base { virtual ~Base() = default; virtual int f() const { return ${valB}; } };
struct Derived : Base { int f() const override { return ${valD}; } };
int main() { ${diagLine} }`
        }
      ]
    };
  }

  function makeQ5VtableCalls(seed) {
    const rng = mulberry32(seed * 19349663 + 41);
    const db = randInt(rng, 1, 5);
    const dd = db + randInt(rng, 2, 6);
    const offB = randInt(rng, 10, 20);
    const offD = offB + randInt(rng, 10, 20);
    const rVirt = db + offD;
    const rQual = db + offB;
    const code = `struct Base {
  virtual ~Base() = default;
  virtual int f(int x = ${db}) const { return x + ${offB}; }
  int g() const { return 1; }
};
struct Derived : Base {
  int f(int x = ${dd}) const override { return x + ${offD}; }
  int g() const { return 2; }
};

Derived d;
Base* bp = &d;
// (1) bp->f()       (2) bp->g()       (3) bp->Base::f()`;
    return {
      genId: "q5_vtable_calls",
      topicId: "Q5",
      caseRef: "q5_calls",
      seed,
      title: "Віртуальні виклики та default args",
      prompt: "Запиши точний результат викликів (1), (2), (3) через вказівник `Base* bp = &d;`.",
      code,
      tableHeaders: ["Виклик", "Значення", "Механізм"],
      tableRows: [
        ["(1) bp->f()", String(rVirt), `тіло Derived (+${offD}), default arg із Base (x=${db})`],
        ["(2) bp->g()", "1", "невіртуальна — статично Base::g()"],
        ["(3) bp->Base::f()", String(rQual), `явна кваліфікація обходить vtable (${db}+${offB})`]
      ],
      answerSummary: `${rVirt} 1 ${rQual}`,
      steps: [
        `(1) Динамічне тіло \`Derived::f\` отримує статичний аргумент \`${db}\` з \`Base\` → \`${rVirt}\`.`,
        "(2) `g()` не віртуальна → прив’язка за статичним типом `Base*` → `1`.",
        `(3) \`bp->Base::f()\` викликає \`Base\` напряму → \`${rQual}\`.`
      ],
      pitfall: "Взяти default argument `${dd}` із `Derived` замість `${db}` із `Base`.",
      meta: { db, dd, offB, offD, rVirt, rQual },
      cppChecks: [
        {
          label: "q5_run",
          expect: "compile_run",
          expectedStdout: `${rVirt} 1 ${rQual}`,
          code: `#include <iostream>
struct Base {
  virtual ~Base() = default;
  virtual int f(int x = ${db}) const { return x + ${offB}; }
  int g() const { return 1; }
};
struct Derived : Base {
  int f(int x = ${dd}) const override { return x + ${offD}; }
  int g() const { return 2; }
};
int main() { Derived d; Base* bp = &d; std::cout << bp->f() << ' ' << bp->g() << ' ' << bp->Base::f(); }`
        }
      ]
    };
  }

  function makeQ6LifetimeTrace(seed) {
    const rng = mulberry32(seed * 374761393 + 53);
    const pool = ["A", "B", "C", "J", "K", "M", "X", "Y"];
    const c1 = pool[randInt(rng, 0, pool.length - 1)];
    let c2 = pool[randInt(rng, 0, pool.length - 1)];
    if (c2 === c1) c2 = pool[(pool.indexOf(c1) + 1) % pool.length];
    const flip = (seed % 2) === 0;
    const initList = flip ? `b('${c2}'), a('${c1}')` : `a('${c1}'), b('${c2}')`;
    const trace = `+${c1}+${c2}P~-${c2}-${c1}`;
    const code = `struct Part {
  char id;
  explicit Part(char c) : id(c) { std::cout << '+' << id; }
  ~Part() { std::cout << '-' << id; }
};
struct Pair {
  Part a, b;
  Pair() : ${initList} { std::cout << 'P'; }
  ~Pair() { std::cout << '~'; }
};
int main() { Pair p; }`;
    return {
      genId: "q6_lifetime_trace",
      topicId: "Q6",
      caseRef: "q6_trace",
      seed,
      title: "Трасування порядку ctor / dtor",
      prompt: "Запиши точний рядок виводу під час створення та знищення `Pair p;`.",
      code,
      tableHeaders: ["Етап", "Вивід"],
      tableRows: [
        ["Конструювання полів (порядок оголошення a, b)", `+${c1}+${c2}`],
        ["Тіло Pair()", "P"],
        ["Тіло ~Pair()", "~"],
        ["Знищення полів (зворотний порядок b, a)", `-${c2}-${c1}`]
      ],
      answerSummary: trace,
      steps: [
        `Поле \`a\` оголошене першим → \`+${c1}\`, потім \`b\` → \`+${c2}\` (попри список ініціалізації!).`,
        "Далі тіло конструктора → `P`.",
        "При виході з області видимості: тіло `~Pair()` → `~`, потім `~b` → `-" + c2 + "`, потім `~a` → `-" + c1 + "`."
      ],
      pitfall: "Орієнтуватися на порядок у member initializer list замість порядку оголошення членів у класі.",
      meta: { c1, c2, flip, trace },
      cppChecks: [
        {
          label: "q6_run",
          expect: "compile_run",
          expectedStdout: trace,
          code: `#include <iostream>
struct Part {
  char id;
  explicit Part(char c) : id(c) { std::cout << '+' << id; }
  ~Part() { std::cout << '-' << id; }
};
struct Pair {
  Part a, b;
  Pair() : ${initList} { std::cout << 'P'; }
  ~Pair() { std::cout << '~'; }
};
int main() { Pair p; (void)p; }`
        }
      ]
    };
  }

  function makeQ7SmartPtrs(seed) {
    const rng = mulberry32(seed * 668265263 + 67);
    const val = randInt(rng, 5, 49);
    const extraCopies = randInt(rng, 1, 2);
    const countAfterCopy = 1 + extraCopies;
    const countAfterReset = extraCopies;
    const code = `auto u = std::make_unique<int>(${val});
int* obs = u.get();
auto moved = std::move(u);
// (1) u == nullptr ?   *obs == ?

auto s = std::make_shared<int>(${val});
std::weak_ptr<int> w = s;
${extraCopies === 2 ? "auto t1 = s; auto t2 = s;" : "auto t1 = s;"}
// (2) s.use_count() == ?
s.reset();
// (3) s.use_count() == ?   w.lock() non-empty ?
${extraCopies === 2 ? "t1.reset(); t2.reset();" : "t1.reset();"}
// (4) w.lock() non-empty ?   w.expired() ?`;
    return {
      genId: "q7_smart_ptrs",
      topicId: "Q7",
      caseRef: "q7_states q7_weak",
      seed,
      title: "Стани unique_ptr / shared_ptr / weak_ptr",
      prompt: "Запиши стани вказівників і лічильники `use_count()` на кроках (1)–(4).",
      code,
      tableHeaders: ["Крок", "Стан / значення"],
      tableRows: [
        ["(1)", `u==nullptr (1), *obs==${val} (валідний!)`],
        ["(2)", `use_count() == ${countAfterCopy} (weak_ptr не рахується)`],
        ["(3)", `t1.use_count() == ${countAfterReset}, w.lock() непорожній (1)`],
        ["(4)", "w.lock() порожній (0), w.expired() == true (1)"]
      ],
      answerSummary: `1 ${val} ${countAfterCopy} ${countAfterReset} 1 0 1`,
      steps: [
        `(1) \`std::move(u)\` передає володіння, не рухаючи \`int(${val})\` у купі — \`obs\` залишається валідним.`,
        `(2) Сильних власників: \`${countAfterCopy}\` (\`weak_ptr\` не входить у \`use_count()\`).`,
        `(3) Після \`s.reset()\` ще є \`${countAfterReset}\` сильний власник(и), тож \`w.lock()\` непорожній.`,
        "(4) Після скидання всіх сильних власників об’єкт знищено, `w.expired() == true`."
      ],
      pitfall: "Вважати `obs` невалідним після `std::move(u)` або додавати `weak_ptr` до `use_count()`.",
      meta: { val, extraCopies, countAfterCopy, countAfterReset },
      cppChecks: [
        {
          label: "q7_run",
          expect: "compile_run",
          expectedStdout: `1 ${val} ${countAfterCopy} ${countAfterReset} 1 0 1`,
          code: `#include <iostream>
#include <memory>
int main() {
  auto u = std::make_unique<int>(${val});
  int* obs = u.get();
  auto moved = std::move(u);
  auto s = std::make_shared<int>(${val});
  std::weak_ptr<int> w = s;
  ${extraCopies === 2 ? "auto t1 = s; auto t2 = s;" : "auto t1 = s;"}
  auto c1 = s.use_count();
  s.reset();
  auto c2 = t1.use_count();
  auto l1 = static_cast<bool>(w.lock());
  ${extraCopies === 2 ? "t1.reset(); t2.reset();" : "t1.reset();"}
  auto l2 = static_cast<bool>(w.lock());
  std::cout << (u == nullptr) << ' ' << *obs << ' ' << c1 << ' ' << c2 << ' ' << l1 << ' ' << l2 << ' ' << w.expired();
}`
        }
      ]
    };
  }

  function makeQ8VocabTypes(seed) {
    const rng = mulberry32(seed * 982451653 + 71);
    const hasVal = (seed % 2) === 1;
    const defVal = randInt(rng, 10, 30);
    const realVal = randInt(rng, 1, 9);
    const trim = randInt(rng, 1, 3);
    const str = "modern";
    const sliced = str.slice(0, str.length - trim);
    const vIdx = seed % 3;
    const vInit = vIdx === 0 ? `${realVal}` : vIdx === 1 ? `${realVal}.5` : `'Z'`;
    const optOut = hasVal ? realVal : defVal;
    const code = `std::optional<int> o${hasVal ? `{${realVal}}` : "{}"};
std::variant<int, double, char> v = ${vInit};
std::string_view sv = "${str}";
sv.remove_suffix(${trim});

// (1) o.value_or(${defVal})
// (2) v.index()
// (3) sv   (обережно: чи гарантований '\\0' після sv.data()?)`;
    return {
      genId: "q8_vocab_types",
      topicId: "Q8",
      caseRef: "",
      seed,
      title: "Стан optional, variant, string_view",
      prompt: "Визнач значення (1), (2), (3) та поясни поведінку null-terminator у `sv`.",
      code,
      tableHeaders: ["Вираз", "Результат"],
      tableRows: [
        ["(1) o.value_or(" + defVal + ")", String(optOut)],
        ["(2) v.index()", String(vIdx)],
        ["(3) sv", `${sliced} (size=${sliced.length}, НЕ гарантує '\\0'!)`]
      ],
      answerSummary: `${optOut} ${vIdx} ${sliced}`,
      steps: [
        `(1) \`o\` ${hasVal ? `містить ${realVal}` : "порожній"} → \`value_or(${defVal})\` дає \`${optOut}\`.`,
        `(2) Активна альтернатива \`${vInit}\` має 0-базний індекс \`${vIdx}\`.`,
        `(3) \`remove_suffix(${trim})\` лише зменшує \`size()\`, тому \`sv\` = \`"${sliced}"\`, але байт за кінцем не \`'\\0'\`.`
      ],
      pitfall: "Передавати `sv.data()` у C-функцію `printf(\"%s\", ...)` після `remove_suffix`.",
      meta: { hasVal, defVal, realVal, trim, vIdx, optOut, sliced },
      cppChecks: [
        {
          label: "q8_run",
          expect: "compile_run",
          expectedStdout: `${optOut} ${vIdx} ${sliced}`,
          code: `#include <iostream>
#include <optional>
#include <string_view>
#include <variant>
int main() {
  std::optional<int> o${hasVal ? `{${realVal}}` : "{}"};
  std::variant<int, double, char> v = ${vInit};
  std::string_view sv = "${str}";
  sv.remove_suffix(${trim});
  std::cout << o.value_or(${defVal}) << ' ' << v.index() << ' ' << sv;
}`
        }
      ]
    };
  }

  function makeQ9VectorState(seed) {
    const rng = mulberry32(seed * 1234567891 + 83);
    const cap = randInt(rng, 8, 16);
    const pushes = randInt(rng, 3, 5);
    const resizeTo = pushes + randInt(rng, 1, 2);
    const szAfterPop = resizeTo - 1;
    const dtors = 1 + szAfterPop; // 1 from pop_back + remaining in clear()
    const code = `std::vector<int> v;
v.reserve(${cap});
// ${pushes}x emplace_back(...)
int* p = &v[0];
v.resize(${resizeTo});     // (no realloc since ${resizeTo} <= ${cap})
v.pop_back();
// (1) v.size() == ?   p valid ?
v.clear();
// (2) v.size() == ?   v.capacity() >= ${cap} ?
// (3) Скільки деструкторів у pop_back() + clear()?`;
    return {
      genId: "q9_vector_state",
      topicId: "Q9",
      caseRef: "q9_vector",
      seed,
      title: "vector: size, capacity, clear() і вказівники",
      prompt: "Визнач `size()`, дійсність `p`, стан `capacity()` після `clear()` та сумарну кількість знищень.",
      code,
      tableHeaders: ["Крок", "Значення"],
      tableRows: [
        ["(1) після pop_back()", `size=${szAfterPop}, p валідний (${resizeTo} <= ${cap})`],
        ["(2) після clear()", `size=0, capacity >= ${cap} (резерв збережено)`],
        ["(3) деструктори", `${dtors} (1 у pop_back + ${szAfterPop} у clear)`]
      ],
      answerSummary: `${szAfterPop} 1 0 1`,
      steps: [
        `Після \`resize(${resizeTo})\` маємо \`${resizeTo}\` живих елементів (без релокації, бо \`${resizeTo} <= ${cap}\`).`,
        `\`pop_back()\` знищує 1 елемент → \`size=${szAfterPop}\`, вказівник \`p\` залишається валідним.`,
        `\`clear()\` знищує решту \`${szAfterPop}\` елементів (\`size=0\`), але НЕ зменшує \`capacity\`.`,
        `Сумарно знищено \`1 + ${szAfterPop} = ${dtors}\` об’єктів.`
      ],
      pitfall: "Думаючи, що `clear()` звільняє пам’ять, очікувати `capacity() == 0`.",
      meta: { cap, pushes, resizeTo, szAfterPop, dtors },
      cppChecks: [
        {
          label: "q9_run",
          expect: "compile_run",
          expectedStdout: `${szAfterPop} 1 0 1`,
          code: `#include <iostream>
#include <vector>
int main() {
  std::vector<int> v;
  v.reserve(${cap});
  for (int i = 0; i < ${pushes}; ++i) v.emplace_back(i);
  int* p = &v[0];
  v.resize(${resizeTo});
  v.pop_back();
  auto sz1 = v.size();
  auto valid = (p == &v[0]);
  v.clear();
  std::cout << sz1 << ' ' << valid << ' ' << v.size() << ' ' << (v.capacity() >= ${cap});
}`
        }
      ]
    };
  }

  function makeQ10RangesPipe(seed) {
    const rng = mulberry32(seed * 32416190071 + 97);
    const start = randInt(rng, 1, 5);
    const len = 6;
    const nums = Array.from({ length: len }, (_, i) => start + i);
    const mult = randInt(rng, 2, 4);
    const takeN = randInt(rng, 2, 3);
    const isEven = (seed % 2) === 1;
    const outArr = nums
      .filter((x) => (isEven ? x % 2 === 0 : x % 2 !== 0))
      .map((x) => x * mult)
      .slice(0, takeN);
    const outStr = outArr.join(" ");
    const predCode = isEven ? "x % 2 == 0" : "x % 2 != 0";
    const code = `std::vector<int> v{${nums.join(", ")}};
auto pipe = v
  | std::views::filter([](int x) { return ${predCode}; })
  | std::views::transform([](int x) { return x * ${mult}; })
  | std::views::take(${takeN});

for (int x : pipe) std::cout << x << ' ';`;
    return {
      genId: "q10_ranges_pipe",
      topicId: "Q10",
      caseRef: "q10_ranges",
      seed,
      title: "Лінивий конвеєр std::views",
      prompt: "Запиши точний вивід конвеєра і вкажи, чи створюється проміжний `std::vector`.",
      code,
      tableHeaders: ["Етап", "Елементи"],
      tableRows: [
        ["Вхід", nums.join(" ")],
        [`filter(${predCode})`, nums.filter((x) => (isEven ? x % 2 === 0 : x % 2 !== 0)).join(" ")],
        [`transform(*${mult}) + take(${takeN})`, outStr],
        ["Проміжні алокації", "0 (лінивий конвеєр)"]
      ],
      answerSummary: outStr,
      steps: [
        `\`filter\` залишає елементи з \`${predCode}\`.`,
        `\`transform\` множить кожен на \`${mult}\`.`,
        `\`take(${takeN})\` зупиняє ітерування після перших \`${takeN}\` елементів → \`${outStr}\`.`
      ],
      pitfall: "Уявляти, що `views::filter` копіює елементи в новий вектор перед `transform`.",
      meta: { nums, mult, takeN, isEven, outArr },
      cppChecks: [
        {
          label: "q10_run",
          expect: "compile_run",
          expectedStdout: outStr,
          code: `#include <iostream>
#include <ranges>
#include <vector>
int main() {
  std::vector<int> v{${nums.join(", ")}};
  auto pipe = v
    | std::views::filter([](int x) { return ${predCode}; })
    | std::views::transform([](int x) { return x * ${mult}; })
    | std::views::take(${takeN});
  for (int x : pipe) std::cout << x << ' ';
}`
        }
      ]
    };
  }

  const CPP_GEN = {
    mulberry32,
    GENERATORS: [
      { id: "q1_deduction", topicId: "Q1", title: "q1_deduction — Виведення T", generate: makeQ1Deduction },
      { id: "q1_fold", topicId: "Q1", title: "q1_fold — Fold Expressions", generate: makeQ1Fold },
      { id: "q1_box", topicId: "Q1", title: "q1_box — Ліниве інстанціювання", generate: makeQ1Box },
      { id: "q2_overload_traits", topicId: "Q2", title: "q2_overload_traits — Traits & overloads", generate: makeQ2OverloadTraits },
      { id: "q3_concepts", topicId: "Q3", title: "q3_concepts — Subsumption & Clearable", generate: makeQ3Concepts },
      { id: "q4_oop_casts", topicId: "Q4", title: "q4_oop_casts — Slicing & diag", generate: makeQ4OopCasts },
      { id: "q5_vtable_calls", topicId: "Q5", title: "q5_vtable_calls — vtable & default args", generate: makeQ5VtableCalls },
      { id: "q6_lifetime_trace", topicId: "Q6", title: "q6_lifetime_trace — Порядок ctor/dtor", generate: makeQ6LifetimeTrace },
      { id: "q7_smart_ptrs", topicId: "Q7", title: "q7_smart_ptrs — unique/shared/weak", generate: makeQ7SmartPtrs },
      { id: "q8_vocab_types", topicId: "Q8", title: "q8_vocab_types — optional/variant/sv", generate: makeQ8VocabTypes },
      { id: "q9_vector_state", topicId: "Q9", title: "q9_vector_state — size/capacity/clear", generate: makeQ9VectorState },
      { id: "q10_ranges_pipe", topicId: "Q10", title: "q10_ranges_pipe — Lazy views", generate: makeQ10RangesPipe }
    ],
    byId(id) {
      return this.GENERATORS.find((g) => g.id === id) || null;
    }
  };

  if (root) root.CPP_GEN = CPP_GEN;
  if (typeof module !== "undefined" && module.exports) module.exports = CPP_GEN;
})(typeof window !== "undefined" ? window : globalThis);
