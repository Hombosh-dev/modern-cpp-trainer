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
        duration: "4–5 год",
        summary: "Спершу важкі теми [-4…+2] (Q1, Q4, Q5, Q6, Q7) і 5 кейсів diagnostic, потім решта Q2, Q3, Q9, Q8, Q10.",
        steps: [
          { id: "p-q1", title: "Q1 Шаблони: deduction, fold, Box", tab: "topics", topicId: "Q1", desc: "[-4…+2] · 3 конспекти, ліниве інстанціювання й трейсер." },
          { id: "p-q4", title: "Q4 ООП: перетворення та override", tab: "topics", topicId: "Q4", desc: "[-4…+2] · 4 із 5 expected diagnostic на іспиті — тут." },
          { id: "p-q5", title: "Q5 Віртуальні функції: vtable/vptr", tab: "tracer", topicId: "Q5", desc: "[-4…+2] · Виклики через Base*, default args, вірт. деструктор." },
          { id: "p-q6", title: "Q6 Час життя та спецметоди", tab: "tracer", topicId: "Q6", desc: "[-4…+2] · Порядок ctor/dtor, copy ctor vs assign, Rule of 5." },
          { id: "p-q7", title: "Q7 Розумні вказівники", tab: "tracer", topicId: "Q7", desc: "[-4…+2] · unique/shared/weak, цикли, дійсність observer." },
          { id: "p-q2", title: "Q2 Спеціалізація та перевантаження", tab: "tests", topicId: "Q2", desc: "[-2…+1] · traits, overload resolution, constexpr." },
          { id: "p-q3", title: "Q3 Концепції (concepts)", tab: "tests", topicId: "Q3", desc: "[-2…+1] · requires, subsumption, Clearable." },
          { id: "p-q9", title: "Q9 Контейнери та vector", tab: "tracer", topicId: "Q9", desc: "[-2…+1] · size/capacity, clear(), релокація й інвалідація." },
          { id: "p-q8", title: "Q8 Словникові типи STL", tab: "rules", topicId: "Q8", desc: "[-2…+1] · optional, variant, any, expected, string_view, span." },
          { id: "p-q10", title: "Q10 Ranges, модулі та рефлексія", tab: "topics", topicId: "Q10", desc: "[-2…+1] · Ліниві views, огляд модулів і C++26 рефлексії." },
          { id: "p-exam", title: "Повний пробник (−30…+15)", tab: "exam", desc: "10 питань на 90/120 хв із самооцінкою." }
        ]
      },
      {
        id: "panic",
        title: "Паніка",
        duration: "90 хв",
        summary: "Бліц-правила й пастки expected diagnostic по всіх 10 темах Q1–Q10.",
        steps: [
          { id: "pa-q1", title: "Q1 Шаблони: бліц-правила", tab: "rules", topicId: "Q1", desc: "[-4…+2] · Deduction без конверсій, порожній fold, Box." },
          { id: "pa-q4", title: "Q4 ООП: тести diagnostic", tab: "tests", topicId: "Q4", desc: "[-4…+2] · private upcast, slicing, abstract, override." },
          { id: "pa-q5", title: "Q5 Віртуальні: 1 seed у трейсері", tab: "tracer", topicId: "Q5", desc: "[-4…+2] · Static vs dynamic binding + вірт. деструктор." },
          { id: "pa-q6", title: "Q6 Час життя: 1 seed у трейсері", tab: "tracer", topicId: "Q6", desc: "[-4…+2] · Порядок оголошення полів і B y = x." },
          { id: "pa-q7", title: "Q7 Smart ptr: 1 seed у трейсері", tab: "tracer", topicId: "Q7", desc: "[-4…+2] · observer після move(u) і weak_ptr::lock()." },
          { id: "pa-q2", title: "Q2 Спеціалізація: бліц-правила", tab: "rules", topicId: "Q2", desc: "[-2…+1] · Повна > часткова > первинний, немає часткової для функцій." },
          { id: "pa-q3", title: "Q3 Концепції: бліц-правила", tab: "rules", topicId: "Q3", desc: "[-2…+1] · nested requires, compound -> Concept, subsumption." },
          { id: "pa-q9", title: "Q9 vector: 1 seed у трейсері", tab: "tracer", topicId: "Q9", desc: "[-2…+1] · clear() не звільняє capacity, інвалідація." },
          { id: "pa-q8", title: "Q8 Словникові типи: бліц-правила", tab: "rules", topicId: "Q8", desc: "[-2…+1] · буфер optional, dangling string_view, span." },
          { id: "pa-q10", title: "Q10 Ranges/модулі/рефлексія: бліц", tab: "rules", topicId: "Q10", desc: "[-2…+1] · lazy views, ізоляція макросів, compile-time vs RTTI." },
          { id: "pa-mistakes", title: "Повторити «Помилки»", tab: "mistakes", desc: "Закрити всі штрафні питання перед виходом." }
        ]
      },
      {
        id: "sprint",
        title: "Спринт",
        duration: "6–8 год",
        summary: "Послідовне проходження всіх 10 тем від Q1 до Q10 у порядку білета.",
        steps: [
          { id: "s-q1", title: "Q1 Шаблони функцій і класів", tab: "topics", topicId: "Q1", desc: "Конспект → 3 генератори Q1 (q1_deduction, q1_fold, q1_box)." },
          { id: "s-q2", title: "Q2 Спеціалізація та перевантаження", tab: "topics", topicId: "Q2", desc: "Конспект + тести q2_traits і q2_overloads." },
          { id: "s-q3", title: "Q3 Концепції (concepts)", tab: "topics", topicId: "Q3", desc: "Конспект + тести q3_concepts і q3_clearable." },
          { id: "s-q4", title: "Q4 ООП та перетворення", tab: "topics", topicId: "Q4", desc: "Конспект + усі 10 кейсів q4_a1..override." },
          { id: "s-q5", title: "Q5 Віртуальні функції", tab: "topics", topicId: "Q5", desc: "Конспект + трейсер vtable/vptr і default args." },
          { id: "s-q6", title: "Q6 Час життя та спеціальні методи", tab: "topics", topicId: "Q6", desc: "Конспект + трейсер ctor/dtor і квіз special_members." },
          { id: "s-q7", title: "Q7 Розумні вказівники", tab: "topics", topicId: "Q7", desc: "Конспект + трейсер unique/shared/weak і цикли." },
          { id: "s-q8", title: "Q8 Словникові типи STL", tab: "topics", topicId: "Q8", desc: "Конспект + квіз optional, variant, span, mdspan." },
          { id: "s-q9", title: "Q9 Стандартні контейнери", tab: "topics", topicId: "Q9", desc: "Конспект + трейсер vector і вибір контейнера." },
          { id: "s-q10", title: "Q10 Ranges, модулі та рефлексія", tab: "topics", topicId: "Q10", desc: "Конспект + трейсер views::filter/transform/take." },
          { id: "s-exam", title: "Фінальний пробник 120 хв", tab: "exam", desc: "Усі 10 листків на шкалу −30…+15." }
        ]
      },
      {
        id: "max",
        title: "На +12…+15",
        duration: "8+ год",
        summary: "100% точність по кожній темі Q1–Q10 із поясненням «чому» — нуль втрат за «без пояснення».",
        steps: [
          { id: "m-q1", title: "Q1 Шаблони: тести + 3 генератори", tab: "tests", topicId: "Q1", desc: "16/16 тестів + порожній pack і explicit instantiation." },
          { id: "m-q2", title: "Q2 Спеціалізація: тести + трейсер", tab: "tests", topicId: "Q2", desc: "10/10 тестів + 3 seed q2_overload_traits." },
          { id: "m-q3", title: "Q3 Концепції: тести + трейсер", tab: "tests", topicId: "Q3", desc: "10/10 тестів + 3 seed q3_concepts." },
          { id: "m-q4", title: "Q4 ООП: тести + трейсер", tab: "tests", topicId: "Q4", desc: "12/12 тестів + 3 seed q4_oop_casts." },
          { id: "m-q5", title: "Q5 Віртуальні: тести + трейсер", tab: "tests", topicId: "Q5", desc: "10/10 тестів + 3 seed q5_vtable_calls." },
          { id: "m-q6", title: "Q6 Час життя: тести + трейсер", tab: "tests", topicId: "Q6", desc: "12/12 тестів + 3 seed q6_lifetime_trace." },
          { id: "m-q7", title: "Q7 Smart ptr: тести + трейсер", tab: "tests", topicId: "Q7", desc: "10/10 тестів + 3 seed q7_smart_ptrs." },
          { id: "m-q8", title: "Q8 Словникові типи: тести + трейсер", tab: "tests", topicId: "Q8", desc: "10/10 тестів + 3 seed q8_vocab_types." },
          { id: "m-q9", title: "Q9 Контейнери: тести + трейсер", tab: "tests", topicId: "Q9", desc: "10/10 тестів + 3 seed q9_vector_state." },
          { id: "m-q10", title: "Q10 Ranges/модулі/рефлексія: тести + трейсер", tab: "tests", topicId: "Q10", desc: "10/10 тестів + 3 seed q10_ranges_pipe." },
          { id: "m-exam", title: "Пробник у режимі 90 хв", tab: "exam", desc: "30 хв запасу на перевірку всіх 10 листків." }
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
