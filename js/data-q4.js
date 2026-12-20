(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q4.js");

  const notes = [
    {
      id: "q4-n1",
      topicId: "Q4",
      caseRef: "q4_a1..a5",
      title: "Успадкування та перетворення вказівників / посилань",
      summary:
        "Коли клас `Derived` публічно успадковується від `Base`, будь-який об’єкт `Derived` «є» водночас і `Base` (усередині нього буквально лежить підоб’єкт `Base`). Тому вказівник або посилання **вгору** по ієрархії (`Derived* → Base*`) працює автоматично, а **вниз** (`Base* → Derived*`) — лише явно.",
      sections: [
        {
          heading: "1. Upcast залежить від типу успадкування",
          text:
            "**Upcast** (`Base* p = &d;`) без явного касту працює **тільки** для `public`-успадкування (`struct D : B` або `class D : public B`). Якщо ж ти написав `class D : private B` (для `class` це за замовчуванням!), зовнішній код не знає, що `D` є `B` — тому спроба `Base* p = &d;` дасть помилку компіляції (`q4_a4`).",
          code: `struct B { virtual ~B() = default; };
struct Pub : public B {};
class Priv : private B {};

Pub p;  B* ok = &p;    // OK: public upcast
// Priv x; B* bad = &x; // ПОМИЛКА: база B недоступна ззовні`,
          note: "У `struct` за замовчуванням `public`-успадкування, у `class` — `private`."
        },
        {
          heading: "2. Downcast: static_cast vs dynamic_cast",
          text:
            "Вказівник `Base* bp` може вказувати як на `Derived`, так і на звичайний `Base`. Тому компілятор **ніколи** не дозволяє неявний `Derived* dp = bp;`. Є два явні способи: `static_cast<Derived*>(bp)` (швидкий, але **без перевірки** — якщо там не `Derived`, отримаєш UB) і `dynamic_cast<Derived*>(bp)` (перевіряє реальний тип під час виконання, але вимагає хоча б однієї `virtual`-функції у `Base`).",
          code: `B b; B* bp = &b;
// D* d1 = bp;                           // ПОМИЛКА: неявний downcast
D* d2 = dynamic_cast<D*>(bp);            // OK → nullptr, бо там чистий B
// dynamic_cast<D&>(*bp);                // кине std::bad_cast!`,
          note: "Невдалий `dynamic_cast` повертає `nullptr` для вказівника і кидає `std::bad_cast` для посилання."
        }
      ],
      codeExample: `#include <iostream>

struct Base {
  virtual ~Base() = default;
  virtual int id() const { return 1; }
};
struct Derived : Base {
  int id() const override { return 2; }
};

int main() {
  Derived d;
  Base* bp = &d;
  Derived* dp = dynamic_cast<Derived*>(bp);
  std::cout << bp->id() << ' ' << (dp != nullptr);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "2 1"
      },
      pitfalls: [
        "Намагатися зробити `Base* p = &privDerived;` при `class Priv : private Base {}` — ззовні класу база недоступна.",
        "Плутати поведінку `dynamic_cast` для вказівника (`nullptr`) і посилання (кидає `std::bad_cast`)."
      ],
      checklist: [
        "Розрізняю доступність upcast для `public`, `protected` і `private` успадкування.",
        "Пояснюю різницю між `static_cast` і `dynamic_cast` при downcast.",
        "Пам’ятаю, що `dynamic_cast` вниз вимагає поліморфного базового класу."
      ],
      source: "lec14 S7–S17 · lec16 · cases q4_a1..a5"
    },
    {
      id: "q4-n2",
      topicId: "Q4",
      caseRef: "q4_b1..b4",
      title: "Object slicing (відсікання об’єктів)",
      summary:
        "**Object slicing** відбувається, коли ти копіюєш `Derived` у звичайну змінну типу `Base` (за значенням, без `&` і `*`). У коробці розміру `Base` фізично немає місця для полів `Derived`, тому зайва частина просто **відсікається**, і виходить звичайний об’єкт `Base`.",
      sections: [
        {
          heading: "1. Чому slicing ламає навіть virtual-методи",
          text:
            "При `Base b = d;` створюється новий об’єкт саме типу `Base`, тому навіть його прихований вказівник на таблицю віртуальних функцій (`vptr`) вказує на `Base`. Виклик `b.id()` піде в `Base::id()`, а не в `Derived::id()`. Щоб зберегти поліморфізм, передавай завжди за посиланням (`const Base&`) або вказівником (`Base*`).",
          code: `Derived d;
Base b = d;        // slicing! b.id() → Base::id()
const Base& r = d; // OK! r.id() → Derived::id()`,
          note: "Та сама проблема у `std::vector<Base>`: зберігай поліморфні об’єкти в `std::vector<std::unique_ptr<Base>>`."
        }
      ],
      codeExample: `#include <iostream>

struct Base {
  virtual ~Base() = default;
  virtual int id() const { return 1; }
};
struct Derived : Base {
  int id() const override { return 2; }
};

int by_val(Base b) { return b.id(); }
int by_ref(const Base& b) { return b.id(); }

int main() {
  Derived d;
  std::cout << by_val(d) << ' ' << by_ref(d);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 2"
      },
      pitfalls: [
        "Очікувати, що `Base b = d; b.id();` викличе `Derived::id()` через те, що `id` віртуальна."
      ],
      checklist: [
        "Пояснюю, чому slicing змінює навіть `vptr` об’єкта.",
        "Називаю спосіб зберігати поліморфні об’єкти в `std::vector`."
      ],
      source: "lec15 · cases q4_b1..b4"
    },
    {
      id: "q4-n3",
      topicId: "Q4",
      caseRef: "q4_override",
      title: "Абстрактні класи, приховування імен та override",
      summary:
        "**Абстрактний клас** — це клас, де хоча б один метод позначений як `= 0` (pure virtual, тобто «реалізацію зобов’язані написати нащадки»). А слово **`override`** (C++11) — це страховка від помилок у сигнатурі перевизначеного методу.",
      sections: [
        {
          heading: "1. Що можна і не можна з абстрактним класом",
          text:
            "Створити екземпляр `Shape s;` не можна (адже не вистачає реалізації `area()`), і так само не можна створити нащадка, який забув реалізувати хоча б один `= 0` метод. Натомість **вказівники та посилання** (`Shape*`, `const Shape&`) дозволені — саме через них працюють з реальними `Rect` чи `Circle`.",
          code: `struct Shape { virtual ~Shape() = default; virtual int area() const = 0; };
// Shape s;            // ПОМИЛКА: абстрактний клас
const Shape& r = rect; // OK: посилання на абстрактний тип`,
          note: "Передача абстрактного класу за значенням `void f(Shape)` теж заборонена."
        },
        {
          heading: "2. override і приховування імен (name hiding)",
          text:
            "Якщо в `Base` написано `virtual void f(int) const`, а в `Derived` ти випадково забув `const` (`void f(int)`), то **без** `override` компілятор просто створить окремий новий метод, який приховає базовий. **З** `override` він одразу зловить розбіжність і видасть помилку (`q4_override`). Крім того, будь-який метод із тим самим ім’ям у `Derived` ховає *всі* перевантаження цього імені з `Base` — щоб повернути їх, пишуть `using Base::f;`.",
          code: `struct B { virtual ~B() = default; virtual void f(int) const {} };
struct D : B {
  // void f(int) override {} // ПОМИЛКА: забуто const!
  void f(int) const override {} // OK
};`,
          note: "Завжди перевіряй `const`, типи параметрів і `noexcept` біля `override`."
        }
      ],
      codeExample: `#include <iostream>

struct Shape {
  virtual ~Shape() = default;
  virtual int area() const = 0;
};
struct Rect : Shape {
  int w, h;
  Rect(int w, int h) : w(w), h(h) {}
  int area() const override { return w * h; }
};

int main() {
  Rect r{3, 4};
  const Shape& s = r;
  std::cout << s.area();
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "12"
      },
      pitfalls: [
        "Забути `const` у методі нащадка: `int area() override` для `virtual int area() const` → `expected diagnostic`.",
        "Забути, що навіть `Shape*` / `Shape&` на абстрактний клас дозволені (заборонено лише сам об’єкт `Shape`)."
      ],
      checklist: [
        "Знаю, чим абстрактний клас відрізняється від інтерфейсу.",
        "Завжди перевіряю `const`, типи параметрів і `noexcept` біля `override`.",
        "Пояснюю різницю між overriding і name hiding."
      ],
      source: "lec14 S9–S10 · lec15 · case q4_override"
    }
  ];

  const rules = [
    {
      id: "q4-r1",
      topicId: "Q4",
      title: "Upcast лише для public-успадкування",
      prompt: "Коли `Base* p = &d;` компілюється?",
      rule: "Ззовні класів неявний upcast `Derived* → Base*` дозволений лише при `public` успадкуванні. Для `private` і `protected` це помилка компіляції.",
      code: `struct Priv : private Base {};
