(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q2.js");

  const notes = [
    {
      id: "q2-n1",
      topicId: "Q2",
      caseRef: "q2_traits",
      title: "Первинні шаблони, повна і часткова спеціалізація",
      summary:
        "Спеціалізація дозволяє задати окрему реалізацію шаблону класу чи змінної для конкретного типу (**повна**) або сімейства типів, наприклад усіх вказівників `T*` чи `const T` (**часткова**). Спеціалізація НЕ успадковує члени первинного шаблону — це незалежне визначення.",
      points: [
        "Порядок вибору для шаблону класу: повна спеціалізація → найвужча часткова спеціалізація → первинний шаблон.",
        "Повна спеціалізація має порожній список `template<>`; часткова зберігає параметри шаблону (`template<class T> struct Traits<T*>`).",
        "На основі спеціалізації будуються type traits: `is_pointer<T>`, `remove_const<T>`, власний `TypeInfo<T>`.",
        "Спеціалізувати `using`-псевдоніми шаблонів (alias templates) заборонено."
      ],
      codeExample: `#include <iostream>

template <class T>
struct Tag { static constexpr const char* name = "other"; };

template <>
struct Tag<int> { static constexpr const char* name = "int"; };

template <class T>
struct Tag<T*> { static constexpr const char* name = "ptr"; };

int main() {
  std::cout << Tag<double>::name << ' '
            << Tag<int>::name << ' '
            << Tag<int*>::name;
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "other int ptr"
      },
      pitfalls: [
        "Очікувати, що `Tag<int>` автоматично успадкує методи або `static`-поля з первинного `Tag<T>`.",
        "Писати часткову спеціалізацію для шаблону функції `template<class T> void f<T*>(T*)` — у C++ це заборонено."
      ],
      checklist: [
        "Відрізняю первинний, повністю спеціалізований та частково спеціалізований шаблони.",
        "Пояснюю, чому спеціалізація не успадковує код із первинного шаблону.",
        "Знаю, що alias template (`using`) спеціалізувати не можна."
      ],
      source: "lec17 S20–S25, S89"
    },
    {
      id: "q2-n2",
      topicId: "Q2",
      caseRef: "q2_overloads",
      title: "Вибір перевантаження функції та шаблони",
      summary:
        "Компілятор спершу збирає множину кандидатів (звичайні функції + вдало виведені/підставлені шаблони), а потім обирає найкраще перетворення аргументів. При однаковій якості перетворення звичайна функція перемагає шаблон, а вужчий шаблон перемагає загальніший.",
      points: [
        "Ранги перетворень: точний збіг (Exact Match) → просування (Promotion: `char`/`short` → `int`, `float` → `double`) → стандартне перетворення (`int` → `double`, `int` → `long`) → користувацьке.",
        "При однаковому ранзі: нешаблонна функція > більш спеціалізований шаблон > загальний шаблон.",
        "Ключове слово `constexpr` **НЕ** надає пріоритету під час вибору перевантаження.",
        "Для функцій замість повної спеціалізації зазвичай краще писати **перевантаження**: повні спеціалізації шаблонів функцій не беруть участі у виборі перевантаження (вони застосовуються вже після вибору базового шаблону)."
      ],
      codeExample: `#include <iostream>

int pick(int) { return 1; }
template <class T> int pick(T) { return 2; }
template <class T> int pick(T*) { return 3; }

int main() {
  int x = 0;
  std::cout << pick(5) << ' ' << pick(2.5) << ' ' << pick(&x);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 2 3"
      },
      pitfalls: [
        "Помилка з мідтерму №8: думати, що `constexpr` на перевантаженні надає йому пріоритет або змушує `int` перетворитися на `long`.",
        "Вважати, що `pick(double)` має однаковий пріоритет із `pick(int)` при виклику `pick(2.5)`: тут точний збіг у шаблону `pick<double>`, а `double→int` — гірше стандартне перетворення!"
      ],
      checklist: [
        "Розрізняю exact match, promotion, standard conversion і неоднозначність.",
        "Пам’ятаю порядок: нешаблонна > вужчий шаблон > загальніший шаблон (при однаковому збігу).",
        "Пояснюю, чому `constexpr` не впливає на overload resolution."
      ],
      source: "lec17 S18, S21 · Midterm №8"
    }
  ];

  const rules = [
    {
      id: "q2-r1",
      topicId: "Q2",
      title: "Пріоритет спеціалізацій класу",
      prompt: "Як компілятор обирає між первинним, частково та повністю спеціалізованим шаблоном класу?",
      rule: "Повна спеціалізація → найвужча часткова спеціалізація → первинний шаблон. Якщо дві часткові однаково вузькі — помилка неоднозначності.",
      code: `template <class T> struct S { static constexpr int v = 0; };
template <class T> struct S<T*> { static constexpr int v = 1; };
template <> struct S<int*> { static constexpr int v = 2; };`,
      pitfall: "Спеціалізація не успадковує методи первинного шаблону.",
      source: "lec17 S20–S25"
    },
    {
      id: "q2-r2",
      topicId: "Q2",
      title: "Немає часткової спеціалізації функцій",
      prompt: "Чи можна частково спеціалізувати шаблон функції?",
      rule: "Ні. Для функцій використовують перевантаження (overloading) або делегування у шаблон класу з частковою спеціалізацією.",
      code: `// template <class T> void f<T*>(T*); // ERROR
template <class T> void f(T*);       // OK: overload`,
      pitfall: "Кутові дужки `<T*>` після імені функції дають помилку компіляції.",
      source: "lec17 S21–S22"
    },
    {
      id: "q2-r3",
      topicId: "Q2",
      title: "Шаблон vs нешаблон при виборі перевантаження",
      prompt: "Коли звичайна функція перемагає шаблон, а коли програє?",
      rule: "При **однаковому** ранзі збігу виграє нешаблонна функція. Але якщо шаблон дає **точний збіг**, а нешаблонна вимагає перетворення — виграє шаблон.",
      code: `void f(int);
template <class T> void f(T);
f(5);   // non-template (exact match tie-break)
f(2.5); // template<double> (exact > conversion)`,
      pitfall: "Забувати, що tie-break діє лише після порівняння рангів перетворень.",
      source: "lec17 S18 · Midterm №8"
    },
    {
      id: "q2-r4",
      topicId: "Q2",
      title: "constexpr не впливає на вибір перевантаження",
      prompt: "Чи віддає компілятор перевагу `constexpr`-перевантаженню?",
      rule: "Ні. Специфікатор `constexpr` не бере участі у виборі перевантаження — вирішують лише типи аргументів і ранг перетворень.",
      code: `constexpr int eval(int n) { return n + 1; }
int eval(long n) { return static_cast<int>(n) + 10; }
// eval(5L) обирає eval(long) (exact match), навіть якщо вимагається constexpr!`,
      pitfall: "У мідтермі №8 `constexpr int c = eval(5L);` не компілюється, бо обрано не-`constexpr` функцію.",
      source: "Midterm №8"
    }
  ];

  const mcqs = [
    {
      id: "q2-m01",
      topicId: "Q2",
      caseRef: "q2_traits",
      prompt: "Що виведе програма?",
      code: `template <class T> struct Kind { static constexpr int v = 1; };
template <class T> struct Kind<T*> { static constexpr int v = 2; };
template <> struct Kind<const int*> { static constexpr int v = 3; };
int main() {
  std::cout << Kind<int>::v << Kind<double*>::v << Kind<const int*>::v;
}`,
      options: ["`123`", "`122`", "`113`", "Помилка неоднозначності"],
      correct: [0],
      multi: false,
      why: "`int` → первинний (1), `double*` → часткова `T*` (2), `const int*` → повна спеціалізація (3).",
      pitfall: "Плутати порядок: повна спеціалізація перемагає часткову.",
      source: "lec17 S20–S22",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "123",
        code: `#include <iostream>
template <class T> struct Kind { static constexpr int v = 1; };
template <class T> struct Kind<T*> { static constexpr int v = 2; };
template <> struct Kind<const int*> { static constexpr int v = 3; };
int main() { std::cout << Kind<int>::v << Kind<double*>::v << Kind<const int*>::v; }`
      }
    },
    {
      id: "q2-m02",
      topicId: "Q2",
      caseRef: "q2_overloads",
      prompt: "Що виведе `f(1)` та `f(1.5)`?",
      code: `int f(int) { return 1; }
template <class T> int f(T) { return 2; }
int main() { std::cout << f(1) << ' ' << f(1.5); }`,
      options: ["`1 2`", "`1 1`", "`2 2`", "Помилка неоднозначності на `f(1)`"],
      correct: [0],
      multi: false,
      why: "На `f(1)` обидві мають exact match, тому виграє нешаблонна функція (`1`). На `f(1.5)` шаблон дає exact match (`double`), а `f(int)` вимагає перетворення — виграє шаблон (`2`).",
      pitfall: "Вважати, що нешаблонна завжди виграє навіть при гіршому перетворенні.",
      source: "lec17 S18",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 2",
        code: `#include <iostream>
int f(int) { return 1; }
template <class T> int f(T) { return 2; }
int main() { std::cout << f(1) << ' ' << f(1.5); }`
      }
    },
    {
      id: "q2-m03",
      topicId: "Q2",
      caseRef: "q2_overloads",
      prompt: "Чи скомпілюється ця часткова спеціалізація шаблону функції?",
      code: `template <class T> int g(T) { return 1; }
template <class T> int g<T*>(T*) { return 2; }
int main() {}`,
      options: [
        "Ні: часткова спеціалізація шаблонів функцій заборонена",
        "Так, повертатиме `2` для вказівників",
        "Так, лише в C++20",
        "Помилка лінкера"
      ],
      correct: [0],
      multi: false,
      why: "У C++ шаблони функцій не підтримують часткову спеціалізацію — потрібно писати перевантаження `template<class T> int g(T*)`.",
      pitfall: "Дописувати `<T*>` після імені функції за аналогією з шаблоном класу.",
      source: "lec17 S22",
      verifyCpp: {
        expect: "diagnostic",
        code: `template <class T> int g(T) { return 1; }
template <class T> int g<T*>(T*) { return 2; }
int main() {}`
      }
    },
    {
      id: "q2-m04",
      topicId: "Q2",
      caseRef: "q2_overloads",
      prompt: "Що виведе `eval(2.0)` при наявності `eval(int)` і `eval(long)`?",
      code: `constexpr int eval(int n) { return n + 1; }
int eval(long n) { return static_cast<int>(n) + 10; }
int main() { auto d = eval(2.0); (void)d; }`,
      options: [
        "Помилка компіляції: неоднозначний виклик (`double→int` vs `double→long`)",
        "Скомпілюється, обере `eval(int)` через `constexpr`",
        "Скомпілюється, обере `eval(long)` бо тип ширший",
        "Викличеться `eval(int)` бо вона перша в коді"
      ],
      correct: [0],
      multi: false,
      why: "Перетворення `double → int` і `double → long` мають однаковий ранг (floating-integral conversion), а `constexpr` не дає пріоритету.",
      pitfall: "Думаючи про `2.0`, обирати `int` або `long` навмання.",
      source: "Midterm №8",
      verifyCpp: {
        expect: "diagnostic",
        code: `constexpr int eval(int n) { return n + 1; }
int eval(long n) { return static_cast<int>(n) + 10; }
int main() { auto d = eval(2.0); (void)d; }`
      }
    },
    {
      id: "q2-m05",
      topicId: "Q2",
      caseRef: "q2_overloads",
      prompt: "Що станеться з `constexpr int c = eval(5L);`?",
      code: `constexpr int eval(int n) { return n + 1; }
int eval(long n) { return static_cast<int>(n) + 10; }
int main() { constexpr int c = eval(5L); (void)c; }`,
      options: [
        "Помилка компіляції: обрано `eval(long)`, яка не є `constexpr`",
        "Скомпілюється, `c = 6`",
        "Скомпілюється, `c = 15`",
        "Скомпілюється лише з `-O2`"
      ],
      correct: [0],
      multi: false,
      why: "Вибір перевантаження відбувається за типами (`5L` — exact match із `long`), і вже потім перевіряється, чи можна викликати функцію в `constexpr`-контексті.",
      pitfall: "Вважати, що `constexpr` змусить компілятор обрати `eval(int)`.",
      source: "Midterm №8",
      verifyCpp: {
        expect: "diagnostic",
        code: `constexpr int eval(int n) { return n + 1; }
int eval(long n) { return static_cast<int>(n) + 10; }
int main() { constexpr int c = eval(5L); (void)c; }`
      }
    },
    {
      id: "q2-m06",
      topicId: "Q2",
      caseRef: "q2_traits",
      prompt: "Що виведе `RemovePtr<int*>::type` vs `RemovePtr<int>::type`?",
      code: `template <class T> struct RemovePtr { using type = T; };
template <class T> struct RemovePtr<T*> { using type = T; };`,
      options: [
        "Для `int*` — `int`, для `int` — `int`",
        "Для `int*` — `int*`, для `int` — `int`",
        "Для `int**` — `int`",
        "Помилка: дві однакові структури"
      ],
      correct: [0],
      multi: false,
      why: "Часткова спеціалізація `<T*>` знімає **один** рівень вказівника: `int* → int`, `int** → int*`.",
      pitfall: "Очікувати, що `RemovePtr<int**>` рекурсивно зніме обидва `*`.",
      source: "lec17 S22",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "ok",
        code: `#include <iostream>
#include <type_traits>
template <class T> struct RemovePtr { using type = T; };
template <class T> struct RemovePtr<T*> { using type = T; };
int main() {
  static_assert(std::is_same_v<RemovePtr<int*>::type, int>);
  static_assert(std::is_same_v<RemovePtr<int**>::type, int*>);
  static_assert(std::is_same_v<RemovePtr<int>::type, int>);
  std::cout << "ok";
}`
      }
    },
    {
      id: "q2-m07",
      topicId: "Q2",
      caseRef: "q2_traits",
      prompt: "Чи скомпілюється спеціалізація `using`-псевдоніма шаблону?",
      code: `template <class T> struct Box { T v; };
template <class T> using Alias = Box<T>;
template <> using Alias<int> = Box<double>;
int main() {}`,
      options: [
        "Ні: alias templates спеціалізувати заборонено",
        "Так, `Alias<int>` стане `Box<double>`",
        "Так, лише для повної спеціалізації",
        "Скомпілюється з warning"
      ],
      correct: [0],
      multi: false,
      why: "Стандарт C++ забороняє як повну, так і часткову спеціалізацію alias templates — спеціалізуйте сам `Box<T>`.",
      pitfall: "Плутати `using` із шаблоном класу.",
      source: "lec17 S89",
      verifyCpp: {
        expect: "diagnostic",
        code: `template <class T> struct Box { T v; };
template <class T> using Alias = Box<T>;
template <> using Alias<int> = Box<double>;
int main() {}`
      }
    },
    {
      id: "q2-m08",
      topicId: "Q2",
      caseRef: "q2_overloads",
      prompt: "Що виведе виклик `h(&x)`?",
      code: `template <class T> int h(T) { return 1; }
template <class T> int h(T*) { return 2; }
int main() { int x = 0; std::cout << h(&x) << ' ' << h(x); }`,
      options: ["`2 1`", "`1 1`", "`2 2`", "Помилка неоднозначності"],
      correct: [0],
      multi: false,
      why: "`h(T*)` є більш спеціалізованим (partial ordering) за `h(T)`, тому для вказівника `&x` обирається `2`.",
      pitfall: "Вважати обидва шаблони рівнозначними для `int*`.",
      source: "lec17 S18",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "2 1",
        code: `#include <iostream>
template <class T> int h(T) { return 1; }
template <class T> int h(T*) { return 2; }
int main() { int x = 0; std::cout << h(&x) << ' ' << h(x); }`
      }
    },
    {
      id: "q2-m09",
      topicId: "Q2",
      caseRef: "q2_traits",
      prompt: "Оберіть усі **правильні** твердження про спеціалізацію:",
      options: [
        "Повна спеціалізація шаблону класу може мати зовсім інший набір методів",
        "Шаблони змінних (`template<class T> constexpr bool is_...`) підтримують часткову спеціалізацію",
        "Спеціалізація не успадковує поля первинного шаблону автоматично",
        "Шаблони функцій підтримують часткову спеціалізацію у C++20"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "Повна/часткова спеціалізація класів і змінних — незалежні визначення. Часткова спеціалізація функцій заборонена навіть у C++20.",
      pitfall: "Плутати перевантаження функцій із частковою спеціалізацією.",
      source: "lec17 S20–S25, S90–S92"
    },
    {
      id: "q2-m10",
      topicId: "Q2",
      caseRef: "q2_overloads",
      prompt: "Оберіть усі **правильні** твердження про перевантаження шаблонів:",
      options: [
        "Нешаблонна функція виграє у шаблону при однаковому ранзі перетворення",
        "`constexpr` не впливає на вибір перевантаження",
        "Для `const` vs non-`const` перевантажень об’єкта вказівника обирається найточніший `const`-збіг",
        "Явний запис `f<>(5)` змушує компілятор розглядати лише шаблони"
      ],
      correct: [0, 1, 2, 3],
      multi: true,
      why: "Усі чотири твердження відповідають стандарту C++20. Зокрема, `f<>(5)` виключає нешаблонну `f(int)`.",
      pitfall: "Забувати, що порожні кутові дужки `<>` обмежують кандидатів шаблонами.",
      source: "lec17 S18, S21 · Midterm №8"
    }
  ];

  DATA.registerTopic("Q2", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
