"""Global Pytest Fixtures and Environment Bootstrapping."""

import json
from datetime import datetime, timezone

import pytest

from cforge.catalog.store import MetadataStore
from cforge.config import ESTATE_DB_PATH, METADATA_DB_PATH, RESULTS_DIR
from cforge.estate.loader import init_duckdb_estate


@pytest.fixture(scope="session", autouse=True)
def ensure_cforge_bootstrapped():
    """Ensure the estate database and metadata catalog are initialized for all test suites."""
    if not ESTATE_DB_PATH.exists() or ESTATE_DB_PATH.stat().st_size == 0:
        init_duckdb_estate()

    store = MetadataStore(METADATA_DB_PATH, auto_populate=True)
    count = store.conn.execute("SELECT COUNT(*) FROM assets").fetchone()[0]
    if count == 0:
        store.populate_from_estate()


def pytest_sessionfinish(session, exitstatus):
    """Write machine-readable test summary when running the full test suite."""
    total = session.testscollected
    if total >= 50:
        failed = session.testsfailed
        passed = max(0, total - failed)
        RESULTS_DIR.mkdir(parents=True, exist_ok=True)
        payload = {
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
            "total": total,
            "passed": passed,
            "failed": failed,
            "exitstatus": exitstatus,
        }
        (RESULTS_DIR / "test_report.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
        from cforge.config import BENCHMARK_JSON_PATH
        from cforge.eval.report_sync import sync_readme_from_reports

        if BENCHMARK_JSON_PATH.exists():
            sync_readme_from_reports()
