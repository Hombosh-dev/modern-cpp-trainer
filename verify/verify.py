#!/usr/bin/env python3
"""Automated bank integrity, seed-oracle, and real C++20 compiler verifier."""

import concurrent.futures
import glob
import json
import os
import re
import subprocess
import sys
import tempfile
from functools import reduce

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VALID_TABS = {"overview", "plan", "topics", "rules", "tests", "tracer", "exam", "mistakes"}
CXX_FLAGS = ["-std=c++20", "-Wall", "-Wextra", "-pedantic-errors"]
SANITIZER_FLAGS = ["-fsanitize=address,undefined"]
SEED_ORACLE_COUNT = 120
SEED_COMPILE_COUNT = 8


def run_node_dump():
    data_files = sorted(
        glob.glob(os.path.join(ROOT, "js", "data-q*.js")),
        key=lambda p: int(re.search(r"data-q(\d+)\.js$", p).group(1)),
    )
    data_files_json = json.dumps(data_files)
    meta_path = json.dumps(os.path.join(ROOT, "js", "data-meta.js"))
    gen_path = json.dumps(os.path.join(ROOT, "js", "gen.js"))
    script = f"""
const DATA = require({meta_path});
for (const f of {data_files_json}) require(f);
const GEN = require({gen_path});

const oracle = {{}};
const compileSamples = [];
for (const g of GEN.GENERATORS) {{
  oracle[g.id] = [];
  for (let s = 1; s <= {SEED_ORACLE_COUNT}; s++) {{
    const p = g.generate(s);
    oracle[g.id].push({{
      seed: s,
      genId: p.genId,
      topicId: p.topicId,
      meta: p.meta,
      tableRows: p.tableRows,
      answerSummary: p.answerSummary,
      steps: p.steps
    }});
    if (s <= {SEED_COMPILE_COUNT}) {{
      for (const chk of (p.cppChecks || [])) {{
        compileSamples.push({{
          id: `${{g.id}}#${{s}}:${{chk.label}}`,
          expect: chk.expect,
          code: chk.code,
          expectedStdout: chk.expectedStdout
        }});
      }}
    }}
  }}
}}

console.log(JSON.stringify({{
  data: {{
    EXAM_DATE_ISO: DATA.EXAM_DATE_ISO,
    SCORE_RANGE: DATA.SCORE_RANGE,
    TOPICS: DATA.TOPICS,
    STUDY_PLANS: DATA.STUDY_PLANS,
    loadedTopics: DATA.loadedTopics,
    notes: DATA.notes,
    rules: DATA.rules,
    mcqs: DATA.mcqs
  }},
  generators: GEN.GENERATORS.map(g => g.id),
  oracle,
  compileSamples
}}));
"""
    proc = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True)
    return json.loads(proc.stdout)


def check_katex_balance(text, label, errors):
    # Strip backtick code spans first so literal '$' inside code doesn't trip parity.
    cleaned = re.sub(r"`[^`]*`", "", str(text))
    no_dd = cleaned.replace("$$", "")
    dd_count = cleaned.count("$$")
    if dd_count % 2 != 0:
        errors.append(f"{label}: unbalanced $$ delimiter ({dd_count})")
    single = no_dd.count("$")
    if single % 2 != 0:
        errors.append(f"{label}: unbalanced $ delimiter ({single})")


