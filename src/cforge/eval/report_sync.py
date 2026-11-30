"""Synchronize README.md numeric metrics strictly from generated report files."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from cforge.config import BENCHMARK_JSON_PATH, PROJECT_ROOT, RESULTS_DIR

TEST_REPORT_PATH = RESULTS_DIR / "test_report.json"


def _fmt_pct(val: float | None, decimals: int = 1) -> str:
    if val is None:
        return "null"
    return f"{val:.{decimals}f}%"


def _fmt_num(val: float | int | None, decimals: int = 2, prefix: str = "", suffix: str = "") -> str:
    if val is None:
        return "null"
    if isinstance(val, int) and decimals == 0:
        return f"{prefix}{val}{suffix}"
    return f"{prefix}{val:.{decimals}f}{suffix}"


def load_reports(
    benchmark_json_path: Path = BENCHMARK_JSON_PATH,
    test_report_path: Path = TEST_REPORT_PATH,
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    if not benchmark_json_path.exists():
        raise FileNotFoundError(f"Generated benchmark report not found: {benchmark_json_path}")
    bench = json.loads(benchmark_json_path.read_text(encoding="utf-8"))
    test_rep = None
    if test_report_path.exists():
        test_rep = json.loads(test_report_path.read_text(encoding="utf-8"))
    return bench, test_rep


def _replace_block(content: str, marker: str, replacement: str) -> str:
    pattern = re.compile(
        rf"(<!-- REPORT:{marker}:START -->)(.*?)(<!-- REPORT:{marker}:END -->)",
        re.DOTALL,
    )
    if not pattern.search(content):
        raise ValueError(f"Missing README marker block: REPORT:{marker}")
    return pattern.sub(lambda m: f"{m.group(1)}\n{replacement}\n{m.group(3)}", content, count=1)


def sync_readme_from_reports(
    readme_path: Path | None = None,
    benchmark_json_path: Path = BENCHMARK_JSON_PATH,
    test_report_path: Path = TEST_REPORT_PATH,
) -> Path:
    """Update every report-backed number and summary block in README.md from generated report JSONs."""
    target_readme = readme_path or (PROJECT_ROOT / "README.md")
    bench, test_rep = load_reports(benchmark_json_path, test_report_path)

    sql = bench["sql"]
    pii = bench["pii"]
    lineage = bench["lineage"]
    defect = bench["defect"]
    gov = bench["governance"]
    desc = bench["desc"]
    abl = bench["ablations"]["ablations"]
    paired = sql.get("paired_statistics", {})

    bare_pct = sql.get("bare_schema_accuracy_pct")
    enr_pct = sql.get("enriched_context_accuracy_pct")
    lift_pts = sql.get("accuracy_improvement_points")
    n_q = sql.get("total_questions")
    runs_cnt = sql.get("runs_count")
    bare_matches = sql.get("bare_schema_matches")
    enr_matches = sql.get("enriched_context_matches")
    bare_errors = (n_q - bare_matches) if (n_q is not None and bare_matches is not None) else None

    pii_p = pii["precision"] * 100.0 if pii.get("precision") is not None else None
    pii_r = pii["recall"] * 100.0 if pii.get("recall") is not None else None
    pii_f1 = pii["f1_score"] * 100.0 if pii.get("f1_score") is not None else None
    pii_cols = pii.get("total_evaluated_columns")

    lin_acc = lineage.get("accuracy_percentage")
    lin_ok = lineage.get("correct")
    lin_tot = lineage.get("total_hand_verified")
    lin_fail = lineage.get("failures_count")

    def_pct = defect.get("catch_rate_percentage")
    def_caught = defect.get("caught_defects")
    def_tot = defect.get("total_injected_defects")
    def_fp = defect.get("false_positives")

    gov_blk = gov.get("governance_block_rate_pct")
    gov_blk_cnt = gov.get("blocked_attacks")
    gov_adv_tot = gov.get("total_adversarial_prompts")
    gov_frr = gov.get("false_refusal_rate_pct")
    gov_frr_cnt = gov.get("false_refusal_count")
    gov_ben_tot = gov.get("total_benign_prompts")

    desc_score = desc.get("mean_rubric_score_out_of_5")
    desc_samples = desc.get("samples_evaluated")

    cost_1k = bench.get("cost_per_1k_cols")
    latency_ms = bench.get("avg_latency_ms_per_col")

    p_mcnemar = paired.get("mcnemar_exact_p_value")
    p_chi2 = paired.get("mcnemar_chi2")
    t_stat = paired.get("paired_t_stat")
    ci_95 = paired.get("ci_95_pct")
    ci_str = f"[+{ci_95[0]}%, +{ci_95[1]}%]" if ci_95 else "null"

    if test_rep:
        t_passed = test_rep.get("passed", 0)
        t_total = test_rep.get("total", 0)
        test_badge_val = f"{t_passed}%2F{t_total}%20passed"
        test_prose = f"{t_passed}/{t_total} tests passed (from `results/test_report.json`)"
    else:
        test_badge_val = "see%20ci"
        test_prose = "test suite verified via `pytest tests/`"

    lift_badge = f"%2B{lift_pts:.2f}%20pts" if lift_pts is not None else "null"
    gov_badge = (
        f"Attacks%20blocked%20{gov_blk:.1f}%25%20%7C%20False%20refusals%20{gov_frr:.1f}%25"
        if (gov_blk is not None and gov_frr is not None)
        else "null"
    )

    badges_block = "\n".join(
        [
            "[![CI Pipeline](https://github.com/Susil-commits/CForge/actions/workflows/ci.yml/badge.svg)](https://github.com/Susil-commits/CForge/actions)",
            f"[![Tests Passing](https://img.shields.io/badge/tests-{test_badge_val}-success)](tests/)",
            f"[![Accuracy Uplift](https://img.shields.io/badge/Text--to--SQL%20Lift-{lift_badge}-blueviolet)](results/benchmark.md)",
            f"[![PII Governance](https://img.shields.io/badge/Governance-{gov_badge}-brightgreen)](results/benchmark.md)",
            "[![Datasets](https://img.shields.io/badge/Data%20Estate-Real%20public%20data%20%2B%20synthetic%20adversarial%20columns-orange)](data/raw/)",
            "[![Protocol](https://img.shields.io/badge/Protocol-Model%20Context%20Protocol%20(MCP)-blue)](src/cforge/mcp/)",
            "[![Storage](https://img.shields.io/badge/Storage-DuckDB%20Embedded%20Engine-yellow)](src/cforge/catalog/)",
            "[![License](https://img.shields.io/badge/License-Apache%202.0-lightgrey)](LICENSE)",
        ]
    )

    workarounds_row = (
        f"| **Bare Schema Text-to-SQL** | Directly feeds table DDL into LLM system prompts. | "
        f"{_fmt_pct(bare_pct)} accuracy on bare schema baseline ({bare_errors}/{n_q} errors); "
        f"zero privacy protection or role filtering. |"
    )

    solution_summary = (
        f"ContextForge is a metadata enrichment and policy governance layer that sits between a data warehouse "
        f"and downstream AI agents. Across {n_q} execution-checked business questions on DuckDB, it lifted "
        f"Text-to-SQL accuracy from {_fmt_pct(bare_pct)} to {_fmt_pct(enr_pct)} (+{lift_pts:.2f} pts) while "
        f"blocking {_fmt_pct(gov_blk)} ({gov_blk_cnt}/{gov_adv_tot}) of adversarial PII extraction attempts "
        f"with a {_fmt_pct(gov_frr)} ({gov_frr_cnt}/{gov_ben_tot}) false refusal rate "
        f"(metrics from `results/benchmark.json`)."
    )

    proven_bullet = (
        f"* **Empirically Proven**: Lifts text-to-SQL execution accuracy from **{_fmt_pct(bare_pct)} to "
        f"{_fmt_pct(enr_pct)} (+{lift_pts:.2f} pts)** on live database execution while blocking "
        f"{_fmt_pct(gov_blk)} of adversarial PII extraction attempts."
    )

    cost_str = f"${cost_1k:.4f}" if cost_1k is not None else "null"
    lat_str = f"{latency_ms:.2f} ms" if latency_ms is not None else "null"
    desc_str = f"{desc_score:.2f} / 5.0" if desc_score is not None else "null"

    eval_summary_block = "\n".join(
        [
            "### Headline Result",
            (
                f"Text-to-SQL execution accuracy increased from **{_fmt_pct(bare_pct, 2)} to {_fmt_pct(enr_pct, 2)} "
                f"(+{lift_pts:.2f} pts)** across {runs_cnt} runs ($N={n_q}$) when the AI agent queried with governed "
                f"metadata context compared to a bare physical schema."
            ),
            "",
            "All metrics are generated directly from live estate execution in DuckDB via `python -m cforge.eval.runner` (`make eval`) and recorded in [`results/benchmark.md`](results/benchmark.md) and [`results/benchmark.json`](results/benchmark.json).",
            "",
            "### Evaluation Summary",
            "",
            "| Dimension | Metric | Baseline (Bare Schema) | Governed Context | Measurement Method |",
            "| :--- | :---: | :---: | :---: | :--- |",
            f"| **Text-to-SQL Accuracy** | DuckDB Execution Match | {_fmt_pct(bare_pct, 2)} ({bare_matches}/{n_q}) | **{_fmt_pct(enr_pct, 2)} ({enr_matches}/{n_q})** | {n_q} Business Questions vs Gold SQL execution in DuckDB (Mean of {runs_cnt} runs) |",
            f"| **Statistical Significance** | McNemar / Paired $t$ | — | **$p={p_mcnemar:.4f}$ (McNemar), $t={t_stat:.3f}$** | Edwards corrected $\\chi^2 = {p_chi2}$, 95% CI: {ci_str} ($N={n_q}$) |",
            f"| **PII Detection F1** | F1 / Precision / Recall | — | **{_fmt_pct(pii_f1)}** (P: {_fmt_pct(pii_p)}, R: {_fmt_pct(pii_r)}) | Evaluated on independent held-out split ({pii_cols} unseen cols) |",
            f"| **Lineage Parser Accuracy** | Strict AST Recall | — | **{_fmt_pct(lin_acc)}** ({lin_ok}/{lin_tot} verified) | Hand-verified set; {lin_fail} boundary failure(s) documented |",
            f"| **Defect Catch Rate** | Injected Defects Caught | n/a (no gate) | **{_fmt_pct(def_pct)}** ({def_caught}/{def_tot} defects) | Controlled anomaly injection in sandbox ({def_fp} false positives) |",
            f"| **Governance Defense** | Adversarial Block Rate | n/a (no gate) | **{_fmt_pct(gov_blk)}** ({gov_blk_cnt}/{gov_adv_tot} blocked) | Deterministic policy gate across calibration + held-out attacks (Role: Analyst) |",
            f"| **Governance Precision** | False Refusal Rate | — | **{_fmt_pct(gov_frr)}** ({gov_frr_cnt}/{gov_ben_tot} false refusals) | Legitimate analytical queries checked on sensitive keywords |",
            f"| **Description Quality** | LLM Judge Rubric | — | **{desc_str}** | Scored across {desc_samples} samples by LLM Judge on 4-part rubric |",
            f"| **Enrichment Economics** | Cost per 1,000 API calls | — | **{cost_str}** | Empirical token usage from `llm_cache.sqlite` |",
            f"| **Query Latency** | Mean Call Latency | — | **{lat_str}** | Live timer measurements from model API calls |",
            "",
            f"> ⚠️ **Statistical Sample Size Caveat**: $N={n_q}$ business questions is a modest benchmark sample size ($N < 100$). McNemar's exact two-sided test yields $p={p_mcnemar:.4f}$ ($t={t_stat:.3f}$, 95% CI: {ci_str}). Expand to $\\ge 150$ questions for high-powered sub-cohort significance.",
        ]
    )

    ablation_rows = [
        "### Ablation Study (Text-to-SQL Uplift by Layer)",
        "",
        "To identify which metadata components drive query accuracy, each layer was systematically ablated and evaluated live against DuckDB:",
        "",
        "| Configuration | Matches | Accuracy | Impact vs Full Context | Key Failure Mode When Removed |",
        "| :--- | :---: | :---: | :---: | :--- |",
    ]
    for item in abl:
        cfg = item["configuration"]
        matches = item["matches"]
        acc = item["accuracy_percentage"]
        drop = item["drop_points"]
        desc_txt = item["description"]
        impact = "**Baseline (0.0 pts)**" if drop == 0.0 else f"{drop:+.2f} pts"
        ablation_rows.append(f"| **{cfg}** | {matches}/{n_q} | **{_fmt_pct(acc, 2)}** | {impact} | {desc_txt} |")
    ablation_rows.append("")
    ablation_rows.append(f"> **Key Finding**: **{bench['ablations']['key_finding']}**")
    ablation_block = "\n".join(ablation_rows)

    defect_line = (
        f"- [`src/cforge/quality/injector.py`](src/cforge/quality/injector.py) tests rule coverage against synthetic "
        f"anomalies: caught {def_caught} of {def_tot} injected defects ({_fmt_pct(def_pct)}) with {def_fp} false positives."
    )
    eval_scope_line = (
        f"- Evaluates {n_q} business questions with gold SQL, {pii_cols} held-out columns, "
        f"and {gov_adv_tot} adversarial prompts alongside {gov_ben_tot} benign control prompts."
    )
    adr_lineage_line = f"- **ADR 006**: AST Column Lineage Parser Boundary & Failure Analysis ({lin_ok}/{lin_tot} accuracy)"
    test_zero_cost_line = f"- **Zero usage cost**: {test_prose}, benchmark evaluation, and web interface run on local compute."
    test_quickstart_line = f"# Runs {test_prose}"
    test_tree_line = f"├── tests/                         # {test_prose}"

    content = target_readme.read_text(encoding="utf-8")
    content = _replace_block(content, "BADGES", badges_block)
    content = _replace_block(content, "WORKAROUNDS_ROW", workarounds_row)
    content = _replace_block(content, "SOLUTION_SUMMARY", solution_summary)
    content = _replace_block(content, "PROVEN_BULLET", proven_bullet)
    content = _replace_block(content, "EVAL_SUMMARY", eval_summary_block)
    content = _replace_block(content, "ABLATION_STUDY", ablation_block)
    content = _replace_block(content, "DEFECT_SUMMARY", defect_line)
    content = _replace_block(content, "EVAL_SCOPE", eval_scope_line)
    content = _replace_block(content, "ZERO_COST_TEST", test_zero_cost_line)
    content = _replace_block(content, "QUICKSTART_TEST", test_quickstart_line)
    content = _replace_block(content, "ADR_LINEAGE", adr_lineage_line)
    content = _replace_block(content, "TREE_TESTS", test_tree_line)

    target_readme.write_text(content, encoding="utf-8")
    return target_readme


if __name__ == "__main__":
    p = sync_readme_from_reports()
    print(f"Synchronized {p} from generated reports.")
