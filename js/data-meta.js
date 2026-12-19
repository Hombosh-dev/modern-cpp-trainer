(function (root) {
  const CPP_DATA = {
    EXAM_DATE_ISO: "2026-12-21T10:00:00+02:00",
    EXAM_DURATIONS: [90, 120],
    DEFAULT_DURATION_MIN: 120,
    SCORE_RANGE: { min: -30, max: 15 },
    TOPICS: [
      {
        id: "Q1",
        num: 1,
        shortTitle: "Шаблони",
        title: "Шаблони функцій і класів",
        subtopics: "виведення аргументів, варіативні шаблони та fold expressions, ліниве інстанціювання методів, CTAD",
        weight: { min: -4, max: 2 },
        sources: "lec17, lec33, Midterm №7",
        cases: [
          { name: "q1_deduction", diag: false },
          { name: "q1_fold", diag: false },
          { name: "q1_box_1", diag: false },
          { name: "q1_box_2", diag: true },
          { name: "q1_box_3", diag: false }
        ]
      },
      {
        id: "Q2",
        num: 2,
        shortTitle: "Спеціалізація",
        title: "Спеціалізація та перевантаження шаблонів",
        subtopics: "первинні шаблони, повна та часткова спеціалізація, вибір перевантаження функції",
        weight: { min: -2, max: 1 },
        sources: "lec17, lec33, Midterm №8",
        cases: [
          { name: "q2_traits", diag: false },
          { name: "q2_overloads", diag: false }
        ]
      },
      {
        id: "Q3",
        num: 3,
        shortTitle: "Концепції",
        title: "Концепції (concepts)",
        subtopics: "вирази requires, задоволення вимог, обмежені перевантаження, написання простих концепцій",
        weight: { min: -2, max: 1 },
        sources: "lec33",
        cases: [
          { name: "q3_concepts", diag: false },
          { name: "q3_clearable", diag: false }
        ]
      },
      {
        id: "Q4",
        num: 4,
        shortTitle: "ООП",
        title: "Успадкування та перетворення",
        subtopics: "вказівники та посилання, object slicing, абстрактні класи, override",
        weight: { min: -4, max: 2 },
        sources: "lec14, lec15, lec16",
        cases: [
          { name: "q4_a1", diag: false },
          { name: "q4_a2", diag: false },
          { name: "q4_a3", diag: false },
          { name: "q4_a4", diag: true },
          { name: "q4_a5", diag: false },
          { name: "q4_b1", diag: true },
          { name: "q4_b2", diag: false },
          { name: "q4_b3", diag: true },
          { name: "q4_b4", diag: false },
          { name: "q4_override", diag: true }
        ]
      },
      {
        id: "Q5",
        num: 5,
        shortTitle: "Віртуальні",
        title: "Віртуальні функції",
        subtopics: "механізм диспетчеризації, vtable та vptr, об’єкт у пам’яті, віртуальні деструктори",
        weight: { min: -4, max: 2 },
        sources: "lec15",
        cases: [
          { name: "q5_calls", diag: false }
        ]
      },
      {
        id: "Q6",
        num: 6,
        shortTitle: "Час життя",
        title: "Час життя та спеціальні методи",
        subtopics: "порядок ctor/dtor підоб’єктів, copy/move, shallow vs deep copy, керування ресурсами",
        weight: { min: -4, max: 2 },
        sources: "lec11–13, lec29, Midterm №4–5, quiz special_members",
        cases: [
          { name: "q6_trace", diag: false },
          { name: "q6_buffer_compile_only", diag: false }
        ]
      },
      {
        id: "Q7",
        num: 7,
        shortTitle: "Smart ptr",
        title: "Розумні вказівники",
        subtopics: "unique_ptr, shared_ptr, weak_ptr, володіння, контрольні блоки, цикли, raw-вказівники",
        weight: { min: -4, max: 2 },
        sources: "lec05, lec31, Midterm №2",
        cases: [
          { name: "q7_states", diag: false },
          { name: "q7_cycle", diag: false },
          { name: "q7_weak", diag: false }
        ]
      },
      {
        id: "Q8",
        num: 8,
        shortTitle: "Словникові типи",
        title: "Словникові типи STL",
        subtopics: "tuple, optional, variant, any, expected, string_view, span, mdspan",
        weight: { min: -2, max: 1 },
        sources: "lec31, quiz optional",
        cases: []
      },
      {
        id: "Q9",
        num: 9,
        shortTitle: "Контейнери",
        title: "Стандартні контейнери",
        subtopics: "вибір контейнера, size і capacity у vector, інвалідація вказівників та ітераторів",
        weight: { min: -2, max: 1 },
        sources: "lec21–23, quiz vector",
        cases: [
          { name: "q9_vector", diag: false }
        ]
      },
      {
        id: "Q10",
        num: 10,
        shortTitle: "Ranges / C++26",
        title: "Ranges, модулі та рефлексія",
        subtopics: "основні принципи, призначення та можливості на оглядовому рівні",
        weight: { min: -2, max: 1 },
        sources: "lec32, lec34, lec36",
        cases: [
          { name: "q10_ranges", diag: false }
        ]
      }
    ],
    STUDY_PLANS: [
      {
        id: "pareto",
        title: "Парето 80/20",
        duration: "3–4 год",
        summary: "Спершу важкі теми [-4…+2] (Q1, Q4, Q5, Q6, Q7) і 5 кейсів diagnostic.",
        steps: [
          { id: "p-q1", title: "Q1 Шаблони: конспект + трейсер", tab: "topics", topicId: "Q1", desc: "deduction, fold expressions, лінивий Box." },
          { id: "p-q4", title: "Q4 ООП: перетворення та override", tab: "topics", topicId: "Q4", desc: "4 із 5 expected diagnostic на іспиті — тут." },
          { id: "p-q5", title: "Q5 Віртуальні функції: vtable/vptr", tab: "tracer", topicId: "Q5", desc: "Виклики через Base*, ctor/dtor, віртуальний деструктор." },
          { id: "p-q6", title: "Q6 Час життя та Rule of 5", tab: "tracer", topicId: "Q6", desc: "Порядок ctor/dtor, copy ctor vs assign, Buffer." },
          { id: "p-q7", title: "Q7 Розумні вказівники", tab: "tracer", topicId: "Q7", desc: "unique/shared/weak, цикли, дійсність observer." },
          { id: "p-q23", title: "Q2–Q3 Спеціалізація і концепції", tab: "tests", topicId: "Q2", desc: "traits, overload resolution, requires і subsumption." },
          { id: "p-q9", title: "Q9 Контейнери та vector", tab: "tracer", topicId: "Q9", desc: "size/capacity, clear(), релокація й інвалідація." },
          { id: "p-q810", title: "Q8, Q10 Словникові типи і Ranges", tab: "rules", topicId: "Q8", desc: "optional/variant/span/string_view, views, модулі." },
          { id: "p-exam", title: "Повний пробник (−30…+15)", tab: "exam", desc: "10 питань на 90/120 хв із самооцінкою." }
        ]
      },
      {
        id: "panic",
        title: "Паніка",
        duration: "60–90 хв",
        summary: "Тільки пастки expected diagnostic, бліц-правила і 1 seed на кожну важку тему.",
        steps: [
          { id: "pa-rules", title: "Бліц по правилах Q1–Q10", tab: "rules", desc: "Пробігти ключові правила без конспектів." },
          { id: "pa-q4", title: "Тести Q4 (diagnostic)", tab: "tests", topicId: "Q4", desc: "private upcast, abstract, override." },
          { id: "pa-q6", title: "Трейсер Q6 (порядок ctor/dtor)", tab: "tracer", topicId: "Q6", desc: "2 seed на папері." },
          { id: "pa-q7", title: "Трейсер Q7 (smart ptr)", tab: "tracer", topicId: "Q7", desc: "use_count і weak_ptr::lock()." },
          { id: "pa-q9", title: "Трейсер Q9 (vector)", tab: "tracer", topicId: "Q9", desc: "clear() зберігає capacity." },
          { id: "pa-mistakes", title: "Повторити «Помилки»", tab: "mistakes", desc: "Закрити штрафні питання." }
        ]
      },
      {
        id: "sprint",
        title: "Спринт 2 дні",
        duration: "6–8 год",
        summary: "Послідовне проходження всіх 10 тем Q1–Q10.",
        steps: [
          { id: "s-1", title: "День 1: Q1–Q3 (шаблони, traits, concepts)", tab: "topics", topicId: "Q1", desc: "Конспекти + тести." },
          { id: "s-2", title: "День 1: Q4–Q5 (ООП, vtable)", tab: "topics", topicId: "Q4", desc: "Закрити 11 кейсів Q4–Q5." },
          { id: "s-3", title: "День 2: Q6–Q7 (час життя, smart ptr)", tab: "topics", topicId: "Q6", desc: "Плюс повторити квізи special_members і midterm." },
          { id: "s-4", title: "День 2: Q8–Q10 (STL, vector, ranges)", tab: "topics", topicId: "Q8", desc: "optional, vector, ranges, модулі, рефлексія." },
          { id: "s-5", title: "Фінальний пробник 120 хв", tab: "exam", desc: "Усі 10 листків на шкалу −30…+15." }
        ]
      },
      {
        id: "max",
        title: "На +12…+15",
        duration: "8+ год",
        summary: "Кожна відповідь із причиною — жодних втрат за «без пояснення».",
        steps: [
          { id: "m-notes", title: "Чеклісти всіх конспектів Q1–Q10", tab: "topics", topicId: "Q1", desc: "Відмітити кожен пункт." },
          { id: "m-tests", title: "100% тестів без «Без пояснення»", tab: "tests", desc: "Обґрунтовувати кожну відповідь." },
          { id: "m-tracer", title: "По 3 seed у кожному з 12 генераторів", tab: "tracer", desc: "Безпомилкове трасування на папері." },
          { id: "m-exam", title: "Пробник у режимі 90 хв", tab: "exam", desc: "30 хв запасу на перевірку." }
        ]
      }
    ],
    loadedTopics: [],
    notes: [],
    rules: [],
    mcqs: [],
    registerTopic(topicId, payload) {
      if (!this.loadedTopics.includes(topicId)) {
        this.loadedTopics.push(topicId);
        this.loadedTopics.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
      }
      const addUnique = (target, items) => {
        if (!Array.isArray(items)) return;
        const seen = new Set(target.map((x) => x.id));
        items.forEach((item) => {
          if (!seen.has(item.id)) {
            target.push(item);
            seen.add(item.id);
          }
        });
      };
      addUnique(this.notes, payload && payload.notes);
      addUnique(this.rules, payload && payload.rules);
      addUnique(this.mcqs, payload && payload.mcqs);
    }
  };

  if (root) {
    root.CPP_DATA = CPP_DATA;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = CPP_DATA;
  }
})(typeof window !== "undefined" ? window : globalThis);