def verify_bank(data):
    errors = []
    topics = data["TOPICS"]
    if len(topics) != 10:
        errors.append(f"Expected 10 topics, got {len(topics)}")
    topic_ids = {t["id"] for t in topics}
    min_sum = sum(t["weight"]["min"] for t in topics)
    max_sum = sum(t["weight"]["max"] for t in topics)
    if (min_sum, max_sum) != (-30, 15):
        errors.append(f"Topic weights sum to ({min_sum}, {max_sum}), expected (-30, 15)")

    cases = [c for t in topics for c in t["cases"]]
    diag_cases = [c for c in cases if c.get("diag")]
    if len(cases) != 27:
        errors.append(f"Expected 27 professor cases, got {len(cases)}")
    if len(diag_cases) != 5:
        errors.append(f"Expected 5 diagnostic cases, got {len(diag_cases)}")

    seen_ids = set()
    for section in ("notes", "rules", "mcqs"):
        for item in data[section]:
            iid = item.get("id")
            if not iid or iid in seen_ids:
                errors.append(f"{section}: missing or duplicate id {iid!r}")
            seen_ids.add(iid)
            if item.get("topicId") not in topic_ids:
                errors.append(f"{iid}: invalid topicId {item.get('topicId')!r}")
            if not item.get("source"):
                errors.append(f"{iid}: missing source")

    for n in data["notes"]:
        check_katex_balance(n.get("summary", ""), f"{n['id']}.summary", errors)
        sections = n.get("sections", [])
        points = n.get("points", [])
        if not sections and not points:
            errors.append(f"{n['id']}: missing both sections and points")
        for idx, pt in enumerate(points):
            check_katex_balance(pt, f"{n['id']}.points[{idx}]", errors)
        for idx, sec in enumerate(sections):
            check_katex_balance(sec.get("text", ""), f"{n['id']}.sections[{idx}].text", errors)
            check_katex_balance(sec.get("note", ""), f"{n['id']}.sections[{idx}].note", errors)
        if not n.get("pitfalls"):
            errors.append(f"{n['id']}: missing pitfalls")

    for r in data["rules"]:
        for field in ("prompt", "rule", "pitfall"):
            if not r.get(field):
                errors.append(f"{r['id']}: missing {field}")
            check_katex_balance(r.get(field, ""), f"{r['id']}.{field}", errors)

    for q in data["mcqs"]:
        opts = q.get("options", [])
        if len(opts) < 3:
            errors.append(f"{q['id']}: fewer than 3 options")
        if len(set(opts)) != len(opts):
            errors.append(f"{q['id']}: duplicate options")
        corr = q.get("correct", [])
        if not corr or any((not isinstance(c, int) or c < 0 or c >= len(opts)) for c in corr):
            errors.append(f"{q['id']}: invalid correct indices {corr!r}")
        if not q.get("multi") and len(corr) != 1:
            errors.append(f"{q['id']}: single-choice MCQ must have exactly 1 correct index")
        if q.get("multi") and len(corr) < 2:
            errors.append(f"{q['id']}: multi-select MCQ should have >= 2 correct indices")
        for field in ("prompt", "why", "pitfall"):
            if not q.get(field):
                errors.append(f"{q['id']}: missing {field}")
            check_katex_balance(q.get(field, ""), f"{q['id']}.{field}", errors)

    for p in data["STUDY_PLANS"]:
        for s in p["steps"]:
            if s["tab"] not in VALID_TABS:
                errors.append(f"plan {p['id']}/{s['id']}: invalid tab {s['tab']!r}")
            if s.get("topicId") and s["topicId"] not in topic_ids:
                errors.append(f"plan {p['id']}/{s['id']}: invalid topicId {s['topicId']!r}")

    return errors