// Base* p = new Priv; // ERROR: inaccessible base`,
      pitfall: "Чотири з п’яти `expected diagnostic` кейсів на іспиті — саме в Q4.",
      source: "lec14 S7, S15 · case q4_a4"
    },
    {
      id: "q4-r2",
      topicId: "Q4",
      title: "Неявного downcast не існує",
      prompt: "Чи компілюється `Derived* p = basePtr;`?",
      rule: "Ніколи. Потрібен явний `static_cast` (без перевірки типу в runtime) або `dynamic_cast` (з перевіркою RTTI, вимагає `virtual` в базі).",
      code: `Base* bp = &d;
// Derived* p1 = bp;                    // ERROR
Derived* p2 = dynamic_cast<Derived*>(bp); // OK`,
      pitfall: "Навіть якщо `bp` реально вказує на `Derived`, неявний downcast заборонений.",
      source: "lec14 · lec16"
    },
    {
      id: "q4-r3",
      topicId: "Q4",
      title: "Object slicing при передачі за значенням",
      prompt: "Що відбувається при `Base b = d;`?",
      rule: "Копіюється лише підоб’єкт `Base`, додаткові поля `Derived` відсікаються, а `vptr` нового об’єкта вказує на `vtable` класу `Base`.",
      code: `Base b = d;     // slicing -> calls Base::f()
Base& r = d;    // OK -> calls Derived::f()`,
      pitfall: "Навіть віртуальна функція на зрізаному об’єкті викликає версію `Base`.",
      source: "lec15 · cases q4_b1..b4"
    },
    {
      id: "q4-r4",
      topicId: "Q4",
      title: "Абстрактний клас не можна створити",
      prompt: "Що дозволено і що заборонено для класу з pure virtual методом `= 0`?",
      rule: "Заборонено створювати об’єкт (`Shape s;`) або повертати/передавати за значенням. Дозволено створювати `Shape*` і `Shape&`.",
      code: `// Shape s;        // ERROR: abstract type
Shape* p = &rect;  // OK`,
      pitfall: "Нащадок, який не реалізував хоча б один `= 0` метод, сам лишається абстрактним.",
      source: "lec15 · cases q4_b1, q4_b3"
    },
    {
      id: "q4-r5",
      topicId: "Q4",
      title: "override ловить розбіжність сигнатури",
      prompt: "Навіщо писати `override` у нащадку?",
      rule: "Компілятор перевіряє наявність віртуального методу з точно такою ж сигнатурою (включно з `const` і типами параметрів) у базовому класі.",
      code: `struct B { virtual void f(int) const {} };
struct D : B { /* void f(int) override {} -> ERROR (missing const) */ };`,
      pitfall: "Без `override` компілятор мовчки створить нову функцію, яка приховає базову.",
      source: "lec15 · case q4_override"
    }
  ];

  const mcqs = [
    {
      id: "q4-m01",
      topicId: "Q4",
      caseRef: "q4_a1",
      prompt: "Чи компілюється і що виведе `bp->id()`?",
      code: `struct B { virtual ~B() = default; virtual int id() const { return 1; } };
struct D : public B { int id() const override { return 2; } };
int main() { D d; B* bp = &d; std::cout << bp->id(); }`,
      options: ["Скомпілюється, виведе `2`", "Скомпілюється, виведе `1`", "Помилка компіляції", "UB"],
      correct: [0],
      multi: false,
      why: "Публічне успадкування дозволяє неявний upcast `D* → B*`; через віртуальний виклик виконається `D::id()`.",
      pitfall: "Забути різницю між статичним (`B*`) і динамічним (`D`) типом.",
      source: "lec14 S7 · case q4_a1",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "2",
        code: `#include <iostream>
struct B { virtual ~B() = default; virtual int id() const { return 1; } };
struct D : public B { int id() const override { return 2; } };
int main() { D d; B* bp = &d; std::cout << bp->id(); }`
      }
    },
    {
      id: "q4-m02",
      topicId: "Q4",
      caseRef: "q4_a4",
      prompt: "Чи скомпілюється перетворення при **private** успадкуванні?",
      code: `struct B { virtual ~B() = default; };
class D : private B {};
int main() { D d; B* p = &d; (void)p; }`,
      options: [
        "Ні (`expected diagnostic`): `B` — недоступний базовий клас",
        "Так, `B*` доступний завжди",
        "Так, але методи `B` не можна викликати",
        "Помилка лінкера"
      ],
      correct: [0],
      multi: false,
      why: "`private` успадкування приховує відношення «є» (is-a) від зовнішнього коду, тому неявний upcast заборонений.",
      pitfall: "Вважати `private` успадкування еквівалентним `public` для вказівників.",
      source: "lec14 S15 · case q4_a4",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct B { virtual ~B() = default; };
class D : private B {};
int main() { D d; B* p = &d; (void)p; }`
      }
    },
    {
      id: "q4-m03",
      topicId: "Q4",
      caseRef: "q4_a2",
      prompt: "Чи скомпілюється неявний downcast `D* p = &b;`?",
      code: `struct B { virtual ~B() = default; };
struct D : B {};
int main() { B b; D* p = &b; (void)p; }`,
      options: [
        "Ні: неявний downcast заборонений",
        "Так, але `p` буде `nullptr`",
        "Так, якщо `B` поліморфний",
        "Компілюється з warning"
      ],
      correct: [0],
      multi: false,
      why: "Базовий об’єкт не обов’язково є `D`; неявне перетворення `B* → D*` завжди помилка компіляції.",
      pitfall: "Думаючи про `dynamic_cast`, чекати `nullptr` без самого `dynamic_cast`.",
      source: "lec14 · lec16",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct B { virtual ~B() = default; };
struct D : B {};
int main() { B b; D* p = &b; (void)p; }`
      }
    },
    {
      id: "q4-m04",
      topicId: "Q4",
      caseRef: "q4_a3",
      prompt: "Що поверне `dynamic_cast<D*>(bp)` коли `bp` вказує на чистий `B`?",
      code: `struct B { virtual ~B() = default; };
struct D : B {};
int main() {
  B b; B* bp = &b;
  std::cout << (dynamic_cast<D*>(bp) == nullptr);
}`,
      options: ["`1` (`nullptr`)", "Кине `std::bad_cast`", "UB", "Помилка компіляції"],
      correct: [0],
      multi: false,
      why: "Для **вказівника** невдалий `dynamic_cast` повертає `nullptr`. Виключення `std::bad_cast` кидається лише для **посилання**.",
      pitfall: "Очікувати `std::bad_cast` при касті вказівника.",
      source: "lec16 · case q4_a3",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1",
        code: `#include <iostream>
struct B { virtual ~B() = default; };
struct D : B {};
int main() { B b; B* bp = &b; std::cout << (dynamic_cast<D*>(bp) == nullptr); }`
      }
    },
    {
      id: "q4-m05",
      topicId: "Q4",
      caseRef: "q4_a5",
      prompt: "Чи скомпілюється `dynamic_cast<D*>(&b)` якщо `B` не має жодної `virtual` функції?",
      code: `struct B {};
struct D : B {};
int main() { B b; auto p = dynamic_cast<D*>(&b); (void)p; }`,
      options: [
        "Ні: джерело `dynamic_cast` вниз має бути поліморфним",
        "Так, поверне `nullptr`",
        "Так, бо `D` успадковує `B`",
        "UB"
      ],
      correct: [0],
      multi: false,
      why: "`dynamic_cast` для downcast потребує RTTI (vtable), отже `B` має містити хоча б одну віртуальну функцію.",
      pitfall: "Писати `dynamic_cast` для неполіморфних структур.",
      source: "lec16 · case q4_a5",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct B {};
struct D : B {};
int main() { B b; auto p = dynamic_cast<D*>(&b); (void)p; }`
      }
    },
    {
      id: "q4-m06",
      topicId: "Q4",
      caseRef: "q4_b1",
      prompt: "Чи скомпілюється `Shape s;` якщо `Shape` має `virtual int area() const = 0;`?",
      code: `struct Shape { virtual ~Shape() = default; virtual int area() const = 0; };
int main() { Shape s; (void)s; }`,
      options: [
        "Ні (`expected diagnostic`): не можна створити об’єкт абстрактного класу",
        "Так, якщо не викликати `area()`",
        "Помилка лінкера",
        "Так, бо деструктор `= default`"
      ],
      correct: [0],
      multi: false,
      why: "Наявність будь-якої нереалізованої pure virtual функції робить клас абстрактним.",
      pitfall: "Плутати з лінивим інстанціюванням шаблонів.",
      source: "lec15 · case q4_b1",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct Shape { virtual ~Shape() = default; virtual int area() const = 0; };
int main() { Shape s; (void)s; }`
      }
    },
    {
      id: "q4-m07",
      topicId: "Q4",
      caseRef: "q4_b2",
      prompt: "Що виведе програма (object slicing)?",
      code: `struct B { virtual ~B() = default; virtual char f() const { return 'B'; } };
struct D : B { char f() const override { return 'D'; } };
char by_val(B b) { return b.f(); }
char by_ref(const B& b) { return b.f(); }
int main() { D d; std::cout << by_val(d) << by_ref(d); }`,
      options: ["`BD`", "`DD`", "`BB`", "Помилка компіляції"],
      correct: [0],
      multi: false,
      why: "`by_val` відсікає частину `D` і викликає `B::f()` → `'B'`. `by_ref` зберігає поліморфізм → `'D'`.",
      pitfall: "Вважати, що `virtual` рятує від object slicing.",
      source: "lec15 · case q4_b2",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "BD",
        code: `#include <iostream>
struct B { virtual ~B() = default; virtual char f() const { return 'B'; } };
struct D : B { char f() const override { return 'D'; } };
char by_val(B b) { return b.f(); }
char by_ref(const B& b) { return b.f(); }
int main() { D d; std::cout << by_val(d) << by_ref(d); }`
      }
    },
    {
      id: "q4-m08",
      topicId: "Q4",
      caseRef: "q4_b3",
      prompt: "Чи скомпілюється `Sub x;`?",
      code: `struct Base { virtual ~Base() = default; virtual void a() = 0; virtual void b() = 0; };
struct Sub : Base { void a() override {} };
int main() { Sub x; (void)x; }`,
      options: [
        "Ні (`expected diagnostic`): `Sub` не реалізував `b()`, тож теж абстрактний",
        "Так, `b()` отримає порожню реалізацію",
        "Помилка лінкера",
        "Так, якщо викликати лише `a()`"
      ],
      correct: [0],
      multi: false,
      why: "Похідний клас лишається абстрактним, доки не перевизначить **усі** чисто віртуальні функції.",
      pitfall: "Вважати, що вистачає реалізації одного методу.",
      source: "lec15 · case q4_b3",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct Base { virtual ~Base() = default; virtual void a() = 0; virtual void b() = 0; };
struct Sub : Base { void a() override {} };
int main() { Sub x; (void)x; }`
      }
    },
    {
      id: "q4-m09",
      topicId: "Q4",
      caseRef: "q4_b4",
      prompt: "Що станеться з `B* p = &d; delete`? Тут стек: чи скомпілюється посилання на абстрактний клас?",
      code: `struct Abs { virtual ~Abs() = default; virtual int val() const = 0; };
struct Impl : Abs { int val() const override { return 9; } };
int read(const Abs& a) { return a.val(); }
int main() { Impl i; std::cout << read(i); }`,
      options: ["Скомпілюється, виведе `9`", "Помилка: параметр `const Abs&` заборонений", "Slicing", "UB"],
      correct: [0],
      multi: false,
      why: "Посилання та вказівники на абстрактний клас дозволені й є стандартним способом поліморфного інтерфейсу.",
      pitfall: "Забороняти параметри `const Abs&` чи `Abs*`.",
      source: "lec15 · case q4_b4",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "9",
        code: `#include <iostream>
struct Abs { virtual ~Abs() = default; virtual int val() const = 0; };
struct Impl : Abs { int val() const override { return 9; } };
int read(const Abs& a) { return a.val(); }
int main() { Impl i; std::cout << read(i); }`
      }
    },
    {
      id: "q4-m10",
      topicId: "Q4",
      caseRef: "q4_override",
      prompt: "Чи скомпілюється цей код із `override`?",
      code: `struct B { virtual ~B() = default; virtual void f(int) const {} };
struct D : B { void f(int) override {} };
int main() {}`,
      options: [
        "Ні (`expected diagnostic`): відсутній `const`, сигнатура не збігається",
        "Так, `override` ігнорує `const`",
        "Так, перевизначить не-`const` версію",
        "Лише warning"
      ],
      correct: [0],
      multi: false,
      why: "`const`-кваліфікатор є частиною сигнатури методу. Без `override` метод тихо приховав би `B::f`, з `override` — помилка компіляції.",
      pitfall: "Втрачати `const` при перевизначенні методу.",
      source: "lec15 · case q4_override",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct B { virtual ~B() = default; virtual void f(int) const {} };
struct D : B { void f(int) override {} };
int main() {}`
      }
    },
    {
      id: "q4-m11",
      topicId: "Q4",
      caseRef: "q4_a1",
      prompt: "Оберіть усі **правильні** твердження про успадкування в C++:",
      options: [
        "`struct D : B` за замовчуванням означає `public` успадкування",
        "`class D : B` за замовчуванням означає `private` успадкування",
        "Конструктори бази не успадковуються без `using Base::Base;`",
        "Клас із позначкою `final` можна успадковувати через `private`"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`final` забороняє будь-яке успадкування від класу.",
      pitfall: "Забувати різницю між дефолтним успадкуванням `struct` і `class`.",
      source: "lec14 S7, S11–S15"
    },
    {
      id: "q4-m12",
      topicId: "Q4",
      caseRef: "q4_override",
      prompt: "Оберіть усі способи уникнути name hiding для перевантажень із `Base`:",
      options: [
        "Написати `using Base::f;` у `Derived`",
        "Викликати `d.Base::f(...)` явно",
        "Перевизначити всі потрібні перевантаження у `Derived`",
        "Оголосити `Base::f` як `static`"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`static` не скасовує name hiding; `using Base::f;` вносить усі перевантаження бази у область видимості нащадка.",
      pitfall: "Чекати, що `Derived::f(double)` автоматично лишить доступним `Base::f(int)`.",
      source: "lec14 S9–S10"
    }
  ];

  DATA.registerTopic("Q4", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
