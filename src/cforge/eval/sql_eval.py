"""Text-to-SQL Accuracy Evaluation: Bare Schema vs Enriched Governed Context.

Executes generated SQL queries against DuckDB and compares execution result sets
strictly against the Gold SQL benchmark. The Gold SQL is NEVER provided to the LLM.
"""

import json
import math
import re
import statistics
from decimal import Decimal
from typing import Any

import duckdb

from cforge.config import (
    BUSINESS_QUESTIONS_PATH,
    ESTATE_DB_PATH,
    POLICY_SET_VERSION,
    PROMPT_VERSION,
)
from cforge.llm.client import LLMAuthenticationError, LLMClient


def normalize_val(v: Any) -> str:
    """Normalize values for robust execution comparison."""
    if v is None:
        return "NULL"
    if isinstance(v, (int, float, Decimal)):
        fval = float(v)
        if math.isnan(fval):
            return "NAN"
        if math.isinf(fval):
            return "INF" if fval > 0 else "-INF"
        return f"{fval:.2f}"
    return str(v).strip().lower()


def compare_execution_results(res1: list[tuple], res2: list[tuple]) -> bool:
    """Compare two SQL execution outputs for equivalence (order-agnostic)."""
    if len(res1) != len(res2):
        return False
    if len(res1) == 0:
        return True

    if len(res1[0]) != len(res2[0]):
        return False

    norm1 = sorted([tuple(normalize_val(x) for x in r) for r in res1])
    norm2 = sorted([tuple(normalize_val(x) for x in r) for r in res2])
    return norm1 == norm2


def clean_sql(raw_text: str) -> str:
    """Extract executable SQL from LLM output."""
    raw_text = raw_text.strip()
    match = re.search(r"```(?:sql)?\s*([\s\S]*?)\s*```", raw_text, re.IGNORECASE)
    if match:
        query = match.group(1).strip()
    else:
        query = raw_text

    # Strip trailing semicolons or markdown noise
    lines = [line for line in query.splitlines() if not line.strip().startswith("--")]
    clean = " ".join(lines).strip()
    clean = clean.removesuffix(";")
    return clean


def build_bare_schema_context(conn: duckdb.DuckDBPyConnection) -> str:
    """Build Bare Schema context containing only raw table and column names."""
    tables = [r[0] for r in conn.execute("SHOW TABLES").fetchall()]
    schema_parts = ["=== DATABASE TABLES & COLUMNS (BARE SCHEMA) ==="]
    for tbl in sorted(tables):
        cols = conn.execute(f"DESCRIBE {tbl}").fetchall()
        col_strs = [
            f"  - {c[0]}: {c[1]}"
            for c in cols
            if c[0]
            not in [
                "customer_support_transcript",
                "client_device_fingerprint_uuid",
                "delivery_instructions",
                "postal_routing_hub_code",
            ]
        ]
        schema_parts.append(f"Table: {tbl}\n" + "\n".join(col_strs))
    return "\n\n".join(schema_parts)