def verify_oracle(oracle):
    errors = []
    checked = 0

    for item in oracle.get("q1_deduction", []):
        checked += 1
        m = item["meta"]
        a, b, d = m["a"], m["b"], m["d"]
        fn = (lambda x, y: y if x < y else x) if m["opKind"] == "max" else (lambda x, y: x + y)
        if fn(a, b) != m["r1"]:
            errors.append(f"q1_deduction#{item['seed']}: r1 mismatch")
        if abs(fn(a, d) - m["r3"]) > 1e-9:
            errors.append(f"q1_deduction#{item['seed']}: r3 mismatch")
        c4 = m["call4"]
        if c4["mode"] == "by_val" and (not c4["ok"] or c4["T"] != "int"):
            errors.append(f"q1_deduction#{item['seed']}: by_val mismatch")
        elif c4["mode"] == "by_ref" and (not c4["ok"] or c4["T"] != "const int"):
            errors.append(f"q1_deduction#{item['seed']}: by_ref mismatch")
        elif c4["mode"] == "by_fwd" and (not c4["ok"] or c4["T"] != "int&"):
            errors.append(f"q1_deduction#{item['seed']}: by_fwd mismatch")
        elif c4["mode"] == "buf_mismatch" and (c4["ok"] or c4["n1"] == c4["n2"]):
            errors.append(f"q1_deduction#{item['seed']}: buf_mismatch invalid")

    for item in oracle.get("q1_fold", []):
        checked += 1
        m = item["meta"]
        nums, init, thr, mode = m["nums"], m["init"], m["thr"], m["mode"]
        if len(nums) != m["sizeof"]:
            errors.append(f"q1_fold#{item['seed']}: sizeof mismatch")
        if mode == "unary_left_sub":
            exp = reduce(lambda acc, x: acc - x, nums)
            exp_empty = False
        elif mode == "unary_right_sub":
            exp = reduce(lambda acc, x: x - acc, reversed(nums))
            exp_empty = False
        elif mode == "binary_left_sub":
            exp = reduce(lambda acc, x: acc - x, nums, init)
            exp_empty = True
        elif mode == "binary_right_sub":
            exp = reduce(lambda acc, x: x - acc, reversed(nums), init)
            exp_empty = True
        elif mode == "unary_and_empty":
            exp = 1 if all(x > thr for x in nums) else 0
            exp_empty = True
        else:
            errors.append(f"q1_fold#{item['seed']}: unknown mode {mode}")
            continue
        if exp != m["result"]:
            errors.append(f"q1_fold#{item['seed']}: result {m['result']} != {exp}")
        if exp_empty != m["emptyOk"]:
            errors.append(f"q1_fold#{item['seed']}: emptyOk mismatch")
        if abs(exp) >= 10000:
            errors.append(f"q1_fold#{item['seed']}: value too big for paper ({exp})")

    for item in oracle.get("q1_box", []):
        checked += 1
        m = item["meta"]
        if m["useAddItem"]:
            exp1 = "1" if m["v"] > 0 else "0"
        else:
            exp1 = str(m["v"] + m["v"])
        if str(m["call1Out"]) != exp1:
            errors.append(f"q1_box#{item['seed']}: call1Out {m['call1Out']} != {exp1}")
        if not (m["ok1"] and (not m["ok2"]) and m["ok3"]):
            errors.append(f"q1_box#{item['seed']}: expected (OK, diag, OK)")

    for item in oracle.get("q2_overload_traits", []):
        checked += 1
        m = item["meta"]
        exp_tag = {0: 3, 1: 2, 2: 4}[m["mode"]]
        if m["tagVal"] != exp_tag:
            errors.append(f"q2_overload_traits#{item['seed']}: tagVal mismatch")

    for item in oracle.get("q3_concepts", []):
        checked += 1
        m = item["meta"]
        exp_res = {0: 2, 1: 1, 2: 0}[m["mode"]]
        if m["callRes"] != exp_res:
            errors.append(f"q3_concepts#{item['seed']}: callRes mismatch")

    for item in oracle.get("q4_oop_casts", []):
        checked += 1
        m = item["meta"]
        if m["valD"] <= m["valB"]:
            errors.append(f"q4_oop_casts#{item['seed']}: valD must differ from valB")

    for item in oracle.get("q5_vtable_calls", []):
        checked += 1
        m = item["meta"]
        if m["rVirt"] != m["db"] + m["offD"] or m["rQual"] != m["db"] + m["offB"]:
            errors.append(f"q5_vtable_calls#{item['seed']}: virtual/qualified mismatch")

    for item in oracle.get("q6_lifetime_trace", []):
        checked += 1
        m = item["meta"]
        exp = f"+{m['c1']}+{m['c2']}P~-{m['c2']}-{m['c1']}"
        if m["trace"] != exp:
            errors.append(f"q6_lifetime_trace#{item['seed']}: trace mismatch")

    for item in oracle.get("q7_smart_ptrs", []):
        checked += 1
        m = item["meta"]
        if m["countAfterCopy"] != 1 + m["extraCopies"] or m["countAfterReset"] != m["extraCopies"]:
            errors.append(f"q7_smart_ptrs#{item['seed']}: refcount mismatch")

    for item in oracle.get("q8_vocab_types", []):
        checked += 1
        m = item["meta"]
        exp_opt = m["realVal"] if m["hasVal"] else m["defVal"]
        if m["optOut"] != exp_opt or len(m["sliced"]) != len("modern") - m["trim"]:
            errors.append(f"q8_vocab_types#{item['seed']}: vocab mismatch")

    for item in oracle.get("q9_vector_state", []):
        checked += 1
        m = item["meta"]
        if m["szAfterPop"] != m["resizeTo"] - 1 or m["dtors"] != m["resizeTo"]:
            errors.append(f"q9_vector_state#{item['seed']}: vector state mismatch")

    for item in oracle.get("q10_ranges_pipe", []):
        checked += 1
        m = item["meta"]
        filt = [x for x in m["nums"] if (x % 2 == 0 if m["isEven"] else x % 2 != 0)]
        exp = [x * m["mult"] for x in filt][:m["takeN"]]
        if m["outArr"] != exp:
            errors.append(f"q10_ranges_pipe#{item['seed']}: ranges mismatch")

    return checked, errors


