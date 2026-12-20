(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q8.js");

  const notes = [
    {
      id: "q8-n1",
      topicId: "Q8",
      caseRef: "",
      title: "std::tuple та std::optional — призначення і методи",
      summary:
        "Ці два типи дозволяють зручно повертати кілька значень (`tuple`) або «значення чи нічого» (`optional`) без сирих вказівників і магічних кодів `-1`.",
      sections: [
        {
          heading: "1. std::tuple<Ts...> (C++11) — фіксована зв’язка різних типів",
          text:
            "`tuple` схожий на міні-структуру без імен полів. Ти можеш покласти туди кілька значень різних типів (напр. `int`, `double`, `char`) і дістати їх за індексом або одразу розпакувати через *structured bindings* (C++17). Порівняння двох `tuple` відбувається **лексикографічно** (поелементно зліва направо).",
          code: `auto t = std::make_tuple(3, 'A', 2.5);
auto x = std::get<0>(t);       // 3 (за індексом)
auto c = std::get<char>(t);    // 'A' (за типом, якщо він унікальний)
auto [num, ch, val] = t;       // structured bindings (C++17)
// std::tie(num, std::ignore, val) = t; // записати в існуючі змінні
// std::tuple_size_v<decltype(t)> == 3`,
          note: "Якщо потрібні зрозумілі імена полів, краще написати звичайний `struct`, ніж `tuple`."
        },
        {
          heading: "2. std::optional<T> (C++17) — значення або «порожньо»",
          text:
            "Використовуй `std::optional<T>`, коли функція може повернути результат, а може ні (наприклад, пошук у масиві або `safe_sqrt(x)` для `x < 0`). Порожній стан позначається **`std::nullopt`**. Головна пастка іспиту: **3 способи дістати значення** поводяться дуже по-різному на порожньому `optional`!",
          code: `std::optional<int> o = std::nullopt; // порожній

o.has_value();    // false (або просто: if (o) { ... })
o.value_or(9);    // 9 (безпечний дефолт, якщо порожній)
// o.value();     // КИДАЄ std::bad_optional_access!
// *o;            // ШВИДКО, БЕЗ перевірки → UB на порожньому!

o.emplace(42);    // конструює T прямо всередині (без зайвої копії)
o.reset();        // знищує об’єкт, якщо був, і робить порожнім`,
          note: "У C++23 додали монадичні методи `o.transform(f)`, `o.and_then(f)` і `o.or_else(f)` для ланцюжків без купи `if`."
        },
        {
          heading: "3. Як optional влаштований усередині (і чому emplace безпечний)",
          text:
            "`std::optional<T>` **не** виділяє пам’ять у купі (`new`) і **не** вимагає конструктора за замовчуванням `T()`. Всередині просто лежить вирівняний «сирий» буфер байтів `alignas(T) std::byte storage_[sizeof(T)];` і прапорець `bool engaged_ = false;`. У `emplace(x)`: спершу `reset()` (знищує старий `T` і ставить `engaged_ = false`), потім placement `new (storage_) T(x);`, і в кінці `engaged_ = true;`. Якщо `T(x)` кине виключення, `engaged_` так і лишається `false` — стан обгортки **безпечний**!",
          code: `void reset() noexcept {
  if (engaged_) { std::destroy_at(ptr()); engaged_ = false; }
}`,
          note: "Це була помилка №3В у твоєму квізі `optional`: такий `emplace` коректний, бо `engaged_` оновлюється **після** успішного конструювання."
        }
      ],
      codeExample: `#include <iostream>
#include <optional>
#include <tuple>

int main() {
  std::tuple<int, char> t{3, 'A'};
  auto [num, ch] = t;
  std::optional<int> o;
  o.emplace(7);
  auto v1 = o.value();
  o.reset();
  std::cout << num << ch << ' ' << v1 << ' ' << o.value_or(9);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "3A 7 9"
      },
      pitfalls: [
        "Плутати `o.value()` (кидає `std::bad_optional_access`) і `*o` (UB) на порожньому `std::optional`.",
        "Помилка з квізу `optional` №3В: вважати `reset(); new(storage_) T(x); engaged_ = true;` небезпечним при виключенні."
      ],
      checklist: [
        "Знаю 3 способи доступу до `optional`: `value()`, `*o`, `value_or(def)`.",
        "Пояснюю, чому `optional` не викликає `T()` і не алокує heap.",
        "Вмію створити й розпакувати `std::tuple` через `std::get` і structured bindings."
      ],
      source: "lec31 S2–S22 · quiz optional"
    },
    {
      id: "q8-n2",
      topicId: "Q8",
      caseRef: "",
      title: "std::variant, std::any та std::expected",
      summary:
        "Коли одного `optional` замало, потрібні типи, що зберігають **один із кількох** типів (`variant`), **будь-який** тип (`any`) або **результат чи помилку** (`expected`).",
      sections: [
        {
          heading: "1. std::variant<Ts...> (C++17) — рівно один із відомих типів",
          text:
            "Це типобезпечна заміна старого C `union`. Ти заздалегідь перелічуєш можливі типи, наприклад `std::variant<int, double, char>`. Розмір `variant` дорівнює приблизно `max(sizeof(Ts...)) + 1` байт для тегу активного типу (ніякого heap!). Альтернативи нумеруються з **`0`**. Якщо хочеш, щоб `variant` міг бути «порожнім», постав першим типом **`std::monostate`**.",
          code: `std::variant<int, double, char> v = 2.5;
v.index();                        // 1 (int=0, double=1, char=2)
std::holds_alternative<double>(v);// true
std::get<double>(v);              // 2.5 (неправильний тип → кидає std::bad_variant_access!)
auto p = std::get_if<int>(&v);    // nullptr (безпечно, без виключень)
// std::visit([](auto x){ ... }, v); // викликати код для активного типу`,
          note: "Не чекай неявного перетворення у `std::get<int>(v)` коли всередині `double` — буде виключення `std::bad_variant_access`."
        },
        {
          heading: "2. std::any (C++17) — один довільний копійований тип",
          text:
            "`std::any` зберігає значення **будь-якого** типу, навіть не відомого наперед (*type erasure*). Для великих типів може виділяти пам’ять у купі. Головне обмеження: тип усередині **має бути CopyConstructible** — тому move-only `std::unique_ptr` у `std::any` покласти **не можна**!",
          code: `std::any a = 42;
a.has_value();                    // true
a.type() == typeid(int);          // true
auto n = std::any_cast<int>(a);   // 42 (помилковий тип → кидає std::bad_any_cast!)
auto ptr = std::any_cast<int>(&a);// вказівник int* або nullptr
a.reset();                        // очистити → has_value() == false`,
          note: "Якщо список типів відомий наперед — бери `std::variant` (він швидший і не вимагає heap), а не `std::any`."
        },
        {
          heading: "3. std::expected<T, E> (C++23, оглядово) — результат або причина помилки",
          text:
            "`optional<T>` каже лише «значення немає», але не пояснює **чому**. `std::expected<T, E>` містить або успішне значення типу `T`, або помилку типу `E` (обгорнуту в `std::unexpected(err)`). Працює без виключень і без heap.",
          code: `// C++23 (<expected>):
// std::expected<int, std::string> parse(std::string_view s) {
//   if (s.empty()) return std::unexpected("empty");
//   return 42;
// }
// auto r = parse("");
// r.has_value();   // false
// r.error();       // "empty"
// r.value_or(0);   // 0`,
          note: "Сприймай `expected<T, E>` як `optional<T>`, який при невдачі ще й повертає текст/код помилки `E`."
        }
      ],
      codeExample: `#include <any>
#include <iostream>
#include <variant>

int main() {
  std::variant<int, double> v = 2.5;
  auto* bad = std::get_if<int>(&v);
  std::any a = 12;
  std::cout << v.index() << ' ' << (bad == nullptr) << ' ' << std::any_cast<int>(a);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 1 12"
      },
      pitfalls: [
        "Намагатися покласти move-only `std::unique_ptr` у `std::any` (він вимагає копійованості).",
        "Очікувати `std::get<int>(v)` на `variant`, де активний `double` — кидає `std::bad_variant_access`."
      ],
      checklist: [
        "Розрізняю `get<T>(v)` (виключення) vs `get_if<T>(&v)` (`nullptr`).",
        "Знаю головне обмеження `std::any`: тільки CopyConstructible типи.",
        "Пояснюю, чим `std::expected<T, E>` зручніший за `std::optional<T>`."
      ],
      source: "lec31 S23–S63 · C++17/C++23"
    },
    {
      id: "q8-n3",
      topicId: "Q8",
      caseRef: "",
      title: "Неволодіючі views: string_view, span, mdspan",
      summary:
        "Цих типів часто немає в базових курсах — насправді ідея дуже проста! **View** НЕ володіє даними й нічого не копіює. Це просто **два поля**: вказівник на початок чужої пам’яті та її розмір. Передаються **за значенням** (бо це всього ~16 байтів).",
      sections: [
        {
          heading: "1. std::string_view (C++17) — легкий «погляд» на рядок",
          text:
            "Замість того щоб копіювати `const char*` у новий `std::string` (з алокацією!), функція може прийняти `std::string_view sv` — туди безкоштовно підійдуть і літерал `\"hi\"`, і `std::string`, і підрядок. Методи: `size()`, `empty()`, `data()`, `substr(pos, len)` (працює за **$O(1)$**, просто зсуває вказівник і міняє довжину!), `remove_prefix(n)`, `remove_suffix(n)`.",
          code: `std::string_view sv = "hello world";
sv.remove_prefix(6);  // "world" (копії НЕ було!)
sv.remove_suffix(2);  // "wor" — УВАГА: після 'r' НЕ '\\0'!
// Небезпека 1: повернути string_view на локальний std::string → dangling view (UB)!
// Небезпека 2: передати sv.data() у C-функцію типу printf("%s", sv.data())!`,
          note: "Два правила виживання з `string_view`: не дивись на померлий рядок і не розраховуй на `'\\0'` у кінці."
        },
        {
          heading: "2. std::span<T> (C++20) — те саме, але для масивів і vector",
          text:
            "Раніше, щоб написати функцію для `std::vector<int>`, `std::array<int, 4>` і C-масиву `int a[4]`, доводилося передавати пару `(const int* data, std::size_t size)`. **`std::span<const int>`** об’єднує їх в один параметр. Працює **тільки з неперервною пам’яттю** — тому `std::list` і `std::deque` туди **не** передаси! Буває динамічного розміру (`span<int>`) і фіксованого (`span<int, 4>`).",
          code: `int sum(std::span<const int> s) {
  // Основні методи: s.size(), s.empty(), s.data(), s[i],
  //                 s.first(2), s.last(2), s.subspan(1, 2)
  int total = 0;
  for (int x : s) total += x;
  return total;
}`,
          note: "`span` не вміє змінювати розмір контейнера (немає `push_back`/`clear`) — він лише вікно в уже існуючий буфер."
        },
        {
          heading: "3. std::mdspan (C++23, оглядово) — багатовимірне вікно над 1D-масивом",
          text:
            "Якщо у тебе є звичайний плоский `std::vector<double> data(rows * cols)`, то вручну індексувати матрицю як `data[i * cols + j]` незручно й легко помилитися. **`std::mdspan`** обгортає цей 1D-буфер без жодного копіювання і дозволяє писати як матрицю **`m[i, j]`** (C++23 дозволяє кілька індексів у `[]`). Головні поняття: **`extents`** (розміри по осях, статичні чи динамічні), **`rank()`** (кількість вимірів), **`extent(d)`** (розмір осі `d`), **`layout_right`** (рядки підряд — як у C/C++) vs **`layout_left`** (стовпці підряд — як у Fortran/MATLAB). А в C++26 додається **`submdspan`** для зрізів підматриць.",
          code: `// C++23 (<mdspan>):
// std::vector<int> buf{1, 2, 3, 4, 5, 6};
// std::mdspan m(buf.data(), 2, 3); // 2 рядки × 3 стовпці
// m[1, 2] == 6;   m.rank() == 2;   m.extent(0) == 2;   m.extent(1) == 3;`,
          note: "Порівняння в один рядок: `string_view` = вікно в рядок, `span` = 1D-вікно в масив, `mdspan` = ND-вікно в плоский масив."
        }
      ],
      codeExample: `#include <array>
#include <iostream>
#include <span>
#include <string_view>

int sum(std::span<const int> s) {
  int acc = 0;
  for (int x : s) acc += x;
  return acc;
}

int main() {
  std::array<int, 4> a{1, 2, 3, 4};
  std::string_view sv = "hello";
  sv.remove_suffix(2);
  std::cout << sum(a) << ' ' << sv.size() << ' ' << sv;
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "10 3 hel"
      },
      pitfalls: [
        "Передавати `std::list` або `std::deque` у `std::span` (пам’ять не суцільна — помилка компіляції).",
        "Повертати `std::string_view` на локальний `std::string` (dangling view / UB)."
      ],
      checklist: [
        "Розумію різницю між owning (`string`, `vector`, `optional`) і non-owning (`string_view`, `span`, `mdspan`).",
        "Знаю 2 пастки `string_view`: dangling і відсутність `'\\0'`.",
        "Пояснюю на рівні ідеї `mdspan` (`extents`, `layout_right`/`layout_left`, zero-copy)."
      ],
      source: "lec31 S64–S79 · C++17/C++20/C++23"
    }
  ];

  const rules = [
    {
      id: "q8-r1",
      topicId: "Q8",
      title: "Вибір між optional / variant / any / expected",
      prompt: "Який словниковий тип обрати для: (1) значення або нічого, (2) одне з 3 відомих, (3) довільний тип, (4) результат або помилка?",
      rule: "(1) `std::optional<T>`, (2) `std::variant<A, B, C>`, (3) `std::any`, (4) `std::expected<T, E>` (C++23).",
      code: `std::optional<int> find();
