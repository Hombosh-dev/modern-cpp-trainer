(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q10.js");

  const notes = [
    {
      id: "q10-n1",
      topicId: "Q10",
      caseRef: "q10_ranges",
      title: "C++20 Ranges та ліниві конвеєри views",
      summary:
        "Раніше доводилося писати `std::sort(v.begin(), v.end())`. У C++20 `<ranges>` дозволяє передати **сам контейнер**, а ще — збирати зручні конвеєри обробки через `|` (`filter | transform | take`), які **не копіюють** дані.",
      sections: [
        {
          heading: "1. Що означає «ліниві» (lazy evaluation) — 0 викликів до циклу!",
          text:
            "Коли ти пишеш `auto r = v | std::views::filter(p) | std::views::take(1);`, це лише «рецепт» — жодного циклу ще **не відбулося**, предикат `p` викликано **0 разів**, і жодного нового `std::vector` **не створено**! Обчислення запускаються по одному елементу **лише тоді**, коли ти проходиш по `r` у циклі. Основні адаптери: `filter` (відсіяти), `transform` (перетворити), `take(k)` (перші `k`), `drop(k)` (пропустити `k`), `reverse` (у зворотному порядку).",
          code: `int calls = 0;
std::vector<int> v{1, 2, 3, 4, 5, 6};
auto pipe = v
  | std::views::filter([&](int x) { ++calls; return x % 2 == 0; })
  | std::views::transform([](int x) { return x * 10; })
  | std::views::take(2);
// ТУТ calls == 0! Обчислення почнуться тільки в циклі for (int x : pipe)`,
          note: "`take(2)` зупинить обхід одразу після 2-го парного елемента — не буде переглядати весь масив."
        },
        {
          heading: "2. Проекції в алгоритмах та std::ranges::dangling",
          text:
            "**Проекція** — це спосіб сказати алгоритму «порівнюй об’єкти ось за цим полем», не пишучи громіздку лямбду. Наприклад, `std::ranges::sort(items, {}, &Item::key)`: 1-й аргумент — сам контейнер, 2-й — компаратор (`{}` = звичайне `<`), 3-й — проекція (дістає `item.key` перед порівнянням; **самі об’єкти проекція не змінює**!). А якщо передати в `std::ranges::find` **тимчасовий** вектор, алгоритм поверне спеціальний тип **`std::ranges::dangling`** замість битого ітератора.",
          code: `struct Item { int key; };
std::vector<Item> items{{3}, {1}, {2}};
std::ranges::sort(items, {}, &Item::key); // → 1, 2, 3 (компаратор {} = less)`,
          note: "View не володіє даними і не продовжує життя тимчасового контейнера."
        }
      ],
      codeExample: `#include <iostream>
#include <ranges>
#include <vector>

int main() {
  std::vector<int> v{1, 2, 3, 4, 5, 6};
  auto pipe = v
    | std::views::filter([](int x) { return x % 2 == 0; })
    | std::views::transform([](int x) { return x * 10; })
    | std::views::take(2);
  for (int x : pipe) std::cout << x << ' ';
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "20 40"
      },
      pitfalls: [
        "Думаючи про `pipe`, вважати, що він створює проміжний `std::vector` — ні, це лінивий конвеєр без алокацій.",
        "Намагатися передати `views` у код, який очікує owning-контейнер зі зміною розміру."
      ],
      checklist: [
        "Трасую конвеєр `v | views::filter | views::transform | views::take`.",
        "Пояснюю, що означає lazy evaluation і навіщо `std::ranges::dangling`."
      ],
      source: "lec32 · case q10_ranges"
    },
    {
      id: "q10-n2",
      topicId: "Q10",
      caseRef: "",
      title: "Модулі (C++20) та статичні рефлексії (C++26, оглядово)",
      summary:
        "На іспиті цю частину питають **оглядово** — головне розуміти, яку проблему вирішують модулі (заміна `#include`) і навіщо потрібна статична рефлексія (опис типів під час компіляції).",
      sections: [
        {
          heading: "1. Модулі C++20 vs #include",
          text:
            "Старий `#include` буквально **копіює текст** заголовка в кожен `.cpp`, тому макроси протікають куди не треба, а компілятор щоразу парсить те саме заново. **Модуль** компілюється один раз і явно показує назовні лише те, що позначено словом **`export`**. Порядок `import` не має значення, а макроси всередині модуля лишаються ізольованими. Старі `#include` поміщають на початку в `module;` (global module fragment), а внутрішні (`static`, анонімний namespace) сутності експортувати не можна.",
          code: `// export module math;
// export int add(int a, int b) { return a + b; }
// import math;`,
          note: "Також може бути `module :private;` — її зміна не потребує перекомпіляції клієнтів модуля."
        },
        {
          heading: "2. Статична рефлексія C++26 (P2996): ідея, синтаксис і методи",
          text:
            "Рефлексія — це здатність програми «бачити власну структуру» (імена полів, типи, значення `enum`, методи) і будувати код на їх основі — наприклад, автоматичну серіалізацію в JSON або `enum_to_string` без ручного списку `switch` чи макросів. У C++26 вона складається з двох частин: **інтроспекції** (отримати інформацію про тип/член) та **splicing** (підставити цю метаінформацію назад у код). Усі метадані мають єдиний тип **`std::meta::info`** і працюють під час компіляції — без витрат у runtime (на відміну від **RTTI**, як-от `typeid`/`dynamic_cast`, що працює під час виконання).",
          code: `// C++26 (<meta>) — ключові примітиви:
// ^^T                          → отримати std::meta::info для типу/сутності
// [: r :]                      → splice: повернути тип/член із метаданих у код
// std::meta::identifier_of(r)  → ім’я поля/enum/типу як std::string_view
// std::meta::type_of(r)        → метадані типу поля
// std::meta::nonstatic_data_members_of(^^T, ctx) → список усіх полів struct
// std::meta::enumerators_of(^^E)                 → список значень enum
// std::meta::members_of(^^T, ctx)                → усі члени (поля, методи)
// template for (constexpr auto m : ...)          → цикл часу компіляції`,
          note: "У C++ рефлексія саме *статична* (compile-time, нульовий overhead), а не динамічна, як у Java/Python (де рефлексія перевіряє типи в runtime)."
        },
        {
          heading: "3. Міні-приклад: як виглядає enum_to_string і обхід struct",
          text:
            "Замість того щоб вручну підтримувати 20 `case` у `switch`, ти проходиш циклом часу компіляції `template for` по `enumerators_of(^^E)` і порівнюєш значення. Те саме для `struct`: проходиш по `nonstatic_data_members_of(^^T)` і друкуєш `identifier_of(m)` та значення `obj.[:m:]`!",
          code: `// Концепт C++26 (P2996):
// template <class E>
// std::string_view enum_name(E val) {
//   template for (constexpr auto e : std::meta::enumerators_of(^^E))
//     if (val == [:e:]) return std::meta::identifier_of(e);
//   return "<unknown>";
// }`,
          note: "Запам’ятай 3 кроки відповіді на іспиті: (1) оператор `^^`, (2) функції `<meta>` (`identifier_of`, `type_of`, `nonstatic_data_members_of`, `enumerators_of`), (3) `[:r:]` (splice) + `template for`."
        }
      ],
      codeExample: `// Огляд синтаксису C++20 modules (не компілюється у single-TU перевірці):
// export module math;
// export int add(int a, int b) { return a + b; }
// import math;`,
      verifyCpp: {
        expect: "overview"
      },
      pitfalls: [
        "Вважати, що `import` копіює текст файлу і переносить `#define`-макроси, як `#include`.",
        "Плутати compile-time статичну рефлексію (C++26) із runtime RTTI."
      ],
      checklist: [
        "Називаю 3 переваги модулів над `#include` (немає витоку макросів, порядок імпорту, швидша збірка).",
        "Пояснюю на оглядовому рівні, що дає статична рефлексія C++26 і чим вона відрізняється від RTTI."
      ],
      source: "lec34 · lec36"
    }
  ];

  const rules = [
    {
      id: "q10-r1",
      topicId: "Q10",
      title: "Лінивість std::views",
      prompt: "Коли виконуються лямбди в `auto r = v | views::filter(p) | views::transform(f);`?",
      rule: "Під час **ітерування** по `r` (не під час створення `r`!). Проміжних контейнерів не створюється.",
      code: `auto r = v | std::views::filter(p) | std::views::take(2); // O(1), lazy!`,
      pitfall: "Думаючи, що `filter` одразу обійде весь вектор, переоцінювати складність створення `r`.",
      source: "lec32 · case q10_ranges"
    },
    {
      id: "q10-r2",
      topicId: "Q10",
      title: "std::ranges::dangling",
      prompt: "Що поверне `std::ranges::find(get_temp_vec(), 5)`?",
      rule: "Тип `std::ranges::dangling` замість небезпечного ітератора на вже знищений тимчасовий вектор.",
      code: `// Compile error if you try to dereference dangling!`,
      pitfall: "Вважати, що `ranges` продовжує життя тимчасового контейнера.",
      source: "lec32"
    },
    {
      id: "q10-r3",
      topicId: "Q10",
      title: "Модулі vs #include",
      prompt: "Чим `import` принципово кращий за `#include`?",
      rule: "Ізоляція макросів, відсутність повторного парсингу заголовків, незалежність від порядку імпортів, явний `export` публічного API.",
      code: `export module demo;
export int answer() { return 42; }`,
      pitfall: "Вважати, що `static`-функції можна експортувати з модуля.",
      source: "lec34"
    },
    {
      id: "q10-r4",
      topicId: "Q10",
      title: "Статична рефлексія vs RTTI",
      prompt: "Яка головна відмінність статичної рефлексії (C++26) від RTTI?",
      rule: "Статична рефлексія працює під час **компіляції** (інспекція імен/типів полів, генерація коду без макросів і без runtime-накладних витрат); RTTI — у **runtime**.",
      code: `// C++26 P2996 concept: ^^Type -> compile-time info -> splice [: :]`,
      pitfall: "Плутати `typeid` із C++26 static reflection.",
      source: "lec36"
    }
  ];

  const mcqs = [
    {
      id: "q10-m01",
      topicId: "Q10",
      caseRef: "q10_ranges",
      prompt: "Що виведе програма?",
      code: `std::vector<int> v{1, 2, 3, 4, 5, 6};
auto r = v
  | std::views::filter([](int x) { return x % 2 == 0; })
  | std::views::transform([](int x) { return x + 1; });
for (int x : r) std::cout << x << ' ';`,
      options: ["`3 5 7`", "`2 4 6`", "`2 3 4 5 6 7`", "Помилка компіляції"],
      correct: [0],
      multi: false,
      why: "`filter` залишає парні `2, 4, 6`, а `transform` додає 1 → `3 5 7`.",
      pitfall: "Переплутати порядок `filter` і `transform`.",
      source: "lec32 · case q10_ranges",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "3 5 7",
        code: `#include <iostream>
#include <ranges>
#include <vector>
int main() {
  std::vector<int> v{1, 2, 3, 4, 5, 6};
  auto r = v
    | std::views::filter([](int x) { return x % 2 == 0; })
    | std::views::transform([](int x) { return x + 1; });
  for (int x : r) std::cout << x << ' ';
}`
      }
    },
    {
      id: "q10-m02",
      topicId: "Q10",
      caseRef: "q10_ranges",
      prompt: "Скільки разів викличеться предикат `p` на рядку створення `auto r = v | views::filter(p) | views::take(1);` (до циклу)?",
      options: ["`0` разів (lazy evaluation)", "`v.size()` разів", "`1` раз", "Залежить від `-O2`"],
      correct: [0],
      multi: false,
      why: "Усі `std::views` адаптери ліниві — обчислення відбуваються лише під час ітерування.",
      pitfall: "Думаючи про `views`, уявляти негайну алокацію проміжного вектора.",
      source: "lec32",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "0",
        code: `#include <iostream>
#include <ranges>
#include <vector>
int main() {
  int calls = 0;
  std::vector<int> v{1, 2, 3, 4};
  auto r = v | std::views::filter([&](int x) { ++calls; return x > 1; }) | std::views::take(1);
  (void)r;
  std::cout << calls;
}`
      }
    },
    {
      id: "q10-m03",
      topicId: "Q10",
      caseRef: "q10_ranges",
      prompt: "Що виведе конвеєр із `drop(1)` і `take(2)`?",
      code: `std::vector<int> v{10, 20, 30, 40, 50};
auto r = v | std::views::drop(1) | std::views::take(2);
for (int x : r) std::cout << x << ' ';`,
      options: ["`20 30`", "`10 20`", "`30 40`", "`20 30 40`"],
      correct: [0],
      multi: false,
      why: "`drop(1)` пропускає `10`, а `take(2)` бере перші два з решти → `20 30`.",
      pitfall: "Переплутати порядок `drop` і `take`.",
      source: "lec32",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "20 30",
        code: `#include <iostream>
#include <ranges>
#include <vector>
int main() {
  std::vector<int> v{10, 20, 30, 40, 50};
  auto r = v | std::views::drop(1) | std::views::take(2);
  for (int x : r) std::cout << x << ' ';
}`
      }
    },
    {
      id: "q10-m04",
      topicId: "Q10",
      caseRef: "q10_ranges",
      prompt: "Для чого в `<ranges>` існує `std::ranges::dangling`?",
      options: [
        "Сигналізувати на етапі компіляції, що алгоритм викликано на тимчасовому rvalue-діапазоні і повернутий ітератор був би невалідним",
        "Для автоматичного видалення пам’яті",
        "Для обробки порожнього контейнера в runtime",
        "Для сортування"
      ],
      correct: [0],
      multi: false,
      why: "Захист від типової помилки `auto it = std::ranges::find(make_vec(), 5); *it;`.",
      pitfall: "Вважати, що `ranges` бере володіння rvalue-вектором.",
      source: "lec32"
    },
    {
      id: "q10-m05",
      topicId: "Q10",
      caseRef: "",
      prompt: "Яка властивість НЕ притаманна модулям C++20?",
      options: [
        "Макроси, оголошені всередині модуля, автоматично експортуються до користувача",
        "Явне керування інтерфейсом через `export`",
        "Порядок `import`-ів не впливає на семантику",
        "Прискорення компіляції порівняно з текстовим `#include`"
      ],
      correct: [0],
      multi: false,
      why: "Модулі якраз ізолюють макроси (на відміну від header files).",
      pitfall: "Плутати модулі з `#include`.",
      source: "lec34",
      verifyCpp: { expect: "overview" }
    },
    {
      id: "q10-m06",
      topicId: "Q10",
      caseRef: "",
      prompt: "Чи можна експортувати `static`-функцію або сутність з анонімного namespace із модуля C++20?",
      options: [
        "Ні: сутності з internal linkage не можна експортувати",
        "Так, за допомогою `export static`",
        "Так, лише шаблони",
        "Залежить від компілятора"
      ],
      correct: [0],
      multi: false,
      why: "Внутрішнє зв’язування за визначенням приховане в межах однієї одиниці трансляції.",
      pitfall: "Забути це обмеження при огляді модулів.",
      source: "lec34",
      verifyCpp: { expect: "overview" }
    },
    {
      id: "q10-m07",
      topicId: "Q10",
      caseRef: "",
      prompt: "Для чого призначена статична рефлексія в C++26 (оглядово)?",
      options: [
        "Compile-time інспекція типів, полів та методів і генерація коду (напр., серіалізація, enum→string) без макросів",
        "Динамічна компіляція коду під час виконання",
        "Заміна `std::vector`",
        "Автоматичний збирач сміття"
      ],
      correct: [0],
      multi: false,
      why: "Статична рефлексія працює на етапі компіляції й не додає runtime-накладних витрат.",
      pitfall: "Плутати із runtime reflection у Java/Python або з RTTI.",
      source: "lec36",
      verifyCpp: { expect: "overview" }
    },
    {
      id: "q10-m08",
      topicId: "Q10",
      caseRef: "q10_ranges",
      prompt: "Що дозволяє **проекція** у `std::ranges::sort(items, {}, &Item::key)`?",
      options: [
        "Задати спосіб вилучення ключа для порівняння без написання повної лямбди-компаратора",
        "Виконати сортування паралельно",
        "Сортувати немодифікований `const` контейнер",
        "Усунути всі порівняння"
      ],
      correct: [0],
      multi: false,
      why: "Проекція застосовується до кожного елемента перед компаратором (`{}` означає дефолтний `std::ranges::less`).",
      pitfall: "Очікувати, що проекція змінює самі елементи контейнера.",
      source: "lec32",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 2 3",
        code: `#include <algorithm>
#include <iostream>
#include <vector>
struct Item { int key; };
int main() {
  std::vector<Item> v{{3}, {1}, {2}};
  std::ranges::sort(v, {}, &Item::key);
  for (auto& x : v) std::cout << x.key << ' ';
}`
      }
    },
    {
      id: "q10-m09",
      topicId: "Q10",
      caseRef: "",
      prompt: "Оберіть усі **правильні** твердження про модулі C++20:",
      options: [
        "Старі `#include`-заголовки поміщаються у global module fragment (`module;`)",
        "Існує необов’язкова `module :private;` частина інтерфейсного модуля",
        "Зміни у `module :private;` не повинні потребувати перекомпіляції клієнтів модуля",
        "Модулі повністю заміняють C++20 шаблони"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "Модулі — це засіб організації трансляції, вони чудово поєднуються з шаблонами.",
      pitfall: "Забувати `module;` перед `#include` у модулі.",
      source: "lec34",
      verifyCpp: { expect: "overview" }
    },
    {
      id: "q10-m10",
      topicId: "Q10",
      caseRef: "q10_ranges",
      prompt: "Оберіть усі **правильні** твердження про `std::ranges` і `std::views`:",
      options: [
        "Алгоритми `std::ranges` можуть приймати контейнер напряму замість пари ітераторів",
        "`std::views::filter` і `std::views::transform` є лінивими",
        "Адаптери комбінуються оператором `|`",
        "`std::views::filter` автоматично копіює відфільтровані елементи в новий `std::vector`"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`std::views` не володіють і не копіюють елементи.",
      pitfall: "Думати, що конвеєр повертає `std::vector`.",
      source: "lec32"
    }
  ];

  DATA.registerTopic("Q10", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
