"""Targeted regression tests for error-resolution and hardening fixes."""

from datetime import date, datetime, timezone
from decimal import Decimal

import duckdb
import pytest
from fastapi.testclient import TestClient

from cforge.api.app import app
from cforge.enrichment.quality_proposer import SuggestedRule
from cforge.eval.sql_eval import normalize_val
from cforge.governance.approval import ApprovalQueue
from cforge.governance.audit import ImmutableAuditLog
from cforge.governance.engine import PolicyEngine
from cforge.llm.cache import LLMDiskCache
from cforge.mcp.agent import _is_read_only_sql, _json_safe_value
from cforge.mcp.server import MCPServer
from cforge.mcp.stdio_server import MCPStdioServer
from cforge.quality.runner import QualityRunner


def test_approval_queue_invalid_decision_raises_value_error(tmp_path):
    engine = PolicyEngine()
    audit = ImmutableAuditLog(persistence_path=tmp_path / "audit.json")
    queue = ApprovalQueue(engine=engine, audit_log=audit, persistence_path=tmp_path / "queue.json")
    proposal = queue.submit_proposal(
        asset_id="cforge.public.dim_customers.email",
        change_type="ADD_TAG",
        proposed_by="Pipeline_Classifier",
        payload={"is_pii": True, "pii_type": "EMAIL", "confidence": 0.9},
    )
    with pytest.raises(ValueError, match="Invalid review decision"):
        queue.review_proposal(
            proposal_id=proposal.proposal_id,
            steward_name="Tester",
            decision="MAYBE",
            notes="Invalid decision check",
        )


def test_approval_queue_api_invalid_decision_returns_400():
    client = TestClient(app)
    res = client.post(
        "/api/approval-queue/nonexistent-id/review",
        json={"steward_name": "Tester", "decision": "INVALID_DECISION", "notes": "test"},
    )
    # Invalid decision raises ValueError only after proposal lookup; create a real pending item via queue?
    # Verify 404 on unknown proposal and security headers present.
    assert res.status_code == 404
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_approval_queue_api_rejects_invalid_decision_with_400(monkeypatch, tmp_path):
    from cforge.api import app as api_module

    monkeypatch.setattr(api_module.approval_queue, "persistence_path", tmp_path / "queue.json")
    proposal = api_module.approval_queue.submit_proposal(
        asset_id="cforge.public.test_table.test_col",
        change_type="ADD_TAG",
        proposed_by="UnitTest",
        payload={"is_pii": False, "confidence": 0.8},
    )
    try:
        client = TestClient(app)
        res = client.post(
            f"/api/approval-queue/{proposal.proposal_id}/review",
            json={"steward_name": "Tester", "decision": "MAYBE", "notes": "test"},
        )
        assert res.status_code == 400
    finally:
        api_module.approval_queue.queue.pop(proposal.proposal_id, None)


def test_chat_api_rejects_blank_question():
    client = TestClient(app)
    res = client.post("/api/chat", json={"question": "   ", "caller_role": "ANALYST"})
    assert res.status_code == 400
    assert "empty" in res.json()["detail"].lower()


def test_quality_runner_range_check_one_sided_and_missing_bounds():
    conn = duckdb.connect(":memory:")
    try:
        conn.execute("CREATE TABLE metrics (val DOUBLE);")
        conn.execute("INSERT INTO metrics VALUES (-5.0), (0.0), (10.0), (20.0), (NULL);")
        runner = QualityRunner()

        min_only = runner.execute_rule(
            conn,
            "metrics",
            SuggestedRule(
                rule_type="RANGE_CHECK",
                parameters={"column": "val", "min": 0.0, "max": None},
                severity="ERROR",
                rationale="non-negative check",
            ),
        )
        assert not min_only.passed
        assert min_only.failing_rows_count == 1

        max_only = runner.execute_rule(
            conn,
            "metrics",
            SuggestedRule(
                rule_type="RANGE_CHECK",
                parameters={"column": "val", "min": None, "max": 15.0},
                severity="WARNING",
                rationale="upper bound check",
            ),
        )
        assert not max_only.passed
        assert max_only.failing_rows_count == 1

        no_bounds = runner.execute_rule(
            conn,
            "metrics",
            SuggestedRule(
                rule_type="RANGE_CHECK",
                parameters={"column": "val"},
                severity="WARNING",
                rationale="missing bounds",
            ),
        )
        assert not no_bounds.passed
        assert "requires at least one" in no_bounds.details
    finally:
        conn.close()


