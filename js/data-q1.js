(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q1.js");

  const notes = [
    {
      id: "q1-n1",
      topicId: "Q1",
      caseRef: "q1_deduction",
      title: "Виведення аргументів шаблонів функцій",
      summary:
        "Коли ти пишеш шаблон `template<class T> T choose(T a, T b)`, то при виклику не обов’язково вказувати `T` у кутових дужках — компілятор сам дивиться на типи аргументів і намагається **вгадати (вивести)**, чим є `T`. Головне правило: під час такого вгадування компілятор **не робить неявних перетворень** (`int → double`).",
      sections: [
        {
          heading: "1. Чому choose(6, 8.0) не компілюється",
          text:
            "У звичайній функції `double choose(double, double)` компілятор спокійно перетворить `6` на `6.0`. У шаблоні так не працює: компілятор спершу дивиться на перший аргумент (`6` → `int`), потім на другий (`8.0` → `double`), бачить суперечність для одного й того самого `T` і зупиняється з помилкою.",
          code: `template <class T>
T choose(T a, T b) { return a < b ? b : a; }

choose(6, 8);          // OK: обидва int → T = int
// choose(6, 8.0);     // ПОМИЛКА: int vs double
choose<double>(6, 8.0);// OK: T задано явно, 6 → 6.0`,
          note: "3 способи виправити: вказати `<double>` явно, зробити 2 типи `template<class T, class U>`, або привести один аргумент через `static_cast<double>(6)`."
        },
        {
          heading: "2. Як змінюється T залежно від параметра: T, T&, const T&",
          text:
            "Уяви, що змінна `const int c = 5;` — це захищена коробка. Якщо функція приймає параметр **за значенням** `f(T x)`, вона просто робить свою власну копію, тож їй байдуже, чи оригінал був `const` або посиланням — вона відкидає і `&`, і верхній `const`, і отримує `T = int`. (Масив у такому випадку перетворюється на вказівник — це називають *decay*.) А якщо функція приймає **посилання** `f(T& x)`, вона торкається оригіналу, тож зобов’язана зберегти `const` усередині `T` (`T = const int`), щоб не дозволити змінити захищену змінну.",
          code: `const int c = 5;
const int& ref = c;

// template<class T> void f(T x);        → f(ref): T = int,       x: int
// template<class T> void g(T& x);       → g(c):   T = const int, x: const int&
// template<class T> void h(const T& x); → h(c):   T = int,       x: const int&`,
          note: "У `const T&` слово `const` уже написано в параметрі, тому в `T` воно не дублюється."
        },
        {
          heading: "3. Forwarding reference (T&&) та колапс посилань",
          text:
            "Коли `T` — параметр шаблону і в параметрі функції написано саме `T&&` (без `const` і без інших обгорток), це **forwarding reference** (універсальне посилання): воно приймає і lvalue (змінну, у якої є ім’я та адреса), і rvalue (тимчасове значення на кшталт `5`). Якщо передати звичайну змінну `int v`, компілятор навмисно виводить `T = int&`. Далі в параметрі `T&&` зливаються два посилання: `int& &&`. У C++ подвійні посилання схлопуються (*reference collapsing*) за простим правилом: якщо є хоча б одне `&`, виходить `&`; `&&` виходить лише з `&& + &&`.",
          code: `template <class T> void fwd(T&& x);

int v = 7;
fwd(v);  // lvalue → T = int&, x: int& && → int&
fwd(5);  // rvalue → T = int,  x: int&&`,
          note: "Якщо ж тип конкретний (`void f(int&& x)`), це звичайне rvalue-посилання, а не forwarding reference — `int v` туди не передати."
        },
        {
          heading: "4. Нетиповий параметр N та скорочені шаблони auto (C++20)",
          text:
            "У шаблоні параметром може бути не лише тип, а й константа часу компіляції, наприклад розмір масиву `std::size_t N`. Важливо, що `N` стає частиною самого типу: `Buf<int, 3>` і `Buf<int, 4>` для компілятора — два абсолютно різні, несумісні класи (їх не можна присвоїти один одному). А в C++20 можна писати шаблони без слова `template`: кожне `auto` у параметрах означає **окремий** тип шаблону.",
          code: `template <class T, std::size_t N> struct Buf { T d[N]{}; };
Buf<int, 3> a{}; Buf<int, 4> b{};
// a = b; // ПОМИЛКА: різні типи

auto add(auto x, auto y) { return x + y; }
add(2, 3.5); // OK: x — int, y — double (два незалежні типи)`,
          note: "Не плутай `N` у `Buf<int, N>` зі звичайним параметром функції `std::size_t n` — `N` має бути відомим ще під час компіляції."
        }
      ],
      codeExample: `#include <iostream>
#include <type_traits>

template <class T>
T choose(T a, T b) { return a < b ? b : a; }

template <class T>
void by_ref(T& x) {
  static_assert(std::is_same_v<T, const int>);
  std::cout << x;
}

template <class T>
void fwd(T&& x) {
  static_assert(std::is_same_v<T, int&>);
  std::cout << x;
}

int main() {
  const int c = 4;
  int v = 7;
  std::cout << choose<double>(6, 8.5) << ' ';
  by_ref(c);
  std::cout << ' ';
  fwd(v);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "8.5 4 7"
      },
      pitfalls: [
        "Вважати, що `choose(6, 8.0)` виведе `T = double`: при виведенні аргументів неявне `int → double` НЕ виконується. Три способи виправити: `choose<double>(6, 8.0)`, два параметри `<T, U>`, або явний каст.",
        "Плутати `T&&` для конкретного типу (`int&&`) та forwarding reference (виведений параметр шаблону `T&&`).",
        "Прирівнювати `Buf<int, 3>` і `Buf<int, 4>`: різні значення нетипового параметра `N` створюють несумісні типи."
      ],
      checklist: [
        "Можу виписати `T` і тип параметра для `T`, `const T&`, `T&`, `T&&` (lvalue / rvalue).",
        "Називаю 3 способи виправити конфлікт виведення `choose(int, double)`.",
        "Пояснюю правило колапсу посилань (`&& + && = &&`, решта → `&`).",
        "Пояснюю, чим `std::size_t N` у шаблоні відрізняється від параметра функції."
      ],
      source: "lec17 S3–S7, S14, S17, S108 · Midterm №7"
    },
    {
      id: "q1-n2",
      topicId: "Q1",
      caseRef: "q1_fold",
      title: "Варіативні шаблони та вирази згортання (Fold Expressions)",
      summary:
        "Звичайна функція приймає фіксовану кількість аргументів. **Варіативний шаблон** дозволяє передати скільки завгодно аргументів різних типів одразу (вони збираються в «пакет» `args`). А **fold expression** (C++17) дозволяє «згорнути» цей пакет через оператор — як-от `+`, `-` або `&&` — в один рядок без рекурсії.",
      sections: [
        {
          heading: "1. Пакет параметрів і sizeof...(Ts)",
          text:
            "Три крапки `...` ліворуч від імені (`typename... Ts` або `Ts... args`) **оголошують** пакет — «коробку з 0, 1 або більше типами/аргументами». Щоб дізнатися, скільки елементів у пакеті, існує оператор `sizeof...(Ts)` — це число відоме ще під час компіляції.",
          code: `template <class... Ts>
std::size_t count(Ts...) {
  return sizeof...(Ts); // кількість елементів, НЕ розмір у байтах!
}
// count(1, 'a', 3.5) == 3`,
          note: "Не плутай `sizeof...(args)` (скільки аргументів) із `sizeof(args)` (розмір у байтах)."
        },
        {
          heading: "2. Чотири форми fold expression — як розставляти дужки",
          text:
            "Дужки у fold expression **обов’язкові**, і саме від того, з якого боку стоїть `...`, залежить порядок операцій. Для `+` чи `*` це майже непомітно, а от для **віднімання `-`** порядок кардинально змінює відповідь! Уявляй собі правило так: куди притиснуто `...`, з **протилежного** боку починається згортання всередині дужок.",
          code: `// args = (10, 3, 2)
(... - args);       // Unary left:  ((10 - 3) - 2) = 7 - 2 = 5
(args - ...);       // Unary right: (10 - (3 - 2)) = 10 - 1 = 9

// З початковим значенням init = 100:
(100 - ... - args); // Binary left:  (((100 - 10) - 3) - 2) = 85
(args - ... - 100); // Binary right: (10 - (3 - (2 - 100))) = 105`,
          note: "У binary-формі оператор ліворуч і праворуч від `...` мусить бути однаковим."
        },
        {
          heading: "3. Що станеться, якщо викликати функцію без аргументів?",
          text:
            "Якщо пакет `args` порожній, у формі без `init` (**unary fold**) компілятор не знає, що повернути для `+`, `-` або `*`, тому це **помилка компіляції**. Стандарт C++17 визначив значення для порожнього пакета лише для трьох операторів: `&&` дає `true`, `||` дає `false`, а кома `,` дає `void()`. Щоб безпечно складати числа навіть при 0 аргументах, додають `init` (**binary fold**).",
          code: `template <class... Ts> auto bad_sum(Ts... a)  { return (a + ...); }
template <class... Ts> auto good_sum(Ts... a) { return (a + ... + 0); }
template <class... Ts> bool all_ok(Ts... a)   { return (a && ...); }

// bad_sum();  // ПОМИЛКА компіляції!
good_sum();    // OK → 0
all_ok();      // OK → true`,
          note: "Запам’ятай трійку винятків для порожнього unary fold: `&&`→`true`, `||`→`false`, `,`→`void()`."
        }
      ],
      codeExample: `#include <iostream>

template <class... Ts>
int sub_left(Ts... args) { return (... - args); }

template <class... Ts>
int sub_right(Ts... args) { return (args - ...); }

template <class... Ts>
bool all_true(Ts... args) { return (args && ...); }

int main() {
  std::cout << sub_left(10, 3, 2) << ' '
            << sub_right(10, 3, 2) << ' '
            << all_true();
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "5 9 1"
      },
      pitfalls: [
        "Ігнорувати асоціативність для `-`: `(10 - 3) - 2 = 5`, але `10 - (3 - 2) = 9` — різні результати!",
        "Забувати зовнішні дужки навколо fold expression — за граматикою C++17 вони обов’язкові.",
        "Очікувати, що `(... + args)` при 0 аргументах поверне `0`: для `+` потрібен binary fold `(args + ... + 0)`."
      ],
      checklist: [
        "Розставляю дужки для всіх 4 форм fold expression.",
        "Пам’ятаю 3 дозволені оператори для порожнього unary fold (`&&`, `||`, `,`).",
        "Не плутаю `sizeof...(args)` із `sizeof(args)`."
      ],
      source: "lec17 S56–S86"
    },
    {
      id: "q1-n3",
      topicId: "Q1",
      caseRef: "q1_box_1..3",
      title: "Інстанціювання шаблонів класів і методів + CTAD",
      summary:
        "Шаблон класу `Box<T>` — це ще не готовий клас, а «креслення». Коли ти пишеш `Box<int>`, компілятор створює (інстанціює) клас `Box` для `int`. Але є ключова хитрість: **тіла методів створюються ліниво** — лише для тих методів, які ти реально викликаєш.",
      sections: [
        {
          heading: "1. Чому Box<Tag> компілюється, навіть якщо doubled() зламаний (q1_box_1..3)",
          text:
            "Припустимо, у `Box<T>` є метод `get()` (просто повертає `value`) і метод `doubled()` (робить `value + value`). Якщо ми передаємо порожню структуру `struct Tag {};`, яка **не вміє додаватися** (`+` немає), оголошення `Box<Tag> b{};` та виклик `b.get();` **скомпілюються без помилок**! Компілятор просто не заглядає всередину тіла `doubled()`, доки ти не викличеш його (у стандарті це називається *ODR-used*). Але щойно ти напишеш `b.doubled();`, компілятор спробує згенерувати тіло методу, не знайде `operator+` і видасть помилку.",
          code: `struct Tag {};
template <class T> struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
};