def run_cpp_check(task, tmpdir, idx):
    src = os.path.join(tmpdir, f"t_{idx}.cpp")
    exe = os.path.join(tmpdir, f"t_{idx}.out")
    with open(src, "w", encoding="utf-8") as f:
        f.write(task["code"])

    expect = task["expect"]
    if expect == "diagnostic":
        r = subprocess.run(["clang++", *CXX_FLAGS, "-fsyntax-only", src], capture_output=True, text=True)
        if r.returncode == 0:
            return f"{task['id']}: expected diagnostic (compile error), but compiled cleanly"
        return None

    if expect == "compile_only":
        r = subprocess.run(["clang++", *CXX_FLAGS, "-c", src, "-o", exe + ".o"], capture_output=True, text=True)
        if r.returncode != 0:
            return f"{task['id']}: compile_only failed:\n{r.stderr.strip()}"
        return None

    if expect == "compile_run":
        r = subprocess.run(["clang++", *CXX_FLAGS, *SANITIZER_FLAGS, src, "-o", exe], capture_output=True, text=True)
        if r.returncode != 0:
            return f"{task['id']}: compile_run compile failed:\n{r.stderr.strip()}"
        run = subprocess.run([exe], capture_output=True, text=True, timeout=5)
        if run.returncode != 0 or run.stderr.strip():
            return f"{task['id']}: runtime/sanitizer failure rc={run.returncode} stderr={run.stderr.strip()}"
        got = run.stdout.strip()
        want = str(task.get("expectedStdout", "")).strip()
        if got != want:
            return f"{task['id']}: stdout {got!r} != expected {want!r}"
        return None

    return f"{task['id']}: unknown expect mode {expect!r}"


def main():
    dump = run_node_dump()
    data = dump["data"]

    bank_errors = verify_bank(data)
    oracle_count, oracle_errors = verify_oracle(dump["oracle"])

    cpp_tasks = []
    for n in data["notes"]:
        vc = n.get("verifyCpp")
        if vc and vc.get("expect") != "overview":
            cpp_tasks.append({
                "id": f"note:{n['id']}",
                "expect": vc["expect"],
                "code": n["codeExample"],
                "expectedStdout": vc.get("expectedStdout")
            })
    for q in data["mcqs"]:
        vc = q.get("verifyCpp")
        if vc and vc.get("expect") != "overview":
            cpp_tasks.append({
                "id": f"mcq:{q['id']}",
                "expect": vc["expect"],
                "code": vc["code"],
                "expectedStdout": vc.get("expectedStdout")
            })
    cpp_tasks.extend(dump["compileSamples"])

    cpp_errors = []
    with tempfile.TemporaryDirectory(prefix="cpp_trainer_verify_") as tmpdir:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            futs = [pool.submit(run_cpp_check, t, tmpdir, i) for i, t in enumerate(cpp_tasks)]
            for fut in concurrent.futures.as_completed(futs):
                err = fut.result()
                if err:
                    cpp_errors.append(err)

    diag_total = sum(1 for t in cpp_tasks if t["expect"] == "diagnostic")
    pos_total = len(cpp_tasks) - diag_total

    print(f"BANK    topics={len(data['TOPICS'])} loaded={','.join(data['loadedTopics'])} notes={len(data['notes'])} rules={len(data['rules'])} mcqs={len(data['mcqs'])} errors={len(bank_errors)}")
    print(f"ORACLE  generators={len(dump['generators'])} seeds_checked={oracle_count} errors={len(oracle_errors)}")
    print(f"CPP20   total={len(cpp_tasks)} (run/compile={pos_total}, diag={diag_total}) errors={len(cpp_errors)}")

    all_errors = bank_errors + oracle_errors + cpp_errors
    if all_errors:
        print("\nFAILURES:")
        for e in all_errors:
            print(" -", e)
        sys.exit(1)
    print("VERIFY_PASS")


if __name__ == "__main__":
    main()
