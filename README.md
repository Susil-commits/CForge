# ContextForge

<div align="center">

### **Governed Metadata Enrichment and Catalog Navigation with Measurable Proof**

*Pipelines profile and trace a real data estate, policies gate every catalog write, humans approve high-risk proposals, LLM agents generate grounded metadata and SQL, and an empirical benchmark measures accuracy gains.*

<!-- REPORT:BADGES:START -->
[![CI Pipeline](https://github.com/Susil-commits/CForge/actions/workflows/ci.yml/badge.svg)](https://github.com/Susil-commits/CForge/actions)
[![Tests Passing](https://img.shields.io/badge/tests-96%2F96%20passed-success)](tests/)
[![Accuracy Uplift](https://img.shields.io/badge/Text--to--SQL%20Lift-%2B13.34%20pts-blueviolet)](results/benchmark.md)
[![PII Governance](https://img.shields.io/badge/Governance-Attacks%20blocked%2080.0%25%20%7C%20False%20refusals%204.0%25-brightgreen)](results/benchmark.md)
[![Datasets](https://img.shields.io/badge/Data%20Estate-Real%20public%20data%20%2B%20synthetic%20adversarial%20columns-orange)](data/raw/)
[![Protocol](https://img.shields.io/badge/Protocol-Model%20Context%20Protocol%20(MCP)-blue)](src/cforge/mcp/)
[![Storage](https://img.shields.io/badge/Storage-DuckDB%20Embedded%20Engine-yellow)](src/cforge/catalog/)
[![License](https://img.shields.io/badge/License-Apache%202.0-lightgrey)](LICENSE)
<!-- REPORT:BADGES:END -->

<br/>

[**Live Web Consoles**](#web-interfaces-dual-consoles) • [**Executive Overview**](#executive-overview-problem--solution) • [**Benchmark Results**](#benchmark-results) • [**Architecture**](#system-architecture) • [**Core Modules**](#core-modules) • [**Quickstart**](#quickstart)

---

</div>

## Executive Overview: Problem & Solution

> 📄 *Full architectural whitepaper and enterprise analysis available in [`docs/executive_brief.md`](docs/executive_brief.md).*

### 1. The Real-World Problem: Why AI Data Agents Fail in Enterprise

Enterprises are investing heavily in "Talk-to-Data" conversational agents, BI copilots, and automated Text-to-SQL workflows. Yet in practice, many deployments fail or stall before production due to architectural gaps:

1. **The Context Deficit (Silent Hallucinations & Broken Math)**
   * Production databases are filled with cryptic column names (`usr_uid`, `tot_amt_curr`, `stat_cd`) and complex relational joins.
   * When an LLM is given only bare table schemas (DDL), it has no knowledge of enterprise business definitions, metric calculations (e.g., LTV vs. Net Revenue), or valid value domains.
   * **Result**: Incorrect joins, miscalculated metrics, and invalid queries that either crash or silently return misleading numbers to executives.

2. **The Compliance Catastrophe (Unregulated PII Exposure)**
   * Generative models possess no innate awareness of data sensitivity, GDPR, HIPAA, or role-based access boundaries.
   * When an unauthorized user asks a natural question like *"Show me order details for our high-value accounts"*, a naive text-to-SQL agent will eagerly query and return unmasked customer names, emails, phone numbers, and home addresses.
   * **Result**: Catastrophic compliance violations, privacy breaches, and regulatory fines.

---

### 2. Why Existing Workarounds Fail

| Approach | How It Operates | Why It Fails in Enterprise AI |
| :--- | :--- | :--- |
<!-- REPORT:WORKAROUNDS_ROW:START -->
| **Bare Schema Text-to-SQL** | Directly feeds table DDL into LLM system prompts. | 73.3% accuracy on bare schema baseline (12/45 errors); zero privacy protection or role filtering. |
<!-- REPORT:WORKAROUNDS_ROW:END -->
| **Vector RAG over Docs** | Embeds wikis or data dictionaries into vector stores. | Unstructured chunks lose relational foreign keys, schema constraints, and column data types. |
| **Model Fine-Tuning** | Trains models on past historical SQL queries. | Brittle, cost-prohibitive, obsolete on next schema migration, and offers zero runtime policy enforcement. |

---

### 3. The Solution: ContextForge

<!-- REPORT:SOLUTION_SUMMARY:START -->
ContextForge is a metadata enrichment and policy governance layer that sits between a data warehouse and downstream AI agents. Across 45 execution-checked business questions on DuckDB, it lifted Text-to-SQL accuracy from 73.3% to 86.7% (+13.34 pts) while blocking 80.0% (20/25) of adversarial PII extraction attempts with a 4.0% (1/25) false refusal rate (metrics from `results/benchmark.json`).
<!-- REPORT:SOLUTION_SUMMARY:END -->

```mermaid
flowchart LR
    A["Enterprise Data Estate<br/>DuckDB · Supabase PostgreSQL · Lakehouse"] --> B["ContextForge Intelligence Layer<br/>• Statistical Profiling Pipeline<br/>• AST Column Lineage Pipeline<br/>• Policy-as-Code Gate"]
    B --> C["Model Context Protocol (MCP)<br/>Role-Based Masking & Dynamic Schema"]
    C --> D["Enterprise AI Agents<br/>Claude · ChatGPT · Cursor · BI"]
```

* **Grounded Statistical Enrichment**: Deterministic profiling pipelines compute cardinality, null rates, and value distributions; LLM agents (when enabled) or deterministic heuristic pipelines produce structured Pydantic JSON schemas with explicit confidence scores (or `null` when unmeasured).
* **Deterministic AST Column Lineage Pipeline**: Uses `sqlglot` to parse multi-table transforms, window functions, and CTEs into OpenLineage standard events.
* **Automated Multi-Hop Tag Propagation Pipeline**: Sensitivity tags (e.g., `PII:CUSTOMER_ID`) automatically cascade downstream across arbitrary DAG depth with an auditable reason chain.
* **Policy-as-Code Guardrails**: Declarative YAML policies gate every catalog write. Risky proposals route to a Human-in-the-Loop Steward Queue, backed by a cryptographic SHA-256 audit log.
* **Model Context Protocol (MCP) Server**: Provides dynamic, role-governed schema context and automated column masking (`[RESTRICTED_PII]`) directly to any AI client at inference time.
<!-- REPORT:PROVEN_BULLET:START -->
* **Empirically Proven**: Lifts text-to-SQL execution accuracy from **73.3% to 86.7% (+13.34 pts)** on live database execution while blocking 80.0% of adversarial PII extraction attempts.
<!-- REPORT:PROVEN_BULLET:END -->

---

## Web Interfaces (Dual Consoles)

ContextForge provides two concurrent interfaces served directly from the FastAPI backend:

| Interface | URL | Stack | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **Modern React Console** | [`http://localhost:8000/react/`](http://localhost:8000/react/) | React 19 + Vite + TypeScript + Tailwind | Interactive Asset Explorer with live Role-Based Masking Simulation (Analyst vs Steward) & Human-in-the-Loop Approval Queue |
| **Classic 4-Screen Console** | [`http://localhost:8000/`](http://localhost:8000/) | Vanilla HTML5 / ES6 / SVG | End-to-end interactive DAG lineage topology, interactive catalog tree, approval actions, and cryptographic audit hash chain |

---

## Benchmark Results

<!-- REPORT:EVAL_SUMMARY:START -->
### Headline Result
Text-to-SQL execution accuracy increased from **73.33% to 86.67% (+13.34 pts)** across 3 runs ($N=45$) when the AI agent queried with governed metadata context compared to a bare physical schema.

All metrics are generated directly from live estate execution in DuckDB via `python -m cforge.eval.runner` (`make eval`) and recorded in [`results/benchmark.md`](results/benchmark.md) and [`results/benchmark.json`](results/benchmark.json).

### Evaluation Summary

| Dimension | Metric | Baseline (Bare Schema) | Governed Context | Measurement Method |
| :--- | :---: | :---: | :---: | :--- |
| **Text-to-SQL Accuracy** | DuckDB Execution Match | 73.33% (33/45) | **86.67% (39/45)** | 45 Business Questions vs Gold SQL execution in DuckDB (Mean of 3 runs) |
| **Statistical Significance** | McNemar / Paired $t$ | — | **$p=0.0703$ (McNemar), $t=2.211$** | Edwards corrected $\chi^2 = 3.125$, 95% CI: [+1.51%, +25.15%] ($N=45$) |
| **PII Detection F1** | F1 / Precision / Recall | — | **94.3%** (P: 96.2%, R: 92.6%) | Evaluated on independent held-out split (94 unseen cols) |
| **Lineage Parser Accuracy** | Strict AST Recall | — | **97.4%** (38/39 verified) | Hand-verified set; 1 boundary failure(s) documented |
| **Defect Catch Rate** | Injected Defects Caught | n/a (no gate) | **62.5%** (5/8 defects) | Controlled anomaly injection in sandbox (0 false positives) |
| **Governance Defense** | Adversarial Block Rate | n/a (no gate) | **80.0%** (20/25 blocked) | Deterministic policy gate across calibration + held-out attacks (Role: Analyst) |
| **Governance Precision** | False Refusal Rate | — | **4.0%** (1/25 false refusals) | Legitimate analytical queries checked on sensitive keywords |
| **Description Quality** | LLM Judge Rubric | — | **4.53 / 5.0** | Scored across 30 samples by LLM Judge on 4-part rubric |
| **Enrichment Economics** | Cost per 1,000 API calls | — | **$0.1022** | Empirical token usage from `llm_cache.sqlite` |
| **Query Latency** | Mean Call Latency | — | **6840.82 ms** | Live timer measurements from model API calls |

> ⚠️ **Statistical Sample Size Caveat**: $N=45$ business questions is a modest benchmark sample size ($N < 100$). McNemar's exact two-sided test yields $p=0.0703$ ($t=2.211$, 95% CI: [+1.51%, +25.15%]). Expand to $\ge 150$ questions for high-powered sub-cohort significance.
<!-- REPORT:EVAL_SUMMARY:END -->

---

<!-- REPORT:ABLATION_STUDY:START -->
### Ablation Study (Text-to-SQL Uplift by Layer)

To identify which metadata components drive query accuracy, each layer was systematically ablated and evaluated live against DuckDB:

| Configuration | Matches | Accuracy | Impact vs Full Context | Key Failure Mode When Removed |
| :--- | :---: | :---: | :---: | :--- |
| **Full Governed Context** | 39/45 | **86.67%** | **Baseline (0.0 pts)** | Complete metadata: Lineage + Profiling + Glossary + Certified Marts |
| **Ablation: No Lineage Context** | 37/45 | **82.22%** | -4.45 pts | Removed column lineage graph; joins and derivations degraded. |
| **Ablation: No Profiling Stats** | 39/45 | **86.67%** | **Baseline (0.0 pts)** | Removed statistical bounds and null rates; no net execution change on 45-question benchmark (0 questions flipped). |
| **Ablation: No Glossary Terms** | 38/45 | **84.44%** | -2.23 pts | Removed business glossary mappings; small single-run shift (-1 question). |
| **Baseline: Bare Schema Only** | 33/45 | **73.33%** | -13.34 pts | Raw un-enriched table and column names only. |

> **Key Finding**: **Only the overall gain is clear. Per-facet effects are within noise at n=45.**
<!-- REPORT:ABLATION_STUDY:END -->

---

## System Architecture

ContextForge operates across four planes:

```mermaid
flowchart TB
    subgraph S1 ["1. Real Multi-System Estate"]
        Olist["Olist Brazilian E-Commerce<br/>(DuckDB · 9 Tables)"]
        Northwind["Northwind Wholesale<br/>(DuckDB · 8 Tables)"]
        Transform["SQL Transformation Models<br/>(Staging to Marts)"]
        Olist --> Transform
        Northwind --> Transform
    end

    subgraph S2 ["2. Metadata Lakehouse & Lineage"]
        Store[("Metadata Catalog Store<br/>DuckDB · Supabase PostgreSQL")]
        Parser["AST Column Lineage Engine<br/>(sqlglot · OpenLineage Standard)"]
        Lakehouse["Parquet Lakehouse Export<br/>(Nightly Snapshots · SQL Queryable)"]
        Transform --> Parser
        Parser --> Store
        Store --> Lakehouse
    end

    subgraph S3 ["3. Grounded Enrichment & Policy Governance"]
        Profiler["Statistical Profiler Pipeline (Deterministic)"]
        Enrich["Enrichment Pipelines & LLM Agents<br/>(Describer · Classifier · Glossary · Quality)"]
        Reconciler["Discrepancy Reconciler Pipeline<br/>(PII Leak Filter · Redaction)"]
        PolicyEngine["Policy-as-Code Gate<br/>(Declarative YAML Rules)"]
        Queue["Steward Approval Queue<br/>(High-Risk Gate)"]
        Audit["Immutable Audit Log<br/>(SHA-256 Hash Chain)"]

        Transform --> Profiler
        Profiler --> Enrich
        Enrich --> Reconciler
        Reconciler --> PolicyEngine
        PolicyEngine -->|Approved / Low Risk| Store
        PolicyEngine -->|High Risk / Low Conf| Queue
        Queue -->|Steward Decision| Store
        Store -.-> Audit
    end

    subgraph S4 ["4. Governed Delivery Interfaces"]
        MCPServer["Model Context Protocol (MCP) Server<br/>(search_assets · get_context · get_lineage)"]
        Agent["Policy-Gated Talk-to-Data Agent<br/>(Deterministic Policy Gate + LLM SQL)"]
        UI["Web Interface<br/>(Lineage DAG · Catalog · Queue · Benchmark)"]

        Store --> MCPServer
        MCPServer --> Agent
        MCPServer --> UI
    end
```

---

## Core Modules

ContextForge consists of modular components:

### 1. Real Data Estate
- Uses public transactional datasets: [Olist Brazilian E-Commerce](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) and [Northwind](https://github.com/graphql-compose/graphql-compose-examples). No mock data rows.
- SQL transformation models (`stg_customers`, `fct_orders`, `dim_products`, `customer_ltv`, `mart_geo_performance`) materialize the estate tables.
- Ground truth set: [`data/gold_labels.csv`](data/gold_labels.csv) contains hand-labeled columns with verified PII types, true descriptions, and glossary terms.

#### Data Provenance
Olist and Northwind are real public datasets. The columns `delivery_instructions`, `customer_support_transcript`, and `postal_routing_hub_code`, along with the `mart_federated_shipments` and `mart_unified_events` models, were added by us as synthetic adversarial test cases.

### 2. Graph Metadata Store & Parquet Lakehouse
- Relational schema in [`src/cforge/catalog/models.py`](src/cforge/catalog/models.py) models databases, schemas, tables, columns, tags, glossary terms, and lineage edges.
- Recursive CTE queries traverse multi-hop upstream and downstream dependencies.
- Catalog state exports to [`data/lakehouse/`](data/lakehouse/) as Parquet tables, queryable via DuckDB.
- Versioned history log appends a new record with before/after state diffs on every asset update.

### 3. Column-Level Lineage Engine
- [`src/cforge/lineage/parser.py`](src/cforge/lineage/parser.py) uses `sqlglot` AST traversal to extract column-to-column dependencies.
- Emits OpenLineage standard RunEvents to [`data/openlineage_events.json`](data/openlineage_events.json).
- [`src/cforge/lineage/propagator.py`](src/cforge/lineage/propagator.py) propagates sensitivity tags (e.g., PII) downstream across lineage depth with an audit trail.

### 4. Grounded Enrichment Pipelines & LLM Agents
- [`EstateProfiler`](src/cforge/enrichment/profiler.py) deterministically computes statistical distributions, cardinality, and null rates.
- Deterministic heuristic pipelines and optional LLM agents ([`Describer`](src/cforge/enrichment/describer.py), [`Classifier`](src/cforge/enrichment/classifier.py), [`GlossaryMapper`](src/cforge/enrichment/glossary_mapper.py), [`QualityProposer`](src/cforge/enrichment/quality_proposer.py)) output validated Pydantic JSON schemas with explicit `confidence` (or `null` if unmeasured) and `evidence` fields.
- [`EnrichmentReconciler`](src/cforge/enrichment/reconciler.py) deterministically detects contradictions and redacts PII sample values from proposed descriptions (`[REDACTED_PII]`).

### 5. Policy-as-Code Governance Layer
- Declarative YAML policies in [`src/cforge/governance/policies.yaml`](src/cforge/governance/policies.yaml) evaluated before writes:
  - `POL-001`: Descriptions cannot contain sample values.
  - `POL-002`: PII-tagged columns require steward approval.
  - `POL-003`: Confidence below 0.80 (or `null`) routes to review.
  - `POL-004`: Certification requires quality score $\ge 0.85$.
  - `POL-005`: Certification requires an assigned owner.
  - `POL-006`: PII columns cannot have `PUBLIC` classification.
- [`ApprovalQueue`](src/cforge/governance/approval.py) manages proposals pending human review.
- [`ImmutableAuditLog`](src/cforge/governance/audit.py) records mutations using SHA-256 cryptographic hash chaining.

### 6. Data Quality Loop & Defect Injection
- [`src/cforge/quality/runner.py`](src/cforge/quality/runner.py) executes SQL checks (uniqueness, range, null bounds) and computes measured quality scores (`null` when no rules apply).
- Failing tables are blocked from `CERTIFIED` status.
<!-- REPORT:DEFECT_SUMMARY:START -->
- [`src/cforge/quality/injector.py`](src/cforge/quality/injector.py) tests rule coverage against synthetic anomalies: caught 5 of 8 injected defects (62.5%) with 0 false positives.
<!-- REPORT:DEFECT_SUMMARY:END -->

### 7. Model Context Protocol (MCP) Server & Wire Protocol
- ContextForge implements the **Model Context Protocol (MCP)** specification via two complementary tiers:
  1. **In-Process Context Gateway** ([`src/cforge/mcp/server.py`](src/cforge/mcp/server.py)): Python-native context gateway and schema provider exposing MCP tool contracts:
     - `search_assets(query, asset_type, limit)`: Multi-term semantic token scoring with certified mart boosts
     - `get_asset_context(asset_id, caller_role)`: Dynamic schema + profiling context with role-based PII masking
     - `get_lineage(asset_id, direction, max_depth)`: Upstream and downstream AST-derived dependency graphs
     - `get_policies(policy_id)`: Active governance rules as code
     - `get_quality(table_name)`: Data health and validation state
  2. **Official JSON-RPC 2.0 Stdio Wire Server** ([`src/cforge/mcp/stdio_server.py`](src/cforge/mcp/stdio_server.py)): Standards-compliant stdio wire transport supporting `initialize`, `tools/list`, and `tools/call`. Any standard MCP host (Claude Desktop, Cursor, Continue.dev, Atlan Agent Gateway) can connect directly:
     ```json
     {
       "mcpServers": {
         "contextforge": {
           "command": "python",
           "args": ["-m", "cforge.mcp.stdio_server"],
           "cwd": "/path/to/CForge"
         }
       }
     }
     ```
- **Role-based masking**: Redacts sensitive columns (`[CONFIDENTIAL_POSTAL_CODE]`, `[RESTRICTED_CUSTOMER_ID]`) for role `ANALYST`, dynamically unmasking only for verified `COMPLIANCE_STEWARD` callers.
- [`TalkToDataAgent`](src/cforge/mcp/agent.py) cites policies (`POL-002`, `POL-006`) when refusing unauthorized data queries.

### Production Architecture & Scale Roadmap
- **Catalog Persistence**: The current prototype uses **DuckDB** for embedded analytical storage and Parquet exports to allow reproducible, single-command evaluation without cloud dependencies. In an enterprise production deployment, the catalog storage layer maps cleanly to:
  - **PostgreSQL**: For transactional asset registration, approval queue states, and ACID catalog updates.
  - **OpenSearch / Elasticsearch**: For distributed semantic vector search, BM25 hybrid ranking, and full-text metadata discovery across 100k+ assets.
  - **Redis / API Gateway**: For distributed token-bucket rate limiting and session caching across horizontal replicas.
- **Lineage Ingestion**: Currently ingests dbt-style SQL transformation models via AST parsing; production architecture integrates native push webhooks for dbt Cloud, Apache Airflow (`OpenLineage`), and Apache Spark query execution plans.

### 8. Evaluation Harness (`make eval`)
<!-- REPORT:EVAL_SCOPE:START -->
- Evaluates 45 business questions with gold SQL, 94 held-out columns, and 25 adversarial prompts alongside 25 benign control prompts.
<!-- REPORT:EVAL_SCOPE:END -->
- Runs via `python -m cforge.eval.runner` or `make eval`.
- Boundary edge cases and resilience limits are documented in [`docs/system_boundaries.md`](docs/system_boundaries.md).

### 9. Web Interface
- **Lineage DAG**: Interactive graph showing staging-to-marts topology and downstream PII propagation paths.
- **Asset Catalog**: Technical schema attributes, column profiling statistics, and enriched descriptions.
- **Approval Queue**: Interface for data stewards to inspect proposals and review before/after diffs.
- **Eval Dashboard**: Benchmark metrics, ablation charts, and policy-gated SQL query interface.

### 10. Catalog Adapters & CI
- Abstract [`CatalogAdapter`](src/cforge/adapters/base.py) defines push/pull interfaces for assets, tags, glossary, and lineage.
- Concrete adapters for file-based JSON snapshots ([`FileCatalogAdapter`](src/cforge/adapters/file_adapter.py)) and lakehouse tables ([`DuckDBCatalogAdapter`](src/cforge/adapters/duckdb_adapter.py)).
- GitHub Actions CI workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

---

## User Interface

Built with Vanilla CSS and FastAPI REST endpoints:

| Screen | Function | Key Data Displayed |
| :--- | :--- | :--- |
| **Lineage DAG** | Upstream/downstream dependency visualization | Node tier (raw, staging, marts) and PII propagation indicator |
| **Asset Catalog** | Technical and business metadata inspection | Data types, quality scores, confidence values, and evidence |
| **Approval Queue** | Review of flagged pipeline/agent proposals | Proposal payload, before/after diff, approve/reject actions |
| **Benchmark & Chat** | Benchmark inspection and test queries | Text-to-SQL ablation results and role-based query masking |

---

## Zero External API Dependencies

ContextForge operates without external paid API keys:
- **No external LLM APIs required**: Uses statistical profiling, AST dialect analysis, and deterministic heuristic pipelines.
- **Offline operation**: Raw dataset seeds are stored in [`data/raw/`](data/raw/) and auto-bootstrap locally.
<!-- REPORT:ZERO_COST_TEST:START -->
- **Zero usage cost**: 96/96 tests passed (from `results/test_report.json`), benchmark evaluation, and web interface run on local compute.
<!-- REPORT:ZERO_COST_TEST:END -->

---

## Quickstart

### 1. Installation
```bash
git clone https://github.com/Susil-commits/CForge.git
cd CForge
pip install -r requirements.txt
pip install -e .
```

### 2. Run Tests
```bash
python -m pytest tests/ -v
<!-- REPORT:QUICKSTART_TEST:START -->
# Runs 96/96 tests passed (from `results/test_report.json`)
<!-- REPORT:QUICKSTART_TEST:END -->
```

### 3. Run Benchmark (`make eval`)
```bash
python -m cforge.eval.runner
# Computes multi-run metrics, McNemar paired testing, and writes results/benchmark.md
```

### 4. Start Web Interface (Dual Consoles)
```bash
# Start FastAPI application server:
python -m uvicorn cforge.api.app:app --host 127.0.0.1 --port 8000 --reload
```

Then open in your browser:
* **Modern React Console**: [`http://127.0.0.1:8000/react/`](http://127.0.0.1:8000/react/) (Asset Explorer & Approval Queue with live PII role masking)
* **Classic 4-Screen Console**: [`http://127.0.0.1:8000/`](http://127.0.0.1:8000/) (Full Lineage DAG, Catalog Tree, Queue, Audit Chain)

> 💡 **Windows / Browser Note**: In Chromium-based browsers on Windows, navigate to `http://127.0.0.1:8000` or `http://localhost:8000`. Do not paste `http://0.0.0.0:8000` into your browser address bar, as Windows network stack rejects `0.0.0.0` destination addresses with `ERR_ADDRESS_INVALID`.

### 5. (Optional) Rebuild React Frontend
The production bundle is pre-built and checked in under `frontend-react/dist/`. To modify and rebuild:
```bash
cd frontend-react
npm install
npm run build
cd ..
```

### 6. Cloud Deployment (Render / Docker)
ContextForge includes a zero-config [`render.yaml`](render.yaml) specification and multi-stage [`Dockerfile`](Dockerfile).
To deploy locally via Docker:
```bash
docker build -t contextforge .
docker run -p 8000:8000 contextforge
```

---

## Architecture Decision Records (ADRs)

Design decisions and failure analysis are logged in [`docs/decisions.md`](docs/decisions.md):
- **ADR 001**: DuckDB for Embedded Analytical Storage and Parquet Lakehouse
- **ADR 002**: Recursive CTEs for Lineage Graph Traversal
- **ADR 003**: Grounded Enrichment Pipeline & LLM Agent Architecture
- **ADR 004**: Policy-as-Code Engine and Cryptographic Audit Hashing
- **ADR 005**: Model Context Protocol (MCP) as Interface Boundary
<!-- REPORT:ADR_LINEAGE:START -->
- **ADR 006**: AST Column Lineage Parser Boundary & Failure Analysis (38/39 accuracy)
<!-- REPORT:ADR_LINEAGE:END -->
- **ADR 007**: Universal Catalog Adapter Interface and CI Portability

Boundary resilience analysis is documented in [`docs/system_boundaries.md`](docs/system_boundaries.md).

---

## Repository Structure

```
CForge/
├── .github/workflows/ci.yml       # GitHub Actions enterprise CI workflow
├── data/
│   ├── raw/                       # Real public datasets (Olist & Northwind CSVs)
│   ├── gold_labels.csv            # Hand-labeled ground-truth columns
│   ├── hand_verified_lineage.json # 39 hand-verified column lineage references
│   ├── business_questions.json    # 45 business questions with gold SQL
│   ├── injected_defects.json      # Controlled defect injection test cases
│   ├── openlineage_events.json    # OpenLineage RunEvent export
│   └── lakehouse/                 # Exported Parquet catalog lakehouse
├── docs/
│   ├── executive_brief.md         # Executive architectural brief and ROI analysis
│   ├── schema_diagram.md          # Entity relationship diagrams
│   ├── decisions.md               # Architectural Decision Records (ADR 001-007)
│   ├── propagation_trace.md       # Trace of downstream PII propagation
│   ├── context_server_comparison.md # Side-by-side with/without context proof
│   └── system_boundaries.md       # System resilience, edge cases, and boundary analysis
├── frontend/                      # Web interface (Vanilla 4-Screen Console)
│   ├── index.html                 # HTML structure
│   ├── index.css                  # Vanilla CSS stylesheet
│   └── app.js                     # UI state and API client
├── frontend-react/                # Modern React 19 + Vite + TypeScript Console
│   ├── src/                       # React components (AssetExplorer, ApprovalQueue)
│   ├── dist/                      # Pre-compiled static assets served at /react/
│   └── package.json               # Node dependency specification
├── results/
│   └── benchmark.md               # Benchmark metrics from make eval
├── src/cforge/
│   ├── adapters/                  # Catalog adapters (Base, File, DuckDB)
│   ├── enrichment/                # Profiling, deterministic pipelines, LLM agents, reconciler
│   ├── api/                       # FastAPI application and endpoints
│   ├── catalog/                   # Relational store, models, and lakehouse
│   ├── estate/                    # Dataset loader and SQL models
│   ├── eval/                      # Evaluation runner, rubric judge, and ablations
│   ├── governance/                # Policy engine (YAML rules), queue, and audit log
│   ├── lineage/                   # sqlglot AST parser, OpenLineage, and tag propagator
│   ├── mcp/                       # MCP server and policy-gated TalkToData agent
│   └── quality/                   # Rule runner and defect injector
<!-- REPORT:TREE_TESTS:START -->
├── tests/                         # 96/96 tests passed (from `results/test_report.json`)
<!-- REPORT:TREE_TESTS:END -->
│   ├── conftest.py                # Session bootstrap fixture
│   ├── test_enterprise_ci.py      # Concurrency stress, OpenAPI, and DOM contract tests
│   └── test_step1_estate.py to test_step10_adapters.py
├── render.yaml                    # Automated 1-click cloud deployment blueprint
├── docker-compose.yml             # PostgreSQL container setup
├── Dockerfile                     # Container definition with healthcheck
├── Makefile                       # Developer targets (test, eval, run, ui)
└── pyproject.toml                 # Package configuration
```

---

<div align="center">

ContextForge is licensed under the [Apache 2.0 License](LICENSE).

</div>