std::variant<int, std::string> parse();
std::expected<int, Err> load(); // C++23`,
      pitfall: "Не використовувати `std::any`, коли набір типів відомий на етапі компіляції (`variant`).",
      source: "lec31"
    },
    {
      id: "q8-r2",
      topicId: "Q8",
      title: "Внутрішній буфер optional",
      prompt: "Як `optional<T>` зберігає порожній стан без вимоги `T()` і без `new`?",
      rule: "Вирівняний сирий масив байтів `alignas(T) std::byte storage[sizeof(T)];` + `bool engaged_ = false;`, placement `new` і `std::destroy_at`.",
      code: `void reset() noexcept {
  if (engaged_) { std::destroy_at(ptr()); engaged_ = false; }
}`,
      pitfall: "Деструктор обгортки не може безумовно викликати `~T()`.",
      source: "quiz optional №1–2"
    },
    {
      id: "q8-r3",
      topicId: "Q8",
      title: "Небезпеки std::string_view",
      prompt: "Чому `sv.data()` може призвести до UB?",
      rule: "`std::string_view` не гарантує null-terminator `'\\0'` у кінці й не володіє пам’яттю (ризик dangling view).",
      code: `std::string_view bad() { std::string s = "hi"; return s; } // DANGLING!`,
      pitfall: "Передавати `const std::string_view&` замість значення `std::string_view` (зайва непрямість).",
      source: "lec31"
    },
    {
      id: "q8-r4",
      topicId: "Q8",
      title: "std::span і std::mdspan",
      prompt: "Для яких контейнерів працює `std::span<int>` і навіщо `std::mdspan`?",
      rule: "`span` працює з неперервними буферами (`vector`, `array`, C-масив), але не з `list`/`deque`. `mdspan` (C++23) додає багатовимірну індексацію без копіювання.",
      code: `void process(std::span<const int> data); // accepts vector, array, raw array`,
      pitfall: "Намагатися передати `std::list` або `std::deque` у `std::span`.",
      source: "C++20/C++23"
    }
  ];

  const mcqs = [
    {
      id: "q8-m01",
      topicId: "Q8",
      caseRef: "",
      prompt: "Яке поле дозволяє `my_optional<T>` бути порожнім без `new` і без конструктора `T()`?",
      options: [
        "`alignas(T) std::byte storage[sizeof(T)];` + `bool engaged_ = false;`",
        "`T value;`",
        "`T* value = new T(7);`",
        "`std::vector<T> storage;`"
      ],
      correct: [0],
      multi: false,
      why: "Сирий вирівняний буфер виділяє пам’ять без конструювання об’єкта `T` і без динамічної алокації.",
      pitfall: "Помилка з квізу `optional` №1: `T value;` вимагає `T()` і не допускає порожнього стану.",
      source: "quiz optional №1"
    },
    {
      id: "q8-m02",
      topicId: "Q8",
      caseRef: "",
      prompt: "У `emplace(int x)`: `reset(); new (storage_) T(x); engaged_ = true;`. Якщо `T(x)` кине виключення, який стан обгортки?",
      options: [
        "Безпечний порожній стан (`engaged_ == false`, живого `T` немає)",
        "Небезпечний: подвійне знищення в деструкторі",
        "`engaged_ == true` зі сміттям",
        "Витік контрольного блоку"
      ],
      correct: [0],
      multi: false,
      why: "`reset()` вже знищив старий `T` і поставив `engaged_ = false`. Оскільки `engaged_ = true` виконується лише після успішного `new`, інваріант збережено!",
      pitfall: "Помилка з квізу `optional` №3В.",
      source: "quiz optional №3"
    },
    {
      id: "q8-m03",
      topicId: "Q8",
      caseRef: "",
      prompt: "Що виведе `v.index()` і `std::holds_alternative<double>(v)`?",
      code: `std::variant<int, double, char> v = 3.5;`,
      options: ["`1` і `1` (`true`)", "`0` і `0`", "`2` і `1`", "Помилка компіляції"],
      correct: [0],
      multi: false,
      why: "Індексація альтернатив починається з `0`: `int` (0), `double` (1), `char` (2).",
      pitfall: "Очікувати індекс з `1` або порожній `variant` за замовчуванням (`std::monostate` для порожнього стану).",
      source: "lec31",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 1",
        code: `#include <iostream>
#include <variant>
int main() {
  std::variant<int, double, char> v = 3.5;
  std::cout << v.index() << ' ' << std::holds_alternative<double>(v);
}`
      }
    },
    {
      id: "q8-m04",
      topicId: "Q8",
      caseRef: "",
      prompt: "Яка проблема з цією функцією?",
      code: `std::string_view make() {
  std::string s = "hello";
  return s;
}`,
      options: [
        "Dangling view (UB): `s` знищується при виході з функції",
        "Зайве копіювання рядка",
        "Помилка компіляції",
        "Проблем немає"
      ],
      correct: [0],
      multi: false,
      why: "`std::string_view` не володіє символами — повертає вказівник на звільнений буфер `s`.",
      pitfall: "Плутати `string_view` зі `std::string` при поверненні з функції.",
      source: "lec31"
    },
    {
      id: "q8-m05",
      topicId: "Q8",
      caseRef: "",
      prompt: "Чи скомпілюється передача `std::list<int>` у функцію `void f(std::span<int>)`?",
      code: `#include <list>
#include <span>
void f(std::span<int> s) { (void)s; }
int main() { std::list<int> l{1, 2}; f(l); }`,
      options: [
        "Ні: `std::list` не зберігає елементи в неперервній пам’яті",
        "Так, `span` працює з будь-яким контейнером",
        "Так, але повільно",
        "UB під час виконання"
      ],
      correct: [0],
      multi: false,
      why: "`std::span` вимагає `contiguous_range` (`vector`, `array`, `string`, C-масив).",
      pitfall: "Очікувати `span` для `list` або `deque`.",
      source: "C++20",
      verifyCpp: {
        expect: "diagnostic",
        code: `#include <list>
#include <span>
void f(std::span<int> s) { (void)s; }
int main() { std::list<int> l{1, 2}; f(l); }`
      }
    },
    {
      id: "q8-m06",
      topicId: "Q8",
      caseRef: "",
      prompt: "Що станеться при виклику `std::get<int>(v)` коли `v` містить `double`?",
      options: [
        "Кине `std::bad_variant_access`",
        "Неявно конвертує `double` в `int`",
        "Поверне `0`",
        "Помилка компіляції"
      ],
      correct: [0],
      multi: false,
      why: "`std::get<T>` перевіряє активний тип у runtime і кидає `std::bad_variant_access` при розбіжності.",
      pitfall: "Чекати неявну конверсію як у звичайному коді.",
      source: "lec31",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "caught",
        code: `#include <iostream>
#include <variant>
int main() {
  std::variant<int, double> v = 1.5;
  try { (void)std::get<int>(v); }
  catch (const std::bad_variant_access&) { std::cout << "caught"; }
}`
      }
    },
    {
      id: "q8-m07",
      topicId: "Q8",
      caseRef: "",
      prompt: "Чим `std::expected<T, E>` (C++23) відрізняється від `std::optional<T>`?",
      options: [
        "`expected` при невдачі зберігає інформацію про помилку типу `E`, а не лише «порожньо»",
        "`expected` працює тільки в heap",
        "`expected` не підтримує методи `has_value()`/`value()`",
        "`expected` замінює `std::vector`"
      ],
      correct: [0],
      multi: false,
      why: "`std::expected<T, E>` поєднує значення успіху або структуровану причину збою без виключень.",
      pitfall: "Думаючи про `optional`, втрачати причину помилки.",
      source: "C++23 (оглядово)",
      verifyCpp: { expect: "overview" }
    },
    {
      id: "q8-m08",
      topicId: "Q8",
      caseRef: "",
      prompt: "Яка різниця між `o.value()` і `*o` на порожньому `std::optional`?",
      options: [
        "`o.value()` кидає `std::bad_optional_access`, а `*o` — це UB",
        "Обидва кидають виключення",
        "Обидва повертають `T{}`",
        "Обидва — UB"
      ],
      correct: [0],
      multi: false,
      why: "Для безпечного доступу використовуйте `if (o)`, `o.value_or(def)` або `o.value()`.",
      pitfall: "Вважати `*o` перевіреним доступом.",
      source: "lec31"
    },
    {
      id: "q8-m09",
      topicId: "Q8",
      caseRef: "",
      prompt: "Оберіть усі **правильні** твердження про `std::tuple` і `std::any`:",
      options: [
        "Елементи `std::tuple` розпаковуються через structured bindings `auto [a, b] = t;`",
        "`std::any` може зберігати різні типи в різні моменти часу (type erasure)",
        "`std::any_cast<T>(a)` кидає `std::bad_any_cast` при неправильному типі",
        "`std::any` дозволяє зберігати не-copyable `std::unique_ptr`"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`std::any` вимагає CopyConstructible типів, тому `std::unique_ptr` у нього покласти не можна.",
      pitfall: "Намагатися зберегти move-only об’єкт у `std::any`.",
      source: "lec31"
    },
    {
      id: "q8-m10",
      topicId: "Q8",
      caseRef: "",
      prompt: "Оберіть усі **неволодіючі** типи (views):",
      options: [
        "`std::string_view`",
        "`std::span<T>`",
        "`std::mdspan` (C++23)",
        "`std::optional<T>`"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`std::optional<T>` володіє своїм значенням `T`, тоді як `string_view`, `span`, `mdspan` лише посилаються на чужу пам’ять.",
      pitfall: "Плутати `optional` (owning) з `view` (non-owning).",
      source: "C++17/C++20/C++23"
    }
  ];

  DATA.registerTopic("Q8", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
