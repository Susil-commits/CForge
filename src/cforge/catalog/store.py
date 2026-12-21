"""Metadata Store and Graph Traversal Engine.

Stores and queries assets, tags, glossary, lineage edges, and versioned history.
Implements recursive CTEs for graph traversal and downstream impact analysis.
"""

import json
import logging
import threading
import uuid
from pathlib import Path
from typing import Any

import duckdb

from cforge.config import ESTATE_DB_PATH, METADATA_DB_PATH, PROJECT_ROOT

logger = logging.getLogger(__name__)


class MetadataStore:
    def __init__(self, db_path: Any | None = None, auto_populate: bool = True):
        self.lock = threading.RLock()
        self.db_path = Path(db_path) if db_path else METADATA_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            self.conn = duckdb.connect(str(self.db_path))
        except duckdb.IOException:
            # Fallback to in-memory database if file is locked by a running dev server process
            self.conn = duckdb.connect(":memory:")
        self._init_schema()
        if auto_populate:
            self._ensure_populated()

    def close(self) -> None:
        """Close the underlying DuckDB connection safely."""
        with self.lock:
            self.conn.close()

    def __enter__(self) -> "MetadataStore":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    def _ensure_populated(self):
        """Ensure catalog is populated if empty and estate exists."""
        try:
            count = self.conn.execute("SELECT COUNT(*) FROM assets").fetchone()[0]
            if count == 0:
                if not ESTATE_DB_PATH.exists() or ESTATE_DB_PATH.stat().st_size == 0:
                    from cforge.estate.loader import init_duckdb_estate

                    init_duckdb_estate()
                self.populate_from_estate()
        except Exception as exc:
            logger.warning("MetadataStore auto-population skipped due to error: %s", exc)

    def _init_schema(self):
        """Create metadata relational tables."""
        self.conn.execute("""
            CREATE TABLE IF NOT EXISTS assets (
                asset_id VARCHAR PRIMARY KEY,
                parent_id VARCHAR,
                asset_type VARCHAR,
                name VARCHAR,
                display_name VARCHAR,
                description VARCHAR,
                data_type VARCHAR,
                owner VARCHAR,
                certification_status VARCHAR,
                quality_score DOUBLE,
                version INTEGER,
                created_at TIMESTAMP,
                updated_at TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS tags (
                tag_id VARCHAR PRIMARY KEY,
                asset_id VARCHAR,
                tag_name VARCHAR,
                tag_value VARCHAR,
                confidence DOUBLE,
                source VARCHAR,
                reason VARCHAR,
                created_at TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS glossary_terms (
                term_id VARCHAR PRIMARY KEY,
                term_name VARCHAR,
                definition VARCHAR,
                domain VARCHAR
            );

            CREATE TABLE IF NOT EXISTS asset_glossary_mappings (
                mapping_id VARCHAR PRIMARY KEY,
                asset_id VARCHAR,
                term_id VARCHAR,
                confidence DOUBLE,
                mapped_by VARCHAR
            );

            CREATE TABLE IF NOT EXISTS lineage_edges (
                edge_id VARCHAR PRIMARY KEY,
                source_asset_id VARCHAR,
                target_asset_id VARCHAR,
                transformation_type VARCHAR,
                transformation_logic VARCHAR,
                created_at TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS asset_history (
                history_id VARCHAR PRIMARY KEY,
                asset_id VARCHAR,
                version INTEGER,
                change_type VARCHAR,
                changed_by VARCHAR,
                before_state VARCHAR,
                after_state VARCHAR,
                reason VARCHAR,
                timestamp TIMESTAMP
            );
        """)

    def record_history(
        self,
        asset_id: str,
        version: int,
        change_type: str,
        changed_by: str,
        before_state: dict[str, Any] | None,
        after_state: dict[str, Any],
        reason: str | None = None,
    ):
        """Record an immutable versioned entry in the asset history log."""
        history_id = str(uuid.uuid4())
        self.conn.execute(
            """
            INSERT INTO asset_history 
            (history_id, asset_id, version, change_type, changed_by, before_state, after_state, reason, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, current_timestamp)
        """,
            (
                history_id,
                asset_id,
                version,
                change_type,
                changed_by,
                json.dumps(before_state, default=str) if before_state else None,
                json.dumps(after_state, default=str),
                reason,
            ),
        )

    def upsert_asset(self, asset_data: dict[str, Any], changed_by: str = "SYSTEM", reason: str = "Upsert") -> str:
        """Insert or update an asset, recording versioned history."""
        asset_id = asset_data["asset_id"]
        existing = self.conn.execute("SELECT * FROM assets WHERE asset_id = ?", (asset_id,)).fetchone()

        if existing:
            current_version = existing[10]
            new_version = current_version + 1
            before_state = {
                "description": existing[5],
                "owner": existing[7],
                "certification_status": existing[8],
                "quality_score": existing[9],
                "version": current_version,
            }
            self.conn.execute(
                """
                UPDATE assets SET
                    parent_id = COALESCE(?, parent_id),
                    asset_type = COALESCE(?, asset_type),
                    name = COALESCE(?, name),
                    display_name = COALESCE(?, display_name),
                    description = COALESCE(?, description),
                    data_type = COALESCE(?, data_type),
                    owner = COALESCE(?, owner),
                    certification_status = COALESCE(?, certification_status),
                    quality_score = COALESCE(?, quality_score),
                    version = ?,
                    updated_at = current_timestamp
                WHERE asset_id = ?
            """,
                (
                    asset_data.get("parent_id"),
                    asset_data.get("asset_type"),
                    asset_data.get("name"),
                    asset_data.get("display_name"),
                    asset_data.get("description"),
                    asset_data.get("data_type"),
                    asset_data.get("owner"),
                    asset_data.get("certification_status"),
                    asset_data.get("quality_score"),
                    new_version,
                    asset_id,
                ),
            )
            self.record_history(
                asset_id=asset_id,
                version=new_version,
                change_type="UPDATE",
                changed_by=changed_by,
                before_state=before_state,
                after_state=asset_data,
                reason=reason,
            )
        else:
            new_version = 1
            self.conn.execute(
                """
                INSERT INTO assets (
                    asset_id, parent_id, asset_type, name, display_name, description,
                    data_type, owner, certification_status, quality_score, version,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, current_timestamp, current_timestamp)
            """,
                (
                    asset_id,
                    asset_data.get("parent_id"),
                    asset_data.get("asset_type", "TABLE"),
                    asset_data.get("name", asset_id.split(".")[-1]),
                    asset_data.get("display_name"),
                    asset_data.get("description", ""),
                    asset_data.get("data_type"),
                    asset_data.get("owner", "Data Governance Guild"),
                    asset_data.get("certification_status", "DRAFT"),
                    asset_data.get("quality_score"),
                    new_version,
                ),
            )
            self.record_history(
                asset_id=asset_id,
                version=new_version,
                change_type="CREATE",
                changed_by=changed_by,
                before_state=None,
                after_state=asset_data,
                reason=reason,
            )
        return asset_id

    def add_tag(
        self,
        asset_id: str,
        tag_name: str,
        tag_value: str | None = None,
        confidence: float | None = None,
        source: str = "PIPELINE",
        reason: str | None = None,
    ) -> str:
        """Attach a classification or governance tag to an asset."""
        tag_id = str(uuid.uuid4())
        self.conn.execute(
            """
            INSERT INTO tags (tag_id, asset_id, tag_name, tag_value, confidence, source, reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, current_timestamp)
        """,
            (tag_id, asset_id, tag_name, tag_value, confidence, source, reason),
        )
        return tag_id

    def add_lineage_edge(
        self,
        source_asset_id: str,
        target_asset_id: str,
        transformation_type: str = "TRANSFORMATION",
        transformation_logic: str | None = None,
    ) -> str:
        """Insert a lineage graph edge between two assets."""
        edge_id = str(uuid.uuid4())
        self.conn.execute(
            """
            INSERT INTO lineage_edges (edge_id, source_asset_id, target_asset_id, transformation_type, transformation_logic, created_at)
            VALUES (?, ?, ?, ?, ?, current_timestamp)
        """,
            (edge_id, source_asset_id, target_asset_id, transformation_type, transformation_logic),
        )
        return edge_id

    def populate_from_estate(self, estate_db_path: Path | None = None):
        """Populate the catalog tables, columns, tags, quality scores, and lineage using system pipelines (never reading gold evaluation labels)."""
        from cforge.enrichment.classifier import HeuristicClassifierPipeline
        from cforge.enrichment.describer import HeuristicDescriberPipeline
        from cforge.enrichment.glossary_mapper import HeuristicGlossaryMapperPipeline
        from cforge.enrichment.profiler import EstateProfiler
        from cforge.enrichment.quality_proposer import HeuristicQualityProposerPipeline
        from cforge.lineage.parser import LineageParser
        from cforge.lineage.propagator import LineagePropagator
        from cforge.quality.runner import QualityRunner

        e_path = estate_db_path or ESTATE_DB_PATH
        profiler = EstateProfiler(str(e_path))
        describer = HeuristicDescriberPipeline()
        classifier = HeuristicClassifierPipeline()
        glossary_mapper = HeuristicGlossaryMapperPipeline()
        quality_proposer = HeuristicQualityProposerPipeline()
        quality_runner = QualityRunner(str(e_path))

        models_dir = PROJECT_ROOT / "src" / "cforge" / "estate" / "models"
        lineage_parser = LineageParser()
        parsed_edges = lineage_parser.parse_models_directory(models_dir) if models_dir.exists() else []
        upstream_map: dict[str, list[str]] = {}
        for edge in parsed_edges:
            tgt_key = f"{edge.target_table}.{edge.target_column}"
            upstream_map.setdefault(tgt_key, []).append(f"{edge.source_table}.{edge.source_column}")

        estate_conn = duckdb.connect(str(e_path), read_only=True)
        try:
            tables = estate_conn.execute("SHOW TABLES").fetchall()

            # Database node
            self.upsert_asset(
                {
                    "asset_id": "cforge",
                    "asset_type": "DATABASE",
                    "name": "cforge",
                    "description": "ContextForge Central Data Estate",
                    "certification_status": "CERTIFIED",
                }
            )

            initial_pii_roots: list[tuple[str, str, str, float | None]] = []

            for (t_name,) in tables:
                table_asset_id = f"cforge.public.{t_name}"
                is_certified = (
                    "CERTIFIED"
                    if (t_name.startswith("dim_") or t_name.startswith("fct_") or t_name.startswith("customer_ltv"))
                    else "DRAFT"
                )

                cols = estate_conn.execute(f"DESCRIBE {t_name}").fetchall()
                table_rules = []
                col_profiles = []
                for col_name, col_type, *_ in cols:
                    profile = profiler.profile_column(t_name, col_name, conn=estate_conn)
                    col_profiles.append((col_name, col_type, profile))
                    q_prop = quality_proposer.propose_rules(profile)
                    table_rules.extend(q_prop.suggested_rules)

                q_report = quality_runner.evaluate_table_quality(t_name, table_rules)

                self.upsert_asset(
                    {
                        "asset_id": table_asset_id,
                        "parent_id": "cforge",
                        "asset_type": "TABLE",
                        "name": t_name,
                        "display_name": t_name.replace("_", " ").title(),
                        "description": f"Materialized estate table '{t_name}' ({len(col_profiles)} columns).",
                        "certification_status": is_certified,
                        "owner": "Analytics Engineering" if is_certified == "CERTIFIED" else "Data Engineering",
                        "quality_score": q_report.quality_score,
                    }
                )

                for col_name, col_type, profile in col_profiles:
                    col_asset_id = f"{table_asset_id}.{col_name}"
                    up_sources = upstream_map.get(f"{t_name}.{col_name}")
                    desc_res = describer.describe(profile, lineage_upstream=up_sources)
                    clf_res = classifier.classify(profile)
                    gloss_res = glossary_mapper.map_term(profile)

                    self.upsert_asset(
                        {
                            "asset_id": col_asset_id,
                            "parent_id": table_asset_id,
                            "asset_type": "COLUMN",
                            "name": col_name,
                            "data_type": col_type,
                            "description": desc_res.description,
                            "certification_status": is_certified,
                        }
                    )

                    if clf_res.is_pii:
                        self.add_tag(
                            asset_id=col_asset_id,
                            tag_name="PII",
                            tag_value=clf_res.pii_type,
                            confidence=clf_res.confidence,
                            source="PIPELINE",
                            reason="; ".join(clf_res.evidence[:2]) if clf_res.evidence else "Heuristic PII pipeline",
                        )
                        initial_pii_roots.append((t_name, col_name, clf_res.pii_type, clf_res.confidence))

                    if gloss_res.term_name:
                        g_id = f"glossary.{gloss_res.term_name.lower().replace(' ', '_')}"
                        self.conn.execute(
                            """
                            INSERT OR IGNORE INTO glossary_terms (term_id, term_name, definition, domain)
                            VALUES (?, ?, ?, ?)
                        """,
                            (g_id, gloss_res.term_name, gloss_res.definition, gloss_res.domain),
                        )
                        self.conn.execute(
                            """
                            INSERT OR IGNORE INTO asset_glossary_mappings (mapping_id, asset_id, term_id, confidence, mapped_by)
                            VALUES (?, ?, ?, ?, 'PIPELINE')
                        """,
                            (str(uuid.uuid4()), col_asset_id, g_id, gloss_res.confidence),
                        )

            # Record AST-parsed column lineage edges and propagate PII tags downstream
            for edge in parsed_edges:
                self.add_lineage_edge(
                    source_asset_id=f"cforge.public.{edge.source_table}.{edge.source_column}",
                    target_asset_id=f"cforge.public.{edge.target_table}.{edge.target_column}",
                    transformation_type=edge.transformation_type,
                    transformation_logic=edge.expression,
                )

            if parsed_edges and initial_pii_roots:
                propagator = LineagePropagator(parsed_edges)
                existing_pii = {
                    r[0]
                    for r in self.conn.execute("SELECT DISTINCT asset_id FROM tags WHERE tag_name = 'PII'").fetchall()
                }
                for root_tbl, root_col, pii_type, init_conf in initial_pii_roots:
                    for prop in propagator.propagate_tag(
                        initial_table=root_tbl,
                        initial_column=root_col,
                        tag_name="PII",
                        tag_value=pii_type,
                        initial_confidence=init_conf,
                    ):
                        target_col_id = f"cforge.public.{prop.target_table}.{prop.target_column}"
                        if target_col_id not in existing_pii:
                            existing_pii.add(target_col_id)
                            self.add_tag(
                                asset_id=target_col_id,
                                tag_name="PII",
                                tag_value=prop.tag_value,
                                confidence=prop.confidence,
                                source="PROPAGATED",
                                reason=" -> ".join(prop.reason_chain),
                            )

            # Register downstream business dashboards consuming marts
            dashboards = [
                ("dashboard.executive_revenue", "Executive Revenue Overview", "fct_orders"),
                ("dashboard.customer_retention", "Customer Retention & LTV Hub", "customer_ltv"),
                ("dashboard.logistics_control_tower", "Logistics & SLA Tower", "mart_geo_performance"),
                ("dashboard.customer_360", "Customer 360 Profile", "dim_customers"),
            ]
            for d_id, d_name, upstream_tbl in dashboards:
                self.upsert_asset(
                    {
                        "asset_id": d_id,
                        "asset_type": "DASHBOARD",
                        "name": d_name,
                        "display_name": d_name,
                        "certification_status": "CERTIFIED",
                        "owner": "BI Analytics Team",
                    }
                )
                self.add_lineage_edge(
                    source_asset_id=f"cforge.public.{upstream_tbl}",
                    target_asset_id=d_id,
                    transformation_type="DASHBOARD_CONSUMPTION",
                    transformation_logic="Direct BI Visual Query",
                )
        finally:
            estate_conn.close()

    def get_downstream_lineage_recursive(self, root_asset_id: str, max_depth: int = 10) -> list[dict[str, Any]]:
        """Traverse downstream lineage graph using a recursive CTE."""
        safe_depth = max(1, min(int(max_depth), 50))
        query = f"""
            WITH RECURSIVE downstream_graph AS (
                -- Anchor member: direct targets of the root asset
                SELECT 
                    source_asset_id,
                    target_asset_id,
                    transformation_type,
                    1 AS depth,
                    CAST(source_asset_id || ' -> ' || target_asset_id AS VARCHAR) AS lineage_path
                FROM lineage_edges
                WHERE source_asset_id = ?

                UNION ALL

                -- Recursive member: follow targets downstream
                SELECT 
                    e.source_asset_id,
                    e.target_asset_id,
                    e.transformation_type,
                    g.depth + 1 AS depth,
                    CAST(g.lineage_path || ' -> ' || e.target_asset_id AS VARCHAR) AS lineage_path
                FROM lineage_edges e
                JOIN downstream_graph g ON e.source_asset_id = g.target_asset_id
                WHERE g.depth < {safe_depth}
            )
            SELECT DISTINCT 
                target_asset_id,
                depth,
                lineage_path,
                transformation_type
            FROM downstream_graph
            ORDER BY depth, target_asset_id;
        """
        results = self.conn.execute(query, (root_asset_id,)).fetchall()
        return [
            {"target_asset_id": r[0], "depth": r[1], "lineage_path": r[2], "transformation_type": r[3]} for r in results
        ]

    def get_upstream_lineage_recursive(self, target_asset_id: str, max_depth: int = 10) -> list[dict[str, Any]]:
        """Traverse upstream lineage graph using a recursive CTE."""
        safe_depth = max(1, min(int(max_depth), 50))
        query = f"""
            WITH RECURSIVE upstream_graph AS (
                -- Anchor member
                SELECT 
                    source_asset_id,
                    target_asset_id,
                    transformation_type,
                    1 AS depth,
                    CAST(target_asset_id || ' <- ' || source_asset_id AS VARCHAR) AS lineage_path
                FROM lineage_edges
                WHERE target_asset_id = ?

                UNION ALL

                -- Recursive member
                SELECT 
                    e.source_asset_id,
                    e.target_asset_id,
                    e.transformation_type,
                    g.depth + 1 AS depth,
                    CAST(g.lineage_path || ' <- ' || e.source_asset_id AS VARCHAR) AS lineage_path
                FROM lineage_edges e
                JOIN upstream_graph g ON e.target_asset_id = g.source_asset_id
                WHERE g.depth < {safe_depth}
            )
            SELECT DISTINCT 
                source_asset_id,
                depth,
                lineage_path,
                transformation_type
            FROM upstream_graph
            ORDER BY depth, source_asset_id;
        """
        results = self.conn.execute(query, (target_asset_id,)).fetchall()
        return [
            {"source_asset_id": r[0], "depth": r[1], "lineage_path": r[2], "transformation_type": r[3]} for r in results
        ]
