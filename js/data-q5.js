(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q5.js");

  const notes = [
    {
      id: "q5-n1",
      topicId: "Q5",
      caseRef: "q5_calls",
      title: "Механізм віртуальних функцій: vtable та vptr",
      summary:
        "Коли ти викликаєш `bp->f()` через вказівник `Base*`, програма має якось дізнатися, чи лежить там насправді `Base`, чи `Derived`. Для цього компілятор створює **vtable** — одну таблицю адрес функцій на **клас**, а всередину кожного **об’єкта** тихо додає один вказівник **vptr**, який вказує на таблицю свого реального класу.",
      sections: [
        {
          heading: "1. Де живе vtable, а де vptr (і що з sizeof)",
          text:
            "`vtable` існує в єдиному екземплярі для всього класу (у статичній пам’яті). У самому об’єкті додається **лише один** прихований вказівник `vptr` (зазвичай 8 байтів на 64-бітній системі). Тому якщо до класу з 1 віртуальним методом додати ще 10 віртуальних методів, `sizeof(obj)` взагалі **не зміниться**.",
          code: `struct A { int x; virtual ~A() = default; };
struct B { int x; virtual ~B() = default; virtual void f1(){} virtual void f2(){} };
// sizeof(A) == sizeof(B) — у кожному об’єкті по одному vptr`,
          note: "Виклик `bp->f()` — це просто перехід за адресою `bp->vptr[індекс](bp)`. Невіртуальні методи викликаються напряму за статичним типом `Base*`, а `final` на методі або класі дозволяє оптимізатору прибрати непрямий перехід (*devirtualization*)."
        },
        {
          heading: "2. Розбір типового прикладу p->v(), p->nv(), p->Base::v()",
          text:
            "Якщо `Base* p = &d;` (де `d` — об’єкт `Derived`), то для **віртуального** `p->v()` компілятор іде через `vptr` у таблицю `Derived` (`'D'`). Для **невіртуального** `p->nv()` таблиця не чіпається — береться метод статичного типу `Base*` (`'b'`). А для явного `p->Base::v()` ти прямо забороняєш `vtable` й кличеш `Base::v()` (`'B'`). Разом — `DbB`!",
          code: `Derived d; Base* p = &d;
p->v();       // virtual → Derived::v() → 'D'
p->nv();      // НЕ virtual → Base::nv() → 'b'
p->Base::v(); // явна кваліфікація → Base::v() → 'B'`,
          note: "Перш ніж відповідати, перевіряй три речі: чи є `virtual`, чи немає `Base::`, і чи немає slicing."
        },
        {
          heading: "3. Три ситуації, коли виклик НЕ йде в Derived",
          text:
            "Є три популярні екзаменаційні пастки. (1) **Slicing** — `Base b = d;` перезаписує `vptr` на `Base`. (2) **Явна кваліфікація** `bp->Base::f()` — примусово обходить `vtable` і кличе `Base`. (3) **Конструктор і деструктор `Base`** — поки `Base()` виконується, поля `Derived` ще не існують, тому `vptr` тимчасово вказує на `Base` (інакше метод нащадка торкнувся б нестворених полів!).",
          code: `struct Base {
  Base() { who(); } // покличе Base::who(), НЕ Derived::who()!
  virtual ~Base() = default;
  virtual void who() const {}
};`,
          note: "Окрема пастка: **аргументи за замовчуванням** беруться **статично** (з типу вказівника `Base*`), а тіло методу — **динамічно** (з `Derived`)!"
        }
      ],
      codeExample: `#include <iostream>

struct Base {
  virtual ~Base() = default;
  virtual int f(int x = 1) const { return x + 10; }
  int g() const { return 1; }
};
struct Derived : Base {
  int f(int x = 2) const override { return x + 20; }
  int g() const { return 2; }
};

int main() {
  Derived d;
  Base* bp = &d;
  std::cout << bp->f() << ' ' << bp->g() << ' ' << bp->Base::f();
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "21 1 11"
      },
      pitfalls: [
        "Вважати, що `vtable` зберігається всередині кожного об’єкта — ні, в об’єкті лише `vptr` (1 вказівник на клас / множинну базу), а `vtable` одна на клас.",
        "Очікувати `22` від `bp->f()` у прикладі вище: тіло береться з `Derived` (`+20`), а дефолтний аргумент — із `Base` (`x = 1`)!"
      ],
      checklist: [
        "Пояснюю різницю між `vtable` (на клас) та `vptr` (в об’єкті).",
        "Намалюю представлення об’єкта `Derived` у пам’яті (`vptr`, поля `Base`, поля `Derived`).",
        "Пам’ятаю 3 випадки, коли віртуальний виклик іде у `Base`: slicing, виклик у ctor/dtor `Base`, явна кваліфікація `Base::f()`."
      ],
      source: "lec15 · case q5_calls"
    },
    {
      id: "q5-n2",
      topicId: "Q5",
      caseRef: "q5_calls",
      title: "Віртуальні деструктори",
      summary:
        "Коли ти робиш `delete bp;` на вказівнику `Base*`, що насправді тримає `Derived`, компілятор має спершу викликати `~Derived()`, а вже потім `~Base()`. Без слова **`virtual`** перед `~Base()` він цього не зробить — і за стандартом це **невизначена поведінка (UB)**.",
      sections: [
        {
          heading: "1. Правило поліморфного базового класу",
          text:
            "Якщо від класу планують успадковуватися і видаляти об’єкти через `Base*`, завжди пиши `virtual ~Base() = default;`. Щойно деструктор базового класу віртуальний, деструктори всіх нащадків теж автоматично стають віртуальними. А конструктор, `static`-функція, `friend` і шаблонний метод віртуальними бути **не можуть**.",
          code: `struct Base { virtual ~Base() = default; };
struct Derived : Base { ~Derived() override { /* ресурси звільняться */ } };
Base* p = new Derived();
delete p; // ~Derived() → ~Base()`,
          note: "Навіть чисто віртуальний деструктор `virtual ~Base() = 0;` **обов’язково** потребує тіла `Base::~Base() = default;`, бо `~Derived()` усе одно викличе його в кінці."
        }
      ],
      codeExample: `#include <iostream>

struct Base {
  virtual ~Base() { std::cout << "~B"; }
};
struct Derived : Base {
  ~Derived() override { std::cout << "~D"; }
};

int main() {
  Base* p = new Derived();
  delete p;
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "~D~B"
      },
      pitfalls: [
        "Забути визначення для `virtual ~Base() = 0;` — буде помилка лінкера при знищенні будь-якого нащадка."
      ],
      checklist: [
        "Пояснюю, чому `delete basePtr` без `virtual ~Base()` — UB.",
        "Знаю порядок виклику деструкторів при `delete p` (`~Derived` → `~Base`)."
      ],
      source: "lec15"
    }
  ];

  const rules = [
    {
      id: "q5-r1",
      topicId: "Q5",
      title: "vtable — на клас, vptr — в об’єкті",
      prompt: "Де зберігаються `vtable` і `vptr`, і як це впливає на `sizeof`?",
      rule: "`vtable` — одна статична таблиця на поліморфний клас. `vptr` — приховане поле в кожному об’єкті (зазвичай +8 байтів на 64-бітній системі з урахуванням вирівнювання).",
      code: `struct Empty {};                 // sizeof == 1
struct Poly { virtual ~Poly() = default; }; // sizeof >= sizeof(void*)`,
      pitfall: "Додавання 10 нових віртуальних методів НЕ збільшує `sizeof(obj)`.",
      source: "lec15"
    },
    {
      id: "q5-r2",
      topicId: "Q5",
      title: "Віртуальні виклики в ctor / dtor",
      prompt: "Яка версія `f()` викличеться з конструктора `Base`, коли створюється `Derived`?",
      rule: "`Base::f()`. Під час виконання конструктора `Base` підоб’єкт `Derived` ще не створено, тому `vptr` вказує на `vtable` класу `Base` (аналогічно в `~Base()`).",
      code: `struct Base {
  Base() { f(); } // calls Base::f(), NOT Derived::f()
  virtual void f() {}
};`,
      pitfall: "Викликати pure virtual `f()` із конструктора `Base` — UB / crash.",
      source: "lec15"
    },
    {
      id: "q5-r3",
      topicId: "Q5",
      title: "Статичне зв’язування default arguments",
      prompt: "Який аргумент за замовчуванням отримає `bp->f()`?",
      rule: "Тіло функції обирається **динамічно** (за типом об’єкта), а значення параметра за замовчуванням — **статично** (за типом вказівника/посилання).",
      code: `Base* bp = &derived;
bp->f(); // body: Derived::f, default arg: from Base::f`,
      pitfall: "Міняти значення default arguments у перевизначеному віртуальному методі.",
      source: "lec15 · case q5_calls"
    },
    {
      id: "q5-r4",
      topicId: "Q5",
      title: "Віртуальний деструктор обов’язковий",
      prompt: "Коли `delete bp;` (де `bp` має тип `Base*` і вказує на `Derived`) безпечний?",
      rule: "Тільки коли `~Base()` є `virtual`. Інакше це **UB** (не викликається `~Derived()` і можливий некоректний `operator delete`).",
      code: `struct Base { virtual ~Base() = default; };`,
      pitfall: "Написати «лише витік пам’яті» замість «UB» — за стандартом це невизначена поведінка.",
      source: "lec15"
    }
  ];

  const mcqs = [
    {
      id: "q5-m01",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Що виведе програма?",
      code: `struct Base {
  virtual ~Base() = default;
  virtual char v() const { return 'B'; }
  char nv() const { return 'b'; }
};
struct Derived : Base {
  char v() const override { return 'D'; }
  char nv() const { return 'd'; }
};
int main() {
  Derived d; Base* p = &d;
  std::cout << p->v() << p->nv() << p->Base::v();
}`,
      options: ["`DbB`", "`DdB`", "`DbD`", "`BbB`"],
      correct: [0],
      multi: false,
      why: "`p->v()` — віртуальний виклик (`D`); `p->nv()` — невіртуальний, за статичним типом `Base*` (`b`); `p->Base::v()` — явна кваліфікація (`B`).",
      pitfall: "Очікувати, що `p->nv()` викличе `Derived::nv()`.",
      source: "lec15 · case q5_calls",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "DbB",
        code: `#include <iostream>
struct Base {
  virtual ~Base() = default;
  virtual char v() const { return 'B'; }
  char nv() const { return 'b'; }
};
struct Derived : Base {
  char v() const override { return 'D'; }
  char nv() const { return 'd'; }
};
int main() { Derived d; Base* p = &d; std::cout << p->v() << p->nv() << p->Base::v(); }`
      }
    },
    {
      id: "q5-m02",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Що виведе створення `Derived d;`?",
      code: `struct Base {
  Base() { who(); }
  virtual ~Base() = default;
  virtual void who() const { std::cout << 'B'; }
};
struct Derived : Base {
  void who() const override { std::cout << 'D'; }
};
int main() { Derived d; }`,
      options: ["`B`", "`D`", "`BD`", "UB"],
      correct: [0],
      multi: false,
      why: "Під час роботи конструктора `Base` об’єкт ще має динамічний тип `Base`, тому `vptr` вказує на `Base` і викликається `Base::who()`.",
      pitfall: "Очікувати поліморфний виклик у `Derived::who()` із конструктора бази.",
      source: "lec15",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "B",
        code: `#include <iostream>
struct Base {
  Base() { who(); }
  virtual ~Base() = default;
  virtual void who() const { std::cout << 'B'; }
};
struct Derived : Base {
  void who() const override { std::cout << 'D'; }
};
int main() { Derived d; (void)d; }`
      }
    },
    {
      id: "q5-m03",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Що виведе `bp->f()`?",
      code: `struct Base {
  virtual ~Base() = default;
  virtual int f(int x = 10) const { return x + 1; }
};
struct Derived : Base {
  int f(int x = 20) const override { return x + 2; }
};
int main() { Derived d; Base* bp = &d; std::cout << bp->f(); }`,
      options: ["`12`", "`22`", "`11`", "`21`"],
      correct: [0],
      multi: false,
      why: "Тіло функції береться з `Derived` (`x + 2`), а аргумент за замовчуванням — статично з `Base` (`x = 10`) → `10 + 2 = 12`.",
      pitfall: "Поєднувати і тіло, і дефолтний аргумент із `Derived`.",
      source: "lec15 · case q5_calls",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "12",
        code: `#include <iostream>
struct Base {
  virtual ~Base() = default;
  virtual int f(int x = 10) const { return x + 1; }
};
struct Derived : Base {
  int f(int x = 20) const override { return x + 2; }
};
int main() { Derived d; Base* bp = &d; std::cout << bp->f(); }`
      }
    },
    {
      id: "q5-m04",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Що станеться при `delete p;` якщо `~Base()` НЕ віртуальний, а `p` вказує на `Derived`?",
      options: [
        "Невизначена поведінка (UB); `~Derived()` зазвичай не викликається",
        "Гарантовано викличеться `~Derived()`, потім `~Base()`",
        "Помилка компіляції",
        "Викличеться лише `~Derived()`"
      ],
      correct: [0],
      multi: false,
      why: "Стандарт C++ класифікує видалення похідного об’єкта через вказівник на базу без віртуального деструктора як UB.",
      pitfall: "Думати, що компілятор автоматично робить деструктор віртуальним.",
      source: "lec15"
    },
    {
      id: "q5-m05",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Як зміниться `sizeof(S)`, якщо додати ще 3 віртуальні методи до класу, який уже має 1 віртуальний метод?",
      options: [
        "Не зміниться (лише один `vptr` в об’єкті)",
        "Збільшиться на `3 * sizeof(void*)`",
        "Збільшиться на `sizeof(void*)`",
        "Подвоїться"
      ],
      correct: [0],
      multi: false,
      why: "Нові методи додають записи у статичну `vtable` класу, але сам об’єкт зберігає лише один `vptr`.",
      pitfall: "Рахувати кожен віртуальний метод у `sizeof` кожного екземпляра.",
      source: "lec15",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1",
        code: `#include <iostream>
struct A { int x; virtual ~A() = default; };
struct B { int x; virtual ~B() = default; virtual void f1(){} virtual void f2(){} virtual void f3(){} };
int main() { std::cout << (sizeof(A) == sizeof(B)); }`
      }
    },
    {
      id: "q5-m06",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Що виведе програма з `virtual ~Base()`?",
      code: `struct Base { virtual ~Base() { std::cout << "B"; } };
struct Mid : Base { ~Mid() override { std::cout << "M"; } };
struct Leaf : Mid { ~Leaf() override { std::cout << "L"; } };
int main() { Base* p = new Leaf(); delete p; }`,
      options: ["`LMB`", "`BML`", "`LB`", "`B`"],
      correct: [0],
      multi: false,
      why: "Віртуальність деструктора успадковується: `delete p` викликає `~Leaf()`, потім автоматично `~Mid()`, потім `~Base()`.",
      pitfall: "Переплутати прямий і зворотний порядок знищення.",
      source: "lec15",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "LMB",
        code: `#include <iostream>
struct Base { virtual ~Base() { std::cout << "B"; } };
struct Mid : Base { ~Mid() override { std::cout << "M"; } };
struct Leaf : Mid { ~Leaf() override { std::cout << "L"; } };
int main() { Base* p = new Leaf(); delete p; }`
      }
    },
    {
      id: "q5-m07",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Яка особливість чисто віртуального деструктора `virtual ~Base() = 0;`?",
      options: [
        "Клас стає абстрактним, але тіло `Base::~Base()` усе одно потрібно визначити",
        "Тіло визначати заборонено",
        "Нащадки не можуть мати власних деструкторів",
        "Деструктор стає `inline static`"
      ],
      correct: [0],
      multi: false,
      why: "Після виконання `~Derived()` компілятор завжди викликає `Base::~Base()`, тому без визначення буде помилка лінкера.",
      pitfall: "Забувати `Base::~Base() = default;` за межами класу.",
      source: "lec15",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "DB",
        code: `#include <iostream>
struct Base { virtual ~Base() = 0; };
Base::~Base() { std::cout << "B"; }
struct D : Base { ~D() override { std::cout << "D"; } };
int main() { D d; (void)d; }`
      }
    },
    {
      id: "q5-m08",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Чи можна оголосити шаблонний метод віртуальним?",
      code: `struct S { template <class T> virtual void f(T) {} };
int main() {}`,
      options: [
        "Ні: компілятор не може згенерувати фіксовану `vtable`",
        "Так, у C++20",
        "Так, якщо `T` обмежено концепцією",
        "Можна лише для `int` і `double`"
      ],
      correct: [0],
      multi: false,
      why: "Кількість інстанціювань шаблону невідома на момент формування `vtable` класу.",
      pitfall: "Намагатися поєднати `virtual` і `template` в одному методі.",
      source: "lec17 S33 · lec15",
      verifyCpp: {
        expect: "diagnostic",
        code: `struct S { template <class T> virtual void f(T) {} }; int main() {}`
      }
    },
    {
      id: "q5-m09",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Оберіть усі функції, які **не можуть** бути `virtual` у C++:",
      options: [
        "Конструктор",
        "`static`-метод класу",
        "`friend`-функція",
        "Деструктор"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "Деструктор може (і часто повинен) бути віртуальним. Конструктори, `static` і `friend` — ні.",
      pitfall: "Заплутатися через «віртуальні деструктори» та додати сюди деструктор.",
      source: "lec15"
    },
    {
      id: "q5-m10",
      topicId: "Q5",
      caseRef: "q5_calls",
      prompt: "Оберіть усі **правильні** твердження про `vtable` та `vptr`:",
      options: [
        "`vtable` спільна для всіх екземплярів одного класу",
        "Додавання `virtual` зазвичай збільшує розмір об’єкта на розмір вказівника (`vptr`)",
        "У конструкторі `Base` `vptr` вказує на `vtable` класу `Base`",
        "`final` на методі/класі може дозволити компілятору devirtualization"
      ],
      correct: [0, 1, 2, 3],
      multi: true,
      why: "Усі чотири твердження коректні.",
      pitfall: "Забувати, що `final` також допомагає оптимізатору прибрати непрямий виклик.",
      source: "lec15"
    }
  ];

  DATA.registerTopic("Q5", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