Box<int> a{5};   a.doubled();  // OK → 10 (q1_box_1)
Box<Tag> b{{}};  b.get();      // OK: doubled() не інстанціюється (q1_box_3)
// b.doubled();                // ПОМИЛКА компіляції (q1_box_2)`,
          note: "Це дуже часта екзаменаційна пастка: помилка в невикликаному методі шаблону класу НЕ заважає компіляції."
        },
        {
          heading: "2. Явне інстанціювання ламає лінивість",
          text:
            "Якщо написати окремий рядок `template struct Box<Tag>;`, ти прямо наказуєш компілятору: «згенеруй клас і **всі** його нешаблонні методи прямо зараз». У такому випадку компіляція впаде на `doubled()`, навіть якщо в `main()` цей метод ніхто не викликав.",
          code: `// template struct Box<Tag>; // ПОМИЛКА одразу, навіть без викликів!`,
          note: "Неявне інстанціювання = ліниве (тільки викликані методи). Явне = усе одразу."
        },
        {
          heading: "3. static-поля, virtual і CTAD",
          text:
            "Після інстанціювання `Box<int>` і `Box<double>` — це два **окремі незалежні класи** (кожен має власні `static`-змінні). А дві згадки `Box<int>` у різних функціях — це один і той самий тип. Шаблонний метод усередині класу не може бути `virtual`, бо таблиця віртуальних функцій (`vtable`) має фіксований розмір під час компіляції. І ще: у C++17 з’явився **CTAD** — виведення аргументів шаблону класу з конструктора (`std::pair p{1, 2.5};`), але він працює за принципом «усе або нічого» (не можна задати лише перший тип і попросити вивести другий).",
          code: `std::pair p{1, 2.5};          // OK (CTAD): std::pair<int, double>
// std::pair<int> p2{1, 2.5}; // ПОМИЛКА: часткове CTAD заборонене`,
          note: "Всередині шаблону перед залежним іменем типу потрібно слово `typename`: `typename T::value_type x;`."
        }
      ],
      codeExample: `#include <iostream>

struct Tag {};

template <class T>
struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
};

int main() {
  Box<int> a{5};
  Box<Tag> b{{}};
  (void)b.get();
  std::cout << a.doubled();
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "10"
      },
      pitfalls: [
        "Стверджувати, що `Box<Tag>` одразу не скомпілюється через невалідний `doubled()` — насправді помилка виникає лише при виклику або явному інстанціюванні.",
        "Вказувати `template<class T> virtual void f(T);` — віртуальних шаблонних методів у C++ не існує.",
        "Писати `std::pair<int>(1, 2.5)` очікуючи, що другий тип виведеться через CTAD — часткового виведення немає."
      ],
      checklist: [
        "Розрізняю неявне (ліниве) та явне інстанціювання шаблону класу.",
        "Пояснюю, чому `q1_box_3` компілюється, а `q1_box_2` дає діагностику.",
        "Знаю, що `static`-члени окремі для кожного `Box<T>` і чому шаблонний метод не може бути `virtual`."
      ],
      source: "lec17 S9–S12, S33, S43–S49, S100–S105 · lec33 S11"
    }
  ];

  const rules = [
    {
      id: "q1-r1",
      topicId: "Q1",
      title: "Немає неявних перетворень при виведенні",
      prompt: "Чому `choose(6, 8.0)` для `template<class T> T choose(T, T)` не компілюється і як це виправити?",
      rule: "Під час template argument deduction неявні перетворення не застосовуються: `T` виводиться як `int` і як `double` одночасно (конфлікт). Виправлення: `choose<double>(6, 8.0)`, два параметри `<T, U>`, або явний каст.",
      code: `template <class T> T choose(T a, T b) { return a < b ? b : a; }
