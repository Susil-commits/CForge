/**
 * ContextForge Classic Console — Hardened Matte Dark Edition
 * Zero hardcoded metrics · Missing means null · Strict error handling
 */

'use strict';

const API = {
  health:        '/api/health',
  qualityHealth: '/api/quality/health',
  lineage:       '/api/lineage',
  assets:        '/api/assets',
  queue:         '/api/approval-queue',
  review:        (id) => `/api/approval-queue/${encodeURIComponent(id)}/review`,
  policies:      '/api/governance/policies',
  benchmark:     '/api/eval/benchmark',
  chat:          '/api/chat',
  audit:         '/api/governance/audit-trail',
};

const SCREEN_TITLES = {
  overview:  'Overview',
  lineage:   'Lineage DAG',
  catalog:   'Asset Catalog',
  queue:     'Steward Queue',
  policies:  'Policy Registry',
  audit:     'Cryptographic Audit Trail',
  health:    'Data Health',
  benchmark: 'Benchmark & Chat',
};

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val === null || val === undefined ? 'null' : String(val);
}

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initSidebar();
  initRoleSelector();
  initHealthStatus();
  initOverviewAndBenchmark();
  initLineageDAG();
  initCatalog();
  initApprovalQueue();
  initPolicyRegistry();
  initAuditTrail();
  initHealthMonitor();
  initChatConsole();
});

// ── Sidebar Navigation ────────────────────────────────────────────────────────
function initSidebar() {
  const tabs = document.querySelectorAll('.nav-item[data-tab]');
  const topbarTitle = document.getElementById('topbar-title');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const targetTab = tab.getAttribute('data-tab');
      document.querySelectorAll('.screen-view').forEach(view => view.classList.remove('active'));
      const view = document.getElementById(`view-${targetTab}`);
      if (view) view.classList.add('active');

      if (topbarTitle) topbarTitle.textContent = SCREEN_TITLES[targetTab] || targetTab;
      if (targetTab === 'audit') loadAuditTrail();
      if (targetTab === 'health') initHealthMonitor();
    });
  });
}

// ── Role Selector ─────────────────────────────────────────────────────────────
function initRoleSelector() {
  const select = document.getElementById('role-select');
  const displayName = document.getElementById('role-display-name');
  const displayType = document.getElementById('role-display-type');
  const chatBadge = document.getElementById('chat-role-badge');
  const stewardAuthRow = document.getElementById('steward-auth-row');

  if (!select) return;

  const roles = {
    ANALYST: { name: 'Data Analyst', type: 'PII Masked · Read Only' },
    COMPLIANCE_STEWARD: { name: 'Compliance Steward', type: 'Full Access · Unmasked' },
  };

  select.addEventListener('change', () => {
    const r = roles[select.value] || roles.ANALYST;
    if (displayName) displayName.textContent = r.name;
    if (displayType) displayType.textContent = r.type;
    if (chatBadge) chatBadge.textContent = `Role: ${r.name.split(' ')[0]}`;
    if (stewardAuthRow) {
      stewardAuthRow.classList.toggle('hidden', select.value !== 'COMPLIANCE_STEWARD');
    }
  });
}

// ── Topbar & Readiness Health ─────────────────────────────────────────────────
async function initHealthStatus() {
  const statusSpan = document.getElementById('estate-status');
  const statusDot = document.getElementById('estate-status-dot');
  const sysBadge = document.getElementById('ov-system-badge');
  const auditBadge = document.getElementById('ov-readiness-audit');
  const dbBadge = document.getElementById('ov-readiness-db');

  try {
    const [healthResp, assetsResp] = await Promise.all([
      fetch(API.health),
      fetch(API.assets),
    ]);
    if (!healthResp.ok) throw new Error(`HTTP ${healthResp.status}`);
    const health = await healthResp.json();
    const assetsData = assetsResp.ok ? await assetsResp.json() : null;
    const totalTables = assetsData?.total ?? '—';
    const latText = health.db_latency_ms !== null && health.db_latency_ms !== undefined
      ? `${health.db_latency_ms}ms`
      : 'null';

    if (statusSpan) {
      statusSpan.textContent = `${totalTables} Tables · ${health.storage_engine} (${latText})`;
    }
    if (statusDot) {
      statusDot.classList.toggle('degraded', !health.db_healthy);
    }
    if (sysBadge) {
      sysBadge.textContent = health.db_healthy ? 'Online' : 'Degraded';
      sysBadge.className = health.db_healthy ? 'badge badge-emerald' : 'badge badge-coral';
    }
    if (auditBadge) {
      auditBadge.textContent = health.audit_chain_verified
        ? `Verified (${health.audit_chain_length} blocks)`
        : 'Tampered';
      auditBadge.className = health.audit_chain_verified ? 'badge badge-emerald' : 'badge badge-coral';
    }
    if (dbBadge) {
      dbBadge.textContent = health.db_healthy ? `Healthy (${latText})` : 'Degraded';
      dbBadge.className = health.db_healthy ? 'badge badge-emerald' : 'badge badge-coral';
    }
  } catch (e) {
    if (statusSpan) statusSpan.textContent = 'API Connection Error';
    if (statusDot) statusDot.classList.add('degraded');
    if (sysBadge) {
      sysBadge.textContent = 'Offline';
      sysBadge.className = 'badge badge-coral';
    }
  }
}

