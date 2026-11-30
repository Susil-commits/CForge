"""Parallel Enrichment Pipeline Orchestrator with Real Telemetry Accounting."""

import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import duckdb
from pydantic import BaseModel, Field

from cforge.config import ESTATE_DB_PATH
from cforge.enrichment.classifier import ClassifierPipeline
from cforge.enrichment.describer import DescriberPipeline
from cforge.enrichment.glossary_mapper import GlossaryMapperPipeline
from cforge.enrichment.profiler import EstateProfiler
from cforge.enrichment.quality_proposer import QualityProposerPipeline
from cforge.enrichment.reconciler import EnrichmentReconciler, ReconciledEnrichment


class AssetEnrichmentTelemetry(BaseModel):
    table_name: str
    column_name: str
    input_tokens: int | None = None
    output_tokens: int | None = None
    cost_usd: float | None = None
    latency_ms: float
    reconciled: ReconciledEnrichment


class EstateEnrichmentSummary(BaseModel):
    total_columns_enriched: int
    total_tokens: int | None = None
    total_cost_usd: float | None = None
    total_latency_seconds: float
    auto_approved_count: int
    queued_for_review_count: int
    reconciliation_flags_count: int
    summary_message: str
    telemetry: list[AssetEnrichmentTelemetry] = Field(default_factory=list)


class EnrichmentPipeline:
    """Orchestrates column profiling, enrichment pipelines/LLM agents, and deterministic reconciliation."""

    def __init__(self, db_path: str | None = None, mode: str = "heuristic"):
        self.mode = mode
        self.profiler = EstateProfiler(db_path or str(ESTATE_DB_PATH))
        self.describer = DescriberPipeline(mode=mode)
        self.classifier = ClassifierPipeline(mode=mode)
        self.glossary_mapper = GlossaryMapperPipeline(mode=mode)
        self.quality_proposer = QualityProposerPipeline(mode=mode)
        self.reconciler = EnrichmentReconciler()

    def enrich_column(
        self, table_name: str, column_name: str, upstream_lineage: list[str] | None = None
    ) -> AssetEnrichmentTelemetry:
        """Execute profiler, enrichment components, and reconciler for a single column with real timing."""
        start_time = time.perf_counter()

        # Step 1: Deterministic Statistical Profiler
        profile = self.profiler.profile_column(table_name, column_name)

        # Step 2: Run enrichment pipelines (or LLM agents if mode='llm'/'auto')
        desc_res = self.describer.describe(profile, lineage_upstream=upstream_lineage)
        clf_res = self.classifier.classify(profile)
        gloss_res = self.glossary_mapper.map_term(profile)
        qual_res = self.quality_proposer.propose_rules(profile)

        # Step 3: Deterministic safety reconciliation
        reconciled = self.reconciler.reconcile(profile, desc_res, clf_res, gloss_res, qual_res)

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0

        # Missing means null: deterministic heuristic mode spends zero LLM tokens/cost.
        return AssetEnrichmentTelemetry(
            table_name=table_name,
            column_name=column_name,
            input_tokens=None,
            output_tokens=None,
            cost_usd=None,
            latency_ms=round(elapsed_ms, 2),
            reconciled=reconciled,
        )

    def enrich_estate(self, max_workers: int = 8, limit_tables: list[str] | None = None) -> EstateEnrichmentSummary:
        """Run enrichment across the entire estate in parallel."""
        start_time = time.perf_counter()
        conn = duckdb.connect(self.profiler.db_path, read_only=True)
        try:
            all_tables = [r[0] for r in conn.execute("SHOW TABLES").fetchall()]
            target_tables = limit_tables if limit_tables else all_tables
            tasks: list[tuple[str, str]] = []
            for t in target_tables:
                cols = [r[0] for r in conn.execute(f"DESCRIBE {t}").fetchall()]
                for c in cols:
                    tasks.append((t, c))
        finally:
            conn.close()

        telemetries: list[AssetEnrichmentTelemetry] = []
        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_to_col = {executor.submit(self.enrich_column, t, c): (t, c) for t, c in tasks}
            for future in as_completed(future_to_col):
                telemetry = future.result()
                telemetries.append(telemetry)

        total_elapsed_seconds = round(time.perf_counter() - start_time, 2)
        measured_tokens = [t.input_tokens + t.output_tokens for t in telemetries if t.input_tokens is not None and t.output_tokens is not None]
        measured_costs = [t.cost_usd for t in telemetries if t.cost_usd is not None]

        total_tokens = sum(measured_tokens) if measured_tokens else None
        total_cost = round(sum(measured_costs), 4) if measured_costs else None
        auto_approved = sum(1 for t in telemetries if t.reconciled.can_auto_write)
        queued = len(telemetries) - auto_approved
        flags_count = sum(len(t.reconciled.flags) for t in telemetries)

        cost_str = f"${total_cost:.4f}" if total_cost is not None else "null cost (deterministic pipeline)"
        summary_msg = f"{len(telemetries)} columns, {cost_str}, {total_elapsed_seconds}s"

        return EstateEnrichmentSummary(
            total_columns_enriched=len(telemetries),
            total_tokens=total_tokens,
            total_cost_usd=total_cost,
            total_latency_seconds=total_elapsed_seconds,
            auto_approved_count=auto_approved,
            queued_for_review_count=queued,
            reconciliation_flags_count=flags_count,
            summary_message=summary_msg,
            telemetry=telemetries,
        )