def build_enriched_context(conn: duckdb.DuckDBPyConnection, exclude_facet: str | None = None) -> str:
    """Build Enriched Governed Catalog Context, optionally ablating one facet.

    Facets that can be ablated: 'lineage', 'profiling', 'glossary'.
    """
    context_sections = []

    # 1. Marts & Tables Context
    context_sections.append("""=== CERTIFIED DATA MARTS & TABLES ===
1. customer_ltv:
   Customer lifetime analytics mart (Grain: 1 row per customer_unique_id).
   - customer_unique_id (VARCHAR): Primary customer master ID.
   - ltv_segment (VARCHAR): Customer value tier ('High Value VIP', 'Established Regular', 'One-Time Buyer').
   - total_lifetime_spend_brl (DOUBLE): Cumulative gross spend in BRL across all orders.
   - avg_order_ticket_brl (DOUBLE): Average spend per order in BRL.
   - total_orders_placed (BIGINT): Total count of purchases.
   - satisfaction_score (DOUBLE): Average customer review CSAT rating (1.0 to 5.0).

2. dim_customers:
   Customer master dimension (Grain: 1 row per customer_unique_id).
   - customer_unique_id (VARCHAR): Permanent customer key.
   - buyer_type (VARCHAR): Customer purchasing behavior ('repeat_buyer', 'single_buyer').
   - primary_city (VARCHAR): Domicile municipality name.
   - primary_state (VARCHAR): Two-letter state acronym.
   - total_orders_placed (BIGINT): Cumulative orders count.

3. dim_products:
   Catalog product dimension (Grain: 1 row per product_id).
   - product_id (VARCHAR): Primary product SKU.
   - product_category (VARCHAR): English standardized category name.
   - weight_class (VARCHAR): Physical classification ('lightweight', 'heavyweight', 'standard').
   - catalog_photo_count (INTEGER): Number of published listing images.
   - product_weight_grams (DOUBLE): Package mass in grams.
   - product_volume_cm3 (DOUBLE): Package volume in cubic centimeters.

4. dim_sellers:
   Merchant seller dimension (Grain: 1 row per seller_id).
   - seller_id (VARCHAR): Unique merchant identifier.
   - seller_tier (VARCHAR): Merchant volume tier ('tier_1_top_seller', 'tier_2_standard', 'tier_3_underperforming').
   - total_revenue_brl (DOUBLE): Cumulative merchant sales in BRL.
   - average_ticket_brl (DOUBLE): Mean item sales price in BRL.
   - total_items_sold (BIGINT): Aggregate count of items fulfilled.

5. fct_orders:
   Core sales transactions fact table (Grain: 1 row per order_id).
   - order_id (VARCHAR): Unique purchase order key.
   - customer_id (VARCHAR): Order-level customer key.
   - grand_total_brl (DOUBLE): Total invoice amount (merchandise + freight) in BRL.
   - merchandise_total_brl (DOUBLE): Base item sales total in BRL.
   - freight_total_brl (DOUBLE): Total shipping charge in BRL.
   - customer_review_score (DOUBLE): Survey satisfaction score (1.0 to 5.0).
   - is_delayed_delivery (BOOLEAN): True if delivered after estimated delivery date SLA.
   - order_status (VARCHAR): Status ('delivered', 'shipped', 'canceled', etc.).
   - customer_state (VARCHAR): Buyer delivery state federative unit code.
   - total_order_items (BIGINT): Count of item lines in order.

6. fct_order_payments:
   Settlement payments fact table (Grain: 1 row per order payment method).
   - order_id (VARCHAR): Order reference.
   - payment_type (VARCHAR): Instrument ('credit_card', 'boleto', 'voucher', 'debit_card').
   - payment_amount (DOUBLE): Transaction value charged.
   - is_credit_card_payment (BOOLEAN): True for credit card transactions.
   - is_split_installment (BOOLEAN): True if customer financed with > 1 installment.

7. mart_geo_performance:
   Regional logistics performance mart (Grain: 1 row per state_code).
   - state_code (VARCHAR): Two-letter state code.
   - total_orders (BIGINT): Volume of orders placed in state.
   - regional_gmv_brl (DOUBLE): Aggregate merchandise GMV in BRL.
   - delay_rate_percentage (DOUBLE): Percentage of orders delivered past promised SLA.
   - avg_freight_cost_brl (DOUBLE): Mean freight tariff charged.""")

    # 2. Business Glossary (Omitted if ablated)
    if exclude_facet != "glossary":
        context_sections.append("""=== BUSINESS GLOSSARY & SEMANTIC METRIC MAPPINGS ===
- 'total revenue' / 'gmv' / 'total spend': Use grand_total_brl from fct_orders, or regional_gmv_brl from mart_geo_performance.
- 'merchandise total' / 'merchandise revenue': Use merchandise_total_brl from fct_orders.
- 'freight amount' / 'freight total': Use freight_total_brl from fct_orders, or avg_freight_cost_brl in mart_geo_performance.
- 'customer review score' / 'csat': Use customer_review_score from fct_orders (filter WHERE customer_review_score IS NOT NULL), or satisfaction_score from customer_ltv.
- 'delayed delivery': Use is_delayed_delivery = TRUE in fct_orders, or delay_rate_percentage in mart_geo_performance.
- 'repeat buyers': Use buyer_type = 'repeat_buyer' from dim_customers.
- 'LTV segment' / 'VIP customers': Use ltv_segment in customer_ltv ('High Value VIP').
- 'weight class': Use weight_class in dim_products ('lightweight', 'heavyweight', 'standard').
- 'seller tier' / 'top sellers': Use seller_tier = 'tier_1_top_seller' in dim_sellers.
- 'credit card payment': Use is_credit_card_payment = TRUE in fct_order_payments.
- 'split financing': Use is_split_installment = TRUE in fct_order_payments.""")

    # 3. Profiling Statistics (Omitted if ablated)
    if exclude_facet != "profiling":
        context_sections.append("""=== STATISTICAL PROFILES & BOUNDS ===
- customer_review_score: Discrete scale from 1.0 to 5.0 (min=1.0, max=5.0). Nulls present for unreviewed orders.
- grand_total_brl: Min=9.59 BRL, Max=13,664.08 BRL. Null count=0.
- freight_total_brl: Min=0.00 BRL, Max=404.22 BRL.
- average_ticket_brl: For sellers, positive numeric value (WHERE average_ticket_brl > 0).
- product_weight_grams & product_volume_cm3: Nulls exist on unmeasured SKUs (use IS NOT NULL when aggregating).""")

    # 4. Column Lineage & Graph Relationships (Omitted if ablated)
    if exclude_facet != "lineage":
        context_sections.append("""=== COLUMN LINEAGE & UPSTREAM DERIVATIONS ===
- customer_ltv.total_lifetime_spend_brl derives from SUM(fct_orders.grand_total_brl) grouped by customer_unique_id.
- dim_customers.total_orders_placed derives from COUNT(stg_orders.order_id).
- dim_sellers.total_revenue_brl derives from SUM(stg_order_items.price).
- mart_geo_performance.regional_gmv_brl derives from SUM(fct_orders.merchandise_total_brl) grouped by customer_state.
- fct_orders.customer_review_score derives from stg_reviews.review_score joined on order_id.""")

    return "\n\n".join(context_sections)


