(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q6.js");

  const notes = [
    {
      id: "q6-n1",
      topicId: "Q6",
      caseRef: "q6_trace",
      title: "Порядок конструювання і знищення підоб’єктів",
      summary:
        "Створення об’єкта в C++ завжди йде «зсередини назовні», а знищення — строго навпаки. Найголовніша пастка: **поля створюються у порядку їх оголошення в класі**, а НЕ в тому порядку, в якому ти написав їх після двокрапки в конструкторі!",
      sections: [
        {
          heading: "1. Порядок ctor / dtor і список ініціалізації",
          text:
            "Алгоритм такий: (1) базові класи, (2) поля у порядку **оголошення** зверху вниз, (3) тіло конструктора `{ ... }`. При знищенні все дзеркально: (1) тіло деструктора `{ ... }`, (2) поля **знизу вгору**, (3) базові класи. Це гарантує, що якщо полів не торкалися в конструкторі, вони все одно знищуються у зворотному до створення порядку.",
          code: `struct Pair {
  Part a, b;                      // порядок: спочатку a, потім b
  Pair() : b('K'), a('J') {}      // : b, a ІГНОРУЄТЬСЯ!
  ~Pair() { std::cout << '~'; }
};
// 1. Створення: +J  +K  P    (поля a→b, потім тіло Pair)
// 2. Знищення:   ~  -K  -J   (СПОЧАТКУ тіло ~Pair, потім поля b→a!)
// Разом: +J+KP~-K-J`,
          note: "Якщо конструктор `b('K')` кинув виключення, викличеться деструктор **лише** `a` (бо `b` і `Pair` не встигли створитися)."
        },
        {
          heading: "2. Локальний об’єкт і неініціалізовані поля",
          text:
            "Якщо в класі `struct Y { double n; N m; };` оголосити локальну змінну `Y x;` (без фігурних дужок `{}`), то для поля-класу `m` викличеться конструктор `N()`, а от фундаментальне поле `double n` залишиться **неініціалізованим сміттям** (не нулем!). Щоб занулити `n`, треба `Y x{};` або `double n = 0.0;`.",
          code: `struct Y { double n; N m; };
Y x;   // n — сміття (UB при читанні!), m — N()
Y z{}; // n == 0.0, m — N()`,
          note: "Це була помилка №3Б у квізі `special_members` — запам’ятай різницю між `double` і класом `N`."
        }
      ],
      codeExample: `#include <iostream>

struct Part {
  char id;
  explicit Part(char c) : id(c) { std::cout << '+' << id; }
  ~Part() { std::cout << '-' << id; }
};
struct Pair {
  Part a, b;
  Pair() : b('K'), a('J') { std::cout << 'P'; }
  ~Pair() { std::cout << '~'; }
};

int main() { Pair p; (void)p; }`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "+J+KP~-K-J"
      },
      pitfalls: [
        "Іти за порядком у списку ініціалізації `: b('K'), a('J')` замість порядку оголошення `Part a, b;`.",
        "Помилка з квізу `special_members` №3Б: відповідати, що `double n` у локальному `Y x;` автоматично дорівнює `0`."
      ],
      checklist: [
        "Трасую `ctor` за порядком оголошення полів, а `dtor` — у зворотному порядку.",
        "Знаю, які деструктори викликаються, якщо виключення кинуто в конструкторі 2-го поля.",
        "Пам’ятаю різницю між фундаментальним полем і полем-класом при `Y x;`."
      ],
      source: "lec11–13 · Midterm №4 · quiz special_members"
    },
    {
      id: "q6-n2",
      topicId: "Q6",
      caseRef: "q6_trace",
      title: "Шість спеціальних методів та Rule of 0/3/5",
      summary:
        "Компілятор може сам згенерувати до **6 спеціальних методів**: `B()`, `~B()`, копіювання (`B(const B&)` і `operator=(const B&)`) та переміщення (`B(B&&)` і `operator=(B&&)`). Інші методи на кшталт `B(int)` або `operator&()` до цієї шістки НЕ входять.",
      sections: [
        {
          heading: "1. Чому B y = x; — це НЕ оператор присвоювання",
          text:
            "Знак `=` часто збиває з пантелику. Дивись просто: змінна **`y` створюється прямо на цьому рядку**? Значить це **конструктор** (копіювання для `x`, переміщення для `std::move(x)`). Змінна `y` **уже існувала раніше**? Значить це **оператор присвоювання** `operator=`.",
          code: `B x;                 // default ctor
B y = x;             // copy ctor (y ще НЕ існував!)
B z = std::move(y);  // move ctor
x = z;               // copy assign (x вже існував)
z = std::move(x);    // move assign`,
          note: "Пам’ятай: `std::move(x)` сам нічого не рухає — він лише дозволяє викликати move-версію замість copy."
        },
        {
          heading: "2. Як твоє оголошення впливає на згенеровані методи",
          text:
            "Якщо ти сам оголосив **деструктор** (навіть `~S() = default;`), **copy ctor** або **copy assign**, компілятор вирішує, що клас керує чимось особливим, і **перестає автоматично генерувати move** (замість move буде тихе копіювання!). А якщо ти сам оголосив **move ctor** або **move assign**, компілятор неявно **видаляє (`= delete`) копіювання**. І ще: якщо поле класу має `= delete` на копіюванні, увесь зовнішній клас теж стає некопійованим.",
          code: `// Шпаргалка автогенерації (Rule of 5):
// 1. ~S() = default;   → move НЕ генерується (тихий copy)
// 2. S(S&&) = default; → copy ВИДАЛЯЄТЬСЯ (= delete)
// 3. B(int) і operator&() НЕ входять у 6 спецметодів!
struct Unit { Unit() = default; Unit(const Unit&) = delete; };
struct Package { Unit m; };
// Package b = a; // ПОМИЛКА: copy ctor неявно видалено через Unit!`,
          note: "Rule of 0: тримай дані у `std::vector`, `std::string`, `std::unique_ptr` і не пиши жодного зі спецметодів вручну."
        }
      ],
      codeExample: `#include <iostream>
#include <utility>

struct B {
  B() { std::cout << 'D'; }
  B(const B&) { std::cout << 'C'; }
  B(B&&) noexcept { std::cout << 'M'; }
  B& operator=(const B&) { std::cout << 'c'; return *this; }
  B& operator=(B&&) noexcept { std::cout << 'm'; return *this; }
};

int main() {
  B x;
  B y = x;
  B z(std::move(y));
  x = z;
  z = std::move(x);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "DCMcm"
      },
      pitfalls: [
        "Помилка з мідтерму №4В: називати `Part q = p;` оператором присвоювання через знак `=`.",
        "Очікувати швидкого move після додавання порожнього `~Foo() {}` — move пригнічується!"
      ],
      checklist: [
        "Безпомилково розрізняю `B y = x;` (copy ctor) і `y = x;` (copy assign).",
        "Знаю, коли компілятор пригнічує або видаляє copy/move операції.",
        "Вмію пояснити `= delete` propagation на прикладі `Package { Unit m; }`."
      ],
      source: "lec11–13 · lec29 · quiz special_members"
    },
    {
      id: "q6-n3",
      topicId: "Q6",
      caseRef: "q6_buffer_compile_only",
      title: "Поверхневе vs глибоке копіювання та клас Buffer",
      summary:
        "Якщо клас вручну володіє сирим вказівником `int* data_ = new int[n]`, дефолтне копіювання скопіює лише **саму адресу** (поверхневе / shallow copy). Тоді два об’єкти дивитимуться в одну пам’ять, і при виході з функції обидва зроблять `delete[]` на ту саму адресу — **double free (UB)**!",
      sections: [
        {
          heading: "1. Глибоке копіювання, move та copy-and-swap",
          text:
            "Правильний **Rule of 5** клас (`Buffer`): (1) у copy ctor виділяє *новий* масив і копіює елементи (**глибоке копіювання**); (2) у move ctor «перехоплює» вказівник і **обнуляє джерело** (`nullptr`), щоб його деструктор не звільнив забрану пам’ять; (3) позначає move як **`noexcept`** — при релокації `std::vector` переміщує елементи **лише якщо move є `noexcept` АБО копіювання взагалі немає** (інакше тихо копіює через `std::move_if_noexcept`, щоб при виключенні не пошкодити старий буфер!); (4) оператор присвоювання робить через **copy-and-swap** (`operator=(Buffer o)`), який автоматично захищає від `b = b;` і виключень.",
          code: `Buffer(Buffer&& o) noexcept
  : n_(std::exchange(o.n_, 0)), data_(std::exchange(o.data_, nullptr)) {}
Buffer& operator=(Buffer o) noexcept {
  std::swap(n_, o.n_); std::swap(data_, o.data_); return *this;
}`,
          note: "Не забувай `std::exchange` або ручне `o.data_ = nullptr;` у move ctor!"
        }
      ],
      codeExample: `#include <algorithm>
#include <cstddef>
#include <utility>

class Buffer {
  std::size_t n_ = 0;
  int* data_ = nullptr;
public:
  explicit Buffer(std::size_t n = 0) : n_(n), data_(n ? new int[n]{} : nullptr) {}
  ~Buffer() { delete[] data_; }
  Buffer(const Buffer& o) : n_(o.n_), data_(o.n_ ? new int[o.n_] : nullptr) {
    std::copy_n(o.data_, o.n_, data_);
  }
  Buffer(Buffer&& o) noexcept : n_(std::exchange(o.n_, 0)), data_(std::exchange(o.data_, nullptr)) {}
  Buffer& operator=(Buffer o) noexcept {
    std::swap(n_, o.n_);
    std::swap(data_, o.data_);
    return *this;
  }
};`,
      verifyCpp: {
        expect: "compile_only"
      },
      pitfalls: [
        "Забути `other.data_ = nullptr;` у move-конструкторі → double free при виклику обох деструкторів.",
        "Писати власний `delete[]` без визначення copy/move (порушення Rule of 5)."
      ],
      checklist: [
        "Пояснюю double free при shallow copy сирого вказівника.",
        "Знаю, чому move-конструктор і move-assignment мають бути `noexcept`.",
        "Розумію copy-and-swap і перевагу Rule of 0."
      ],
      source: "lec13 · lec29 · case q6_buffer_compile_only"
    }
  ];

  const rules = [
    {
      id: "q6-r1",
      topicId: "Q6",
      title: "Порядок ініціалізації полів",
      prompt: "У якому порядку конструюються й знищуються поля класу?",
      rule: "Конструювання: база → поля в порядку **оголошення** → тіло ctor. Знищення: тіло dtor → поля у зворотному порядку → база.",
      code: `struct Pair { Part a, b; Pair() : b('K'), a('J') {} };
// Ctor order: a ('J'), then b ('K')!`,
      pitfall: "Member initializer list НЕ задає порядок конструювання.",
      source: "Midterm №4"
    },
    {
      id: "q6-r2",
      topicId: "Q6",
      title: "B y = x; — це конструктор, а не =",
      prompt: "Який метод викликає `B y = x;`?",
      rule: "Конструктор копіювання `B(const B&)`. Оператор присвоювання `operator=` викликається лише для **вже існуючого** об’єкта (`y = x;`).",
      code: `B y = x;          // copy ctor
y = x;            // copy assign
B z = std::move(x); // move ctor`,
      pitfall: "Найпоширеніша описка через символ `=`.",
      source: "Midterm №4 · quiz special_members №2"
    },
    {
      id: "q6-r3",
      topicId: "Q6",
      title: "Локальний об’єкт і фундаментальні поля",
      prompt: "Яке значення має `x.n` для локального `Y x;` у `struct Y { double n; N m; };`?",
      rule: "`x.n` **неініціалізоване** (сміття, UB при читанні), а `x.m` конструюється через `N()`. Щоб занулити `n`, треба `Y x{};` або `double n = 0.0;`.",
      code: `struct Y { double n; N m; };
Y x;   // n is uninitialized! m calls N()
Y z{}; // n is 0.0, m calls N()`,
      pitfall: "Помилка з квізу `special_members` №3Б.",
      source: "quiz special_members №3Б"
    },
    {
      id: "q6-r4",
      topicId: "Q6",
      title: "Коли move пригнічується",
      prompt: "Чому оголошення `~Foo()` прибирає автоматичний move-конструктор?",
      rule: "Будь-яке явне оголошення `~T()`, copy ctor або copy assign пригнічує неявні move-операції; явне move неявно видаляє (`= delete`) copy-операції.",
      code: `struct A { ~A() = default; }; // NO implicit move! Only copy!`,
      pitfall: "`= default` на деструкторі теж вважається user-declared і пригнічує move.",
      source: "lec29 · Rule of 5"
    },
    {
      id: "q6-r5",
      topicId: "Q6",
      title: "Shallow vs deep copy (Buffer)",
      prompt: "Що станеться, якщо скопіювати клас із сирим `int* data_` дефолтним copy ctor?",
      rule: "Поверхневе копіювання: два об’єкти володіють однією адресою → при знищенні відбудеться double free (UB).",
      code: `Buffer(Buffer&& o) noexcept
  : n_(std::exchange(o.n_, 0)), data_(std::exchange(o.data_, nullptr)) {}`,
      pitfall: "У move-конструкторі обов’язково зануляти вказівник джерела.",
      source: "lec13 · case q6_buffer_compile_only"
    }
  ];

  const mcqs = [
    {
      id: "q6-m01",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Що виведе програма?",
      code: `struct P {
  char c;
  explicit P(char c) : c(c) { std::cout << '+' << c; }
  ~P() { std::cout << '-' << c; }
};
struct Pair {
  P a, b;
  Pair() : b('K'), a('J') { std::cout << 'P'; }
  ~Pair() { std::cout << '~'; }
};
int main() { Pair p; }`,
      options: ["`+J+KP~-K-J`", "`+K+JP~-J-K`", "`+J+KP-K-J~`", "`+J+KP~-J-K`"],
      correct: [0],
      multi: false,
      why: "Поля конструюються в порядку оголошення (`a='J'`, `b='K'`), потім тіло `P`. Знищення: спершу тіло `~Pair` (`~`), потім `b` (`-K`), потім `a` (`-J`).",
      pitfall: "Переплутати позицію `~` (тіло деструктора йде ДО знищення полів) або порядок полів.",
      source: "Midterm №4",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "+J+KP~-K-J",
        code: `#include <iostream>
struct P {
  char c;
  explicit P(char c) : c(c) { std::cout << '+' << c; }
  ~P() { std::cout << '-' << c; }
};
struct Pair {
  P a, b;
  Pair() : b('K'), a('J') { std::cout << 'P'; }
  ~Pair() { std::cout << '~'; }
};
int main() { Pair p; (void)p; }`
      }
    },
    {
      id: "q6-m02",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Який метод викликає рядок `B y = x;`?",
      code: `B x;
B y = x;`,
      options: [
        "Конструктор копіювання `B(const B&)`",
        "Оператор присвоювання копіюванням `B::operator=(const B&)`",
        "Конструктор за замовчуванням + присвоювання",
        "Конструктор переміщення"
      ],
      correct: [0],
      multi: false,
      why: "`y` створюється на цьому рядку — це copy initialization, тому викликається виключно copy constructor.",
      pitfall: "Знак `=` в оголошенні не означає виклик `operator=`.",
      source: "Midterm №4В · quiz special_members №2",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "DC",
        code: `#include <iostream>
struct B {
  B() { std::cout << 'D'; }
  B(const B&) { std::cout << 'C'; }
  B& operator=(const B&) { std::cout << '='; return *this; }
};
int main() { B x; B y = x; (void)y; }`
      }
    },
    {
      id: "q6-m03",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Усередині функції оголошено `Y x;`. Чи отримує `x.n` автоматично значення `0`?",
      code: `struct N { N() {} };
struct Y { double n; N m; };
void f() { Y x; }`,
      options: [
        "Ні: `n` неініціалізоване (сміття), а для `m` викликається `N()`",
        "Так: обидва поля ініціалізуються нулем",
        "Ні: ні `n`, ні `m` не ініціалізуються",
        "Помилка компіляції"
      ],
      correct: [0],
      multi: false,
      why: "Default-initialization для локального об’єкта залишає фундаментальні поля без значення, але викликає конструктор за замовчуванням для полів-класів.",
      pitfall: "Помилка з квізу `special_members` №3Б.",
      source: "quiz special_members №3Б"
    },
    {
      id: "q6-m04",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Чи скомпілюється `Package w(srcW);`?",
      code: `struct Unit {
  Unit() = default;
  Unit(const Unit&) = delete;
};
struct Package { Unit m; };
int main() { Package srcW; Package w(srcW); (void)w; }`,
      options: [
        "Ні: copy constructor `Package` неявно видалено через `Unit`",
        "Так, виконається побайтове копіювання",
        "Так, викличеться default ctor для `m`",
        "Помилка лінкера"
      ],
      correct: [0],
      multi: false,
      why: "Коли поле не має доступного copy constructor, згенерований copy constructor зовнішнього класу стає `= delete`.",
      pitfall: "Думаючи про `Package`, забувати про обмеження його поля `Unit`.",
      source: "quiz special_members №4",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct Unit { Unit() = default; Unit(const Unit&) = delete; };
struct Package { Unit m; };
int main() { Package srcW; Package w(srcW); (void)w; }`
      }
    },
    {
      id: "q6-m05",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Якщо конструктор `Part('K')` у `Pair` кидає виключення (де `Part a, b;` вже має сконструйовану `a`), які деструктори викличуться?",
      options: [
        "Лише `~Part()` для `a`",
        "`~Part()` для `a`, `~Part()` для `b` і `~Pair()`",
        "`~Part()` для `a` і `~Pair()`",
        "Жоден"
      ],
      correct: [0],
      multi: false,
      why: "Деструктори викликаються лише для тих об’єктів/підоб’єктів, чиє конструювання **повністю завершилося**.",
      pitfall: "Викликати `~Pair()` або `~b`, хоча вони не завершили конструювання.",
      source: "Midterm №4Г"
    },
    {
      id: "q6-m06",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Що станеться з `auto q = std::move(s);` якщо `S` має оголошений деструктор `~S() = default;`?",
      code: `struct S {
  ~S() = default;
  S() = default;
  S(const S&) { std::cout << 'C'; }
  S(S&&) noexcept { std::cout << 'M'; }
};`,
      options: [
        "Викличеться `M` (бо move явно оголошений)",
        "Викличеться `C` (бо `~S` заборонив move)",
        "Помилка компіляції",
        "Нічого не виведе"
      ],
      correct: [0],
      multi: false,
      why: "`~S()` пригнічує лише **неявну генерацію** move; якщо ж `S(S&&)` оголошено явно, він нормально використовується.",
      pitfall: "Вважати, що `~S()` забороняє навіть явно написаний move constructor.",
      source: "lec29",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "M",
        code: `#include <iostream>
#include <utility>
struct S {
  ~S() = default;
  S() = default;
  S(const S&) { std::cout << 'C'; }
  S(S&&) noexcept { std::cout << 'M'; }
};
int main() { S s; S q = std::move(s); (void)q; }`
      }
    },
    {
      id: "q6-m07",
      topicId: "Q6",
      caseRef: "q6_buffer_compile_only",
      prompt: "Що станеться, якщо у класі `S` оголосити лише `~S() = default;` без явного move?",
      options: [
        "Копіювання згенерується, а неявного move НЕ буде (`std::move(s)` викличе copy)",
        "Обидва copy і move згенеруються",
        "Клас стане non-copyable",
        "Помилка компіляції"
      ],
      correct: [0],
      multi: false,
      why: "User-declared destructor пригнічує автоматичну генерацію move constructor і move assignment.",
      pitfall: "Додавати порожній `~S() {}` «для краси» й непомітно ламати move-семантику.",
      source: "lec29 · Rule of 5",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "C",
        code: `#include <iostream>
#include <utility>
struct Tracked {
  Tracked() = default;
  Tracked(const Tracked&) { std::cout << 'C'; }
  Tracked(Tracked&&) noexcept { std::cout << 'M'; }
};
struct S { Tracked t; ~S() = default; };
int main() { S a; S b = std::move(a); (void)b; }`
      }
    },
    {
      id: "q6-m08",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Що відбудеться при спробі скопіювати об’єкт, у якого явно оголошено лише `S(S&&) = default;`?",
      code: `struct S { S() = default; S(S&&) = default; };
int main() { S a; S b = a; (void)b; }`,
      options: [
        "Помилка компіляції: copy constructor неявно видалений",
        "Скомпілюється через move",
        "Скомпілюється через копіювання",
        "UB"
      ],
      correct: [0],
      multi: false,
      why: "Явне оголошення move constructor неявно видаляє (`= delete`) copy constructor і copy assignment.",
      pitfall: "Очікувати автоматичної генерації copy поруч із явним move.",
      source: "lec29 · Rule of 5",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct S { S() = default; S(S&&) = default; };
int main() { S a; S b = a; (void)b; }`
      }
    },
    {
      id: "q6-m09",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Чому `std::move(x)` сам по собі нічого НЕ переміщує?",
      options: [
        "Це лише `static_cast` до rvalue-посилання (xvalue); переміщення виконує move ctor / move assign",
        "Тому що він копіює пам’ять",
        "Він працює лише у C++23",
        "Він викликає `memcpy`"
      ],
      correct: [0],
      multi: false,
      why: "`std::move` не генерує жодного коду переміщення — він тільки змінює категорію виразу.",
      pitfall: "Писати `const T x; std::move(x);` — `const T&&` тихо зв’яжеться з `const T&` (копіюванням!).",
      source: "lec29 · Midterm №5"
    },
    {
      id: "q6-m10",
      topicId: "Q6",
      caseRef: "q6_buffer_compile_only",
      prompt: "Чому в `Buffer` оператор присвоювання за значенням `Buffer& operator=(Buffer o)` безпечний до самоприсвоєння?",
      options: [
        "Копія/move створюється в параметрі `o` до `swap`, а старі ресурси знищуються після виходу з функції",
        "Компілятор додає `if (this == &o)`",
        "`swap` ігнорує самоприсвоєння",
        "Це заборонено стандартом"
      ],
      correct: [0],
      multi: false,
      why: "Copy-and-swap також дає сильну гарантію безпеки виключень: якщо копіювання `o` кине, поточний об’єкт не зміниться.",
      pitfall: "Звільняти `delete[] data_;` ДО копіювання `other.data_` при `b = b`.",
      source: "lec13 · case q6_buffer_compile_only"
    },
    {
      id: "q6-m11",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Оберіть усі **правильні** твердження про 6 спеціальних методів:",
      options: [
        "`B(int)` НЕ є одним із 6 спеціальних методів",
        "`B* operator&()` НЕ є одним із 6 спеціальних методів",
        "`B(const B&)` — це конструктор копіювання",
        "`B& operator=(B&&)` — це присвоювання переміщенням"
      ],
      correct: [0, 1, 2, 3],
      multi: true,
      why: "У квізі `special_members` №1 саме `B(int)` та `operator&()` були зайвими серед 8 оголошень.",
      pitfall: "Плутати перевантажений конструктор або `operator&` зі спецметодом.",
      source: "quiz special_members №1"
    },
    {
      id: "q6-m12",
      topicId: "Q6",
      caseRef: "q6_trace",
      prompt: "Оберіть усі випадки, коли `std::vector` може **переміщувати** елементи під час релокації:",
      options: [
        "Move constructor позначений `noexcept`",
        "Елемент не має copy constructor (лише move)",
        "Move constructor НЕ `noexcept` і тип має copy constructor",
        "Тип є `int`"
      ],
      correct: [0, 1, 3],
      multi: true,
      why: "Якщо є copy ctor і move ctor не `noexcept`, `std::vector` обере **копіювання** (`std::move_if_noexcept`), щоб зберегти сильну гарантію безпеки виключень.",
      pitfall: "Забувати `noexcept` на move-конструкторі.",
      source: "lec21 · lec29"
    }
  ];

  DATA.registerTopic("Q6", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
