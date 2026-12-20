(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q3.js");

  const notes = [
    {
      id: "q3-n1",
      topicId: "Q3",
      caseRef: "q3_concepts",
      title: "Концепції та вирази requires (C++20)",
      summary:
        "Раніше, якщо ти передав у шаблон невідповідний тип, компілятор викидав кілометрові помилки десь глибоко всередині коду. **Концепція (`concept`)** — це іменована перевірка під час компіляції, яка одразу описує: «цей шаблон приймає лише типи, що вміють робити ось це».",
      sections: [
        {
          heading: "1. Дві ролі слова requires",
          text:
            "Слово `requires` у C++20 буває у двох різних місцях. **Requires-clause** стоїть після `template<...>` або після списку параметрів функції й просто каже: «цей шаблон доступний, якщо умова праворуч істинна». **Requires-expression** виглядає як `requires(T& x) { ... }` і перевіряє, чи **взагалі компілюються** перелічені операції для типу `T`. Коли обидва стоять підряд (`requires requires`), це валідно, хоча краще винести умову в іменований `concept`.",
          code: `template <class T>
concept Clearable = requires(T& x) {
  x.clear(); // чи скомпілюється виклик clear() на не-const об’єкті?
};

template <Clearable T>
void wipe(T& c) { c.clear(); }`,
          note: "Зверни увагу на `T& x` (не `const T& x`): метод `clear()` змінює контейнер, тому на `const`-об’єкті перевірка дасть `false`!"
        },
        {
          heading: "2. Найголовніша пастка: проста vs вкладена вимога",
          text:
            "Усередині `requires { ... }` є 4 види вимог: **проста** (`x.clear();` — перевіряє лише синтаксис), **типова** (`typename T::value_type;` — чи існує тип), **складена** (`{ x.size() } -> std::convertible_to<std::size_t>;` — синтаксис + обмеження типу результату через **концепцію**) і **вкладена** (`requires умова;` — перевіряє, що значення умови саме `true`). Якщо написати `std::is_integral_v<T>;` без внутрішнього `requires`, перевірка буде **завжди істинною**, навіть для `double`, бо сам вираз компілюється!",
          code: `// ПОГАНО: true навіть для double!
template <class T> concept Bad  = requires { std::is_integral_v<T>; };
// ДОБРЕ: перевіряє саме булеве значення true
template <class T> concept Good = requires { requires std::is_integral_v<T>; };
// Складена: праворуч від -> МОЖЕ БУТИ ЛИШЕ КОНЦЕПЦІЯ (не тип!)
template <class T> concept Sized = requires(const T& x) {
  { x.size() } -> std::convertible_to<std::size_t>;
};`,
          note: "Запам’ятай 2 помилки: забути внутрішнє `requires` перед `bool`-умовою і написати `-> std::size_t` замість концепції."
        }
      ],
      codeExample: `#include <concepts>
#include <iostream>
#include <string>
#include <vector>

template <class T>
concept Clearable = requires(T& x) {
  x.clear();
};

template <Clearable T>
void wipe(T& c) { c.clear(); }

int main() {
  std::vector<int> v{1, 2, 3};
  wipe(v);
  static_assert(Clearable<std::string>);
  static_assert(!Clearable<int>);
  std::cout << v.size();
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "0"
      },
      pitfalls: [
        "Написати `requires (T x) { std::is_integral_v<T>; }` — це **проста** вимога, яка перевіряє лише, що вираз компілюється (а він завжди компілюється!), НЕ що він `true`! Треба вкладена вимога: `requires std::is_integral_v<T>;`.",
        "Забути, що `-> int` у compound requirement синтаксично невалідно — праворуч має бути **концепція** (`-> std::same_as<int>`)."
      ],
      checklist: [
        "Розрізняю `requires`-clause і `requires`-expression.",
        "Вмію написати `Clearable` та перевірити `static_assert(Clearable<...>)`.",
        "Пояснюю різницю між `x > 0;` і `requires x > 0;` всередині `requires`-виразу."
      ],
      source: "lec33 S2–S16"
    },
    {
      id: "q3-n2",
      topicId: "Q3",
      caseRef: "q3_clearable",
      title: "Обмежені перевантаження та subsumption",
      summary:
        "Якщо для одного й того самого виклику підходять і обмежений концепцією шаблон, і звичайний необмежений — виграє **обмежений**. А коли підходять два обмежені, компілятор намагається довести, який із них **вужчий (subsumption — поглинання)**.",
      sections: [
        {
          heading: "1. Як працює поглинання (subsumption)",
          text:
            "Правило логічне й просте: `A && B` вимагає більше, ніж просто `A`, тому `A && B` **поглинає** (перемагає) `A`. А `A` своєю чергою перемагає `A || B`. Наприклад, стандартна `std::signed_integral<T>` усередині визначена як `std::integral<T> && ...`, тож для `-5` виграє саме вона, а не загальніша `std::integral<T>`.",
          code: `template <class T>                 int pick(T) { return 0; }
template <std::integral T>         int pick(T) { return 1; }
template <std::signed_integral T>  int pick(T) { return 2; }
// pick(1.5) → 0,  pick(5u) → 1,  pick(-5) → 2`,
          note: "Якщо жодна з двох концепцій не включає іншу — буде помилка неоднозначності (ambiguous overload)."
        },
        {
          heading: "2. Чому сирі type_traits (std::is_*_v) НЕ поглинаються",
          text:
            "Компілятор розкладає логічні формули лише для **іменованих концепцій**. Два сирі вирази `std::is_integral_v<T>` та `std::is_integral_v<T> && std::is_signed_v<T>` для нього непрозорі й незрівнянні — тому виклик `f(5)` дасть помилку неоднозначності!",
          code: `// ПОМИЛКА на f(5): сирі traits не порівнюються через subsumption!
// requires std::is_integral_v<T>
// requires (std::is_integral_v<T> && std::is_signed_v<T>)`,
          note: "Для пакетів аргументів у C++20 використовуй fold expression: `requires (C<Ts> && ...)`."
        }
      ],
      codeExample: `#include <concepts>
#include <iostream>

template <class T> int pick(T) { return 0; }
template <std::integral T> int pick(T) { return 1; }
template <std::signed_integral T> int pick(T) { return 2; }

int main() {
  std::cout << pick(1.5) << pick(5u) << pick(-5);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "012"
      },
      pitfalls: [
        "Використовувати два різні сирі `type_traits` замість `concept` і дивуватися помилці `ambiguous overload`.",
        "Писати `std::integral<T>` в обох `requires` із різним синтаксисом (напр., дублювати визначення замість посилання на одну концепцію)."
      ],
      checklist: [
        "Знаю порядок пріоритетів: `C1 && C2` > `C1` > `C1 || C2` > необмежений.",
        "Пояснюю, чому subsumption потребує іменованих концепцій.",
        "Пишу прості концепції на базі `<concepts>` та `requires`."
      ],
      source: "lec33 S4, S11, S28–S34"
    }
  ];

  const rules = [
    {
      id: "q3-r1",
      topicId: "Q3",
      title: "Вкладена вимога vs проста вимога",
      prompt: "Чому `requires (T) { std::is_integral_v<T>; }` істинна для `double`?",
      rule: "Проста вимога перевіряє тільки **коректність синтаксису** (вираз компілюється), а не його булеве значення. Щоб перевірити `true`, потрібен префікс `requires` (nested requirement).",
      code: `// WRONG: true for double!
template <class T> concept Bad = requires { std::is_integral_v<T>; };
// OK:
template <class T> concept Good = requires { requires std::is_integral_v<T>; };`,
      pitfall: "Найчастіша помилка при написанні концепцій на папері.",
      source: "lec33 S14–S20"
    },
    {
      id: "q3-r2",
      topicId: "Q3",
      title: "Складена вимога (compound requirement)",
      prompt: "Як у `requires`-виразі перевірити тип результату `t.size()`?",
      rule: "Синтаксис `{ expr } -> Concept;` — праворуч може бути лише концепція, у яку першим аргументом підставиться `decltype((expr))`.",
      code: `template <class T>
concept Sized = requires(const T& t) {
  { t.size() } -> std::convertible_to<std::size_t>;
};`,
      pitfall: "Писати `{ t.size() } -> std::size_t;` — синтаксична помилка.",
      source: "lec33 S16–S20"
    },
    {
      id: "q3-r3",
      topicId: "Q3",
      title: "Правило subsumption",
      prompt: "Яке перевантаження обере компілятор між `requires A<T>` і `requires A<T> && B<T>`?",
      rule: "`A<T> && B<T>` поглинає (subsumes) `A<T>`, тому воно більш обмежене й виграє. Але лише якщо `A` і `B` — іменовані концепції, а не сирі `std::is_*_v` вирази.",
      code: `// A && B > A > A || B > unconstrained`,
      pitfall: "Концепції не порівнюють `std::is_integral_v<T>` через subsumption.",
      source: "lec33 S31–S34"
    },
    {
      id: "q3-r4",
      topicId: "Q3",
      title: "Концепція Clearable",
      prompt: "Як записати концепцію для типів із методом `clear()`?",
      rule: "Використати `requires(T& x) { x.clear(); }` (або за потреби додати `noexcept` / перевірку типу).",
      code: `template <class T>
concept Clearable = requires(T& x) { x.clear(); };`,
      pitfall: "Передати `const T& x` у `requires` — тоді для `std::vector` не-`const` метод `clear()` не підійде!",
      source: "lec33 · case q3_clearable"
    }
  ];

  const mcqs = [
    {
      id: "q3-m01",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Чому дорівнює `Bad<double>`?",
      code: `#include <type_traits>
template <class T>
concept Bad = requires { std::is_integral_v<T>; };`,
      options: ["`true`", "`false`", "Помилка компіляції", "Залежить від компілятора"],
      correct: [0],
      multi: false,
      why: "Усередині `requires { ... }` без внутрішнього `requires` перевіряється лише, що вираз компілюється. `std::is_integral_v<double>` компілюється (значення `false`), тому концепція — `true`!",
      pitfall: "Забувати слово `requires` перед булевою умовою всередині `requires`-виразу.",
      source: "lec33 S14–S20",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1",
        code: `#include <iostream>
#include <type_traits>
template <class T> concept Bad = requires { std::is_integral_v<T>; };
int main() { std::cout << Bad<double>; }`
      }
    },
    {
      id: "q3-m02",
      topicId: "Q3",
      caseRef: "q3_clearable",
      prompt: "Що виведе `static_assert` перевірка для `Clearable`?",
      code: `template <class T>
concept Clearable = requires(const T& x) { x.clear(); };`,
      options: [
        "`Clearable<std::vector<int>>` є `false`",
        "`Clearable<std::vector<int>>` є `true`",
        "Помилка компіляції визначення концепції",
        "`Clearable<std::string>` є `true`"
      ],
      correct: [0],
      multi: false,
      why: "Метод `clear()` у `std::vector` і `std::string` не-`const`, тому на `const T& x` вираз `x.clear()` не компілюється.",
      pitfall: "Бездумно писати `const T&` у `requires` для мутуючого методу.",
      source: "lec33 · case q3_clearable",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "0",
        code: `#include <iostream>
#include <vector>
template <class T> concept Clearable = requires(const T& x) { x.clear(); };
int main() { std::cout << Clearable<std::vector<int>>; }`
      }
    },
    {
      id: "q3-m03",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Що виведе `pick(-5)`?",
      code: `template <class T> int pick(T) { return 0; }
template <std::integral T> int pick(T) { return 1; }
template <std::signed_integral T> int pick(T) { return 2; }`,
      options: ["`2`", "`1`", "`0`", "Помилка неоднозначності"],
      correct: [0],
      multi: false,
      why: "`std::signed_integral<T>` визначений як `integral<T> && is_signed_v<T>`, тому він поглинає `std::integral<T>` і виграє для `int`.",
      pitfall: "Вважати, що обидві концепції однаково підходять → ambiguity.",
      source: "lec33 S31–S34",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "2",
        code: `#include <concepts>
#include <iostream>
template <class T> int pick(T) { return 0; }
template <std::integral T> int pick(T) { return 1; }
template <std::signed_integral T> int pick(T) { return 2; }
int main() { std::cout << pick(-5); }`
      }
    },
    {
      id: "q3-m04",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Що станеться при виклику `f(5)`?",
      code: `#include <type_traits>
template <class T> requires std::is_integral_v<T>
int f(T) { return 1; }
template <class T> requires (std::is_integral_v<T> && std::is_signed_v<T>)
int f(T) { return 2; }`,
      options: [
        "Помилка компіляції: неоднозначність (сирі traits не поглинаються)",
        "Скомпілюється і поверне `2`",
        "Скомпілюється і поверне `1`",
        "Помилка синтаксису `requires`"
      ],
      correct: [0],
      multi: false,
      why: "У C++20 subsumption працює лише над іменованими концепціями. Два окремі вирази `std::is_integral_v<T>` не є спільним атомом.",
      pitfall: "Очікувати від сирого `&&` із type_traits того ж пріоритету, що й від `concept`.",
      source: "lec33 S33",
      verifyCpp: {
        expect: "diagnostic",
        code: `#include <type_traits>
template <class T> requires std::is_integral_v<T> int f(T) { return 1; }
template <class T> requires (std::is_integral_v<T> && std::is_signed_v<T>) int f(T) { return 2; }
int main() { return f(5); }`
      }
    },
    {
      id: "q3-m05",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Чи скомпілюється compound requirement `{ x.size() } -> std::size_t;`?",
      code: `#include <cstddef>
template <class T>
concept BadSized = requires(const T& x) {
  { x.size() } -> std::size_t;
};`,
      options: [
        "Ні: після `->` має стояти концепція (напр. `std::convertible_to<std::size_t>`)",
        "Так, перевіряє точний тип `std::size_t`",
        "Так, перевіряє конвертованість",
        "Скомпілюється лише з `typename`"
      ],
      correct: [0],
      multi: false,
      why: "Праворуч від `->` у compound requirement граматика C++20 вимагає type-constraint (концепцію), а не сам тип.",
      pitfall: "Плутати синтаксис trailing return type із compound requirement.",
      source: "lec33 S16–S20",
      verifyCpp: {
        expect: "diagnostic",
        code: `#include <cstddef>
template <class T> concept BadSized = requires(const T& x) { { x.size() } -> std::size_t; };
int main() {}`
      }
    },
    {
      id: "q3-m06",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Яке твердження про `requires requires` правдиве?",
      code: `template <class T>
requires requires (T a, T b) { a + b; }
T sum(T a, T b) { return a + b; }`,
      options: [
        "Це валідний C++20: перший `requires` — clause, другий — expression",
        "Це завжди синтаксична помилка",
        "Це перевірка в runtime",
        "Дозволено лише в C++23"
      ],
      correct: [0],
      multi: false,
      why: "Подвійний `requires` коректний, хоча на практиці читабельніше виносити умову в іменований `concept Addable` (і це дає subsumption).",
      pitfall: "Вважати `requires requires` помилкою друку.",
      source: "lec33 S9",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "7",
        code: `#include <iostream>
template <class T> requires requires (T a, T b) { a + b; }
T sum(T a, T b) { return a + b; }
int main() { std::cout << sum(3, 4); }`
      }
    },
    {
      id: "q3-m07",
      topicId: "Q3",
      caseRef: "q3_clearable",
      prompt: "Що виведе `clear_if_possible(x)` для `int` і `std::vector<int>`?",
      code: `template <class T> concept Clearable = requires(T& x) { x.clear(); };
template <class T> int reset(T&) { return 0; }
template <Clearable T> int reset(T& c) { c.clear(); return 1; }`,
      options: ["`0` для `int`, `1` для `vector`", "`1` для обох", "Помилка для `int`", "Неоднозначність для `vector`"],
      correct: [0],
      multi: false,
      why: "Для `int` концепція `Clearable` не задоволена → залишається необмежений шаблон (0). Для `vector` задоволена → обмежений шаблон перемагає (1).",
      pitfall: "Думаючи про `int`, чекати помилку компіляції замість вибору необмеженого перевантаження.",
      source: "lec33 S4, S31",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "0 1 0",
        code: `#include <iostream>
#include <vector>
template <class T> concept Clearable = requires(T& x) { x.clear(); };
template <class T> int reset(T&) { return 0; }
template <Clearable T> int reset(T& c) { c.clear(); return 1; }
int main() {
  int i = 5; std::vector<int> v{1, 2};
  std::cout << reset(i) << ' ' << reset(v) << ' ' << v.size();
}`
      }
    },
    {
      id: "q3-m08",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Яка конструкція C++20 дозволяє обмежити локальну змінну концепцією?",
      options: [
        "`std::integral auto x = f();`",
        "`concept x = f();`",
        "`requires x = f();`",
        "Локальні змінні не можна обмежувати концепціями"
      ],
      correct: [0],
      multi: false,
      why: "Constrained `auto` працює для параметрів функцій, типів повернення і локальних змінних.",
      pitfall: "Думати, що концепції діють тільки в `template<...>`.",
      source: "lec33 S5",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "3",
        code: `#include <concepts>
#include <iostream>
int main() { std::integral auto x = 3; std::cout << x; }`
      }
    },
    {
      id: "q3-m09",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Оберіть усі **правильні** твердження про концепції C++20:",
      options: [
        "`C1 && C2` вважається більш обмеженою концепцією, ніж `C1`",
        "Концепції можна застосовувати до окремих методів шаблону класу",
        "Вираз `requires` обчислюється під час компіляції і не створює runtime-коду",
        "Концепції можна оголошувати всередині тіла функції"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "Оголошення `concept` дозволені лише в namespace scope (не всередині функцій чи класів).",
      pitfall: "Намагатися написати локальний `concept` усередині `main()`.",
      source: "lec33 S9–S11, S34"
    },
    {
      id: "q3-m10",
      topicId: "Q3",
      caseRef: "q3_concepts",
      prompt: "Оберіть усі **правильні** способи перевірити, що всі елементи variadic pack задовольняють `C`:",
      options: [
        "`requires (C<Ts> && ...)`",
        "`concept AllC = (C<Ts> && ...);`",
        "`static_assert((C<Ts> && ...));`",
        "`requires C<Ts>...`"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "У C++20 розпакування пакета концепцій напряму (`C<Ts>...`) не працює — використовуйте fold expression `(C<Ts> && ...)`.",
      pitfall: "Писати `requires C<Ts>...` без fold expression.",
      source: "lec33 S10, S29"
    }
  ];

  DATA.registerTopic("Q3", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