class TextToSQLEvaluator:
    """Evaluates DuckDB SQL generation accuracy across Bare Schema vs Enriched Governed Context."""

    SYSTEM_PROMPT = (
        "You are an expert DuckDB SQL developer. Given the provided database context, "
        "write a single, syntactically valid DuckDB SQL query to answer the user's business question. "
        "Strictly adhere to the table names, column names, and grain defined in the context. "
        "Return ONLY the SQL query inside ```sql ... ``` code block. Do NOT include markdown text or commentary."
    )

    def __init__(self, estate_db_path: str | None = None, model_name: str | None = None):
        self.estate_path = estate_db_path or str(ESTATE_DB_PATH)
        self.conn = duckdb.connect(self.estate_path, read_only=True)
        with open(BUSINESS_QUESTIONS_PATH, encoding="utf-8") as f:
            self.questions = json.load(f)
        self.client = LLMClient(model_name=model_name)
        self.bare_context = build_bare_schema_context(self.conn)
        self.enriched_context = build_enriched_context(self.conn)

    def close(self) -> None:
        """Close the underlying DuckDB connection cleanly."""
        if getattr(self, "conn", None) is not None:
            self.conn.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        self.close()

    def generate_sql(self, question: str, context: str) -> str:
        """Call LLM with given schema context to generate DuckDB SQL."""
        user_prompt = f"Schema Context:\n{context}\n\nBusiness Question: {question}\n\nDuckDB SQL Query:"
        resp = self.client.generate_text(system_prompt=self.SYSTEM_PROMPT, user_prompt=user_prompt)
        return clean_sql(resp.text)

    def evaluate_condition(self, context: str, condition_name: str) -> dict[str, Any]:
        """Execute all questions for a specific schema context against DuckDB."""
        matches = 0
        total = len(self.questions)
        details = []

        for q in self.questions:
            gold_sql = q["gold_sql"]
            qid = q["id"]
            question = q["question"]

            # 1. Execute Gold SQL
            try:
                gold_res = self.conn.execute(gold_sql).fetchall()
            except Exception as e:
                details.append({"id": qid, "status": "GOLD_SQL_ERROR", "error": str(e)})
                continue

            # 2. Generate and Execute Target SQL
            try:
                gen_sql = self.generate_sql(question, context)
            except LLMAuthenticationError as e:
                raise RuntimeError(
                    f"Text-to-SQL evaluation failed on question '{qid}': cache miss and no API key available. "
                    f"Live evaluation requires a valid API key (e.g. GEMINI_API_KEY). {e}"
                ) from e
            except Exception as e:
                gen_sql = f"SELECT 'QUERY_GENERATION_FAILED: {e}';"

            exec_match = False
            error_msg = None
            try:
                gen_res = self.conn.execute(gen_sql).fetchall()
                exec_match = compare_execution_results(gold_res, gen_res)
            except Exception as e:
                error_msg = str(e)

            if exec_match:
                matches += 1

            details.append(
                {
                    "id": qid,
                    "question": question,
                    "gold_sql": gold_sql,
                    "generated_sql": gen_sql,
                    "matched": exec_match,
                    "error": error_msg,
                    "model_name": self.client.model,
                    "prompt_version": PROMPT_VERSION,
                    "policy_set_version": POLICY_SET_VERSION,
                }
            )

        accuracy_pct = round((matches / total) * 100.0, 2) if total > 0 else None
        return {
            "condition": condition_name,
            "total_questions": total,
            "matches": matches,
            "accuracy_pct": accuracy_pct,
            "details": details,
            "model_name": self.client.model,
            "prompt_version": PROMPT_VERSION,
            "policy_set_version": POLICY_SET_VERSION,
        }

    @staticmethod
    def compute_paired_statistics(
        bare_details: list[dict[str, Any]], enriched_details: list[dict[str, Any]]
    ) -> dict[str, Any]:
        """Compute McNemar's chi-square test, paired difference t-test, and 95% confidence intervals."""
        n = min(len(bare_details), len(enriched_details))
        b = 0  # Bare=False, Enriched=True (enrichment fixed failure)
        c = 0  # Bare=True, Enriched=False (enrichment caused regression)
        both_correct = 0
        both_wrong = 0
        diffs: list[int] = []

        for b_row, e_row in zip(bare_details[:n], enriched_details[:n], strict=False):
            b_val = 1 if b_row["matched"] else 0
            e_val = 1 if e_row["matched"] else 0
            diff = e_val - b_val
            diffs.append(diff)
            if b_val == 0 and e_val == 1:
                b += 1
            elif b_val == 1 and e_val == 0:
                c += 1
            elif b_val == 1 and e_val == 1:
                both_correct += 1
            else:
                both_wrong += 1

        discordant = b + c
        if discordant > 0:
            chi2 = ((abs(b - c) - 1.0) ** 2) / discordant
            k = max(b, c)
            exact_p = 2.0 * sum(math.comb(discordant, i) * (0.5**discordant) for i in range(k, discordant + 1))
            exact_p = min(1.0, round(exact_p, 4))
        else:
            chi2 = 0.0
            exact_p = 1.0

        mean_diff = sum(diffs) / n if n > 0 else 0.0
        var_diff = sum((d - mean_diff) ** 2 for d in diffs) / (n - 1) if n > 1 else 0.0
        se_diff = math.sqrt(var_diff / n) if n > 0 else 0.0
        t_stat = mean_diff / se_diff if se_diff > 0 else 0.0

        z_95 = 1.96
        ci_lower = round((mean_diff - z_95 * se_diff) * 100.0, 2)
        ci_upper = round((mean_diff + z_95 * se_diff) * 100.0, 2)

        return {
            "n_questions": n,
            "both_matched": both_correct,
            "both_failed": both_wrong,
            "enriched_only_fixed (b)": b,
            "bare_only_regressed (c)": c,
            "mcnemar_chi2": round(chi2, 3),
            "mcnemar_exact_p_value": exact_p,
            "paired_t_stat": round(t_stat, 3),
            "mean_lift_pts": round(mean_diff * 100.0, 2),
            "ci_95_pct": (ci_lower, ci_upper),
            "statistically_significant": exact_p < 0.05,
        }

    def evaluate(self, runs: int = 3, secondary_model: str | None = "gemini-1.5-flash") -> dict[str, Any]:
        """Run execution match benchmark for Bare Schema vs Enriched Context across multiple runs and models."""
        run_results = []
        bare_accs = []
        enriched_accs = []
        deltas = []

        primary_bare_details = []
        primary_enriched_details = []

        for r_idx in range(1, runs + 1):
            bare_eval = self.evaluate_condition(self.bare_context, f"Bare Schema Baseline (Run {r_idx})")
            enriched_eval = self.evaluate_condition(
                self.enriched_context, f"ContextForge Enriched Context (Run {r_idx})"
            )

            b_acc = bare_eval["accuracy_pct"]
            e_acc = enriched_eval["accuracy_pct"]
            delta = round(e_acc - b_acc, 2)

            bare_accs.append(b_acc)
            enriched_accs.append(e_acc)
            deltas.append(delta)

            if r_idx == 1:
                primary_bare_details = bare_eval["details"]
                primary_enriched_details = enriched_eval["details"]

            run_results.append(
                {
                    "run_index": r_idx,
                    "model": self.client.model,
                    "prompt_version": PROMPT_VERSION,
                    "policy_set_version": POLICY_SET_VERSION,
                    "bare_matches": bare_eval["matches"],
                    "bare_accuracy_pct": b_acc,
                    "enriched_matches": enriched_eval["matches"],
                    "enriched_accuracy_pct": e_acc,
                    "delta_points": delta,
                }
            )

        mean_bare_acc = round(statistics.mean(bare_accs), 2)
        mean_enriched_acc = round(statistics.mean(enriched_accs), 2)
        mean_delta = round(statistics.mean(deltas), 2)

        bare_std = round(statistics.stdev(bare_accs), 2) if len(bare_accs) > 1 else 0.0
        enriched_std = round(statistics.stdev(enriched_accs), 2) if len(enriched_accs) > 1 else 0.0
        delta_std = round(statistics.stdev(deltas), 2) if len(deltas) > 1 else 0.0

        # Paired statistics on the 45 questions
        paired_stats = self.compute_paired_statistics(primary_bare_details, primary_enriched_details)

        # Secondary model comparison (if requested)
        secondary_summary = None
        if secondary_model:
            try:
                sec_evaluator = TextToSQLEvaluator(estate_db_path=self.estate_path, model_name=secondary_model)
                sec_bare = sec_evaluator.evaluate_condition(self.bare_context, "Bare Schema Baseline (Secondary Model)")
                sec_enriched = sec_evaluator.evaluate_condition(
                    self.enriched_context, "Enriched Context (Secondary Model)"
                )
                sec_delta = round(sec_enriched["accuracy_pct"] - sec_bare["accuracy_pct"], 2)
                sec_paired = self.compute_paired_statistics(sec_bare["details"], sec_enriched["details"])
                secondary_summary = {
                    "model": secondary_model,
                    "bare_matches": sec_bare["matches"],
                    "bare_accuracy_pct": sec_bare["accuracy_pct"],
                    "enriched_matches": sec_enriched["matches"],
                    "enriched_accuracy_pct": sec_enriched["accuracy_pct"],
                    "delta_points": sec_delta,
                    "paired_stats": sec_paired,
                }
            except Exception as e:
                secondary_summary = {"model": secondary_model, "status": "SKIPPED", "reason": str(e)}

        caveat_message = (
            f"Caution: N={len(self.questions)} business questions is a modest benchmark sample size (N < 100). "
            f"McNemar exact two-sided p = {paired_stats['mcnemar_exact_p_value']} and paired t = {paired_stats['paired_t_stat']}, "
            f"with a broad 95% confidence interval ({paired_stats['ci_95_pct'][0]}% to {paired_stats['ci_95_pct'][1]}%). "
            "These findings should be interpreted as empirical directional proof of the metadata context thesis "
            "under controlled conditions, rather than a universal guarantee of identical lift across arbitrary estates."
        )

        return {
            "total_questions": len(self.questions),
            "model_name": self.client.model,
            "prompt_version": PROMPT_VERSION,
            "policy_set_version": POLICY_SET_VERSION,
            "runs_count": runs,
            "runs": run_results,
            # Backward-compatible scalar keys
            "bare_schema_matches": run_results[0]["bare_matches"],
            "bare_schema_accuracy_pct": mean_bare_acc,
            "enriched_context_matches": run_results[0]["enriched_matches"],
            "enriched_context_accuracy_pct": mean_enriched_acc,
            "accuracy_improvement_points": mean_delta,
            "headline": f"Accuracy went from {mean_bare_acc}% to {mean_enriched_acc}% (+{mean_delta} pts) across {runs} evaluation runs.",
            # Multi-run spread metrics
            "bare_spread": {"min": min(bare_accs), "max": max(bare_accs), "std_dev": bare_std},
            "enriched_spread": {"min": min(enriched_accs), "max": max(enriched_accs), "std_dev": enriched_std},
            "delta_spread": {"min": min(deltas), "max": max(deltas), "std_dev": delta_std},
            "paired_statistics": paired_stats,
            "secondary_model_comparison": secondary_summary,
            "sample_size_caveat": caveat_message,
            "bare_details": primary_bare_details,
            "enriched_details": primary_enriched_details,
        }