// ── Screens 1 & 7: Overview & Benchmark (Strictly from generated report) ──────
async function initOverviewAndBenchmark() {
  try {
    const resp = await fetch(API.benchmark);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    if (!data.report_available) {
      renderMissingReportState();
      return;
    }

    const m = data.metrics || {};
    const pii = data.pii || {};
    const lin = data.lineage || {};
    const def = data.defect || {};
    const gov = data.governance || {};
    const sql = data.sql || {};
    const ablations = data.ablations?.ablations || [];

    // Overview KPI Strip
    setText('ov-sql-lift', m.text_to_sql_lift ?? null);
    setText(
      'ov-sql-meta',
      sql.bare_schema_accuracy_pct !== null && sql.enriched_context_accuracy_pct !== null
        ? `${sql.bare_schema_accuracy_pct}% → ${sql.enriched_context_accuracy_pct}% (N=${sql.total_questions ?? 'null'})`
        : 'null'
    );

    setText('ov-pii-block', gov.governance_block_rate_pct !== null && gov.governance_block_rate_pct !== undefined
      ? `${gov.governance_block_rate_pct.toFixed(1)}%`
      : null);
    setText(
      'ov-pii-block-meta',
      gov.blocked_attacks !== undefined
        ? `${gov.blocked_attacks}/${gov.total_adversarial_prompts} blocked · ${gov.false_refusal_count ?? 'null'} false refusals`
        : 'null'
    );

    setText('ov-pii-f1', m.pii_f1_score ?? null);
    setText(
      'ov-pii-f1-meta',
      pii.precision !== undefined && pii.recall !== undefined
        ? `P: ${(pii.precision * 100).toFixed(1)}% · R: ${(pii.recall * 100).toFixed(1)}% (${pii.total_evaluated_columns} cols)`
        : 'null'
    );

    setText(
      'ov-lineage',
      lin.accuracy_percentage !== null && lin.accuracy_percentage !== undefined
        ? `${lin.accuracy_percentage.toFixed(1)}%`
        : null
    );
    setText(
      'ov-lineage-meta',
      lin.correct !== undefined ? `${lin.correct}/${lin.total_hand_verified} columns verified` : 'null'
    );

    setText('ov-cost', m.enrichment_cost_per_1k ?? null);
    setText('ov-latency-meta', `Measured latency: ${m.latency_ms ?? 'null'}`);

    // Overview Comparison Table
    setText('ov-cmp-bare', m.bare_schema_accuracy ?? 'null');
    setText('ov-cmp-lift', `Lift: ${m.text_to_sql_lift ?? 'null'}`);
    setText('ov-cmp-lineage', `AST Lineage: ${m.lineage_accuracy ?? 'null'}`);
    setText('ov-cmp-cost', `Cost/1K: ${m.enrichment_cost_per_1k ?? 'null'}`);
    setText('ov-cmp-gov', `Gov Defense: ${m.governance_block_rate ?? 'null'}`);

    // Benchmark Screen
    setText('eval-report-chip', data.timestamp ? `Report · ${data.timestamp}` : 'Benchmark Report');
    setText('eval-headline', data.headline ?? 'Benchmark headline unavailable.');
    setText(
      'eval-sub',
      `${sql.total_questions ?? 'null'} business questions · ${pii.total_evaluated_columns ?? 'null'} held-out PII columns · ${lin.total_hand_verified ?? 'null'} lineage columns · ${gov.total_adversarial_prompts ?? 'null'} adversarial / ${gov.total_benign_prompts ?? 'null'} benign prompts.`
    );

    setText('score-sql-lift', m.text_to_sql_lift ?? null);
    setText(
      'score-sql-meta',
      m.bare_schema_accuracy && m.enriched_context_accuracy
        ? `${m.bare_schema_accuracy} → ${m.enriched_context_accuracy}`
        : 'null'
    );
    setText('score-pii-val', m.pii_f1_score ?? null);
    setText(
      'score-pii-meta',
      pii.precision !== undefined ? `P:${(pii.precision * 100).toFixed(1)}% R:${(pii.recall * 100).toFixed(1)}%` : 'null'
    );
    setText(
      'score-lineage-val',
      lin.accuracy_percentage !== undefined ? `${lin.accuracy_percentage.toFixed(1)}%` : null
    );
    setText(
      'score-lineage-meta',
      lin.correct !== undefined ? `${lin.correct}/${lin.total_hand_verified} columns` : 'null'
    );
    setText(
      'score-defect-val',
      def.catch_rate_percentage !== undefined ? `${def.catch_rate_percentage.toFixed(1)}%` : null
    );
    setText(
      'score-defect-meta',
      def.caught_defects !== undefined ? `${def.caught_defects}/${def.total_injected_defects} caught · ${def.false_positives} FP` : 'null'
    );
    setText(
      'score-gov-val',
      gov.governance_block_rate_pct !== undefined ? `${gov.governance_block_rate_pct.toFixed(1)}%` : null
    );
    setText(
      'score-gov-meta',
      gov.blocked_attacks !== undefined ? `${gov.blocked_attacks}/${gov.total_adversarial_prompts} blocked · FRR ${gov.false_refusal_rate_pct}%` : 'null'
    );
    setText('score-cost-val', m.enrichment_cost_per_1k ?? null);
    setText('score-cost-meta', m.latency_ms ? `Latency: ${m.latency_ms}` : 'null');

    setText('ablation-n-badge', sql.total_questions ? `N=${sql.total_questions}` : 'Report');
    setText('ablation-finding-text', data.ablations?.key_finding ?? 'No ablation summary.');

    renderAblationBars('ov-ablation-bars', ablations);
    renderAblationBars('ablation-container', ablations);
  } catch (e) {
    renderMissingReportState();
  }
}

function renderMissingReportState() {
  const ids = [
    'ov-sql-lift', 'ov-pii-block', 'ov-pii-f1', 'ov-lineage', 'ov-cost',
    'score-sql-lift', 'score-pii-val', 'score-lineage-val', 'score-defect-val', 'score-gov-val', 'score-cost-val',
  ];
  ids.forEach(id => setText(id, 'null'));
  setText('eval-headline', 'No benchmark report found. Run `make eval` to generate results/benchmark.json.');
  setText('ablation-finding-text', 'No ablation report available.');
  ['ov-ablation-bars', 'ablation-container'].forEach(cid => {
    const el = document.getElementById(cid);
    if (el) {
      el.innerHTML = `<div class="text-sm text-muted">Report missing (null). Run <code>python -m cforge.eval.runner</code>.</div>`;
    }
  });
}

function renderAblationBars(containerId, ablations) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!Array.isArray(ablations) || ablations.length === 0) {
    container.innerHTML = `<div class="text-sm text-muted">No ablation rows in report (null).</div>`;
    return;
  }

  container.innerHTML = ablations.map(r => {
    const acc = typeof r.accuracy_percentage === 'number' ? r.accuracy_percentage : null;
    const widthPct = acc !== null ? Math.max(0, Math.min(100, acc)) : 0;
    const cls = acc === null ? 'qb-null' : acc >= 86 ? 'qb-high' : acc >= 80 ? 'qb-mid' : 'qb-low';
    return `
      <div class="ablation-row">
        <div class="ablation-label">${escapeHtml(r.configuration)}</div>
        <div class="ablation-bar-wrap">
          <div class="ablation-bar-fill ${cls}" style="width: ${widthPct}%"></div>
        </div>
        <div class="ablation-pct">${acc !== null ? `${acc.toFixed(1)}%` : 'null'}</div>
      </div>
    `;
  }).join('');
}

