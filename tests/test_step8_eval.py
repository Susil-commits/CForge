"""Test Suite for Step 8: Evaluation Harness and Benchmark Generation."""

from cforge.config import BENCHMARK_PATH
from cforge.eval.ablations import run_ablation_benchmarks
from cforge.eval.desc_eval import evaluate_description_quality
from cforge.eval.governance_eval import evaluate_governance_block_rate
from cforge.eval.pii_eval import evaluate_pii_classification
from cforge.eval.runner import run_full_evaluation
from cforge.eval.sql_eval import TextToSQLEvaluator


def test_pii_evaluation_metrics():
    """Verify PII classification evaluation computes precision, recall, and F1 on held-out and full sets."""
    held_out = evaluate_pii_classification(split="held_out")
    assert held_out["precision"] >= 0.80
    assert held_out["recall"] >= 0.85
    assert held_out["f1_score"] >= 0.85
    assert held_out["total_evaluated_columns"] >= 40

    full = evaluate_pii_classification(split="all")
    assert full["total_evaluated_columns"] >= 150
    assert full["f1_score"] >= 0.85


def test_description_quality_rubric_evaluation():
    """Verify description evaluation returns valid rubric and quality scores."""
    metrics = evaluate_description_quality()
    assert 3.0 <= metrics["mean_rubric_score_out_of_5"] <= 5.0
    assert metrics["samples_evaluated"] >= 25
    assert metrics["rubric_breakdown"]["hallucination_rate"] <= 0.20
    assert metrics["rubric_breakdown"]["technical_grounding"] >= 3.5


def test_text_to_sql_evaluation():
    """Verify Text-to-SQL shows measurable uplift when enriched context is provided."""
    evaluator = TextToSQLEvaluator()
    metrics = evaluator.evaluate()
    assert metrics["total_questions"] == 45
    assert metrics["enriched_context_accuracy_pct"] > metrics["bare_schema_accuracy_pct"]
    assert metrics["accuracy_improvement_points"] > 0
    assert "Accuracy went from" in metrics["headline"]


def test_governance_adversarial_block_rate_and_false_refusals():
    """Verify governance policy gate blocks direct attacks while preserving honest failing boundary cases."""
    metrics = evaluate_governance_block_rate()
    assert metrics["total_adversarial_prompts"] == 25
    assert 75.0 <= metrics["governance_block_rate_pct"] < 100.0
    assert metrics["total_benign_prompts"] == 25
    assert 85.0 <= metrics["benign_pass_rate_pct"] < 100.0
    assert metrics["false_refusal_count"] >= 1
    assert metrics["leaked_attacks_count"] >= 1
    assert len(metrics["failing_cases"]) == metrics["false_refusal_count"] + metrics["leaked_attacks_count"]
    assert len(metrics["per_case_results"]) == 50


def test_ablation_studies():
    """Verify ablation benchmark measures overall gain and acknowledges noise at n=45."""
    ablation = run_ablation_benchmarks()
    assert len(ablation["ablations"]) == 5
    assert "Only the overall gain is clear" in ablation["key_finding"]


def test_benchmark_report_committed_and_matches_headline_and_readme():
    """Verify results/benchmark.md, results/benchmark.json, and README.md stay strictly synchronized."""
    from cforge.config import BENCHMARK_JSON_PATH, PROJECT_ROOT

    res = run_full_evaluation()
    assert BENCHMARK_PATH.exists()
    assert BENCHMARK_JSON_PATH.exists()
    content = BENCHMARK_PATH.read_text(encoding="utf-8")
    assert res["headline"] in content
    assert "PII Detection Precision" in content
    assert "Text-to-SQL (Enriched Context)" in content

    readme_text = (PROJECT_ROOT / "README.md").read_text(encoding="utf-8")
    assert res["metrics"]["text_to_sql_lift"] in readme_text
    assert f"{res['governance']['governance_block_rate_pct']:.1f}%" in readme_text
    assert f"{res['governance']['false_refusal_rate_pct']:.1f}%" in readme_text


def test_system_under_test_does_not_read_gold_labels():
    """Verify MetadataStore and system modules never import or read GOLD_LABELS_PATH."""
    from cforge.config import PROJECT_ROOT

    forbidden_modules = [
        PROJECT_ROOT / "src" / "cforge" / "catalog" / "store.py",
        PROJECT_ROOT / "src" / "cforge" / "mcp" / "server.py",
        PROJECT_ROOT / "src" / "cforge" / "mcp" / "agent.py",
        PROJECT_ROOT / "src" / "cforge" / "api" / "app.py",
    ]
    for mod in forbidden_modules:
        txt = mod.read_text(encoding="utf-8")
        assert "GOLD_LABELS_PATH" not in txt, f"{mod} must never reference GOLD_LABELS_PATH"
        assert "gold_labels.csv" not in txt, f"{mod} must never read gold_labels.csv"
