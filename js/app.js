(() => {
  const DATA = window.CPP_DATA;
  const GEN = window.CPP_GEN;
  const STORAGE_KEY = "modern_cpp_trainer_v1";
  const TABS = ["overview", "plan", "topics", "rules", "tests", "tracer", "exam", "mistakes"];

  const CPP_KEYWORDS = new Set([
    "alignas", "alignof", "and", "auto", "bool", "break", "case", "catch", "char",
    "class", "co_await", "co_return", "co_yield", "concept", "const", "const_cast",
    "consteval", "constexpr", "constinit", "continue", "decltype", "default", "delete",
    "do", "double", "dynamic_cast", "else", "enum", "explicit", "export", "extern",
    "false", "final", "float", "for", "friend", "if", "import", "inline", "int",
    "long", "module", "mutable", "namespace", "new", "noexcept", "not", "nullptr",
    "operator", "or", "override", "private", "protected", "public", "reinterpret_cast",
    "requires", "return", "short", "signed", "sizeof", "static", "static_assert",
    "static_cast", "struct", "switch", "template", "this", "throw", "true", "try",
    "typedef", "typeid", "typename", "union", "unsigned", "using", "virtual", "void",
    "volatile", "while"
  ]);

  const state = loadState();
  let countdownInterval = null;
  let mockInterval = null;

  // View state
  let topicState = { topicId: DATA.loadedTopics[0] || "Q1" };
  let ruleState = { topic: "all", mode: "ref", revealed: {} };
  let testFilter = { topic: "all", status: "all", orderSalt: 0 };
  let testSelections = {};
  let testSubmitted = {};
  let shuffledOptionsCache = {};
  let tracerState = {
    genId: GEN.GENERATORS[0]?.id || "",
    seed: 1,
    revealed: false,
    draft: ""
  };
  let mockState = {
    durationMin: DATA.DEFAULT_DURATION_MIN,
    timerSec: DATA.DEFAULT_DURATION_MIN * 60,
    timerRunning: false,
    ticket: null,
    scores: {}, // { [itemKey]: number }
    revealed: {},
    submitted: false
  };

  function defaultState() {
    return {
      activePlanId: "pareto",
      planDone: {},
      mcqResults: {},     // { [id]: "ok" | "err" | "no_why" }
      ruleResults: {},    // { [id]: "ok" | "err" }
      tracerResults: {},  // { [genId:seed]: "ok" | "err" }
      noteChecks: {},     // { [noteId]: boolean[] }
      examMistakes: [],   // [{ id, topicId, title, score }]
      examHistory: [],    // [{ date, durationMin, total, min, max, items }]
      notes: [
        "choose(6, 8.0) не компілюється: під час deduction неявні перетворення заборонені.",
        "Порожній unary fold працює лише для && (true), || (false) і коми (void())."
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return Object.assign(defaultState(), parsed);
      }
    } catch (_) {}
    return defaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlightCpp(code) {
    const src = String(code);
    let out = "";
    let i = 0;
    const n = src.length;

    while (i < n) {
      const ch = src[i];
      const next = src[i + 1];

      // Line comment
      if (ch === "/" && next === "/") {
        let j = i;
        while (j < n && src[j] !== "\n") j++;
        out += `<span class="tok-cmt">${esc(src.slice(i, j))}</span>`;
        i = j;
        continue;
      }

      // Block comment
      if (ch === "/" && next === "*") {
        let j = i + 2;
        while (j < n && !(src[j] === "*" && src[j + 1] === "/")) j++;
        j = Math.min(n, j + 2);
        out += `<span class="tok-cmt">${esc(src.slice(i, j))}</span>`;
        i = j;
        continue;
      }

      // Preprocessor directive at line start
      if (ch === "#" && (i === 0 || src[i - 1] === "\n")) {
        let j = i;
        while (j < n && src[j] !== "\n") j++;
        out += `<span class="tok-pre">${esc(src.slice(i, j))}</span>`;
        i = j;
        continue;
      }

      // String / char literal
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < n && src[j] !== ch) {
          if (src[j] === "\\" && j + 1 < n) j++;
          j++;
        }
        j = Math.min(n, j + 1);
        out += `<span class="tok-str">${esc(src.slice(i, j))}</span>`;
        i = j;
        continue;
      }

      // Number
      if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z_]/.test(src[i - 1]))) {
        let j = i;
        while (j < n && /[0-9a-fA-FxXuUlL.']/.test(src[j])) j++;
        out += `<span class="tok-num">${esc(src.slice(i, j))}</span>`;
        i = j;
        continue;
      }

      // Identifier / std::name / keyword
      if (/[A-Za-z_]/.test(ch)) {
        let j = i;
        while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
        const word = src.slice(i, j);
        if (word === "std" && src.slice(j, j + 2) === "::") {
          let k = j + 2;
          while (k < n && /[A-Za-z0-9_]/.test(src[k])) k++;
          out += `<span class="tok-type">${esc(src.slice(i, k))}</span>`;
          i = k;
          continue;
        }
        if (CPP_KEYWORDS.has(word)) {
          out += `<span class="tok-kw">${esc(word)}</span>`;
        } else {
          out += esc(word);
        }
        i = j;
        continue;
      }

      out += esc(ch);
      i++;
    }
    return out;
  }

  function renderCode(code) {
    return `<pre class="code-block"><code>${highlightCpp(code)}</code></pre>`;
  }

  function renderInline(str) {
    const parts = String(str).split(/(`[^`]+`)/g);
    return parts
      .map((part) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          return `<code class="inline-code">${esc(part.slice(1, -1))}</code>`;
        }
        return esc(part).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      })
      .join("");
  }

  function renderMath(el) {
    if (!el || typeof window.renderMathInElement !== "function") return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code", "option"],
        throwOnError: false
      });
    } catch (_) {}
  }

  const katexScript = document.getElementById("katex-autorender");
  if (katexScript) {
    katexScript.addEventListener("load", () => renderMath(document.getElementById("app")));
  }

  function activeTabFromHash() {
    const h = (location.hash || "#overview").replace("#", "");
    return TABS.includes(h) ? h : "overview";
  }

  function isLoaded(topicId) {
    return DATA.loadedTopics.includes(topicId);
  }

  function getTopic(id) {
    return DATA.TOPICS.find((t) => t.id === id);
  }

  function isDiagCase(caseRef) {
    if (!caseRef) return false;
    const names = String(caseRef).split(/[\s,]+/).filter(Boolean);
    return DATA.TOPICS.some((t) => t.cases.some((c) => c.diag && names.includes(c.name)));
  }

  function fisherYates(arr, seed) {
    const copy = arr.slice();
    const rng = GEN.mulberry32(seed);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getShuffledOrder(q) {
    const cacheKey = `${q.id}:${testFilter.orderSalt}`;
    if (!shuffledOptionsCache[cacheKey]) {
      const indices = q.options.map((_, i) => i);
      let hash = 2166136261;
      for (let i = 0; i < cacheKey.length; i++) {
        hash = Math.imul(hash ^ cacheKey.charCodeAt(i), 16777619);
      }
      shuffledOptionsCache[cacheKey] = fisherYates(indices, hash >>> 0);
    }
    return shuffledOptionsCache[cacheKey];
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(h)}:${pad(m)}:${pad(r)}`;
  }

  function formatCountdown() {
    const diffMs = new Date(DATA.EXAM_DATE_ISO).getTime() - Date.now();
    if (diffMs <= 0) return "Іспит розпочався";
    const totalSec = Math.floor(diffMs / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${d}д ${pad(h)}:${pad(m)}:${pad(s)}`;
  }

  function mistakeCount() {
    const mcqErr = DATA.mcqs.filter((q) => state.mcqResults[q.id] === "err" || state.mcqResults[q.id] === "no_why").length;
    const ruleErr = DATA.rules.filter((r) => state.ruleResults[r.id] === "err").length;
    const trErr = Object.values(state.tracerResults).filter((v) => v === "err").length;
    return mcqErr + ruleErr + trErr + (state.examMistakes?.length || 0);
  }

  function renderHeroStats() {
    const el = document.getElementById("hero-stats");
    if (!el) return;
    const mcqOk = DATA.mcqs.filter((q) => state.mcqResults[q.id] === "ok").length;
    const trOk = Object.values(state.tracerResults).filter((v) => v === "ok").length;
    const errs = mistakeCount();
    el.innerHTML = `
      <span>тем <strong>${DATA.loadedTopics.length}/${DATA.TOPICS.length}</strong></span>
      <span class="sep">·</span>
      <span>тести <strong>${mcqOk}/${DATA.mcqs.length}</strong></span>
      <span class="sep">·</span>
      <span>трейсер <strong>${trOk}</strong></span>
      <span class="sep">·</span>
      <span>помилок <strong>${errs}</strong></span>
    `;
  }

  function getActivePlan() {
    return DATA.STUDY_PLANS.find((p) => p.id === state.activePlanId) || DATA.STUDY_PLANS[0];
  }

  /* ================= 1. ОГЛЯД ================= */
  function renderOverview() {
    const plan = getActivePlan();
    const nextStep = plan.steps.find((s) => !state.planDone[s.id]);
    const totalCases = DATA.TOPICS.reduce((acc, t) => acc + t.cases.length, 0);
    const diagCases = DATA.TOPICS.reduce((acc, t) => acc + t.cases.filter((c) => c.diag).length, 0);

    const cards = DATA.TOPICS.map((t) => {
      const loaded = isLoaded(t.id);
      const tMcqs = DATA.mcqs.filter((q) => q.topicId === t.id);
      const tOk = tMcqs.filter((q) => state.mcqResults[q.id] === "ok").length;
      const tNotes = DATA.notes.filter((n) => n.topicId === t.id).length;
      const casesHtml = t.cases.length
        ? `<div class="case-list">${t.cases
            .map((c) => `<span class="case-pill${c.diag ? " is-diag" : ""}">${esc(c.name)}${c.diag ? " · diag" : ""}</span>`)
            .join("")}</div>`
        : `<span class="xs muted mono">огляд / концептуальні</span>`;

      return `
        <article class="topic-card${loaded ? " is-loaded" : ""}">
          <div class="topic-card-head">
            <span class="topic-id">${esc(t.id)} · [${t.weight.min}…+${t.weight.max}]</span>
            <span class="pill${loaded ? " pill-ok" : ""}">${loaded ? "активна" : "скоро"}</span>
          </div>
          <div class="topic-title">${esc(t.title)}</div>
          <p class="xs muted">${esc(t.subtopics)}</p>
          ${casesHtml}
          <div class="row-between small muted mono" style="margin-top:auto; padding-top:4px;">
            <span>${loaded ? `${tNotes} консп. · ${tOk}/${tMcqs.length} тестів` : esc(t.sources)}</span>
            ${
              loaded
                ? `<button class="btn btn-sm" data-jump-tab="topics" data-jump-topic="${esc(t.id)}">Відкрити</button>`
                : ""
            }
          </div>
        </article>
      `;
    }).join("");

    return `
      <div class="stack">
        <section class="countdown-strip">
          <div>
            <div class="xs muted mono">ДО ІСПИТУ · 21.12.2026 10:00</div>
            <div class="countdown-val" id="countdown-val">${esc(formatCountdown())}</div>
          </div>
          <div class="kv-strip">
            <span><strong>10</strong> питань</span>
            <span><strong>−30…+15</strong> балів</span>
            <span><strong>90–120</strong> хв</span>
            <span><strong>${totalCases}</strong> кейсів (${diagCases} diag)</span>
            <span>папір + ручка</span>
          </div>
        </section>

        ${
          nextStep
            ? `
          <section class="panel row-between">
            <div>
              <div class="xs muted mono">НАСТУПНИЙ КРОК · ${esc(plan.title)}</div>
              <div style="font-weight:500;">${esc(nextStep.title)}</div>
            </div>
            <div class="row">
              <button class="btn btn-primary btn-sm" data-jump-tab="${esc(nextStep.tab)}" data-jump-topic="${esc(nextStep.topicId || "")}">Перейти</button>
              <a href="#plan" class="btn btn-sm">Весь план</a>
            </div>
          </section>`
            : ""
        }

        <section class="stack" style="gap:10px;">
          <div class="row-between">
            <h2>Теми іспиту (Q1–Q10)</h2>
            <span class="xs muted mono">червоні теги = expected diagnostic</span>
          </div>
          <div class="card-grid">${cards}</div>
        </section>
      </div>
    `;
  }

  /* ================= 2. ПЛАН ================= */
  function renderPlan() {
    const plan = getActivePlan();
    const done = plan.steps.filter((s) => state.planDone[s.id]).length;
    const pct = plan.steps.length ? Math.round((done / plan.steps.length) * 100) : 0;

    return `
      <div class="stack">
        <div class="filter-bar">
          ${DATA.STUDY_PLANS.map(
            (p) =>
              `<button class="chip${p.id === plan.id ? " active" : ""}" data-plan-select="${esc(p.id)}">${esc(p.title)} · ${esc(p.duration)}</button>`
          ).join("")}
        </div>

        <section class="panel stack" style="gap:10px;">
          <div class="row-between">
            <div>
              <h2>${esc(plan.title)}</h2>
              <p class="small muted">${esc(plan.summary)}</p>
            </div>
            <span class="mono small">${done}/${plan.steps.length} · ${pct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </section>

        <div class="stack" style="gap:8px;">
          ${plan.steps
            .map((s) => {
              const checked = !!state.planDone[s.id];
              return `
                <div class="plan-step${checked ? " done" : ""}">
                  <label class="check-item${checked ? " done" : ""}" style="flex:1;">
                    <input type="checkbox" data-plan-step="${esc(s.id)}" ${checked ? "checked" : ""} />
                    <span>
                      <strong>${esc(s.title)}</strong>
                      <span class="small muted" style="display:block;">${esc(s.desc)}</span>
                    </span>
                  </label>
                  <button class="btn btn-sm" data-jump-tab="${esc(s.tab)}" data-jump-topic="${esc(s.topicId || "")}">Відкрити</button>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  /* ================= 3. КОНСПЕКТИ ================= */
  function renderTopics() {
    const tId = topicState.topicId;
    const topic = getTopic(tId) || DATA.TOPICS[0];
    const notes = DATA.notes.filter((n) => n.topicId === topic.id);

    const pills = DATA.TOPICS.map((t) => {
      const active = t.id === topic.id;
      const loaded = isLoaded(t.id);
      return `<button class="chip${active ? " active" : ""}" data-topic-pick="${esc(t.id)}" style="${loaded ? "" : "opacity:0.55;"}">${esc(t.id)}</button>`;
    }).join("");

    if (!isLoaded(topic.id) || !notes.length) {
      return `
        <div class="stack">
          <div class="filter-bar">${pills}</div>
          <section class="panel stack" style="gap:8px;">
            <h2>${esc(topic.id)} — ${esc(topic.title)}</h2>
            <p class="small muted">${esc(topic.subtopics)}</p>
            <p class="small muted mono">Конспект буде додано в наступній порції (${esc(topic.sources)}).</p>
          </section>
        </div>
      `;
    }

    const notesHtml = notes
      .map((n) => {
        const checks = state.noteChecks[n.id] || [];
        return `
          <article class="panel note-prose">
            <div class="row-between">
              <div>
                <div class="xs muted mono">${esc(n.topicId)} · ${esc(n.caseRef || "")} · ${esc(n.source)}</div>
                <h2 style="margin-top:2px;">${esc(n.title)}</h2>
              </div>
              <button class="btn btn-sm" data-jump-tab="tests" data-jump-topic="${esc(n.topicId)}">Тести →</button>
            </div>
            <p>${renderInline(n.summary)}</p>
            <ul class="note-list">
              ${n.points.map((pt) => `<li>${renderInline(pt)}</li>`).join("")}
            </ul>
            ${n.codeExample ? renderCode(n.codeExample) : ""}
            ${
              n.pitfalls?.length
                ? `<div class="stack" style="gap:6px;">
                    ${n.pitfalls.map((p) => `<div class="pitfall"><strong>Пастка:</strong> ${renderInline(p)}</div>`).join("")}
                  </div>`
                : ""
            }
            ${
              n.checklist?.length
                ? `<div class="panel-flat stack" style="gap:8px;">
                    <div class="xs muted mono">ЧЕКЛІСТ НА ПАПІР</div>
                    <div class="checklist">
                      ${n.checklist
                        .map((item, idx) => {
                          const done = !!checks[idx];
                          return `<label class="check-item${done ? " done" : ""}">
                            <input type="checkbox" data-note-check="${esc(n.id)}" data-check-idx="${idx}" ${done ? "checked" : ""} />
                            <span>${renderInline(item)}</span>
                          </label>`;
                        })
                        .join("")}
                    </div>
                  </div>`
                : ""
            }
          </article>
        `;
      })
      .join("");

    return `
      <div class="stack">
        <div class="filter-bar">${pills}</div>
        <div class="stack">${notesHtml}</div>
      </div>
    `;
  }

  /* ================= 4. ПРАВИЛА ================= */
  function renderRules() {
    const items = DATA.rules.filter((r) => ruleState.topic === "all" || r.topicId === ruleState.topic);
    const topicChips = ["all", ...DATA.loadedTopics]
      .map((id) => `<button class="chip${ruleState.topic === id ? " active" : ""}" data-rule-topic="${esc(id)}">${id === "all" ? "Усі" : esc(id)}</button>`)
      .join("");

    const body = items.length
      ? items
          .map((r) => {
            const revealed = ruleState.mode === "ref" || !!ruleState.revealed[r.id];
            const res = state.ruleResults[r.id];
            return `
              <article class="panel stack" style="gap:10px;">
                <div class="row-between">
                  <div>
                    <span class="xs muted mono">${esc(r.topicId)} · ${esc(r.source)}</span>
                    <h3>${esc(r.title)}</h3>
                  </div>
                  ${res ? `<span class="pill ${res === "ok" ? "pill-ok" : "pill-err"}">${res === "ok" ? "знаю" : "повторити"}</span>` : ""}
                </div>
                ${ruleState.mode === "drill" ? `<p class="small">${renderInline(r.prompt)}</p>` : ""}
                ${
                  revealed
                    ? `
                      <p class="small">${renderInline(r.rule)}</p>
                      ${r.code ? renderCode(r.code) : ""}
                      <div class="pitfall"><strong>Пастка:</strong> ${renderInline(r.pitfall)}</div>
                      ${
                        ruleState.mode === "drill"
                          ? `<div class="row">
                              <button class="btn btn-sm btn-ok" data-rule-grade="${esc(r.id)}" data-grade="ok">Знаю</button>
                              <button class="btn btn-sm btn-err" data-rule-grade="${esc(r.id)}" data-grade="err">Повторити</button>
                            </div>`
                          : ""
                      }
                    `
                    : `<div><button class="btn btn-sm btn-primary" data-rule-reveal="${esc(r.id)}">Показати правило</button></div>`
                }
              </article>
            `;
          })
          .join("")
      : `<div class="panel small muted">Немає правил для обраної теми.</div>`;

    return `
      <div class="stack">
        <div class="row-between">
          <div class="filter-bar">${topicChips}</div>
          <div class="filter-bar">
            <button class="chip${ruleState.mode === "ref" ? " active" : ""}" data-rule-mode="ref">Довідник</button>
            <button class="chip${ruleState.mode === "drill" ? " active" : ""}" data-rule-mode="drill">Бліц</button>
          </div>
        </div>
        <div class="stack">${body}</div>
      </div>
    `;
  }

  /* ================= 5. ТЕСТИ ================= */
  function renderTests() {
    const filtered = DATA.mcqs.filter((q) => {
      if (testFilter.topic !== "all" && q.topicId !== testFilter.topic) return false;
      const r = state.mcqResults[q.id];
      if (testFilter.status === "new" && r) return false;
      if (testFilter.status === "err" && r !== "err" && r !== "no_why") return false;
      return true;
    });

    const topicChips = ["all", ...DATA.loadedTopics]
      .map((id) => `<button class="chip${testFilter.topic === id ? " active" : ""}" data-test-topic="${esc(id)}">${id === "all" ? "Усі" : esc(id)}</button>`)
      .join("");

    const statusChips = [
      ["all", "Усі"],
      ["new", "Нові"],
      ["err", "Помилки"]
    ]
      .map(([k, lbl]) => `<button class="chip${testFilter.status === k ? " active" : ""}" data-test-status="${k}">${lbl}</button>`)
      .join("");

    const cards = filtered.length
      ? filtered
          .map((q) => {
            const order = getShuffledOrder(q);
            const sel = testSelections[q.id] || [];
            const isSub = !!testSubmitted[q.id];
            const res = state.mcqResults[q.id];
            const isCorrectAll =
              sel.length === q.correct.length && q.correct.every((idx) => sel.includes(idx));

            const optsHtml = order
              .map((origIdx, pos) => {
                const isSelected = sel.includes(origIdx);
                const isRight = q.correct.includes(origIdx);
                let cls = "opt-btn";
                if (isSub) {
                  if (isRight) cls += " correct";
                  else if (isSelected) cls += " wrong";
                } else if (isSelected) {
                  cls += " selected";
                }
                const letter = String.fromCharCode(65 + pos);
                return `
                  <button class="${cls}" data-mcq-opt="${esc(q.id)}" data-orig-idx="${origIdx}" ${isSub ? "disabled" : ""}>
                    <span class="opt-key">${letter}</span>
                    <span>${renderInline(q.options[origIdx])}</span>
                  </button>
                `;
              })
              .join("");

            return `
              <article class="mcq-card">
                <div class="row-between">
                  <div class="row" style="gap:6px;">
                    <span class="pill pill-accent">${esc(q.topicId)}</span>
                    ${q.caseRef ? `<span class="case-pill${isDiagCase(q.caseRef) ? " is-diag" : ""}">${esc(q.caseRef)}</span>` : ""}
                    ${q.multi ? `<span class="pill">multi</span>` : ""}
                  </div>
                  ${
                    res
                      ? `<span class="pill ${res === "ok" ? "pill-ok" : res === "no_why" ? "pill-warn" : "pill-err"}">${
                          res === "ok" ? "вірно" : res === "no_why" ? "без пояснення (0)" : "помилка"
                        }</span>`
                      : ""
                  }
                </div>
                <div class="mcq-prompt">${renderInline(q.prompt)}</div>
                ${q.code ? renderCode(q.code) : ""}
                <div class="opts">${optsHtml}</div>
                <div class="row-between">
                  <div class="row">
                    ${
                      !isSub
                        ? q.multi
                          ? `<button class="btn btn-sm btn-primary" data-mcq-check="${esc(q.id)}" ${sel.length ? "" : "disabled"}>Перевірити</button>`
                          : `<span class="xs muted">Клік одразу перевіряє</span>`
                        : `<button class="btn btn-sm" data-mcq-reset="${esc(q.id)}">Скинути</button>
                           ${
                             isCorrectAll
                               ? `<button class="btn btn-sm ${res === "no_why" ? "btn-warn" : ""}" data-mcq-nowhy="${esc(q.id)}">Без пояснення (0)</button>`
                               : ""
                           }`
                    }
                  </div>
                  <span class="xs muted mono">${esc(q.source)}</span>
                </div>
                ${
                  isSub
                    ? `
                  <div class="explain-box">
                    <div><strong>Чому:</strong> ${renderInline(q.why)}</div>
                    <div class="pitfall"><strong>Пастка:</strong> ${renderInline(q.pitfall)}</div>
                  </div>`
                    : ""
                }
              </article>
            `;
          })
          .join("")
      : `<div class="panel small muted">Питань за таким фільтром немає.</div>`;

    return `
      <div class="stack">
        <div class="row-between">
          <div class="filter-bar">${topicChips}</div>
          <div class="filter-bar">
            ${statusChips}
            <button class="btn btn-sm" data-test-shuffle="1">Перемішати</button>
          </div>
        </div>
        <div class="stack">${cards}</div>
      </div>
    `;
  }

  /* ================= 6. ТРЕЙСЕР ================= */
  function renderTracer() {
    const gen = GEN.byId(tracerState.genId) || GEN.GENERATORS[0];
    if (!gen) return `<div class="panel small muted">Генератори ще не додані.</div>`;
    const problem = gen.generate(tracerState.seed);
    const key = `${problem.genId}:${problem.seed}`;
    const res = state.tracerResults[key];

    const genChips = GEN.GENERATORS.map(
      (g) => `<button class="chip${g.id === gen.id ? " active" : ""}" data-tracer-gen="${esc(g.id)}">${esc(g.topicId)} · ${esc(g.id)}</button>`
    ).join("");

    const tableHtml =
      problem.tableHeaders && problem.tableRows
        ? `<div class="table-wrap"><table class="data-table">
            <thead><tr>${problem.tableHeaders.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
            <tbody>${problem.tableRows.map((row) => `<tr>${row.map((cell) => `<td>${renderInline(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
          </table></div>`
        : "";

    return `
      <div class="stack">
        <div class="filter-bar">${genChips}</div>

        <section class="panel stack" style="gap:12px;">
          <div class="row-between">
            <div>
              <span class="xs muted mono">${esc(problem.topicId)} · ${esc(problem.caseRef)} · seed ${problem.seed}</span>
              <h2>${esc(problem.title)}</h2>
            </div>
            <div class="row" style="gap:6px;">
              <button class="btn btn-sm" data-tracer-step="-1">−1</button>
              <input class="seed-input" type="number" min="1" max="999999" id="seed-input" value="${problem.seed}" aria-label="Seed" />
              <button class="btn btn-sm" data-tracer-step="1">+1</button>
              <button class="btn btn-sm" data-tracer-rand="1">Випадковий</button>
            </div>
          </div>

          <p class="small">${renderInline(problem.prompt)}</p>
          ${renderCode(problem.code)}

          <div>
            <textarea id="tracer-draft" placeholder="Чернетка розв’язку (необов’язково)...">${esc(tracerState.draft)}</textarea>
          </div>

          <div class="row-between">
            <div class="row">
              <button class="btn btn-sm btn-primary" data-tracer-toggle="1">${tracerState.revealed ? "Сховати розв’язок" : "Показати розв’язок"}</button>
              ${
                tracerState.revealed
                  ? `<button class="btn btn-sm btn-ok" data-tracer-grade="ok">Вірно</button>
                     <button class="btn btn-sm btn-err" data-tracer-grade="err">Помилка</button>`
                  : ""
              }
            </div>
            ${res ? `<span class="pill ${res === "ok" ? "pill-ok" : "pill-err"}">${res === "ok" ? "зараховано" : "у помилках"}</span>` : ""}
          </div>

          ${
            tracerState.revealed
              ? `
            <div class="explain-box">
              <div class="small"><strong>Відповідь:</strong> <span class="mono">${esc(problem.answerSummary)}</span></div>
              ${tableHtml}
              <ol class="note-list">${problem.steps.map((s) => `<li class="small">${renderInline(s)}</li>`).join("")}</ol>
              <div class="pitfall"><strong>Пастка:</strong> ${renderInline(problem.pitfall)}</div>
            </div>`
              : ""
          }
        </section>
      </div>
    `;
  }

  /* ================= 7. ПРОБНИК ================= */
  function buildMockTicket() {
    const seed = Math.floor(Math.random() * 10000) + 1;
    const isPilot = DATA.loadedTopics.length < DATA.TOPICS.length;

    if (isPilot) {
      const tId = DATA.loadedTopics[0] || "Q1";
      const topic = getTopic(tId);
      const gen = GEN.GENERATORS.find((g) => g.topicId === tId);
      const mcqs = fisherYates(DATA.mcqs.filter((q) => q.topicId === tId), seed).slice(0, 2);
      const note = DATA.notes.find((n) => n.topicId === tId);
      const items = [];
      if (gen) {
        const p = gen.generate(seed);
        items.push({
          key: "p-tracer",
          topicId: tId,
          title: `${tId} · ${p.title} (seed ${seed})`,
          kind: "Трасування",
          min: -4,
          max: 2,
          prompt: p.prompt,
          code: p.code,
          answer: p.answerSummary,
          steps: p.steps
        });
      }
      mcqs.forEach((q, idx) => {
        items.push({
          key: `p-mcq-${idx}`,
          topicId: tId,
          title: `${tId} · Бліц-питання ${idx + 1}`,
          kind: "Пояснення",
          min: -2,
          max: 1,
          prompt: q.prompt,
          code: q.code || "",
          answer: q.correct.map((c) => q.options[c]).join("; "),
          steps: [q.why]
        });
      });
      if (note) {
        items.push({
          key: "p-theory",
          topicId: tId,
          title: `${tId} · Теорія: ${note.title}`,
          kind: "Теорія",
          min: -2,
          max: 1,
          prompt: `Поясни на папері: ${topic.subtopics}`,
          code: "",
          answer: note.summary,
          steps: note.checklist || []
        });
      }
      const minSum = items.reduce((a, x) => a + x.min, 0);
      const maxSum = items.reduce((a, x) => a + x.max, 0);
      return { isPilot: true, minSum, maxSum, items };
    }

    // Full 10-topic exam (-30 .. +15)
    const items = DATA.TOPICS.map((t) => {
      const gen = GEN.GENERATORS.find((g) => g.topicId === t.id);
      if (gen) {
        const p = gen.generate(seed + t.num);
        return {
          key: `f-${t.id}`,
          topicId: t.id,
          title: `${t.id} · ${t.title}`,
          kind: "Трасування",
          min: t.weight.min,
          max: t.weight.max,
          prompt: p.prompt,
          code: p.code,
          answer: p.answerSummary,
          steps: p.steps
        };
      }
      const q = fisherYates(DATA.mcqs.filter((m) => m.topicId === t.id), seed + t.num)[0];
      return {
        key: `f-${t.id}`,
        topicId: t.id,
        title: `${t.id} · ${t.title}`,
        kind: "Питання",
        min: t.weight.min,
        max: t.weight.max,
        prompt: q ? q.prompt : t.subtopics,
        code: q?.code || "",
        answer: q ? q.correct.map((c) => q.options[c]).join("; ") : "",
        steps: q ? [q.why] : []
      };
    });
    return { isPilot: false, minSum: DATA.SCORE_RANGE.min, maxSum: DATA.SCORE_RANGE.max, items };
  }

  function renderExam() {
    if (!mockState.ticket) {
      mockState.ticket = buildMockTicket();
    }
    const tk = mockState.ticket;
    const total = tk.items.reduce((acc, it) => acc + (mockState.scores[it.key] ?? 0), 0);
    const gradedCount = Object.keys(mockState.scores).length;

    const durBtns = DATA.EXAM_DURATIONS.map(
      (d) => `<button class="chip${mockState.durationMin === d ? " active" : ""}" data-exam-dur="${d}">${d} хв</button>`
    ).join("");

    const itemsHtml = tk.items
      .map((it) => {
        const rev = !!mockState.revealed[it.key];
        const sc = mockState.scores[it.key];
        const half = +(it.max / 2).toFixed(1);
        const pen = it.min;
        return `
          <article class="panel stack" style="gap:10px;">
            <div class="row-between">
              <div>
                <span class="xs muted mono">${esc(it.kind)} · [${it.min}…+${it.max}]</span>
                <h3>${esc(it.title)}</h3>
              </div>
              ${sc !== undefined ? `<span class="pill ${sc > 0 ? "pill-ok" : sc < 0 ? "pill-err" : ""}">${sc > 0 ? "+" : ""}${sc}</span>` : ""}
            </div>
            <p class="small">${renderInline(it.prompt)}</p>
            ${it.code ? renderCode(it.code) : ""}
            <div class="row">
              <button class="btn btn-sm" data-exam-reveal="${esc(it.key)}">${rev ? "Сховати ключ" : "Показати ключ"}</button>
            </div>
            ${
              rev
                ? `<div class="explain-box">
                    <div class="small"><strong>Ключ:</strong> ${renderInline(it.answer)}</div>
                    ${it.steps?.length ? `<ul class="note-list">${it.steps.map((s) => `<li class="small">${renderInline(s)}</li>`).join("")}</ul>` : ""}
                  </div>`
                : ""
            }
            <div class="rubric-btns">
              <button class="btn btn-sm ${sc === it.max ? "btn-ok" : ""}" data-exam-score="${esc(it.key)}" data-val="${it.max}">+ пояснення (+${it.max})</button>
              <button class="btn btn-sm ${sc === half ? "btn-warn" : ""}" data-exam-score="${esc(it.key)}" data-val="${half}">Частково (+${half})</button>
              <button class="btn btn-sm ${sc === 0 ? "is-active" : ""}" data-exam-score="${esc(it.key)}" data-val="0">Пропуск (0)</button>
              <button class="btn btn-sm ${sc === pen ? "btn-err" : ""}" data-exam-score="${esc(it.key)}" data-val="${pen}">Базова помилка (${pen})</button>
            </div>
          </article>
        `;
      })
      .join("");

    return `
      <div class="stack">
        <div class="exam-bar">
          <div class="row-between">
            <div class="row">
              <span class="mono" id="exam-timer" style="font-size:1.15rem; font-weight:500;">${formatDuration(mockState.timerSec)}</span>
              ${durBtns}
              <button class="btn btn-sm" data-exam-timer="toggle">${mockState.timerRunning ? "Пауза" : "Старт"}</button>
              <button class="btn btn-sm" data-exam-timer="reset">Скинути</button>
            </div>
            <div class="row">
              <span class="mono small">Бал: <strong>${total > 0 ? "+" : ""}${total}</strong> / [${tk.minSum}…+${tk.maxSum}]</span>
              <button class="btn btn-sm" data-exam-new="1">Новий варіант</button>
              <button class="btn btn-sm btn-primary" data-exam-finish="1" ${gradedCount === 0 ? "disabled" : ""}>Зберегти спробу</button>
            </div>
          </div>
        </div>

        ${
          tk.isPilot
            ? `<div class="xs muted mono">Пілотний пробник (${DATA.loadedTopics.join(", ")}). Повний білет на 10 питань (−30…+15) активується після додавання Q2–Q10.</div>`
            : ""
        }

        <div class="stack">${itemsHtml}</div>

        ${
          state.examHistory?.length
            ? `<section class="panel stack" style="gap:8px;">
                <h3>Останні спроби</h3>
                <div class="table-wrap"><table class="data-table">
                  <thead><tr><th>Дата</th><th>Час</th><th>Результат</th></tr></thead>
                  <tbody>${state.examHistory
                    .slice(0, 6)
                    .map(
                      (h) =>
                        `<tr><td class="mono xs">${esc(h.date)}</td><td class="mono xs">${h.durationMin} хв</td><td class="mono xs">${h.total > 0 ? "+" : ""}${h.total} / [${h.min}…+${h.max}]</td></tr>`
                    )
                    .join("")}</tbody>
                </table></div>
              </section>`
            : ""
        }
      </div>
    `;
  }

  /* ================= 8. ПОМИЛКИ ================= */
  function renderMistakes() {
    const errMcqs = DATA.mcqs.filter((q) => state.mcqResults[q.id] === "err" || state.mcqResults[q.id] === "no_why");
    const errRules = DATA.rules.filter((r) => state.ruleResults[r.id] === "err");
    const errTracers = Object.entries(state.tracerResults)
      .filter(([, v]) => v === "err")
      .map(([k]) => k);

    return `
      <div class="stack">
        <section class="panel row-between">
          <div>
            <h2>Мої помилки</h2>
            <p class="small muted mono">тести: ${errMcqs.length} · правила: ${errRules.length} · трейсер: ${errTracers.length} · пробник: ${state.examMistakes.length}</p>
          </div>
          <div class="row">
            <button class="btn btn-sm btn-primary" data-practice-errors="1" ${errMcqs.length ? "" : "disabled"}>Відпрацювати тести</button>
            <button class="btn btn-sm btn-err" data-reset-all="1">Скинути прогрес</button>
          </div>
        </section>

        ${
          errMcqs.length
            ? `<section class="panel stack" style="gap:8px;">
                <h3>Проблемні тести</h3>
                ${errMcqs
                  .map(
                    (q) => `<div class="row-between small" style="border-bottom:1px solid var(--border); padding-bottom:6px;">
                      <span><strong class="mono">${esc(q.topicId)}</strong> ${renderInline(q.prompt)}</span>
                      <span class="pill ${state.mcqResults[q.id] === "no_why" ? "pill-warn" : "pill-err"}">${state.mcqResults[q.id] === "no_why" ? "без пояснення" : "помилка"}</span>
                    </div>`
                  )
                  .join("")}
              </section>`
            : ""
        }

        ${
          errRules.length
            ? `<section class="panel stack" style="gap:8px;">
                <h3>Правила на повторення</h3>
                ${errRules.map((r) => `<div class="small"><strong class="mono">${esc(r.topicId)}</strong> ${esc(r.title)}</div>`).join("")}
              </section>`
            : ""
        }

        ${
          errTracers.length
            ? `<section class="panel stack" style="gap:8px;">
                <h3>Помилкові seed у трейсері</h3>
                <div class="case-list">${errTracers
                  .map((k) => {
                    const [gid, sd] = k.split(":");
                    return `<button class="chip" data-open-tracer="${esc(gid)}" data-open-seed="${esc(sd)}">${esc(gid)} #${esc(sd)}</button>`;
                  })
                  .join("")}</div>
              </section>`
            : ""
        }

        ${
          state.examMistakes.length
            ? `<section class="panel stack" style="gap:8px;">
                <h3>Помилки з пробника</h3>
                ${state.examMistakes
                  .map((m) => `<div class="row-between small"><span>${esc(m.title)}</span><span class="pill pill-err">${m.score}</span></div>`)
                  .join("")}
              </section>`
            : ""
        }

        <section class="panel stack" style="gap:10px;">
          <h3>Особисті нотатки</h3>
          <form id="note-form" class="row" style="gap:8px;">
            <input type="text" id="note-input" placeholder="Коротка пастка або правило..." style="flex:1; min-width:200px;" />
            <button type="submit" class="btn btn-sm btn-primary">Додати</button>
          </form>
          <div class="stack" style="gap:6px;">
            ${state.notes
              .map(
                (n, i) => `<div class="row-between small" style="border-bottom:1px solid var(--border); padding-bottom:6px;">
                  <span>${renderInline(n)}</span>
                  <button class="btn btn-sm btn-ghost" data-del-note="${i}" aria-label="Видалити">×</button>
                </div>`
              )
              .join("")}
          </div>
        </section>
      </div>
    `;
  }

  /* ================= RENDER & EVENTS ================= */
  function render() {
    const tab = activeTabFromHash();
    document.querySelectorAll("#nav-tabs .tab").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === tab);
    });
    renderHeroStats();

    const app = document.getElementById("app");
    if (!app) return;

    const views = {
      overview: renderOverview,
      plan: renderPlan,
      topics: renderTopics,
      rules: renderRules,
      tests: renderTests,
      tracer: renderTracer,
      exam: renderExam,
      mistakes: renderMistakes
    };
    app.innerHTML = (views[tab] || renderOverview)();
    renderMath(app);
    bindTabControls(tab);
  }

  function bindTabControls(tab) {
    if (tab === "tracer") {
      const seedEl = document.getElementById("seed-input");
      if (seedEl) {
        seedEl.addEventListener("change", () => {
          const val = Math.max(1, parseInt(seedEl.value, 10) || 1);
          tracerState.seed = val;
          tracerState.revealed = false;
          render();
        });
      }
      const draftEl = document.getElementById("tracer-draft");
      if (draftEl) {
        draftEl.addEventListener("input", () => {
          tracerState.draft = draftEl.value;
        });
      }
    }
    if (tab === "mistakes") {
      const form = document.getElementById("note-form");
      if (form) {
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const inp = document.getElementById("note-input");
          const val = (inp?.value || "").trim();
          if (!val) return;
          state.notes.unshift(val);
          saveState();
          render();
        });
      }
    }
  }

  function syncTimers() {
    if (!countdownInterval) {
      countdownInterval = setInterval(() => {
        const el = document.getElementById("countdown-val");
        if (el) el.textContent = formatCountdown();
      }, 1000);
    }
    if (mockInterval) clearInterval(mockInterval);
    if (mockState.timerRunning) {
      mockInterval = setInterval(() => {
        if (mockState.timerSec > 0) {
          mockState.timerSec--;
          const el = document.getElementById("exam-timer");
          if (el) el.textContent = formatDuration(mockState.timerSec);
        } else {
          mockState.timerRunning = false;
          clearInterval(mockInterval);
          mockInterval = null;
          render();
        }
      }, 1000);
    }
  }

  document.addEventListener("change", (e) => {
    const planStep = e.target.closest("[data-plan-step]");
    if (planStep) {
      state.planDone[planStep.dataset.planStep] = planStep.checked;
      saveState();
      render();
      return;
    }
    const noteCheck = e.target.closest("[data-note-check]");
    if (noteCheck) {
      const nid = noteCheck.dataset.noteCheck;
      const idx = parseInt(noteCheck.dataset.checkIdx, 10);
      if (!Array.isArray(state.noteChecks[nid])) state.noteChecks[nid] = [];
      state.noteChecks[nid][idx] = noteCheck.checked;
      saveState();
      render();
    }
  });

  document.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;

    if (t.dataset.jumpTab) {
      const topicId = t.dataset.jumpTopic;
      if (topicId) {
        if (t.dataset.jumpTab === "topics") topicState.topicId = topicId;
        if (t.dataset.jumpTab === "rules" && isLoaded(topicId)) ruleState.topic = topicId;
        if (t.dataset.jumpTab === "tests" && isLoaded(topicId)) testFilter.topic = topicId;
        if (t.dataset.jumpTab === "tracer") {
          const matchGen = GEN.GENERATORS.find((g) => g.topicId === topicId);
          if (matchGen) {
            tracerState.genId = matchGen.id;
            tracerState.revealed = false;
            tracerState.draft = "";
          }
        }
      }
      location.hash = `#${t.dataset.jumpTab}`;
      return;
    }
    if (t.dataset.planSelect) {
      state.activePlanId = t.dataset.planSelect;
      saveState();
      render();
      return;
    }
    if (t.dataset.topicPick) {
      topicState.topicId = t.dataset.topicPick;
      render();
      return;
    }
    if (t.dataset.ruleTopic) {
      ruleState.topic = t.dataset.ruleTopic;
      render();
      return;
    }
    if (t.dataset.ruleMode) {
      ruleState.mode = t.dataset.ruleMode;
      ruleState.revealed = {};
      render();
      return;
    }
    if (t.dataset.ruleReveal) {
      ruleState.revealed[t.dataset.ruleReveal] = true;
      render();
      return;
    }
    if (t.dataset.ruleGrade) {
      state.ruleResults[t.dataset.ruleGrade] = t.dataset.grade;
      saveState();
      render();
      return;
    }
    if (t.dataset.testTopic) {
      testFilter.topic = t.dataset.testTopic;
      render();
      return;
    }
    if (t.dataset.testStatus) {
      testFilter.status = t.dataset.testStatus;
      render();
      return;
    }
    if (t.dataset.testShuffle) {
      testFilter.orderSalt++;
      shuffledOptionsCache = {};
      render();
      return;
    }
    if (t.dataset.mcqOpt) {
      const id = t.dataset.mcqOpt;
      const origIdx = parseInt(t.dataset.origIdx, 10);
      const q = DATA.mcqs.find((x) => x.id === id);
      if (!q || testSubmitted[id]) return;
      if (q.multi) {
        const cur = testSelections[id] || [];
        testSelections[id] = cur.includes(origIdx) ? cur.filter((x) => x !== origIdx) : [...cur, origIdx];
      } else {
        testSelections[id] = [origIdx];
        const ok = q.correct.length === 1 && q.correct[0] === origIdx;
        testSubmitted[id] = true;
        state.mcqResults[id] = ok ? "ok" : "err";
        saveState();
      }
      render();
      return;
    }
    if (t.dataset.mcqCheck) {
      const id = t.dataset.mcqCheck;
      const q = DATA.mcqs.find((x) => x.id === id);
      const sel = testSelections[id] || [];
      if (!q || !sel.length) return;
      const ok = sel.length === q.correct.length && q.correct.every((idx) => sel.includes(idx));
      testSubmitted[id] = true;
      state.mcqResults[id] = ok ? "ok" : "err";
      saveState();
      render();
      return;
    }
    if (t.dataset.mcqReset) {
      const id = t.dataset.mcqReset;
      delete testSelections[id];
      delete testSubmitted[id];
      render();
      return;
    }
    if (t.dataset.mcqNowhy) {
      const id = t.dataset.mcqNowhy;
      state.mcqResults[id] = state.mcqResults[id] === "no_why" ? "ok" : "no_why";
      saveState();
      render();
      return;
    }
    if (t.dataset.tracerGen) {
      tracerState.genId = t.dataset.tracerGen;
      tracerState.revealed = false;
      tracerState.draft = "";
      render();
      return;
    }
    if (t.dataset.tracerStep) {
      tracerState.seed = Math.max(1, tracerState.seed + parseInt(t.dataset.tracerStep, 10));
      tracerState.revealed = false;
      tracerState.draft = "";
      render();
      return;
    }
    if (t.dataset.tracerRand) {
      tracerState.seed = Math.floor(Math.random() * 500) + 1;
      tracerState.revealed = false;
      tracerState.draft = "";
      render();
      return;
    }
    if (t.dataset.tracerToggle) {
      tracerState.revealed = !tracerState.revealed;
      render();
      return;
    }
    if (t.dataset.tracerGrade) {
      state.tracerResults[`${tracerState.genId}:${tracerState.seed}`] = t.dataset.tracerGrade;
      saveState();
      render();
      return;
    }
    if (t.dataset.examDur) {
      const d = parseInt(t.dataset.examDur, 10);
      mockState.durationMin = d;
      mockState.timerSec = d * 60;
      mockState.timerRunning = false;
      syncTimers();
      render();
      return;
    }
    if (t.dataset.examTimer === "toggle") {
      mockState.timerRunning = !mockState.timerRunning;
      syncTimers();
      render();
      return;
    }
    if (t.dataset.examTimer === "reset") {
      mockState.timerSec = mockState.durationMin * 60;
      mockState.timerRunning = false;
      syncTimers();
      render();
      return;
    }
    if (t.dataset.examReveal) {
      const k = t.dataset.examReveal;
      mockState.revealed[k] = !mockState.revealed[k];
      render();
      return;
    }
    if (t.dataset.examScore) {
      mockState.scores[t.dataset.examScore] = parseFloat(t.dataset.val);
      render();
      return;
    }
    if (t.dataset.examNew) {
      mockState.ticket = buildMockTicket();
      mockState.scores = {};
      mockState.revealed = {};
      mockState.timerSec = mockState.durationMin * 60;
      mockState.timerRunning = false;
      syncTimers();
      render();
      return;
    }
    if (t.dataset.examFinish) {
      const tk = mockState.ticket;
      const total = tk.items.reduce((acc, it) => acc + (mockState.scores[it.key] ?? 0), 0);
      state.examHistory.unshift({
        date: new Date().toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
        durationMin: mockState.durationMin,
        total,
        min: tk.minSum,
        max: tk.maxSum
      });
      tk.items.forEach((it) => {
        const sc = mockState.scores[it.key];
        if (sc !== undefined && sc < it.max) {
          state.examMistakes.unshift({ id: it.key, topicId: it.topicId, title: it.title, score: sc });
        }
      });
      state.examMistakes = state.examMistakes.slice(0, 30);
      saveState();
      render();
      return;
    }
    if (t.dataset.practiceErrors) {
      testFilter.status = "err";
      testFilter.topic = "all";
      location.hash = "#tests";
      return;
    }
    if (t.dataset.openTracer) {
      tracerState.genId = t.dataset.openTracer;
      tracerState.seed = parseInt(t.dataset.openSeed, 10) || 1;
      tracerState.revealed = false;
      location.hash = "#tracer";
      return;
    }
    if (t.dataset.delNote !== undefined) {
      const idx = parseInt(t.dataset.delNote, 10);
      state.notes.splice(idx, 1);
      saveState();
      render();
      return;
    }
    if (t.dataset.resetAll) {
      if (confirm("Скинути весь локальний прогрес?")) {
        localStorage.removeItem(STORAGE_KEY);
        Object.assign(state, defaultState());
        testSelections = {};
        testSubmitted = {};
        render();
      }
    }
  });

  window.addEventListener("hashchange", render);
  syncTimers();
  render();
})();