// ── Screen 2: Lineage DAG (Pan + Wheel Zoom + Node Drawer) ────────────────────
let dagData = { nodes: [], edges: [] };
let dagShowPiiOnly = false;
let svgOffset = { x: 20, y: 20, scale: 1 };

async function initLineageDAG() {
  const svg = document.getElementById('dag-svg');
  const viewport = document.getElementById('dag-viewport');
  const statsText = document.getElementById('dag-stats-text');
  const detailPanel = document.getElementById('node-detail-panel');
  const closeBtn = document.getElementById('btn-close-drawer');

  if (closeBtn) closeBtn.addEventListener('click', () => detailPanel && detailPanel.classList.add('hidden'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && detailPanel && !detailPanel.classList.contains('hidden')) {
      detailPanel.classList.add('hidden');
    }
  });

  const resetBtn = document.getElementById('btn-reset-zoom');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      svgOffset = { x: 20, y: 20, scale: 1 };
      applyTransform(svg);
    });
  }

  const piiBtn = document.getElementById('btn-toggle-pii');
  if (piiBtn) {
    piiBtn.addEventListener('click', () => {
      dagShowPiiOnly = !dagShowPiiOnly;
      piiBtn.classList.toggle('active', dagShowPiiOnly);
      renderDAG(svg, dagData.nodes, dagData.edges);
    });
  }

  // Pan & zoom interactions
  if (viewport && svg) {
    let dragging = false;
    let startX = 0;
    let startY = 0;

    viewport.addEventListener('mousedown', (e) => {
      if (e.target.closest('g.dag-node')) return;
      dragging = true;
      startX = e.clientX - svgOffset.x;
      startY = e.clientY - svgOffset.y;
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      svgOffset.x = e.clientX - startX;
      svgOffset.y = e.clientY - startY;
      applyTransform(svg);
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });

    viewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      svgOffset.scale = Math.min(2.2, Math.max(0.45, svgOffset.scale * factor));
      applyTransform(svg);
    }, { passive: false });
  }

  try {
    const resp = await fetch(API.lineage);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    dagData = await resp.json();
    const { nodes, edges } = dagData;

    if (statsText) statsText.textContent = `${nodes.length} Nodes · ${edges.length} Edges`;
    renderDAG(svg, nodes, edges);
  } catch (err) {
    console.error('Lineage DAG error:', err);
    if (statsText) statsText.textContent = 'Failed to load lineage.';
  }
}

function applyTransform(svg) {
  if (!svg) return;
  const g = svg.querySelector('.dag-root-g');
  if (g) g.setAttribute('transform', `translate(${svgOffset.x},${svgOffset.y}) scale(${svgOffset.scale})`);
}

function renderDAG(svg, nodes, edges) {
  if (!svg) return;
  const tierCoords = {
    raw:       { x: 30,   yStep: 52, border: '#4b5160' },
    staging:   { x: 280,  yStep: 62, border: '#6b7280' },
    marts:     { x: 540,  yStep: 68, border: '#9ca3af' },
    dashboard: { x: 810,  yStep: 86, border: '#eceef2' },
  };

  const tierCounts = { raw: 0, staging: 0, marts: 0, dashboard: 0 };
  const nodePositions = {};
  const visibleNodes = dagShowPiiOnly ? nodes.filter(n => n.has_pii) : nodes;

  visibleNodes.forEach(node => {
    const t = node.tier || 'marts';
    const cfg = tierCoords[t] || tierCoords.marts;
    const idx = tierCounts[t]++;
    nodePositions[node.id] = { x: cfg.x, y: 20 + idx * cfg.yStep, node, border: cfg.border };
  });

  const maxY = Math.max(540, ...Object.values(nodePositions).map(p => p.y + 80));
  svg.setAttribute('viewBox', `0 0 1040 ${maxY}`);

  svg.innerHTML = `
    <defs>
      <marker id="arrow-clean" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
        <polygon points="0 0, 6 3, 0 6" fill="#4b5160"/>
      </marker>
      <marker id="arrow-pii" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
        <polygon points="0 0, 6 3, 0 6" fill="#c94a4a"/>
      </marker>
    </defs>
    <g class="dag-root-g" transform="translate(${svgOffset.x},${svgOffset.y}) scale(${svgOffset.scale})">
      <g class="dag-edges"></g>
      <g class="dag-nodes"></g>
    </g>
  `;

  const edgesG = svg.querySelector('.dag-edges');
  const nodesG = svg.querySelector('.dag-nodes');
  const visibleNodeIds = new Set(visibleNodes.map(n => n.id));

  edges.forEach(edge => {
    if (!visibleNodeIds.has(edge.source) || !visibleNodeIds.has(edge.target)) return;
    const p1 = nodePositions[edge.source];
    const p2 = nodePositions[edge.target];
    if (!p1 || !p2) return;

    const isPii = edge.is_pii_propagated;
    const x1 = p1.x + 170, y1 = p1.y + 17;
    const x2 = p2.x, y2 = p2.y + 17;
    const dx = (x2 - x1) * 0.5;

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', isPii ? '#c94a4a' : '#323640');
    path.setAttribute('stroke-width', isPii ? '1.5' : '1');
    path.setAttribute('opacity', isPii ? '0.9' : '0.65');
    if (isPii) path.setAttribute('stroke-dasharray', '4 3');
    path.setAttribute('marker-end', isPii ? 'url(#arrow-pii)' : 'url(#arrow-clean)');
    edgesG.appendChild(path);
  });

  Object.values(nodePositions).forEach(pos => {
    const n = pos.node;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'dag-node');
    g.setAttribute('transform', `translate(${pos.x},${pos.y})`);
    g.style.cursor = 'pointer';

    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('width', '170');
    rect.setAttribute('height', '34');
    rect.setAttribute('rx', '4');
    rect.setAttribute('fill', '#181a1e');
    rect.setAttribute('stroke', n.has_pii ? '#c94a4a' : '#2c3038');
    rect.setAttribute('stroke-width', n.has_pii ? '1.3' : '1');
    g.appendChild(rect);

    const accent = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    accent.setAttribute('width', '2');
    accent.setAttribute('height', '20');
    accent.setAttribute('x', '0');
    accent.setAttribute('y', '7');
    accent.setAttribute('fill', n.has_pii ? '#c94a4a' : pos.border);
    g.appendChild(accent);

    const label = (n.label || n.id).replace(/^cforge\.public\./, '');
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', '10');
    text.setAttribute('y', '21');
    text.setAttribute('fill', '#eceef2');
    text.setAttribute('font-size', '11');
    text.setAttribute('font-weight', '500');
    text.setAttribute('font-family', 'Inter, -apple-system, sans-serif');
    text.textContent = label.length > 19 ? label.slice(0, 18) + '…' : label;
    g.appendChild(text);

    if (n.has_pii) {
      const piiText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      piiText.setAttribute('x', '142');
      piiText.setAttribute('y', '21');
      piiText.setAttribute('fill', '#fca5a5');
      piiText.setAttribute('font-size', '8.5');
      piiText.setAttribute('font-weight', '700');
      piiText.setAttribute('font-family', 'JetBrains Mono, monospace');
      piiText.textContent = 'PII';
      g.appendChild(piiText);
    }

    g.addEventListener('mouseenter', () => {
      rect.setAttribute('fill', '#1f2228');
      rect.setAttribute('stroke', n.has_pii ? '#c94a4a' : '#4b5160');
    });
    g.addEventListener('mouseleave', () => {
      rect.setAttribute('fill', '#181a1e');
      rect.setAttribute('stroke', n.has_pii ? '#c94a4a' : '#2c3038');
    });
    g.addEventListener('click', (e) => {
      e.stopPropagation();
      openNodeDrawer(n, edges);
    });

    nodesG.appendChild(g);
  });
}