// choose(6, 8.0);        // error
choose<double>(6, 8.0);   // OK: T = double`,
      pitfall: "На іспиті недостатньо написати «різні типи» — вкажи, що конфліктує виведення одного `T` без неявних перетворень.",
      source: "lec17 S5–S6 · Midterm №7"
    },
    {
      id: "q1-r2",
      topicId: "Q1",
      title: "Таблиця виведення T (value / ref / fwd)",
      prompt: "Що виведеться для `T` при аргументі `const int c = 5` у `f(T)`, `f(T&)`, `f(const T&)` та при lvalue `int v` у `f(T&&)`?",
      rule: "`f(T)` → `T = int`; `f(T&)` → `T = const int`; `f(const T&)` → `T = int`; `f(T&&)` з lvalue `v` → `T = int&`, параметр має тип `int&` (колапс `& && = &`).",
      code: `const int c = 5; int v = 7;
// f(T)       <- c  => T = int
// f(T&)      <- c  => T = const int
// f(const T&)<- c  => T = int
// f(T&&)     <- v  => T = int&, x: int&`,
      pitfall: "Для forwarding ref `T&&` іменована змінна `x` усередині функції завжди lvalue.",
      source: "lec17 S3–S5 · Midterm №5"
    },
    {
      id: "q1-r3",
      topicId: "Q1",
      title: "4 форми fold expressions",
      prompt: "Як розставляються дужки у всіх 4 формах fold expression (C++17)?",
      rule: "Unary left: `(... op a)` → `((a1 op a2) op a3)`. Unary right: `(a op ...)` → `(a1 op (a2 op a3))`. Binary left: `(init op ... op a)` → `(((init op a1) op a2) op a3)`. Binary right: `(a op ... op init)` → `(a1 op (a2 op (a3 op init)))`.",
      code: `(... - args);      // ((10 - 3) - 2) = 5
(args - ...);      // (10 - (3 - 2)) = 9
(100 - ... - args);// (((100 - 10) - 3) - 2)
(args - ... - 100);// (10 - (3 - (2 - 100)))`,
      pitfall: "У binary fold оператор ліворуч і праворуч від `...` мусить бути однаковим.",
      source: "lec17 S83–S86"
    },
    {
      id: "q1-r4",
      topicId: "Q1",
      title: "Порожній пакет в unary fold",
      prompt: "Які оператори дозволені для порожнього пакета в unary fold і які дають значення?",
      rule: "Тільки три: `&&` дає `true`, `||` дає `false`, `,` дає `void()`. Будь-який інший оператор (`+`, `-`, `*`, `&`, `<<`) — помилка компіляції.",
      code: `(args && ...);    // empty -> true
(args || ...);    // empty -> false
(args , ...);     // empty -> void()
(args + ... + 0); // binary -> empty -> 0`,
      pitfall: "Не пиши `(args + ...)` для функції, яку можна викликати без аргументів.",
      source: "lec17 S79–S84"
    },
    {
      id: "q1-r5",
      topicId: "Q1",
      title: "Ліниве vs явне інстанціювання",
      prompt: "Коли інстанціюється тіло методу шаблону класу `Box<T>`?",
      rule: "При неявному інстанціюванні `Box<T>` — лише коли конкретний метод ODR-used (викликаний). При явному `template struct Box<T>;` — усі нешаблонні методи одразу.",
      code: `struct Tag {};
Box<Tag> b{};             // OK: doubled() не викликається
// b.doubled();           // ERROR: operator+ відсутній
// template struct Box<Tag>; // ERROR: інстанціює все`,
      pitfall: "Оголошення `Box<Tag> b;` НЕ перевіряє тіла невикликаних методів.",
      source: "lec17 S9–S12, S49 · lec33 S11"
    },
    {
      id: "q1-r6",
      topicId: "Q1",
      title: "Нетипові параметри та CTAD",
      prompt: "Чому `Buf<int, 3>` і `Buf<int, 4>` не присвоюються один одному, і що таке часткове CTAD?",
      rule: "Нетиповий параметр `N` відомий під час компіляції та є частиною типу — інстанціації несумісні. CTAD (C++17) працює за принципом «усе або нічого»: частково вказати аргументи шаблону класу не можна.",
      code: `template <class T, std::size_t N> struct Buf { T d[N]; };
Buf<int, 3> a{}; Buf<int, 4> b{};
// a = b; // ERROR: різні типи`,
      pitfall: "Не плутати нетиповий параметр шаблону `N` із параметром конструктора `std::size_t n`.",
      source: "lec17 S14, S100–S105 · Midterm №7"
    }
  ];

  const mcqs = [
    {
      id: "q1-m01",
      topicId: "Q1",
      caseRef: "q1_deduction",
      prompt: "Що станеться під час компіляції виклику `choose(6, 8.0)`?",
      code: `template <class T>
T choose(T a, T b) { return a < b ? b : a; }

int main() {
  auto r = choose(6, 8.0);
}`,
      options: [
        "Помилка компіляції: конфлікт виведення `T` (`int` vs `double`)",
        "Скомпілюється, `T = double`, `r = 8.0`",
        "Скомпілюється, `T = int`, `r = 8`",
        "Скомпілюється, але буде warning про звуження"
      ],
      correct: [0],
      multi: false,
      why: "Під час виведення аргументів шаблону (deduction) неявні перетворення не виконуються. Перший аргумент виводить `T = int`, другий — `T = double`.",
      pitfall: "Плутати виклик шаблону зі звичайною функцією `double choose(double, double)`.",
      source: "lec17 S5 · Midterm №7",
      verifyCpp: {
        expect: "diagnostic",
        code: `template <class T>
T choose(T a, T b) { return a < b ? b : a; }
int main() { auto r = choose(6, 8.0); (void)r; }`
      }
    },
    {
      id: "q1-m02",
      topicId: "Q1",
      caseRef: "q1_deduction",
      prompt: "Який тип і значення матиме `r` у виклику `choose<double>(6, 8.5)`?",
      code: `template <class T>
T choose(T a, T b) { return a < b ? b : a; }

auto r = choose<double>(6, 8.5);`,
      options: [
        "`double`, значення `8.5`",
        "Помилка компіляції: `6` має тип `int`",
        "`int`, значення `8`",
        "`double`, значення `8.0`"
      ],
      correct: [0],
      multi: false,
      why: "Коли `T` задано явно як `double`, виведення не відбувається — звичайне неявне перетворення `int → double` дозволене.",
      pitfall: "Вважати, що явний `<double>` усе одно забороняє передати `int`.",
      source: "lec17 S17 · Midterm №7",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "8.5",
        code: `#include <iostream>
#include <type_traits>
template <class T> T choose(T a, T b) { return a < b ? b : a; }
int main() {
  auto r = choose<double>(6, 8.5);
  static_assert(std::is_same_v<decltype(r), double>);
  std::cout << r;
}`
      }
    },
    {
      id: "q1-m03",
      topicId: "Q1",
      caseRef: "q1_deduction",
      prompt: "Яким типом буде виведено `T` при виклику `f(ref)`?",
      code: `template <class T>
void f(T x);

const int val = 10;
const int& ref = val;
f(ref);`,
      options: [
        "`int`",
        "`const int`",
        "`const int&`",
        "`int&`"
      ],
      correct: [0],
      multi: false,
      why: "Оскільки параметр `x` передається за значенням, відкидаються і посилання `&`, і top-level `const` — створюється копія, тому `T = int`.",
      pitfall: "Переносити `const` у `T` там, де параметр передається за значенням.",
      source: "lec17 S3–S5",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "ok",
        code: `#include <iostream>
#include <type_traits>
template <class T>
void f(T x) {
  static_assert(std::is_same_v<T, int>);
  std::cout << (x == 10 ? "ok" : "bad");
}
int main() { const int val = 10; const int& ref = val; f(ref); }`
      }
    },
    {
      id: "q1-m04",
      topicId: "Q1",
      caseRef: "q1_deduction",
      prompt: "Яким буде `T` і тип параметра `x` у виклику `g(c)`?",
      code: `template <class T>
void g(T& x);

const int c = 5;
g(c);`,
      options: [
        "`T = const int`, `x` має тип `const int&`",
        "`T = int`, `x` має тип `int&`",
        "Помилка компіляції: `const` не прив’язується до `T&`",
        "`T = const int&`, `x` має тип `const int&`"
      ],
      correct: [0],
      multi: false,
      why: "Для параметра `T&` посилальна частина збігається з `&`, а `const` зберігається всередині `T` — тому `T = const int`.",
      pitfall: "Думати, що `T&` завжди вимагає неконстантний об’єкт.",
      source: "lec17 S3–S5",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "ok",
        code: `#include <iostream>
#include <type_traits>
template <class T>
void g(T& x) {
  static_assert(std::is_same_v<T, const int>);
  static_assert(std::is_same_v<decltype(x), const int&>);
  std::cout << (x == 5 ? "ok" : "bad");
}
int main() { const int c = 5; g(c); }`
      }
    },
    {
      id: "q1-m05",
      topicId: "Q1",
      caseRef: "q1_deduction",
      prompt: "Що виведеться для `T` і `decltype(x)` у виклику `relay(v)`?",
      code: `template <class T>
void relay(T&& x);

int v = 42;
relay(v);`,
      options: [
        "`T = int&`, `decltype(x) = int&`",
        "`T = int`, `decltype(x) = int&&`",
        "`T = int&&`, `decltype(x) = int&&`",
        "Помилка компіляції: lvalue не передається у `T&&`"
      ],
      correct: [0],
      multi: false,
      why: "`T&&` — forwarding reference. Для lvalue `v` компілятор виводить `T = int&`, а reference collapsing `int& &&` дає `int&`.",
      pitfall: "Забувати, що `T` стає посиланням `int&`, а не просто `int`.",
      source: "lec17 · Midterm №5",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "ok",
        code: `#include <iostream>
#include <type_traits>
template <class T>
void relay(T&& x) {
  static_assert(std::is_same_v<T, int&>);
  static_assert(std::is_same_v<decltype(x), int&>);
  std::cout << (x == 42 ? "ok" : "bad");
}
int main() { int v = 42; relay(v); }`
      }
    },
    {
      id: "q1-m06",
      topicId: "Q1",
      caseRef: "q1_deduction",
      prompt: "Що поверне виклик `add(2, 3.5)` у C++20?",
      code: `auto add(auto a, auto b) { return a + b; }
auto r = add(2, 3.5);`,
      options: [
        "`double` зі значенням `5.5`",
        "Помилка компіляції: конфлікт типів `auto`",
        "`int` зі значенням `5`",
        "Помилка компіляції: `auto` у параметрах заборонено в C++20"
      ],
      correct: [0],
      multi: false,
      why: "В abbreviated function template (C++20) кожне `auto` оголошує окремий параметр шаблону: `template<class T1, class T2>`.",
      pitfall: "Вважати, що два `auto` в параметрах зобов’язують однаковий тип.",
      source: "lec17 S108",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "5.5",
        code: `#include <iostream>
#include <type_traits>
auto add(auto a, auto b) { return a + b; }
int main() {
  auto r = add(2, 3.5);
  static_assert(std::is_same_v<decltype(r), double>);
  std::cout << r;
}`
      }
    },
    {
      id: "q1-m07",
      topicId: "Q1",
      caseRef: "q1_deduction",
      prompt: "Чи скомпілюється присвоєння `a = b;`?",
      code: `template <class T, std::size_t N>
struct Buf { T data[N]{}; };

int main() {
  Buf<int, 3> a{};
  Buf<int, 4> b{};
  a = b;
}`,
      options: [
        "Ні: `Buf<int, 3>` і `Buf<int, 4>` — різні типи",
        "Так: скопіюються перші 3 елементи",
        "Так, якщо додати `const` до `b`",
        "UB під час виконання"
      ],
      correct: [0],
      multi: false,
      why: "Нетиповий параметр `N` є частиною типу інстанціювання шаблону класу, тому `Buf<int, 3>` і `Buf<int, 4>` несумісні.",
      pitfall: "Думаючи про буфери, сприймати `N` як поле об’єкта замість частини типу.",
      source: "lec17 S14 · Midterm №7",
      verifyCpp: {
        expect: "diagnostic",
        code: `#include <cstddef>
template <class T, std::size_t N> struct Buf { T data[N]{}; };
int main() { Buf<int, 3> a{}; Buf<int, 4> b{}; a = b; }`
      }
    },
    {
      id: "q1-m08",
      topicId: "Q1",
      caseRef: "q1_fold",
      prompt: "Що виведе `sub_left(10, 3, 2)`?",
      code: `template <class... Ts>
int sub_left(Ts... args) { return (... - args); }`,
      options: [
        "`5`",
        "`9`",
        "`-5`",
        "Помилка компіляції"
      ],
      correct: [0],
      multi: false,
      why: "Unary left fold `(... - args)` розгортається зліва направо: `((10 - 3) - 2) = 7 - 2 = 5`.",
      pitfall: "Розгортати як `10 - (3 - 2)` — це unary right fold.",
      source: "lec17 S83–S84",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "5",
        code: `#include <iostream>
template <class... Ts> int sub_left(Ts... args) { return (... - args); }
int main() { std::cout << sub_left(10, 3, 2); }`
      }
    },
    {
      id: "q1-m09",
      topicId: "Q1",
      caseRef: "q1_fold",
      prompt: "Що виведе `sub_right(10, 3, 2)`?",
      code: `template <class... Ts>
int sub_right(Ts... args) { return (args - ...); }`,
      options: [
        "`9`",
        "`5`",
        "`11`",
        "Помилка компіляції"
      ],
      correct: [0],
      multi: false,
      why: "Unary right fold `(args - ...)` розгортається справа наліво: `(10 - (3 - 2)) = 10 - 1 = 9`.",
      pitfall: "Автоматично рахувати зліва направо через звичну асоціативність `-`.",
      source: "lec17 S83–S84",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "9",
        code: `#include <iostream>
template <class... Ts> int sub_right(Ts... args) { return (args - ...); }
int main() { std::cout << sub_right(10, 3, 2); }`
      }
    },
    {
      id: "q1-m10",
      topicId: "Q1",
      caseRef: "q1_fold",
      prompt: "Який результат повернуть `bleft(4, 1)` і `bright(4, 1)`?",
      code: `template <class... Ts>
int bleft(Ts... args) { return (10 - ... - args); }

template <class... Ts>
int bright(Ts... args) { return (args - ... - 10); }`,
      options: [
        "`bleft = 5`, `bright = 13`",
        "`bleft = 5`, `bright = -7`",
        "`bleft = 13`, `bright = 5`",
        "`bleft = 5`, `bright = 5`"
      ],
      correct: [0],
      multi: false,
      why: "`bleft`: `((10 - 4) - 1) = 5`. `bright`: `(4 - (1 - 10)) = 4 - (-9) = 13`.",
      pitfall: "Загубити подвійний мінус у `4 - (1 - 10)`.",
      source: "lec17 S84",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "5 13",
        code: `#include <iostream>
template <class... Ts> int bleft(Ts... args) { return (10 - ... - args); }
template <class... Ts> int bright(Ts... args) { return (args - ... - 10); }
int main() { std::cout << bleft(4, 1) << ' ' << bright(4, 1); }`
      }
    },
    {
      id: "q1-m11",
      topicId: "Q1",
      caseRef: "q1_fold",
      prompt: "Оберіть усі оператори, для яких **unary fold** компілюється з порожнім пакетом аргументів:",
      options: [
        "`&&` (дає `true`)",
        "`||` (дає `false`)",
        "`,` (дає `void()`)",
        "`+` (дає `0`)"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "Стандарт C++17 визначає порожнє значення для unary fold лише для `&&` (`true`), `||` (`false`) і `,` (`void()`). Для `+` потрібен binary fold `(args + ... + 0)`.",
      pitfall: "Припускати, що `+` і `*` автоматично мають нейтральні елементи `0` і `1`.",
      source: "lec17 S79–S84",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 0",
        code: `#include <iostream>
template <class... Ts> bool f_and(Ts... a) { return (a && ...); }
template <class... Ts> bool f_or(Ts... a) { return (a || ...); }
template <class... Ts> void f_comma(Ts... a) { (a , ...); }
int main() {
  f_comma();
  std::cout << f_and() << ' ' << f_or();
}`
      }
    },
    {
      id: "q1-m12",
      topicId: "Q1",
      caseRef: "q1_box_3",
      prompt: "Чи скомпілюється `main()`, хоча `NoAdd` не підтримує `+`?",
      code: `struct NoAdd {};

template <class T>
struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
};

int main() {
  Box<NoAdd> b{{}};
  (void)b.get();
}`,
      options: [
        "Так: тіло `doubled()` не інстанціюється, бо воно не викликається",
        "Ні: `operator+` перевіряється для всіх методів при створенні `Box<NoAdd>`",
        "Ні: `Box<NoAdd>` не має конструктора за замовчуванням",
        "Скомпілюється лише з `inline` перед `doubled()`"
      ],
      correct: [0],
      multi: false,
      why: "Члени-функції шаблону класу інстанціюються ліниво (лише при використанні). `get()` валідний для `NoAdd`, а `doubled()` не ODR-used.",
      pitfall: "Думати, що інстанціювання класу одразу компілює тіла всіх його методів.",
      source: "lec17 S9–S11 · case q1_box_3",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "ok",
        code: `#include <iostream>
struct NoAdd {};
template <class T> struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
};
int main() { Box<NoAdd> b{{}}; (void)b.get(); std::cout << "ok"; }`
      }
    },
    {
      id: "q1-m13",
      topicId: "Q1",
      caseRef: "q1_box_2",
      prompt: "Що станеться, якщо до попереднього прикладу додати виклик `b.doubled();`?",
      code: `struct NoAdd {};
template <class T> struct Box {
  T value;
  T get() const { return value; }
  T doubled() const { return value + value; }
};
int main() {
  Box<NoAdd> b{{}};
  auto x = b.doubled();
  (void)x;
}`,
      options: [
        "Помилка компіляції під час інстанціювання `Box<NoAdd>::doubled()`",
        "Скомпілюється і викине `std::runtime_error`",
        "Скомпілюється, повернувши порожній `NoAdd{}`",
        "Помилка лінкера (undefined reference)"
      ],
      correct: [0],
      multi: false,
      why: "Виклик `b.doubled()` змушує компілятор згенерувати тіло `doubled()` для `T = NoAdd`, де вираз `value + value` некоректний.",
      pitfall: "Плутати помилку компіляції (інстанціювання шаблону) з помилкою лінкера або runtime.",
      source: "lec17 S11 · case q1_box_2",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct NoAdd {};
template <class T> struct Box {
  T value;
  T doubled() const { return value + value; }
};
int main() { Box<NoAdd> b{{}}; auto x = b.doubled(); (void)x; }`
      }
    },
    {
      id: "q1-m14",
      topicId: "Q1",
      caseRef: "q1_box_2",
      prompt: "Що станеться при явному інстанціюванні `template struct Box<NoAdd>;` без жодного виклику методів?",
      code: `struct NoAdd {};
template <class T> struct Box {
  T value;
  T doubled() const { return value + value; }
};
template struct Box<NoAdd>;
int main() {}`,
      options: [
        "Помилка компіляції: явне інстанціювання генерує всі нешаблонні методи",
        "Скомпілюється, бо `doubled()` не викликано в `main()`",
        "Помилка лінкера через відсутній `operator+`",
        "Скомпілюється, лише попередить про невикористаний клас"
      ],
      correct: [0],
      multi: false,
      why: "Явне інстанціювання `template struct Box<NoAdd>;` примусово інстанціює всі нешаблонні члени класу одразу, включно з `doubled()`.",
      pitfall: "Очікувати ліниве інстанціювання від явної директиви `template struct`.",
      source: "lec17 S49",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct NoAdd {};
template <class T> struct Box {
  T value;
  T doubled() const { return value + value; }
};
template struct Box<NoAdd>;
int main() {}`
      }
    },
    {
      id: "q1-m15",
      topicId: "Q1",
      caseRef: "q1_box_1",
      prompt: "Оберіть усі **правильні** твердження про шаблони класів:",
      options: [
        "Статичні поля `static` окремі для кожного інстанціювання (`Box<int>` ≠ `Box<double>`)",
        "Метод-шаблон усередині класу НЕ може бути `virtual`",
        "CTAD працює за принципом «усе або нічого» (часткового виведення немає)",
        "Дві згадки `Box<int>` у різних функціях створюють два різні типи"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "Кожна інстанціація — окремий клас (власні `static`), шаблонні методи не можуть бути `virtual`, CTAD не підтримує частковий список аргументів. А `Box<int>` всюди є тим самим типом.",
      pitfall: "Помилково думати, що `static`-лічильник спільний для всіх `Box<T>`.",
      source: "lec17 S12, S33–S34, S103"
    },
    {
      id: "q1-m16",
      topicId: "Q1",
      caseRef: "q1_fold",
      prompt: "Оберіть усі **правильні** твердження про variadic templates:",
      options: [
        "`sizeof...(Ts)` повертає кількість елементів у пакеті, а не байти",
        "У шаблоні класу пакет параметрів має бути останнім у списку",
        "Якщо в одному розгортанні два пакети, їхні довжини мають збігатися",
        "`sizeof...(args)` обчислюється під час виконання програми"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`sizeof...` — compile-time константа (кількість елементів), пакет класового шаблону мусить бути останнім, а паралельне розгортання двох пакетів вимагає однакової довжини.",
      pitfall: "Плутати `sizeof...(args)` із `sizeof(args)` (розмір у байтах).",
      source: "lec17 S68, S73, S76"
    }
  ];

  DATA.registerTopic("Q1", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
