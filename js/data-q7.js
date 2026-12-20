(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q7.js");

  const notes = [
    {
      id: "q7-n1",
      topicId: "Q7",
      caseRef: "q7_states",
      title: "unique_ptr: ексклюзивне володіння та observer",
      summary:
        "`std::unique_ptr<T>` — це «єдиний господар» об’єкта в купі. Він сам викличе `delete`, коли вийде з області видимості, і за розміром такий самий, як звичайний вказівник. Його **не можна копіювати** (інакше було б двоє господарів), але можна **передати** іншому через `std::move`.",
      sections: [
        {
          heading: "1. Чому observer залишається живим після std::move(u)",
          text:
            "Уяви, що `18` лежить у коробці на складі (у купі), а `u` — це ключ від складу. Рядок `int* observer = u.get();` просто записує адресу складу на листочок. Коли ти робиш `auto moved = std::move(u);`, ти **передаєш ключ** іншій людині (`u` стає `nullptr`), але сам склад і число `18` **нікуди не переїхали**! Тому `*observer` і далі показує `18` і є повністю валідним, поки живий `moved`.",
          code: `auto u = std::make_unique<int>(18); // sizeof(u) == sizeof(int*)
int* observer = u.get();    // адреса в купі (без володіння)
auto moved = std::move(u);  // u == nullptr, moved володіє 18
// *observer == 18 — ВАЛІДНО! Не роби delete observer!
// Конвенція передачі:
//   void sink(std::unique_ptr<T> p)  → передати володіння (через std::move)
//   void read(const T& x)            → просто прочитати (без володіння!)`,
          note: "Пам’ятай різницю методів: `get()` — просто підглянути адресу, `release()` — віддати сирий вказівник БЕЗ `delete`, `reset()` — видалити об’єкт і стати `nullptr`."
        }
      ],
      codeExample: `#include <iostream>
#include <memory>

int main() {
  auto u = std::make_unique<int>(18);
  int* observer = u.get();
  auto moved = std::move(u);
  std::cout << (u == nullptr) << ' ' << *observer << ' ' << *moved;
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 18 18"
      },
      pitfalls: [
        "Помилка з мідтерму №2В: думати, що `observer` стає невалідним після `std::move(u)`.",
        "Вручну викликати `delete observer;` — подвійне звільнення (UB)."
      ],
      checklist: [
        "Розрізняю `get()`, `release()`, `reset()` і `std::move(u)`.",
        "Пояснюю, чому `observer = u.get()` залишається дійсним після `std::move(u)`.",
        "Знаю, що `unique_ptr` не копіюється (`= delete`)."
      ],
      source: "lec31 · Midterm №2 · case q7_states"
    },
    {
      id: "q7-n2",
      topicId: "Q7",
      caseRef: "q7_cycle q7_weak",
      title: "shared_ptr, контрольний блок, цикли та weak_ptr",
      summary:
        "`std::shared_ptr<T>` дозволяє **кільком** власникам спільно тримати один об’єкт. Поруч з об’єктом створюється маленький **контрольний блок** із двома лічильниками: `strong` (скільки `shared_ptr` володіють) і `weak` (скільки `weak_ptr` просто спостерігають).",
      sections: [
        {
          heading: "1. Коли вмирає об’єкт, а коли — контрольний блок",
          text:
            "Об’єкт `T` знищується одразу, щойно `strong` впаде до **0** (навіть якщо ще існують `weak_ptr`!). А сам контрольний блок звільняється, коли `strong == 0` **і** `weak == 0`. `std::make_shared<T>(...)` виділяє об’єкт і блок одним шматком пам’яті — швидше, але пам’ять уся повернеться лише після смерті останнього `weak_ptr`. І ніколи не створюй два незалежні `shared_ptr` із одного сирого `T*` — буде два блоки й **double free**!",
          code: `auto p1 = std::make_shared<int>(9); // strong=1
auto p2 = p1;                       // strong=2
std::weak_ptr<int> w = p1;          // strong=2 (weak_ptr НЕ входить у use_count!)
auto p3 = w.lock();                 // strong=3 (lock створює тимчасовий shared_ptr!)
p1.reset();                         // strong=2 → об’єкт живий
// p1.use_count() після p3 == 3!`,
          note: "Щоб отримати доступ через `weak_ptr`, завжди пиши `if (auto p = w.lock()) { ... }`."
        },
        {
          heading: "2. Циклічне володіння і як його розірвати",
          text:
            "Якщо об’єкт `A` тримає `shared_ptr<B>`, а `B` у відповідь тримає `shared_ptr<A>`, то при виході з функції їхні лічильники впадуть з `2` до **`1`**, а не до `0`! Обидва тримають одне одного — деструктори ніколи не викличуться (**витік пам’яті**). Щоб розірвати цикл, одне зі зворотних посилань замінюють на **`std::weak_ptr`** (він не додає +1 до `strong`).",
          code: `struct A;
struct B { std::weak_ptr<A> parent; }; // weak_ptr розриває цикл!
// Без weak_ptr: a(use=2)↔b(use=2) → локальні зникають → a(use=1)↔b(use=1) → ВИТІК!`,
          note: "`weak_ptr` не має `if (w)` чи `w.get()` — користуйся `w.lock()` і `w.expired()`."
        }
      ],
      codeExample: `#include <iostream>
#include <memory>

int main() {
  auto s = std::make_shared<int>(9);
  std::weak_ptr<int> w = s;
  auto t = s;
  s.reset();
  auto ok1 = !w.lock() ? 0 : 1;
  t.reset();
  auto ok2 = !w.lock() ? 0 : 1;
  std::cout << ok1 << ' ' << ok2 << ' ' << w.expired();
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 0 1"
      },
      pitfalls: [
        "Плутати `expired()` і `lock()`: перевірити `!w.expired()`, а потім розіменувати — небезпечно в багатопоточності; завжди використовуйте `if (auto sp = w.lock())`.",
        "Стверджувати, що `weak_ptr` подовжує життя самого об’єкта — ні, він подовжує лише життя **контрольного блоку**."
      ],
      checklist: [
        "Відстежую `strong` і `weak` лічильники після копіювання, `reset()`, `lock()`.",
        "Пояснюю механізм витоку при циклі `shared_ptr` → `shared_ptr`.",
        "Вмію розірвати цикл за допомогою `std::weak_ptr`."
      ],
      source: "lec31 · Midterm №2 · cases q7_cycle, q7_weak"
    }
  ];

  const rules = [
    {
      id: "q7-r1",
      topicId: "Q7",
      title: "observer валідний після std::move(u)",
      prompt: "Чи можна розіменовувати `int* obs = u.get();` після `auto m = std::move(u);`?",
      rule: "Так! `std::move` передає володіння (переносить адресу в `m` і обнуляє `u`), але не переміщує сам об’єкт у купі — `obs` і надалі вказує на живий об’єкт.",
      code: `auto u = std::make_unique<int>(18);
int* obs = u.get();
auto m = std::move(u); // u == nullptr, *obs == 18 (valid!)`,
      pitfall: "Помилка з мідтерму №2В.",
      source: "Midterm №2В"
    },
    {
      id: "q7-r2",
      topicId: "Q7",
      title: "Два лічильники контрольного блоку",
      prompt: "Коли знищується об’єкт `T`, а коли — контрольний блок `shared_ptr`?",
      rule: "Об’єкт `T` знищується, коли `strong == 0`. Контрольний блок звільняється лише коли **`strong == 0 && weak == 0`**.",
      code: `// strong == 0 -> ~T() called; weak > 0 -> control block stays alive`,
      pitfall: "При `make_shared` пам’ять об’єкта й блоку виділена разом, тож уся вона звільниться лише при `weak == 0`.",
      source: "lec31"
    },
    {
      id: "q7-r3",
      topicId: "Q7",
      title: "Розрив циклу через weak_ptr",
      prompt: "Чому `A -> B -> A` на `shared_ptr` дає витік і як це виправити?",
      rule: "Після виходу з `scope` лічильники обох вузлів падають з 2 до 1 (не до 0!). Замініть зворотний вказівник на `std::weak_ptr<A>`.",
      code: `struct B { std::weak_ptr<A> parent; }; // does not increment strong`,
      pitfall: "Циклічний `shared_ptr` не ловиться звичайним RAII.",
      source: "lec31 · case q7_cycle"
    },
    {
      id: "q7-r4",
      topicId: "Q7",
      title: "unique_ptr: size & copy",
      prompt: "Чи можна копіювати `unique_ptr` і який його `sizeof`?",
      rule: "Копіювання `= delete` (лише `std::move`). З дефолтним deleter `sizeof(unique_ptr<T>) == sizeof(T*)` (zero overhead).",
      code: `// auto u2 = u1; // ERROR: copy ctor deleted
auto u2 = std::move(u1); // OK`,
      pitfall: "Передавати `unique_ptr` у функцію за значенням без `std::move`.",
      source: "lec31 · case q7_states"
    }
  ];

  const mcqs = [
    {
      id: "q7-m01",
      topicId: "Q7",
      caseRef: "q7_states",
      prompt: "Чи валідний `observer` після `auto moved = std::move(u);`?",
      code: `auto u = std::make_unique<int>(18);
int* observer = u.get();
auto moved = std::move(u);`,
      options: [
        "Так, `*observer == 18`, а `u == nullptr`",
        "Ні, `observer` став dangling після `std::move`",
        "Ні, `observer` теж став `nullptr`",
        "Помилка компіляції"
      ],
      correct: [0],
      multi: false,
      why: "Переміщується лише вказівник володіння всередині `unique_ptr`; сам об’єкт `int(18)` у купі не рухається, і `moved` ним володіє.",
      pitfall: "Помилка з мідтерму №2В.",
      source: "Midterm №2В · case q7_states",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 18",
        code: `#include <iostream>
#include <memory>
int main() {
  auto u = std::make_unique<int>(18);
  int* observer = u.get();
  auto moved = std::move(u);
  std::cout << (u == nullptr) << ' ' << *observer;
}`
      }
    },
    {
      id: "q7-m02",
      topicId: "Q7",
      caseRef: "q7_states",
      prompt: "Чи скомпілюється копіювання `std::unique_ptr`?",
      code: `#include <memory>
int main() { auto a = std::make_unique<int>(5); auto b = a; (void)b; }`,
      options: [
        "Ні: конструктор копіювання `unique_ptr` видалено",
        "Так, створяться дві копії `int(5)`",
        "Так, `a` стане `nullptr`",
        "Помилка лінкера"
      ],
      correct: [0],
      multi: false,
      why: "`unique_ptr` моделює ексклюзивне володіння, тому copy ctor і copy assign позначені `= delete`.",
      pitfall: "Переплутати з `std::auto_ptr` (видалений у C++17).",
      source: "lec31",
      verifyCpp: {
        expect: "diagnostic",
        code: `#include <memory>
int main() { auto a = std::make_unique<int>(5); auto b = a; (void)b; }`
      }
    },
    {
      id: "q7-m03",
      topicId: "Q7",
      caseRef: "q7_weak",
      prompt: "Що виведе `w.lock()` після `s.reset()` (I) і після `t.reset()` (II)?",
      code: `auto s = std::make_shared<int>(9);
std::weak_ptr<int> w = s;
auto t = s;
s.reset(); // (I)
t.reset(); // (II)`,
      options: [
        "Після (I) непорожній, після (II) порожній",
        "Порожній після обох",
        "Непорожній після обох",
        "Кидає виключення після (II)"
      ],
      correct: [0],
      multi: false,
      why: "Після (I) `t` ще тримає `strong == 1`, об’єкт живий. Після (II) `strong == 0`, об’єкт знищено, `w.lock()` повертає порожній `shared_ptr`.",
      pitfall: "Плутати `weak_ptr` із власником або чекати виключення від `lock()`.",
      source: "Midterm №2Б · case q7_weak",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 0",
        code: `#include <iostream>
#include <memory>
int main() {
  auto s = std::make_shared<int>(9);
  std::weak_ptr<int> w = s;
  auto t = s;
  s.reset();
  std::cout << static_cast<bool>(w.lock()) << ' ';
  t.reset();
  std::cout << static_cast<bool>(w.lock());
}`
      }
    },
    {
      id: "q7-m04",
      topicId: "Q7",
      caseRef: "q7_cycle",
      prompt: "Чому `A -> shared_ptr<B>` і `B -> shared_ptr<A>` не знищують об’єкти при виході з функції?",
      options: [
        "Після видалення локальних вказівників обидва мають `use_count() == 1`",
        "`shared_ptr` не викликає деструктори структур",
        "Контрольний блок блокується взаємно в потоці",
        "Помилка компіляції"
      ],
      correct: [0],
      multi: false,
      why: "Взаємні сильні посилання тримають `strong >= 1`, тому умова `strong == 0` ніколи не настає (витік пам’яті).",
      pitfall: "Забувати, що `shared_ptr` — це підрахунок посилань, а не GC.",
      source: "lec31 · case q7_cycle",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "2 2 1",
        code: `#include <iostream>
#include <memory>
struct B;
struct A { std::shared_ptr<B> b; };
struct B { std::shared_ptr<A> a; };
int main() {
  auto a = std::make_shared<A>();
  auto b = std::make_shared<B>();
  a->b = b; b->a = a;
  std::cout << a.use_count() << ' ' << b.use_count() << ' ';
  b->a.reset(); // break cycle so ASan stays clean
  std::cout << a.use_count();
}`
      }
    },
    {
      id: "q7-m05",
      topicId: "Q7",
      caseRef: "q7_states",
      prompt: "Яке значення `use_count()` після `auto p2 = p1; auto w = p1; auto p3 = w.lock();`?",
      options: ["`3`", "`4`", "`2`", "`1`"],
      correct: [0],
      multi: false,
      why: "`p1`, `p2` і `p3` (отриманий із `lock()`) — три сильні власники. `weak_ptr w` не збільшує `use_count()`.",
      pitfall: "Враховувати `weak_ptr` у `use_count()`.",
      source: "lec31",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "3",
        code: `#include <iostream>
#include <memory>
int main() {
  auto p1 = std::make_shared<int>(1);
  auto p2 = p1;
  std::weak_ptr<int> w = p1;
  auto p3 = w.lock();
  std::cout << p1.use_count();
}`
      }
    },
    {
      id: "q7-m06",
      topicId: "Q7",
      caseRef: "q7_states",
      prompt: "Що робить `u.release()` на `std::unique_ptr<int> u`?",
      options: [
        "Повертає сирий вказівник і обнуляє `u`, **НЕ** викликаючи `delete`",
        "Знищує об’єкт і обнуляє `u`",
        "Копіює об’єкт",
        "Зменшує `use_count()`"
      ],
      correct: [0],
      multi: false,
      why: "`release()` лише передає сире володіння назовні; `reset()` знищує об’єкт.",
      pitfall: "Плутати `release()` (без `delete`) з `reset()` (із `delete`).",
      source: "lec31",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 7",
        code: `#include <iostream>
#include <memory>
int main() {
  auto u = std::make_unique<int>(7);
  int* raw = u.release();
  std::cout << (u == nullptr) << ' ' << *raw;
  delete raw;
}`
      }
    },
    {
      id: "q7-m07",
      topicId: "Q7",
      caseRef: "q7_states",
      prompt: "Що станеться, якщо створити `shared_ptr<int> p1(raw); shared_ptr<int> p2(raw);`?",
      options: [
        "Створяться 2 різні контрольні блоки → double free (UB)",
        "`p2` автоматично приєднається до блоку `p1` (`use_count() == 2`)",
        "Помилка компіляції",
        "Просто витік пам’яті"
      ],
      correct: [0],
      multi: false,
      why: "Сирий вказівник не знає про існування контрольного блоку `p1`, тому `p2` створить власний блок і обидва викличуть `delete raw`.",
      pitfall: "Конструювати кілька `shared_ptr` з одного сирого вказівника.",
      source: "lec31"
    },
    {
      id: "q7-m08",
      topicId: "Q7",
      caseRef: "q7_weak",
      prompt: "Який метод `weak_ptr` безпечно перевіряє, що об’єкт знищено?",
      options: ["`w.expired()` (або перевірка `if (auto s = w.lock())`)", "`w == nullptr`", "`!w`", "`w.get() == nullptr`"],
      correct: [0],
      multi: false,
      why: "`std::weak_ptr` не має `operator==` із `nullptr`, `operator bool` чи `get()` — лише `expired()`, `use_count()` і `lock()`.",
      pitfall: "Писати `if (w)` для `std::weak_ptr`.",
      source: "lec31",
      verifyCpp: {
        expect: "diagnostic",
        code: `#include <memory>
int main() { std::weak_ptr<int> w; if (w) {} }`
      }
    },
    {
      id: "q7-m09",
      topicId: "Q7",
      caseRef: "q7_states",
      prompt: "Оберіть усі **правильні** твердження про `std::make_shared<T>`:",
      options: [
        "Виконує одну алокацію замість двох (об’єкт + контрольний блок)",
        "Дозволяє уникнути витоку при виключенні у складних викликах функцій",
        "Пам’ять об’єкта утримується, доки не знищуться всі `weak_ptr`",
        "Створює `unique_ptr`, якщо є лише один власник"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`make_shared` завжди повертає `shared_ptr` і об’єднує об’єкт із контрольним блоком в одну алокацію.",
      pitfall: "Забувати компроміс `make_shared` з великими об’єктами та довгоживучими `weak_ptr`.",
      source: "lec31"
    },
    {
      id: "q7-m10",
      topicId: "Q7",
      caseRef: "q7_states",
      prompt: "Оберіть усі **правильні** твердження про передачу володіння:",
      options: [
        "Передавати `unique_ptr` за значенням означає передати володіння (sink)",
        "Якщо функція лише читає об’єкт без володіння, краще передавати `T&` або `const T*`",
        "Не слід вручну робити `delete u.get()`",
        "`sizeof(std::unique_ptr<int>)` завжди дорівнює `2 * sizeof(int*)`"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "З дефолтним deleter `sizeof(std::unique_ptr<int>) == sizeof(int*)`.",
      pitfall: "Передавати `const std::unique_ptr<T>&` там, де вистачає `const T&`.",
      source: "lec31 · Midterm №2"
    }
  ];

  DATA.registerTopic("Q7", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