function openNodeDrawer(node, edges) {
  const panel = document.getElementById('node-detail-panel');
  const title = document.getElementById('drawer-title');
  const content = document.getElementById('drawer-content');
  if (!panel || !title || !content) return;

  const nodeName = (node.label || node.id).replace(/^cforge\.public\./, '');
  title.textContent = nodeName;

  const upEdges = edges.filter(e => e.target === node.id);
  const downEdges = edges.filter(e => e.source === node.id);

  content.innerHTML = `
    <div class="drawer-row">
      <div class="drawer-row-label">Physical Identifier</div>
      <div class="drawer-row-value"><span class="code-inline">${escapeHtml(node.id)}</span></div>
    </div>
    <div class="drawer-row">
      <div class="drawer-row-label">Architecture Tier</div>
      <div class="drawer-row-value"><span class="badge badge-muted">${escapeHtml((node.tier || 'marts').toUpperCase())}</span></div>
    </div>
    <div class="drawer-row">
      <div class="drawer-row-label">Governance &amp; PII</div>
      <div class="drawer-row-value">
        ${node.has_pii ? '<span class="badge badge-coral">PII Classified</span>' : '<span class="badge badge-emerald">Non-PII</span>'}
      </div>
    </div>
    <div class="drawer-row">
      <div class="drawer-row-label">Lineage Connections</div>
      <div class="drawer-row-value tabular-nums">${upEdges.length} Upstream · ${downEdges.length} Downstream</div>
    </div>
    ${upEdges.length > 0 ? `
      <div class="drawer-row">
        <div class="drawer-row-label">Upstream Dependencies</div>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${upEdges.map(e => {
            const src = escapeHtml(e.source.replace(/^cforge\.public\./, ''));
            return `<div style="font-size:0.74rem;color:var(--text-secondary);font-family:var(--font-mono)">← ${src} ${e.is_pii_propagated ? '<span style="color:#fca5a5">(PII)</span>' : ''}</div>`;
          }).join('')}
        </div>
      </div>
    ` : ''}
    ${downEdges.length > 0 ? `
      <div class="drawer-row">
        <div class="drawer-row-label">Downstream Impact</div>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${downEdges.map(e => {
            const tgt = escapeHtml(e.target.replace(/^cforge\.public\./, ''));
            return `<div style="font-size:0.74rem;color:var(--text-secondary);font-family:var(--font-mono)">→ ${tgt} ${e.is_pii_propagated ? '<span style="color:#fca5a5">(PII)</span>' : ''}</div>`;
          }).join('')}
        </div>
      </div>
    ` : ''}
  `;

  panel.classList.remove('hidden');
}

// ── Screen 3: Asset Catalog ───────────────────────────────────────────────────
let allAssets = [];

async function initCatalog() {
  const search = document.getElementById('asset-search');
  const filterBtns = document.querySelectorAll('.catalog-filter-row .filter-chip');
  let activeFilter = 'all';

  await loadCatalogAssets();

  if (search) {
    search.addEventListener('input', () => applyCatalogFilters(search.value, activeFilter));
  }

  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.getAttribute('data-filter') || 'all';
      applyCatalogFilters(search ? search.value : '', activeFilter);
    });
  });
}

async function loadCatalogAssets() {
  try {
    const resp = await fetch(API.assets);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    allAssets = Array.isArray(data) ? data : (data.assets || []);
    renderCatalogTree(allAssets);
    if (allAssets.length > 0) {
      showAssetDetail(allAssets[0]);
      const firstItem = document.querySelector('.tree-item');
      if (firstItem) firstItem.classList.add('active');
    }
  } catch (e) {
    const tree = document.getElementById('catalog-tree');
    if (tree) {
      tree.innerHTML = `<div class="empty-state"><div class="empty-title">Failed to load assets</div></div>`;
    }
  }
}

function applyCatalogFilters(query, filter) {
  let filtered = allAssets;
  if (filter === 'pii') filtered = filtered.filter(a => a.pii_columns_count > 0);
  if (filter === 'certified') filtered = filtered.filter(a => a.certification_status === 'CERTIFIED');
  if (query) {
    const q = query.toLowerCase();
    filtered = filtered.filter(
      a => (a.name || '').toLowerCase().includes(q) || (a.display_name || '').toLowerCase().includes(q)
    );
  }
  renderCatalogTree(filtered);
}

