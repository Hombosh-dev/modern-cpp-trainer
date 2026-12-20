(function (root) {
  const DATA =
    (root && root.CPP_DATA) ||
    (typeof require !== "undefined" ? require("./data-meta.js") : null);
  if (!DATA) throw new Error("CPP_DATA must be loaded before data-q9.js");

  const notes = [
    {
      id: "q9-n1",
      topicId: "Q9",
      caseRef: "q9_vector",
      title: "std::vector: size, capacity, складність та інвалідація",
      summary:
        "`std::vector<T>` тримає елементи в одному суцільному шматку пам’яті. У нього є два різні числа: **`size()`** — скільки реально **живих** елементів зараз є, і **`capacity()`** — на скільки елементів усього виділено «сире» місце в купі.",
      sections: [
        {
          heading: "1. Чому push_back — амортизований O(1), а не worst-case O(1)",
          text:
            "Коли місце закінчується (`size == capacity`), вектор виділяє новий буфер не на `+1` елемент, а **множить** місткість (зазвичай ×2 або ×1.5 — геометричний ріст). Це одна дорога копія за $O(n)$, але трапляється вона дедалі рідше! У середньому на $n$ вставок виходить $O(n)$ роботи, тобто **амортизований $O(1)$** на один `push_back` (а окремий виклик у момент релокації все ж може коштувати $O(n)$).",
          note: "Не плутай: **амортизований** $O(1)$ (середнє на серію операцій) ≠ **worst-case** $O(1)$ (гарантія для кожного окремого виклику)."
        },
        {
          heading: "2. Різниця між reserve, resize, pop_back і clear",
          text:
            "`reserve(12)` лише готує сире місце (`capacity >= 12`), **не** змінює `size` і **не** створює об’єктів `T`. `resize(6)` реально змінює `size` до `6` (додає/знищує елементи). `pop_back()` знищує 1 останній елемент (`size - 1`), а `clear()` знищує **всі** елементи (`size = 0`), але **обидва зберігають `capacity`**! Щоб попросити повернути пам’ять, існує `shrink_to_fit()`.",
          code: `std::vector<int> v;
v.reserve(12); // size=0, cap>=12
v.resize(6);   // size=6, cap>=12
v.pop_back();  // size=5, cap>=12 (1 деструктор)
v.clear();     // size=0, cap>=12 (ще 5 деструкторів, разом 6!)`,
          note: "Кожен живий елемент знищується рівно 1 раз — тому `pop_back()` + `clear()` на 6 елементах дають 6 деструкторів."
        },
        {
          heading: "3. Повні правила інвалідації вказівників та ітераторів",
          text:
            "• При **релокації** (`size == capacity` і вставляємо ще) інвалідуються **усі** вказівники, посилання та ітератори.\n• При `push_back` **без релокації** (`size < capacity`) старі вказівники на елементи **валідні**, псується лише `end()`.\n• При **`erase(it)`** елементи праворуч зсуваються вліво — тому `it` і **всі ітератори/вказівники після нього** стають невалідними! (Використовуй `it = v.erase(it);`.)\n• Якщо під час релокації конструктор 3-го з 4 елементів кинув виключення: знищити 2 створені елементи *нового* буфера, звільнити *новий* буфер і лишити *старий* буфер цілим.",
          code: `v.reserve(8);
int* p = &v[0];
v.push_back(10); // size < capacity → p залишається ВАЛІДНИМ!`,
          note: "Щоб `vector` при релокації **переміщував**, а не копіював твій клас `T`, познач move constructor як **`noexcept`**!"
        }
      ],
      codeExample: `#include <iostream>
#include <vector>

int main() {
  std::vector<int> v;
  v.reserve(10);
  v.push_back(1);
  v.push_back(2);
  const int* p = &v[0];
  v.push_back(3); // no reallocation since size(2) < capacity(10)
  v.pop_back();
  int pVal = *p;
  auto sz1 = v.size();
  v.clear();
  std::cout << pVal << ' ' << sz1 << ' ' << v.size() << ' ' << (v.capacity() >= 10);
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1 2 0 1"
      },
      pitfalls: [
        "Помилка з квізу `vector` №2: неправильно порахувати `size()` після `resize(6)` + `pop_back()` (= `5`, не `4`) або думати, що `clear()` зменшує `capacity`.",
        "Тримати `int* p = &v[0];` через `push_back` без попереднього `reserve` → dangling pointer (UB)."
      ],
      checklist: [
        "Розрізняю `size` (живі `T`) і `capacity` (сирий резерв).",
        "Знаю, що `clear()` викликає `size` деструкторів і НЕ звільняє резерв.",
        "Пояснюю правила інвалідації вказівників у `vector` з релокацією і без."
      ],
      source: "lec21 · quiz vector · case q9_vector"
    },
    {
      id: "q9-n2",
      topicId: "Q9",
      caseRef: "",
      title: "Повний гід по стандартних контейнерах",
      summary:
        "У C++ майже завжди починають зі **`std::vector`**, бо дані лежать підряд і процесор читає їх із кешу максимально швидко. Нижче — коротке людське пояснення решти контейнерів, щоб упевнено обирати їх на іспиті.",
      sections: [
        {
          heading: "1. Послідовні: array, vector, deque, list",
          text:
            "• `std::array<T, N>` — масив фіксованого розміру на стеку (без heap, суцільна пам’ять).\n• `std::vector<T>` — динамічний суцільний масив; `[i]` за $O(1)$, найкраща швидкість і кеш.\n• `std::deque<T>` — «двостороння черга»: усередині набір окремих блоків пам’яті, тому вміє швидко ($O(1)$) додавати/видаляти і з **початку** (`push_front`), і з **кінця** (`push_back`), плюс дає індексацію `[i]` за $O(1)$! Мінус: пам’ять **НЕ суцільна** (тому не передаси у `std::span`).\n• `std::list<T>` — двозв’язний список (кожен елемент в окремому вузлі в купі): $O(1)$ вставка/видалення в середину за відомим ітератором і **стабільні** посилання, але немає `[i]` і повільний обхід через поганий кеш.",
          note: "Часта вставка/видалення з обох кінців + `[i]` → це **`std::deque`**!"
        },
        {
          heading: "2. Асоціативні (map/set) та хеш-контейнери (unordered_*)",
          text:
            "• `std::map<K, V>` і `std::set<K>` — збалансоване червоно-чорне дерево: ключі **завжди відсортовані**, пошук/вставка за $O(\\log n)$, ітератори та посилання **стабільні** при вставці.\n• `std::unordered_map<K, V>` і `std::unordered_set<K>` — хеш-таблиця: пошук/вставка **$O(1)$ у середньому** ($O(n)$ у найгіршому), порядок **не** визначений. При `rehash` ітератори інвалідуються, але посилання на елементи лишаються живими.\n• Головна пастка `map` / `unordered_map`: `m[key]` **створює** пару `{key, 0}`, якщо ключа не було! Для читання бери `m.find(key)` або C++20 `m.contains(key)`.",
          code: `std::map<int, int> m;
int x = m[42];             // УВАГА: тепер m.size() == 1, {42, 0}!
bool has = m.contains(42); // C++20: безпечна перевірка (не змінює map)`,
          note: "Потрібен відсортований порядок → `map`/`set`. Потрібен просто швидкий пошук за ключем → `unordered_map`/`unordered_set`."
        },
        {
          heading: "3. Адаптери: stack, queue, priority_queue",
          text:
            "Це не нові структури даних, а зручні «обгортки» поверх `deque`/`vector`: `std::stack` (LIFO — останній зайшов, перший вийшов), `std::queue` (FIFO — черга), `std::priority_queue` (бінарна купа — найбільший елемент завжди на `top()` за $O(1)$, `push`/`pop` за $O(\\log n)$).",
          note: "Із `stack`/`queue`/`priority_queue` не можна ітеруватися по середині — вони спеціально обмежують інтерфейс."
        }
      ],
      codeExample: `#include <iostream>
#include <map>

int main() {
  std::map<int, int> m;
  int x = m[42]; // inserts {42, 0}!
  std::cout << x << ' ' << m.size();
}`,
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "0 1"
      },
      pitfalls: [
        "Використовувати `m[key]` лише для перевірки наявності — він **створює** елемент зі значенням за замовчуванням! Для читання використовуйте `find()` або `contains()` (C++20)."
      ],
      checklist: [
        "Обґрунтовую вибір `vector`, `deque`, `list`, `map`, `unordered_map`.",
        "Знаю різницю між `m[k]` (вставляє) та `m.find(k)` / `m.contains(k)`."
      ],
      source: "lec21–23"
    }
  ];

  const rules = [
    {
      id: "q9-r1",
      topicId: "Q9",
      title: "vector: clear() НЕ звільняє capacity",
      prompt: "Що змінюють `clear()`, `pop_back()`, `reserve(n)`, `resize(n)`?",
      rule: "`clear()`: `size = 0`, `capacity` незмінна. `pop_back()`: `size - 1`, `capacity` незмінна. `reserve(n)`: `capacity >= n`, `size` незмінна. `resize(n)`: `size = n`.",
      code: `v.reserve(12); // size=0, cap>=12
v.resize(6);   // size=6, cap>=12
v.pop_back();  // size=5, cap>=12
v.clear();     // size=0, cap>=12`,
      pitfall: "Вважати, що `clear()` звільняє пам’ять у heap.",
      source: "quiz vector №2"
    },
    {
      id: "q9-r2",
      topicId: "Q9",
      title: "Інвалідація вказівників у vector",
      prompt: "Коли `int* p = &v[0];` стає невалідним після `v.push_back(x)`?",
      rule: "Коли відбулася **релокація** (`size == capacity` до вставки). Якщо `size < capacity`, адреси існуючих елементів не змінюються (інвалідується лише `end()`).",
      code: `// Safe: if (v.size() < v.capacity()) p stays valid
// Unsafe: push_back at capacity reallocates and frees old buffer`,
      pitfall: "Зберігати ітератор `v.end()` через `push_back` навіть без релокації.",
      source: "lec21 · case q9_vector"
    },
    {
      id: "q9-r3",
      topicId: "Q9",
      title: "Відкат релокації при виключенні",
      prompt: "Якщо при релокації `vector` скопійовано 2 з 4 елементів і 3-й кинув виключення — що знищити і що залишити?",
      rule: "Знищити 2 вже сконструйовані елементи в *новому* буфері, звільнити *новий* буфер, а *старий* буфер залишити недоторканим.",
      code: `// Strong exception guarantee: old buffer untouched`,
      pitfall: "Ніколи не звільняти старий буфер до завершення перенесення всіх елементів.",
      source: "quiz vector №3"
    },
    {
      id: "q9-r4",
      topicId: "Q9",
      title: "map::operator[] вставляє елемент",
      prompt: "Чому `if (m[key] == 0)` небезпечно для пошуку?",
      rule: "Якщо ключа немає, `operator[]` **вставляє** `{key, T{}}` і збільшує `size()`. Використовуйте `m.find(key)` або `m.contains(key)` (C++20).",
      code: `if (m.contains(key)) { /* safe read */ }`,
      pitfall: "`const std::map` взагалі не має `operator[]`.",
      source: "lec23"
    }
  ];

  const mcqs = [
    {
      id: "q9-m01",
      topicId: "Q9",
      caseRef: "q9_vector",
      prompt: "Що виведе програма?",
      code: `std::vector<int> v;
v.reserve(12);
v.emplace_back(7); v.emplace_back(8); v.emplace_back(9);
v.emplace_back(10); v.emplace_back(11);
v.resize(6);
v.pop_back();
auto a = v.size();
v.clear();
std::cout << a << ' ' << v.size() << ' ' << (v.capacity() >= 12);`,
      options: ["`5 0 1`", "`4 0 1`", "`5 0 0`", "`6 0 1`"],
      correct: [0],
      multi: false,
      why: "`resize(6)` дає `size=6`, `pop_back()` → `size=5`, `clear()` → `size=0`, а `capacity` лишається `>= 12`.",
      pitfall: "Помилка з квізу `vector` №2А: отримати `4` замість `5`.",
      source: "quiz vector №2",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "5 0 1",
        code: `#include <iostream>
#include <vector>
int main() {
  std::vector<int> v; v.reserve(12);
  v.emplace_back(7); v.emplace_back(8); v.emplace_back(9);
  v.emplace_back(10); v.emplace_back(11);
  v.resize(6); v.pop_back();
  auto a = v.size(); v.clear();
  std::cout << a << ' ' << v.size() << ' ' << (v.capacity() >= 12);
}`
      }
    },
    {
      id: "q9-m02",
      topicId: "Q9",
      caseRef: "q9_vector",
      prompt: "У прикладі вище (`size=6`, `pop_back()`, `clear()`), скільки елементів `T` знищено **сумарно** цими двома викликами?",
      options: ["`6` (1 у `pop_back` + 5 у `clear`)", "`5`", "`12`", "`0`"],
      correct: [0],
      multi: false,
      why: "`pop_back()` знищує 1 об’єкт (лишається 5 живих), `clear()` знищує решту 5 → разом 6 деструкторів.",
      pitfall: "Помилка з квізу `vector` №2Б: забути елемент із `pop_back()`.",
      source: "quiz vector №2Б"
    },
    {
      id: "q9-m03",
      topicId: "Q9",
      caseRef: "q9_vector",
      prompt: "Коли `int* p = &v[0];` гарантовано **залишається валідним** після `v.push_back(x)`?",
      options: [
        "Коли до вставки `v.size() < v.capacity()`",
        "Завжди",
        "Ніколи",
        "Тільки якщо `v.size() == 0`"
      ],
      correct: [0],
      multi: false,
      why: "Без релокації буфер не переміщується, тож вказівники й посилання на існуючі елементи лишаються дійсними.",
      pitfall: "Не враховувати `reserve()` при аналізі інвалідації.",
      source: "lec21 · case q9_vector",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "1",
        code: `#include <iostream>
#include <vector>
int main() {
  std::vector<int> v{10};
  v.reserve(8);
  int* p = &v[0];
  v.push_back(20);
  std::cout << (p == &v[0]);
}`
      }
    },
    {
      id: "q9-m04",
      topicId: "Q9",
      caseRef: "q9_vector",
      prompt: "Під час `reserve` у новому буфері встигли сконструювати 2 з 4 елементів, і 3-й кинув виключення. Яка правильна дія при відкаті?",
      options: [
        "Знищити 2 сконструйовані елементи в новому буфері, звільнити новий буфер, залишити старий",
        "Звільнити старий буфер і залишити новий",
        "Лише звільнити новий буфер без виклику деструкторів",
        "Обидва буфери звільнити"
      ],
      correct: [0],
      multi: false,
      why: "Так зберігається сильна гарантія безпеки виключень (strong guarantee) і немає витоків.",
      pitfall: "Забути деструктори 2 частково сконструйованих `T`.",
      source: "quiz vector №3"
    },
    {
      id: "q9-m05",
      topicId: "Q9",
      caseRef: "",
      prompt: "Який контейнер найкраще підходить для частої вставки/видалення з **обох кінців** і швидкої індексації `[i]`?",
      options: ["`std::deque`", "`std::vector`", "`std::list`", "`std::set`"],
      correct: [0],
      multi: false,
      why: "`std::deque` дає амортизований $O(1)$ для `push_front`/`push_back` та $O(1)$ random access.",
      pitfall: "Обирати `vector` для частих `insert(begin(), ...)` ($O(n)$).",
      source: "lec23"
    },
    {
      id: "q9-m06",
      topicId: "Q9",
      caseRef: "",
      prompt: "Що виведе `m.size()` після `std::map<int, int> m; int x = m[99];`?",
      options: ["`1`", "`0`", "Кине `std::out_of_range`", "Помилка компіляції"],
      correct: [0],
      multi: false,
      why: "`operator[]` створює елемент `{99, 0}`, якщо ключа немає.",
      pitfall: "Плутати `operator[]` з `at()` (який кидає `std::out_of_range`).",
      source: "lec23",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "0 1",
        code: `#include <iostream>
#include <map>
int main() { std::map<int, int> m; int x = m[99]; std::cout << x << ' ' << m.size(); }`
      }
    },
    {
      id: "q9-m07",
      topicId: "Q9",
      caseRef: "",
      prompt: "Який метод `std::unordered_map` (C++20) перевіряє наявність ключа без вставки?",
      options: ["`m.contains(k)`", "`m[k]`", "`m.emplace(k)`", "`m.at(k)` без try"],
      correct: [0],
      multi: false,
      why: "`contains()` (C++20) повертає `bool` без модифікації контейнера й без виключень.",
      pitfall: "Перевіряти `m.at(k)` без `try/catch`.",
      source: "lec23",
      verifyCpp: {
        expect: "compile_run",
        expectedStdout: "0 0",
        code: `#include <iostream>
#include <unordered_map>
int main() {
  std::unordered_map<int, int> m;
  std::cout << m.contains(7) << ' ' << m.size();
}`
      }
    },
    {
      id: "q9-m08",
      topicId: "Q9",
      caseRef: "q9_vector",
      prompt: "Яка складність `push_back` у `std::vector` завдяки геометричному росту місткості?",
      options: ["Амортизований $O(1)$", "Гарантований worst-case $O(1)$", "$O(\\log n)$", "$O(n)$"],
      correct: [0],
      multi: false,
      why: "Окремий `push_back` при релокації коштує $O(n)$, але при множенні `capacity` (напр. ×2) сумарно на $n$ вставок виходить $O(n)$.",
      pitfall: "Плутати амортизований $O(1)$ із гарантованим worst-case $O(1)$.",
      source: "lec21"
    },
    {
      id: "q9-m09",
      topicId: "Q9",
      caseRef: "q9_vector",
      prompt: "Оберіть усі **правильні** твердження про інвалідацію:",
      options: [
        "Релокація `std::vector` інвалідує всі ітератори, вказівники й посилання",
        "Вставка в `std::list` не інвалідує посилання й ітератори на інші елементи",
        "`rehash` у `std::unordered_map` може інвалідувати ітератори, але не посилання на елементи",
        "`std::vector::erase` зберігає валідними ітератори **після** видаленого елемента"
      ],
      correct: [0, 1, 2],
      multi: true,
      why: "`vector::erase(it)` зсуває наступні елементи ліворуч, тому `it` і всі ітератори/вказівники після нього інвалідуються.",
      pitfall: "Ітерувати далі по `++it` після `v.erase(it)` замість `it = v.erase(it)`.",
      source: "lec21–23"
    },
    {
      id: "q9-m10",
      topicId: "Q9",
      caseRef: "",
      prompt: "Оберіть усі контейнери з **неперервною пам’яттю (contiguous storage)**:",
      options: ["`std::vector`", "`std::array`", "`std::string`", "`std::deque`"],
      correct: [0, 1, 2],
      multi: true,
      why: "`std::deque` зберігає дані у фрагментованих блоках, а не в одному суцільному масиві.",
      pitfall: "Передавати `&dq[0]` як C-масив розміру `dq.size()`.",
      source: "lec21–23"
    }
  ];

  DATA.registerTopic("Q9", { notes, rules, mcqs });
})(typeof window !== "undefined" ? window : globalThis);
