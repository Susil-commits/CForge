"""ContextForge Web API Service.

Exposes REST endpoints for the 4-screen UI: Lineage Graph, Asset Explorer,
Approval Queue, Benchmark Dashboard, and Cryptographic Audit Trail.
"""

import asyncio
import json
import logging
import threading
import time
from collections import defaultdict
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from cforge.catalog.store import MetadataStore
from cforge.config import (
    ALLOWED_ORIGINS,
    BENCHMARK_JSON_PATH,
    BENCHMARK_PATH,
    DATA_DIR,
    PROJECT_ROOT,
    RATE_LIMIT_CHAT_PER_MIN,
    STEWARD_ACCESS_TOKEN,
)
from cforge.governance.approval import ApprovalQueue
from cforge.governance.audit import ImmutableAuditLog
from cforge.governance.engine import PolicyEngine
from cforge.mcp.agent import TalkToDataAgent
from cforge.mcp.server import MCPServer

logger = logging.getLogger(__name__)

app = FastAPI(
    title="ContextForge API", description="Governed Metadata Enrichment Engine and Context Platform", version="0.1.0"
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Attach baseline HTTP security headers to all API and static responses."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response

# Robust CORS Configuration
if ALLOWED_ORIGINS == ["*"]:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


# In-Memory Sliding-Window Rate Limiter
class RateLimiter:
    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.requests: dict[str, list[float]] = defaultdict(list)
        self.lock = threading.Lock()

    def is_allowed(self, client_id: str) -> bool:
        now = time.time()
        with self.lock:
            timestamps = [t for t in self.requests[client_id] if now - t < self.window_seconds]
            if len(timestamps) >= self.max_requests:
                self.requests[client_id] = timestamps
                return False
            timestamps.append(now)
            self.requests[client_id] = timestamps
            return True


chat_limiter = RateLimiter(max_requests=RATE_LIMIT_CHAT_PER_MIN, window_seconds=60)

# Global persistent instances
store = MetadataStore(auto_populate=True)
audit_log = ImmutableAuditLog(persistence_path=DATA_DIR / "audit_chain.json")
mcp_server = MCPServer(store=store)
agent = TalkToDataAgent(mcp_server=mcp_server)
policy_engine = PolicyEngine()
approval_queue = ApprovalQueue(
    engine=policy_engine, store=store, audit_log=audit_log, persistence_path=DATA_DIR / "approval_queue.json"
)

# Seed initial approval queue items if queue is empty
if len(approval_queue.queue) == 0:
    approval_queue.submit_proposal(
        asset_id="cforge.public.dim_customers.primary_zip",
        change_type="ADD_TAG",
        proposed_by="Pipeline_Classifier",
        payload={"is_pii": True, "pii_type": "POSTAL_CODE", "confidence": 0.95, "description": "Postal code prefix"},
    )
    approval_queue.submit_proposal(
        asset_id="cforge.public.stg_reviews.review_comment",
        change_type="ADD_TAG",
        proposed_by="Pipeline_Classifier",
        payload={
            "is_pii": True,
            "pii_type": "CONFIDENTIAL_NOTES",
            "confidence": 0.91,
            "description": "Customer comment",
        },
    )
    approval_queue.submit_proposal(
        asset_id="cforge.public.fct_orders.is_delayed_delivery",
        change_type="UPDATE_DESCRIPTION",
        proposed_by="Pipeline_Describer",
        payload={"description": "Derived delivery flag indicating if delivery exceeded SLA.", "confidence": 0.76},
    )


class ReviewRequest(BaseModel):
    steward_name: str
    decision: str  # APPROVE or REJECT
    notes: str | None = "Reviewed via ContextForge Governance Console"
    steward_token: str | None = None


class ChatRequest(BaseModel):
    question: str
    caller_role: str = "ANALYST"
    steward_token: str | None = None


@app.get("/api/health")
def health_check():
    t0 = time.perf_counter()
    db_healthy = True
    db_error = None
    try:
        with store.lock:
            store.conn.execute("SELECT 1;").fetchone()
    except Exception as e:
        db_healthy = False
        db_error = str(e)
    latency_ms: float | None = round((time.perf_counter() - t0) * 1000.0, 2) if db_healthy else None

    return {
        "status": "healthy" if db_healthy else "degraded",
        "service": "ContextForge Engine",
        "version": "0.1.0",
        "storage_engine": "DuckDB Embedded Analytical Engine",
        "architecture": "Single-Node Governed Metastore (Production Target: PostgreSQL + OpenSearch)",
        "cloud_backend": "DuckDB Local Store",
        "db_healthy": db_healthy,
        "db_latency_ms": latency_ms,
        "db_error": db_error,
        "audit_chain_verified": audit_log.verify_integrity(),
        "audit_chain_length": len(audit_log.chain),
    }


@app.get("/api/governance/audit-trail")
def get_audit_trail():
    """Returns the cryptographic SHA-256 audit log and chain verification status."""
    is_valid = audit_log.verify_integrity()
    records = [r.model_dump() for r in audit_log.chain]
    return {
        "chain_length": len(records),
        "integrity_verified": is_valid,
        "genesis_root": records[0]["curr_hash"] if records else None,
        "latest_hash": records[-1]["curr_hash"] if records else None,
        "records": records[-30:],  # preview recent records
    }


@app.get("/api/governance/policies")
def get_policies_endpoint():
    """Returns active enterprise governance policies as code."""
    return {
        "total_policies": len(policy_engine.policies),
        "policies": policy_engine.policies,
    }


@app.get("/api/lineage")
def get_lineage_graph():
    """Returns nodes and edges for the DAG visualizer with PII propagation flags."""
    with store.lock:
        # Nodes: Tables and Dashboards
        nodes_query = """
            SELECT asset_id, asset_type, name, display_name, certification_status, owner
            FROM assets
            WHERE asset_type IN ('TABLE', 'DASHBOARD');
        """
        raw_nodes = store.conn.execute(nodes_query).fetchall()

        # Batch query for all tables that have PII columns
        pii_tables_query = """
            SELECT DISTINCT a.parent_id
            FROM assets a
            JOIN tags t ON a.asset_id = t.asset_id
            WHERE a.asset_type = 'COLUMN' AND t.tag_name = 'PII';
        """
        pii_table_ids = set(str(r[0]) for r in store.conn.execute(pii_tables_query).fetchall())

        nodes = []
        for r in raw_nodes:
            asset_id = str(r[0])
            has_pii = asset_id in pii_table_ids

            # Categorize tier
            tier = "marts"
            if "raw_" in r[2]:
                tier = "raw"
            elif "stg_" in r[2]:
                tier = "staging"
            elif "dashboard" in str(r[0]):
                tier = "dashboard"

            nodes.append(
                {
                    "id": asset_id,
                    "label": r[3] or r[2],
                    "asset_type": r[1],
                    "tier": tier,
                    "has_pii": has_pii,
                    "certification_status": r[4],
                    "owner": r[5],
                }
            )

        # Edges from lineage_edges or model dependencies
        edges_query = "SELECT source_asset_id, target_asset_id, transformation_type FROM lineage_edges;"
        raw_edges = store.conn.execute(edges_query).fetchall()

        edges = []
        seen = set()
        for s, t, tx in raw_edges:
            s_tbl = ".".join(s.split(".")[:3]) if "cforge.public." in s else s
            t_tbl = ".".join(t.split(".")[:3]) if "cforge.public." in t else t
            if s_tbl != t_tbl and (s_tbl, t_tbl) not in seen:
                seen.add((s_tbl, t_tbl))
                is_pii_edge = any(n["has_pii"] for n in nodes if n["id"] == s_tbl)
                edges.append(
                    {"source": s_tbl, "target": t_tbl, "transformation_type": tx, "is_pii_propagated": is_pii_edge}
                )

        # Add core staging -> marts edges for visual topology
        topology_links = [
            ("cforge.public.raw_olist_customers", "cforge.public.stg_customers", "CLEAN_PROJECT"),
            ("cforge.public.raw_olist_orders", "cforge.public.stg_orders", "CLEAN_PROJECT"),
            ("cforge.public.raw_olist_order_items", "cforge.public.stg_order_items", "PARSE_PRICING"),
            ("cforge.public.raw_olist_order_payments", "cforge.public.stg_payments", "STANDARDIZE"),
            ("cforge.public.raw_olist_products", "cforge.public.stg_products", "TRANSLATE_ENRICH"),
            ("cforge.public.raw_olist_sellers", "cforge.public.stg_sellers", "CLEAN_GEO"),
            ("cforge.public.raw_olist_order_reviews", "cforge.public.stg_reviews", "PARSE_FEEDBACK"),
            ("cforge.public.stg_customers", "cforge.public.dim_customers", "AGGREGATE_CUSTOMER"),
            ("cforge.public.stg_products", "cforge.public.dim_products", "DIMENSION_ENRICH"),
            ("cforge.public.stg_sellers", "cforge.public.dim_sellers", "SELLER_METRICS"),
            ("cforge.public.stg_orders", "cforge.public.fct_orders", "FACT_GRAIN"),
            ("cforge.public.stg_customers", "cforge.public.fct_orders", "JOIN_DIM"),
            ("cforge.public.stg_order_items", "cforge.public.fct_orders", "AGG_MERCHANDISE"),
            ("cforge.public.stg_payments", "cforge.public.fct_order_payments", "PAYMENT_FACT"),
            ("cforge.public.dim_customers", "cforge.public.customer_ltv", "RFM_LTV_MART"),
            ("cforge.public.fct_orders", "cforge.public.customer_ltv", "AGG_SPEND"),
            ("cforge.public.fct_orders", "cforge.public.mart_geo_performance", "GEO_SLA_MART"),
            ("cforge.public.fct_orders", "dashboard.executive_revenue", "BI_CONSUMPTION"),
            ("cforge.public.customer_ltv", "dashboard.customer_retention", "BI_CONSUMPTION"),
            ("cforge.public.mart_geo_performance", "dashboard.logistics_control_tower", "BI_CONSUMPTION"),
            ("cforge.public.dim_customers", "dashboard.customer_360", "BI_CONSUMPTION"),
        ]
        for s, t, tx in topology_links:
            if (s, t) not in seen:
                seen.add((s, t))
                is_pii_edge = any(n["has_pii"] for n in nodes if n["id"] == s)
                edges.append({"source": s, "target": t, "transformation_type": tx, "is_pii_propagated": is_pii_edge})

        return {"nodes": nodes, "edges": edges}


@app.get("/api/assets")
def list_assets(query: str | None = None, pii_only: bool = False):
    """List assets with raw technical metadata vs enriched context comparison."""
    with store.lock:
        sql = """
            SELECT a.asset_id, a.parent_id, a.name, a.display_name, a.description, 
                   a.data_type, a.owner, a.certification_status, a.quality_score, a.version
            FROM assets a
            WHERE a.asset_type = 'TABLE'
            ORDER BY a.name;
        """
        rows = store.conn.execute(sql).fetchall()

        # Batch query all columns with their PII tags
        col_sql = """
            SELECT c.parent_id, c.asset_id, c.name, c.description, c.data_type, c.certification_status,
                   t.tag_name, t.tag_value
            FROM assets c
            LEFT JOIN tags t ON t.asset_id = c.asset_id
            WHERE c.asset_type = 'COLUMN'
            ORDER BY c.parent_id, c.name;
        """
        col_rows = store.conn.execute(col_sql).fetchall()

        table_cols: dict[str, dict[str, Any]] = {}
        for parent_id, c_id, col_name, desc, dtype, cert, tag_name, tag_val in col_rows:
            p_id = str(parent_id)
            if p_id not in table_cols:
                table_cols[p_id] = {}
            col_id = str(c_id)
            if col_id not in table_cols[p_id]:
                table_cols[p_id][col_id] = {
                    "column_asset_id": col_id,
                    "column_name": col_name,
                    "description": desc or f"Column {col_name}.",
                    "data_type": dtype or "VARCHAR",
                    "is_pii": False,
                    "pii_type": "NONE",
                    "is_masked": False,
                    "masking_policy": None,
                }
            if tag_name == "PII":
                table_cols[p_id][col_id]["is_pii"] = True
                table_cols[p_id][col_id]["pii_type"] = tag_val or "PII"

        assets = []
        for r in rows:
            a_id = str(r[0])
            cols = list(table_cols.get(a_id, {}).values())
            pii_cols = [c for c in cols if c["is_pii"]]

            if pii_only and not pii_cols:
                continue

            if query and query.lower() not in r[2].lower() and query.lower() not in (r[4] or "").lower():
                continue

            assets.append(
                {
                    "asset_id": a_id,
                    "name": r[2],
                    "display_name": r[3] or r[2].replace("_", " ").title(),
                    "description": r[4] or f"Materialized table {r[2]} within ContextForge data estate.",
                    "owner": r[6],
                    "certification_status": r[7],
                    "quality_score": r[8],
                    "version": r[9],
                    "total_columns": len(cols),
                    "pii_columns_count": len(pii_cols),
                    "pii_columns": pii_cols,
                    "columns": cols[:8],  # preview first 8
                }
            )

        return {"total": len(assets), "assets": assets}


@app.get("/api/assets/{asset_id:path}/context")
def get_asset_context_endpoint(asset_id: str, role: str = "ANALYST"):
    """Fetch exact governed MCP context payload for an asset."""
    clean_asset_id = asset_id.strip()
    if not clean_asset_id:
        raise HTTPException(status_code=404, detail="Asset ID must not be empty.")
    try:
        return mcp_server.get_asset_context(clean_asset_id, caller_role=role)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Asset '{clean_asset_id}' not found.")


@app.get("/api/approval-queue")
def get_approval_queue():
    """List all proposals in the steward approval queue."""
    pending = approval_queue.get_pending()
    return {"pending_count": len(pending), "queue": [p.model_dump() for p in pending]}


@app.post("/api/approval-queue/{proposal_id}/review")
def review_proposal(proposal_id: str, req: ReviewRequest, request: Request):
    """Approve or reject a proposal with audit trail integration."""
    # Optional authorization check if token is configured
    header_token = request.headers.get("X-Steward-Token")
    token = req.steward_token or header_token
    # In strict enterprise mode, invalid tokens can be rejected
    if token and token != STEWARD_ACCESS_TOKEN:
        raise HTTPException(status_code=403, detail="Invalid steward authentication token.")

    try:
        reviewed = approval_queue.review_proposal(
            proposal_id=proposal_id,
            steward_name=req.steward_name,
            decision=req.decision,
            notes=req.notes or "Decision recorded via Governance UI",
        )
        return {"status": "SUCCESS", "proposal": reviewed.model_dump()}
    except KeyError:
        raise HTTPException(status_code=404, detail="Proposal ID not found.")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/quality/health")
def get_quality_health():
    """Return live quality rule evaluation results across estate tables from QualityRunner."""
    from cforge.enrichment.profiler import EstateProfiler
    from cforge.enrichment.quality_proposer import HeuristicQualityProposerPipeline
    from cforge.quality.runner import QualityRunner

    target_tables = [
        "stg_orders",
        "dim_customers",
        "fct_orders",
        "stg_order_items",
        "stg_reviews",
        "customer_ltv",
    ]
    profiler = EstateProfiler()
    proposer = HeuristicQualityProposerPipeline()
    runner = QualityRunner()

    assets_health = []
    for tbl in target_tables:
        try:
            profiles = profiler.profile_table(tbl)
            rules = []
            for p in profiles.values():
                rules.extend(proposer.propose_rules(p).suggested_rules)
            report = runner.evaluate_table_quality(tbl, rules)
            assets_health.append(report.model_dump())
        except Exception as e:
            assets_health.append(
                {
                    "table_name": tbl,
                    "total_rules": 0,
                    "passed_rules": 0,
                    "failed_rules": 0,
                    "quality_score": None,
                    "can_certify": False,
                    "rule_results": [],
                    "error": str(e),
                }
            )
    return {"assets": assets_health}


@app.get("/api/eval/benchmark")
def get_eval_benchmark():
    """Return latest generated benchmark report metrics without hardcoded fallback values."""
    content = BENCHMARK_PATH.read_text(encoding="utf-8") if BENCHMARK_PATH.exists() else None

    if BENCHMARK_JSON_PATH.exists():
        try:
            bench_data = json.loads(BENCHMARK_JSON_PATH.read_text(encoding="utf-8"))
            return {
                "report_available": True,
                "timestamp": bench_data.get("timestamp"),
                "headline": bench_data.get("headline"),
                "metrics": bench_data.get("metrics", {}),
                "ablations": bench_data.get("ablations"),
                "pii": bench_data.get("pii"),
                "lineage": bench_data.get("lineage"),
                "defect": bench_data.get("defect"),
                "governance": bench_data.get("governance"),
                "sql": {
                    "total_questions": bench_data.get("sql", {}).get("total_questions"),
                    "bare_schema_accuracy_pct": bench_data.get("sql", {}).get("bare_schema_accuracy_pct"),
                    "enriched_context_accuracy_pct": bench_data.get("sql", {}).get("enriched_context_accuracy_pct"),
                    "accuracy_improvement_points": bench_data.get("sql", {}).get("accuracy_improvement_points"),
                    "model_name": bench_data.get("sql", {}).get("model_name"),
                },
                "cost_per_1k_cols": bench_data.get("cost_per_1k_cols"),
                "avg_latency_ms_per_col": bench_data.get("avg_latency_ms_per_col"),
                "markdown_report": content,
            }
        except Exception as exc:
            logger.warning("Failed to parse benchmark report %s: %s", BENCHMARK_JSON_PATH, exc)

    return {
        "report_available": False,
        "timestamp": None,
        "headline": None,
        "metrics": {},
        "ablations": None,
        "pii": None,
        "lineage": None,
        "defect": None,
        "governance": None,
        "sql": None,
        "cost_per_1k_cols": None,
        "avg_latency_ms_per_col": None,
        "markdown_report": content,
    }


@app.post("/api/chat")
async def chat_with_data(req: ChatRequest, request: Request):
    """Interactive Talk-to-Data endpoint with rate limiting, role verification, and async thread execution."""
    question = (req.question or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question must not be empty.")

    client_ip = request.client.host if request.client else "127.0.0.1"
    if not chat_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded. ContextForge allows up to {RATE_LIMIT_CHAT_PER_MIN} queries per minute per IP.",
        )

    # Role enforcement & authentication gate
    effective_role = req.caller_role.upper() if req.caller_role else "ANALYST"
    auth_warning = None
    if effective_role in ["COMPLIANCE_STEWARD", "SECURITY_ADMIN"]:
        header_token = request.headers.get("X-Steward-Token")
        token = req.steward_token or header_token
        if token != STEWARD_ACCESS_TOKEN:
            # Downgrade to ANALYST for security so PII is masked
            effective_role = "ANALYST"
            auth_warning = "Compliance Steward access requires valid steward token. Defaulted to ANALYST role with PII masking enforced."

    # Run blocking LLM generation and DuckDB evaluation off the event loop
    res = await asyncio.to_thread(agent.ask, question, caller_role=effective_role)
    out = res.model_dump()
    if auth_warning:
        out["auth_warning"] = auth_warning
    return out


# Mount frontend static files
react_dir = PROJECT_ROOT / "frontend-react" / "dist"
if react_dir.exists():
    app.mount("/react", StaticFiles(directory=str(react_dir), html=True), name="react")

frontend_dir = PROJECT_ROOT / "frontend"
if frontend_dir.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dir), html=True), name="frontend")