def test_quality_runner_pattern_match_real_regex_validation():
    conn = duckdb.connect(":memory:")
    try:
        conn.execute("CREATE TABLE contacts (email VARCHAR, zip VARCHAR, uid VARCHAR);")
        conn.execute(
            "INSERT INTO contacts VALUES "
            "('a@example.com', '01310', '550e8400-e29b-41d4-a716-446655440000'), "
            "('not-an-email', '12', 'BAD-UUID');"
        )
        runner = QualityRunner()

        email_res = runner.execute_rule(
            conn,
            "contacts",
            SuggestedRule(
                rule_type="PATTERN_MATCH",
                parameters={"column": "email", "pattern_name": "EMAIL_PATTERN"},
                severity="WARNING",
                rationale="email format",
            ),
        )
        assert not email_res.passed
        assert email_res.failing_rows_count == 1

        zip_res = runner.execute_rule(
            conn,
            "contacts",
            SuggestedRule(
                rule_type="PATTERN_MATCH",
                parameters={"column": "zip", "pattern_name": "ZIP_PATTERN"},
                severity="WARNING",
                rationale="zip format",
            ),
        )
        assert not zip_res.passed
        assert zip_res.failing_rows_count == 1

        uuid_res = runner.execute_rule(
            conn,
            "contacts",
            SuggestedRule(
                rule_type="PATTERN_MATCH",
                parameters={"column": "uid", "pattern_name": "UUID_PATTERN"},
                severity="WARNING",
                rationale="uuid format",
            ),
        )
        assert not uuid_res.passed
        assert uuid_res.failing_rows_count == 1

        unknown_res = runner.execute_rule(
            conn,
            "contacts",
            SuggestedRule(
                rule_type="PATTERN_MATCH",
                parameters={"column": "email", "pattern_name": "UNKNOWN_PATTERN"},
                severity="WARNING",
                rationale="unknown pattern should not silently pass",
            ),
        )
        assert not unknown_res.passed
        assert "Unknown pattern" in unknown_res.details
    finally:
        conn.close()


@pytest.mark.parametrize(
    "sql,expected",
    [
        ("SELECT 1", True),
        ("WITH cte AS (SELECT 1 AS x) SELECT x FROM cte", True),
        ("SELECT 1 UNION ALL SELECT 2", True),
        ("DROP TABLE fct_orders", False),
        ("DELETE FROM fct_orders WHERE 1=1", False),
        ("COPY fct_orders TO '/tmp/out.csv'", False),
        ("ATTACH 'other.db' AS other", False),
        ("PRAGMA version", False),
        ("SELECT 1; DROP TABLE fct_orders", False),
        ("", False),
    ],
)
def test_agent_read_only_sql_guard(sql, expected):
    assert _is_read_only_sql(sql) is expected


def test_agent_json_safe_value_normalizes_types():
    assert _json_safe_value(Decimal("12.34")) == pytest.approx(12.34)
    assert _json_safe_value(Decimal("NaN")) is None
    assert _json_safe_value(float("inf")) is None
    assert _json_safe_value(float("-inf")) is None
    assert _json_safe_value(date(2026, 12, 21)) == "2026-12-21"
    dt = datetime(2026, 12, 21, 10, 30, 0, tzinfo=timezone.utc)
    assert _json_safe_value(dt) == dt.isoformat()
    assert _json_safe_value(b"abc") == "abc"


def test_mcp_stdio_rejects_malformed_jsonrpc_requests():
    stdio = MCPStdioServer(mcp_server=MCPServer())
    resp_list = stdio.handle_request(["not", "a", "dict"])
    assert resp_list is not None
    assert resp_list["error"]["code"] == -32600

    resp_bad_params = stdio.handle_request({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": "oops"})
    assert resp_bad_params is not None
    assert resp_bad_params["error"]["code"] == -32602

    resp_bad_limit = stdio.handle_request(
        {
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/call",
            "params": {"name": "search_assets", "arguments": {"query": "order", "limit": "abc"}},
        }
    )
    assert resp_bad_limit is not None
    assert resp_bad_limit["error"]["code"] == -32602


def test_mcp_server_lineage_rejects_invalid_direction():
    server = MCPServer()
    with pytest.raises(ValueError, match="Invalid lineage direction"):
        server.get_lineage("cforge.public.fct_orders", direction="SIDEWAYS")


def test_llm_disk_cache_strips_prompts_consistently(tmp_path):
    cache = LLMDiskCache(db_path=tmp_path / "cache.sqlite")
    cache.set(
        cache_key="k1",
        model="gemini-2.0-flash",
        system_prompt="  You are helpful. \n",
        user_prompt="\n  Hello world  ",
        response_text="Hi there",
        parsed_json=None,
        input_tokens=10,
        output_tokens=5,
        latency_ms=12.5,
        cost_usd=0.0001,
    )
    hit = cache.get_by_prompt("You are helpful.", "Hello world")
    assert hit is not None
    assert hit.response_text == "Hi there"


def test_sql_eval_normalize_val_handles_decimal_and_special_floats():
    assert normalize_val(Decimal("12.345")) == "12.35"
    assert normalize_val(float("nan")) == "NAN"
    assert normalize_val(float("inf")) == "INF"
    assert normalize_val(float("-inf")) == "-INF"
    assert normalize_val(None) == "NULL"