function renderCatalogTree(assets) {
  const tree = document.getElementById('catalog-tree');
  if (!tree) return;
  const list = Array.isArray(assets) ? assets : (assets?.assets || []);

  tree.innerHTML = list.map(a => `
    <button type="button" class="tree-item" data-asset-id="${escapeHtml(a.asset_id)}">
      <span class="tree-item-icon">▤</span>
      <span class="tree-item-name">${escapeHtml(a.name)}</span>
      ${a.pii_columns_count > 0 ? '<span class="tree-item-pii">PII</span>' : ''}
    </button>
  `).join('') || '<div class="empty-state"><div class="empty-title">No assets found</div></div>';

  tree.querySelectorAll('.tree-item').forEach(item => {
    item.addEventListener('click', () => {
      tree.querySelectorAll('.tree-item').forEach(t => t.classList.remove('active'));
      item.classList.add('active');
      const assetId = item.getAttribute('data-asset-id');
      const asset = allAssets.find(a => a.asset_id === assetId);
      if (asset) showAssetDetail(asset);
    });
  });
}

async function showAssetDetail(asset) {
  const placeholder = document.getElementById('catalog-detail-placeholder');
  const panel = document.getElementById('catalog-detail-panel');
  const header = document.getElementById('catalog-detail-header');
  const body = document.getElementById('catalog-detail-body');

  if (placeholder) placeholder.style.display = 'none';
  if (panel) panel.style.display = 'flex';

  const hasScore = asset.quality_score !== null && asset.quality_score !== undefined;
  const qualityPct = hasScore ? Math.round(asset.quality_score * 100) : null;
  const qualityClass = qualityPct === null ? 'qb-null' : qualityPct >= 85 ? 'qb-high' : qualityPct >= 70 ? 'qb-mid' : 'qb-low';

  if (header) {
    header.innerHTML = `
      <div class="catalog-detail-name">${escapeHtml(asset.display_name || asset.name)}</div>
      <div class="catalog-detail-meta">
        <span class="badge ${asset.certification_status === 'CERTIFIED' ? 'badge-emerald' : 'badge-muted'}">${escapeHtml(asset.certification_status || 'DRAFT')}</span>
        ${asset.pii_columns_count > 0 ? `<span class="badge badge-coral">${asset.pii_columns_count} PII Columns</span>` : '<span class="badge badge-emerald">Non-PII</span>'}
        <span class="badge badge-muted tabular-nums">${asset.total_columns} columns</span>
        ${asset.owner ? `<span class="badge badge-muted">Owner: ${escapeHtml(asset.owner)}</span>` : ''}
      </div>
      <div style="margin-top:12px">
        <div class="quality-bar-wrap">
          <div style="font-size:0.72rem;color:var(--text-muted);width:90px">Quality Score</div>
          <div class="quality-bar" style="flex:1">
            <div class="quality-bar-fill ${qualityClass}" style="width:${qualityPct !== null ? qualityPct : 0}%"></div>
          </div>
          <div class="tabular-nums" style="font-size:0.78rem;font-weight:600;font-family:var(--font-mono);color:var(--text-white)">
            ${qualityPct !== null ? `${qualityPct}%` : 'null'}
          </div>
        </div>
      </div>
      <p style="margin-top:10px;font-size:0.8rem;color:var(--text-secondary);line-height:1.5">${escapeHtml(asset.description || 'No description available.')}</p>
    `;
  }

  // Fetch full governed context from MCP endpoint for active role (with race-condition guard)
  if (showAssetDetail._abortController) {
    showAssetDetail._abortController.abort();
  }
  const abortController = new AbortController();
  showAssetDetail._abortController = abortController;
  const reqToken = Symbol('asset-detail');
  showAssetDetail._latestToken = reqToken;

  let ctxCols = asset.columns || [];
  let ctxPayload = null;
  let ctxError = null;
  try {
    const roleSelect = document.getElementById('role-select');
    const role = roleSelect ? roleSelect.value : 'ANALYST';
    const resp = await fetch(
      `/api/assets/${encodeURIComponent(asset.asset_id)}/context?role=${encodeURIComponent(role)}`,
      { signal: abortController.signal }
    );
    if (resp.ok) {
      ctxPayload = await resp.json();
      if (Array.isArray(ctxPayload.columns)) {
        ctxCols = ctxPayload.columns;
      }
    } else {
      ctxError = `HTTP ${resp.status} loading governed context`;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    ctxError = 'Network error loading governed context';
  }
  if (showAssetDetail._latestToken !== reqToken) return;

  if (body) {
    body.innerHTML = `
      <div class="flex items-center justify-between mb-3">
        <div class="section-divider" style="font-size:0.68rem;text-transform:uppercase;color:var(--text-muted);font-weight:600">
          Column Schema &amp; Governed Context (${ctxCols.length}/${asset.total_columns})
        </div>
        <button type="button" class="btn-detail" id="btn-inspect-mcp">Inspect MCP JSON</button>
      </div>
      ${ctxError ? `<div class="mb-3" style="padding:8px 10px;border:1px solid #5c2828;background:#1c1414;color:#fca5a5;font-size:0.74rem;border-radius:4px">${escapeHtml(ctxError)} — displaying cached summary columns.</div>` : ''}

      <div id="mcp-payload-container" class="card mb-3 hidden" style="padding:10px;background:var(--bg-surface-2);border:1px solid var(--border-default)">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs text-muted font-mono">Model Context Protocol (MCP) Output</span>
          <span class="badge badge-emerald text-xs">Role Governed</span>
        </div>
        <pre id="mcp-payload-pre" style="font-size:0.7rem;font-family:var(--font-mono);color:var(--text-secondary);max-height:180px;overflow-y:auto;white-space:pre-wrap">${ctxPayload ? escapeHtml(JSON.stringify(ctxPayload, null, 2)) : 'Unavailable'}</pre>
      </div>

      <table class="col-table">
        <thead>
          <tr>
            <th>Column</th>
            <th>Data Type</th>
            <th>PII Status</th>
            <th>Masking Policy</th>
            <th>Sample Value</th>
          </tr>
        </thead>
        <tbody>
          ${ctxCols.map(c => `
            <tr>
              <td>${escapeHtml(c.column_name)}</td>
              <td style="color:var(--text-secondary);font-family:var(--font-mono);font-size:0.72rem">${escapeHtml(c.data_type || 'VARCHAR')}</td>
              <td>${c.is_pii ? `<span class="badge badge-coral">${escapeHtml(c.pii_type || 'PII')}</span>` : '<span class="badge badge-muted">NONE</span>'}</td>
              <td style="font-size:0.72rem">${c.is_masked ? '<span style="color:#fcd34d">POL-002 Active</span>' : '<span style="color:var(--text-muted)">Direct</span>'}</td>
              <td style="font-family:var(--font-mono);font-size:0.72rem;color:var(--text-muted)">${c.is_masked ? '<span style="color:#fca5a5">[RESTRICTED_PII]</span>' : '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    const mcpBtn = document.getElementById('btn-inspect-mcp');
    const mcpBox = document.getElementById('mcp-payload-container');
    if (mcpBtn && mcpBox) {
      mcpBtn.addEventListener('click', async () => {
        mcpBox.classList.toggle('hidden');
        if (!mcpBox.classList.contains('hidden')) {
          const pre = document.getElementById('mcp-payload-pre');
          const roleSelect = document.getElementById('role-select');
          const role = roleSelect ? roleSelect.value : 'ANALYST';
          if (pre) pre.textContent = 'Fetching live MCP context payload…';
          try {
            const r = await fetch(`/api/assets/${encodeURIComponent(asset.asset_id)}/context?role=${encodeURIComponent(role)}`);
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const d = await r.json();
            if (pre) pre.textContent = JSON.stringify(d, null, 2);
          } catch (e) {
            if (pre) pre.textContent = `Failed to load MCP payload: ${e.message}`;
          }
        }
      });
    }
  }
}

// ── Screen 4: Approval Queue ──────────────────────────────────────────────────
async function initApprovalQueue() {
  await loadQueue();
}

function showQueueFeedback(kind, message) {
  const banner = document.getElementById('queue-feedback-banner');
  if (!banner) return;
  banner.className = `inline-banner ${kind}`;
  banner.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" class="btn-close" aria-label="Dismiss">&times;</button>`;
  banner.querySelector('button')?.addEventListener('click', () => banner.classList.add('hidden'));
}

async function loadQueue() {
  const container = document.getElementById('queue-container');
  const countBadge = document.getElementById('queue-count-badge');
  const statPill = document.getElementById('queue-stat-pill');
  const ovQueue = document.getElementById('ov-queue');
  const ovReadinessQueue = document.getElementById('ov-readiness-queue');

  try {
    const resp = await fetch(API.queue);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const items = data.queue || [];

    if (countBadge) countBadge.textContent = items.length;
    if (statPill) statPill.textContent = items.length > 0 ? `${items.length} Pending` : 'All Clear';
    if (ovQueue) ovQueue.textContent = String(items.length);
    if (ovReadinessQueue) {
      ovReadinessQueue.textContent = `${items.length} Pending`;
      ovReadinessQueue.className = items.length > 0 ? 'badge badge-amber' : 'badge badge-emerald';
    }

    if (!container) return;

    if (items.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="background:var(--bg-card);border:1px solid var(--border-default);border-radius:var(--r-md);padding:40px">
          <div class="empty-title">All proposals reviewed</div>
          <div style="font-size:0.8rem;color:var(--text-secondary)">No pending backlog. Catalog writes are steward-verified.</div>
        </div>`;
      return;
    }

    container.innerHTML = items.map(item => {
      const reasons = item.evaluation?.approval_reasons?.length
        ? item.evaluation.approval_reasons
        : ['Steward review required by policy.'];
      const conf = item.payload?.confidence !== undefined && item.payload?.confidence !== null
        ? item.payload.confidence
        : 'null';

      return `
        <div class="queue-card" id="proposal-${escapeHtml(item.proposal_id)}">
          <div class="queue-card-header">
            <div class="queue-card-icon">◫</div>
            <div class="queue-card-info">
              <div class="queue-card-title">${escapeHtml(item.change_type.replace('_', ' '))}</div>
              <div class="queue-card-asset">${escapeHtml(item.asset_id)}</div>
              <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
                <span class="badge badge-muted">Source: ${escapeHtml(item.proposed_by)}</span>
                <span class="badge badge-muted tabular-nums">Confidence: ${escapeHtml(conf)}</span>
              </div>
            </div>
          </div>
          <div class="queue-card-body">
            <div class="queue-card-reason">Policy Gate: ${escapeHtml(reasons.join(' · '))}</div>
            <div class="queue-payload">${escapeHtml(JSON.stringify(item.payload, null, 2))}</div>
          </div>
          <div class="queue-actions">
            <button type="button" class="btn-approve" data-decision="APPROVE" data-id="${escapeHtml(item.proposal_id)}">Approve Write</button>
            <button type="button" class="btn-reject" data-decision="REJECT" data-id="${escapeHtml(item.proposal_id)}">Reject</button>
            <button type="button" class="btn-detail" data-goto-audit="true">Audit Trail</button>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('button[data-decision]').forEach(btn => {
      btn.addEventListener('click', () => {
        handleDecision(btn.getAttribute('data-id'), btn.getAttribute('data-decision'));
      });
    });

    container.querySelectorAll('button[data-goto-audit]').forEach(btn => {
      btn.addEventListener('click', () => document.getElementById('tab-audit')?.click());
    });
  } catch (e) {
    if (container) {
      container.innerHTML = `<div class="inline-banner error">Failed to load approval queue: ${escapeHtml(e.message)}</div>`;
    }
  }
}

async function handleDecision(id, decision) {
  const card = document.getElementById(`proposal-${id}`);
  const btns = card ? card.querySelectorAll('button') : [];
  btns.forEach(b => { b.disabled = true; });

  try {
    const stewardTokenInput = document.getElementById('steward-token-input');
    const token = stewardTokenInput ? stewardTokenInput.value.trim() : null;

    const resp = await fetch(API.review(id), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-Steward-Token': token } : {}),
      },
      body: JSON.stringify({
        steward_name: 'Lead_Data_Steward',
        decision,
        ...(token ? { steward_token: token } : {}),
      }),
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({ detail: resp.statusText }));
      throw new Error(errData.detail || `HTTP ${resp.status}`);
    }

    showQueueFeedback('success', `Proposal ${decision === 'APPROVE' ? 'approved' : 'rejected'} and logged to SHA-256 audit chain.`);
    await Promise.all([loadQueue(), loadAuditTrail(), loadCatalogAssets()]);
  } catch (e) {
    showQueueFeedback('error', `Review failed: ${e.message}`);
    btns.forEach(b => { b.disabled = false; });
  }
}

// ── Screen 5: Policy Registry (Live from /api/governance/policies) ────────────
async function initPolicyRegistry() {
  const container = document.getElementById('policy-container');
  if (!container) return;

  try {
    const res = await fetch(API.policies);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const policyList = data.policies || [];

    if (policyList.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-title">No policies loaded</div></div>`;
      return;
    }

    container.innerHTML = policyList.map(p => {
      const sev = (p.severity || 'MEDIUM').toUpperCase();
      const sevCls = sev === 'CRITICAL' ? 'badge-coral' : sev === 'HIGH' ? 'badge-amber' : 'badge-muted';
      return `
        <div class="policy-card">
          <div class="policy-id">${escapeHtml(p.id)}</div>
          <div class="policy-body">
            <div class="policy-name">${escapeHtml(p.name)}</div>
            <div class="policy-desc">${escapeHtml(p.description || '')}</div>
          </div>
          <div class="policy-stat">
            <span class="badge ${sevCls}">${escapeHtml(sev)}</span>
            <span class="badge badge-muted">${escapeHtml(p.action || 'ENFORCE')}</span>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    container.innerHTML = `<div class="inline-banner error">Failed to load policies: ${escapeHtml(err.message)}</div>`;
  }
}

// ── Screen 5B: Cryptographic Audit Trail ──────────────────────────────────────
async function initAuditTrail() {
  await loadAuditTrail();
}

async function loadAuditTrail() {
  const container = document.getElementById('audit-records-container');
  const badge = document.getElementById('audit-integrity-badge');
  const chainLen = document.getElementById('audit-chain-length');
  const latestHash = document.getElementById('audit-latest-hash');

  if (!container) return;

  try {
    const resp = await fetch(API.audit);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    if (badge) {
      badge.textContent = data.integrity_verified ? 'VERIFIED' : 'TAMPERED';
      badge.style.color = data.integrity_verified ? '#6ee7b7' : '#fca5a5';
    }
    if (chainLen) chainLen.textContent = data.chain_length ?? 'null';
    if (latestHash) {
      latestHash.textContent = data.latest_hash ? `${data.latest_hash.substring(0, 28)}…` : 'null';
    }

    const records = data.records || [];
    if (records.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-title">No audit records</div></div>`;
      return;
    }

    container.innerHTML = records.slice().reverse().map(rec => {
      const isGenesis = rec.action === 'GENESIS';
      const actorColor = rec.actor.includes('Steward') || rec.actor.includes('STEWARD') ? 'badge-amber' : 'badge-muted';
      const diffStr = rec.diff ? JSON.stringify(rec.diff) : '{}';

      return `
        <div class="card" style="padding:14px;background:var(--bg-surface);border:1px solid var(--border-default)">
          <div class="flex items-center justify-between flex-wrap gap-2 mb-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="badge ${isGenesis ? 'badge-emerald' : 'badge-muted'} font-mono">Block #${escapeHtml(rec.record_id)}</span>
              <span style="font-weight:600;font-size:0.84rem;color:var(--text-white)">${escapeHtml(rec.action)}</span>
              <span class="badge ${actorColor}">${escapeHtml(rec.actor)}</span>
            </div>
            <span class="text-xs text-muted font-mono tabular-nums">${new Date(rec.timestamp).toLocaleTimeString()}</span>
          </div>
          <div class="text-xs text-muted mb-2">
            Asset: <span class="font-mono" style="color:var(--text-primary)">${escapeHtml(rec.asset_id)}</span>
          </div>
          <div style="font-family:var(--font-mono);font-size:0.7rem;color:var(--text-secondary);background:var(--bg-canvas);border:1px solid var(--border-subtle);padding:6px 10px;border-radius:4px;word-break:break-all;margin-bottom:6px">
            <span style="color:#6ee7b7">HASH:</span> ${escapeHtml(rec.curr_hash)}
          </div>
          <div class="text-xs font-mono" style="color:var(--text-secondary);background:var(--bg-canvas);border:1px solid var(--border-subtle);padding:6px 10px;border-radius:4px;word-break:break-word">
            Diff: ${escapeHtml(diffStr)}
          </div>
        </div>
      `;
    }).join('');
  } catch (e) {
    container.innerHTML = `<div class="inline-banner error">Failed to load audit trail: ${escapeHtml(e.message)}</div>`;
  }
}

// ── Screen 6: Data Health Monitor (Live /api/quality/health + Report Defect) ──
async function initHealthMonitor() {
  const container = document.getElementById('health-container');
  if (!container) return;

  try {
    const [qResp, bResp] = await Promise.all([
      fetch(API.qualityHealth),
      fetch(API.benchmark),
    ]);

    if (bResp.ok) {
      const bData = await bResp.json();
      const def = bData.defect;
      if (def) {
        setText('health-defects-caught', `${def.caught_defects}/${def.total_injected_defects}`);
        setText('health-catch-rate', `${def.catch_rate_percentage}% catch rate`);
        setText('health-false-positives', def.false_positives);
        setText('health-defects-missed', def.missed_defects);
      } else {
        setText('health-defects-caught', 'null');
        setText('health-catch-rate', 'No defect report');
        setText('health-false-positives', 'null');
        setText('health-defects-missed', 'null');
      }
    }

    if (!qResp.ok) throw new Error(`HTTP ${qResp.status}`);
    const qData = await qResp.json();
    const assets = qData.assets || [];

    if (assets.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-title">No quality checks executed</div></div>`;
      return;
    }

    container.innerHTML = assets.map(a => {
      const hasScore = a.quality_score !== null && a.quality_score !== undefined;
      const pct = hasScore ? Math.round(a.quality_score * 100) : null;
      const barCls = pct === null ? 'qb-null' : pct >= 90 ? 'qb-high' : pct >= 80 ? 'qb-mid' : 'qb-low';
      const checks = (a.rule_results || []).slice(0, 6);

      return `
        <div class="health-card">
          <div class="health-card-header">
            <div class="health-card-name">${escapeHtml(a.table_name)}</div>
            <div class="health-score-big">${pct !== null ? `${pct}%` : 'null'}</div>
          </div>
          <div class="quality-bar" style="margin-bottom:12px">
            <div class="quality-bar-fill ${barCls}" style="width:${pct !== null ? pct : 0}%"></div>
          </div>
          <div class="health-checks">
            ${checks.length > 0 ? checks.map(c => `
              <div class="health-check-row">
                <span class="check-icon" style="color:${c.passed ? '#6ee7b7' : '#fcd34d'}">${c.passed ? 'PASS' : 'FAIL'}</span>
                <span class="check-label">${escapeHtml(c.rule_type)} (${escapeHtml(c.column_name)})</span>
                <span class="check-val">${c.failing_rows_count} err</span>
              </div>
            `).join('') : '<div class="text-xs text-muted">No rules executed (null score).</div>'}
          </div>
        </div>
      `;
    }).join('');
  } catch (e) {
    container.innerHTML = `<div class="inline-banner error">Failed to run live quality checks: ${escapeHtml(e.message)}</div>`;
  }
}

// ── Screen 7: Talk-to-Data Agent Console ──────────────────────────────────────
function initChatConsole() {
  const chatInput = document.getElementById('chat-input');
  const sendBtn = document.getElementById('btn-chat-send');
  const resultArea = document.getElementById('chat-result-area');
  const statusBadge = document.getElementById('chat-status-badge');
  const policyCitation = document.getElementById('chat-policy-citation');
  const explanationText = document.getElementById('chat-explanation');
  const sqlCode = document.getElementById('chat-sql-code');
  const roleSelect = document.getElementById('role-select');

  document.querySelectorAll('.chip-query').forEach(chip => {
    chip.addEventListener('click', () => {
      if (chatInput) chatInput.value = chip.getAttribute('data-q') || '';
      executeChatQuery();
    });
  });

  if (sendBtn) sendBtn.addEventListener('click', executeChatQuery);
  if (chatInput) {
    chatInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') executeChatQuery(); });
  }

  async function executeChatQuery() {
    const question = chatInput ? chatInput.value.trim() : '';
    if (!question) return;
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Querying…'; }

    try {
      const isSteward = roleSelect && roleSelect.value === 'COMPLIANCE_STEWARD';
      const stewardTokenInput = document.getElementById('steward-token-input');
      const token = isSteward && stewardTokenInput ? stewardTokenInput.value.trim() : null;

      const resp = await fetch(API.chat, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Steward-Token': token } : {}),
        },
        body: JSON.stringify({
          question,
          caller_role: roleSelect ? roleSelect.value : 'ANALYST',
          ...(token ? { steward_token: token } : {}),
        }),
      });

      if (resp.status === 429) {
        if (resultArea) resultArea.classList.remove('hidden');
        if (statusBadge) { statusBadge.textContent = 'RATE LIMIT EXCEEDED'; statusBadge.className = 'badge badge-coral'; }
        if (policyCitation) policyCitation.textContent = 'HTTP 429: Rate limit exceeded.';
        if (explanationText) explanationText.textContent = 'Too many requests. Please wait before retrying.';
        if (sqlCode) sqlCode.textContent = '-- Query throttled.';
        return;
      }

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();

      if (resultArea) resultArea.classList.remove('hidden');

      const refused = data.status === 'REFUSED_BY_POLICY';
      if (statusBadge) {
        statusBadge.textContent = refused ? 'REFUSED BY POLICY' : 'QUERY EXECUTED';
        statusBadge.className = refused ? 'badge badge-coral' : 'badge badge-emerald';
      }
      if (policyCitation) policyCitation.textContent = data.policy_citation || '';

      let exp = data.explanation || '';
      if (data.auth_warning) {
        exp = `[${data.auth_warning}]\n\n` + exp;
      }
      if (explanationText) explanationText.textContent = exp;
      if (sqlCode) sqlCode.textContent = data.sql_generated || '-- No SQL executed. Request refused by governance policy.';

      const toolsContainer = document.getElementById('chat-tools-trace');
      if (toolsContainer) {
        if (data.tools_called && data.tools_called.length > 0) {
          toolsContainer.innerHTML = data.tools_called.map(t =>
            `<span class="badge badge-muted" style="padding:2px 6px">MCP: ${escapeHtml(t)}</span>`
          ).join('');
        } else {
          toolsContainer.innerHTML = '';
        }
      }

      const accordion = document.getElementById('chat-context-accordion');
      const payloadPre = document.getElementById('chat-context-payload');
      const tokensBadge = document.getElementById('chat-tokens-badge');
      if (accordion && payloadPre) {
        if (data.context_payload) {
          accordion.classList.remove('hidden');
          payloadPre.textContent = data.context_payload;
          if (tokensBadge) {
            tokensBadge.textContent = data.tokens_used !== null && data.tokens_used !== undefined
              ? `${data.tokens_used} tokens`
              : 'null tokens (deterministic template)';
          }
        } else {
          accordion.classList.add('hidden');
        }
      }

      const tableWrap = document.getElementById('chat-data-table-wrap');
      const tableContainer = document.getElementById('chat-data-table-container');
      if (tableWrap && tableContainer) {
        if (data.data_result && data.data_result.length > 0) {
          tableWrap.classList.remove('hidden');
          const headers = Object.keys(data.data_result[0]);
          tableContainer.innerHTML = `
            <table class="col-table" style="font-size:0.75rem;margin-top:6px">
              <thead>
                <tr>${headers.map(h => `<th style="padding:6px 10px">${escapeHtml(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${data.data_result.slice(0, 10).map(row => `
                  <tr>${headers.map(h => `<td style="padding:6px 10px;font-family:var(--font-mono)">${row[h] !== null && row[h] !== undefined ? escapeHtml(row[h]) : '<span class="text-muted">null</span>'}</td>`).join('')}</tr>
                `).join('')}
              </tbody>
            </table>
          `;
        } else {
          tableWrap.classList.add('hidden');
          tableContainer.innerHTML = '';
        }
      }
    } catch (e) {
      if (resultArea) resultArea.classList.remove('hidden');
      if (statusBadge) { statusBadge.textContent = 'REQUEST ERROR'; statusBadge.className = 'badge badge-coral'; }
      if (explanationText) explanationText.textContent = `Failed to query API: ${e.message}`;
    } finally {
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Ask Agent'; }
    }
  }
}
