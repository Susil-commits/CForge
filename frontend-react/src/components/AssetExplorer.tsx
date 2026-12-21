import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  Shield,
  ShieldAlert,
  CheckCircle2,
  Search,
  Layers,
  Lock,
  Eye,
  EyeOff,
  Terminal,
  RefreshCw,
} from 'lucide-react';
import type { AssetSummary, AssetContextResponse } from '../types';
import { fetchAssets, fetchAssetContext } from '../api';

export const AssetExplorer: React.FC = () => {
  const [assets, setAssets] = useState<AssetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'CERTIFIED' | 'PII'>('ALL');
  const [selectedAsset, setSelectedAsset] = useState<AssetSummary | null>(null);

  // Context simulation state
  const [simRole, setSimRole] = useState<'ANALYST' | 'COMPLIANCE_STEWARD'>('ANALYST');
  const [assetContext, setAssetContext] = useState<AssetContextResponse | null>(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);

  const loadAssets = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const isPiiOnly = filterMode === 'PII';
      const data = await fetchAssets(undefined, isPiiOnly);
      let list = data.assets;
      if (filterMode === 'CERTIFIED') {
        list = list.filter((a) => a.certification_status === 'CERTIFIED');
      }
      setAssets(list);
      setSelectedAsset((prev) => {
        if (list.length === 0) return null;
        if (!prev) return list[0];
        return list.find((a) => a.asset_id === prev.asset_id) || list[0];
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load assets');
    } finally {
      setLoading(false);
    }
  }, [filterMode]);

  useEffect(() => {
    let active = true;
    const isPiiOnly = filterMode === 'PII';
    fetchAssets(undefined, isPiiOnly)
      .then((data) => {
        if (!active) return;
        let list = data.assets;
        if (filterMode === 'CERTIFIED') {
          list = list.filter((a) => a.certification_status === 'CERTIFIED');
        }
        setAssets(list);
        setError(null);
        setSelectedAsset((prev) => {
          if (list.length === 0) return null;
          if (!prev) return list[0];
          return list.find((a) => a.asset_id === prev.asset_id) || list[0];
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load assets');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filterMode]);

  useEffect(() => {
    if (!selectedAsset) {
      return;
    }
    let active = true;
    const loadContext = async () => {
      try {
        setContextLoading(true);
        setContextError(null);
        const ctx = await fetchAssetContext(selectedAsset.asset_id, simRole);
        if (active) setAssetContext(ctx);
      } catch (err: unknown) {
        if (active) {
          setAssetContext(null);
          setContextError(err instanceof Error ? err.message : 'Failed to load asset context');
        }
      } finally {
        if (active) setContextLoading(false);
      }
    };
    loadContext();
    return () => {
      active = false;
    };
  }, [selectedAsset, simRole]);

  const effectiveAssetContext =
    selectedAsset && assetContext?.asset_id === selectedAsset.asset_id ? assetContext : null;

  const filteredAssets = assets.filter((a) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      a.name.toLowerCase().includes(q) ||
      a.display_name.toLowerCase().includes(q) ||
      (a.description && a.description.toLowerCase().includes(q))
    );
  });

  const displayColumns = effectiveAssetContext?.columns ?? selectedAsset?.columns ?? [];
  const qualityDisplay =
    selectedAsset?.quality_score !== null && selectedAsset?.quality_score !== undefined
      ? `${Math.round(selectedAsset.quality_score * 100)}%`
      : 'null';

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-[#0f1012] text-[#eceef2]">
      {/* Left Sidebar: Asset Directory */}
      <aside className="w-72 sm:w-80 border-r border-[#272a31] flex flex-col bg-[#141619] shrink-0 min-h-0">
        <div className="p-3.5 border-b border-[#272a31] space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#9ca3af]" />
              <span>Catalog Assets</span>
            </h2>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#1f2228] border border-[#2c3038] text-[#9ca3af] font-mono tabular-nums">
              {filteredAssets.length} tables
            </span>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#6b7280] pointer-events-none" />
            <input
              type="text"
              aria-label="Filter catalog tables"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tables & marts..."
              className="w-full pl-8 pr-3 py-1.5 bg-[#0f1012] border border-[#2c3038] rounded text-xs text-[#eceef2] placeholder-[#6b7280] focus:outline-none focus:border-[#4b5160] transition-colors"
            />
          </div>

          {/* Filter Tabs */}
          <div className="grid grid-cols-3 gap-1">
            {(['ALL', 'CERTIFIED', 'PII'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`py-1 text-[11px] rounded font-medium border transition-colors focus-visible:outline-2 focus-visible:outline-[#9ca3af] ${
                  filterMode === mode
                    ? 'bg-[#262a33] text-[#eceef2] border-[#3a3f4b]'
                    : 'bg-[#181a1e] text-[#9ca3af] border-[#272a31] hover:text-[#eceef2] hover:border-[#323640]'
                }`}
              >
                {mode === 'ALL' ? 'All' : mode === 'CERTIFIED' ? 'Certified' : 'PII Only'}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Asset List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#23262d]">
          {loading ? (
            <div className="p-6 text-center text-xs text-[#6b7280]">Loading catalog assets...</div>
          ) : error ? (
            <div className="p-4 space-y-2 text-xs text-[#fca5a5]">
              <div>{error}</div>
              <button
                type="button"
                onClick={loadAssets}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1f2228] border border-[#2c3038] text-[#eceef2] hover:bg-[#272b33]"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            </div>
          ) : filteredAssets.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6b7280]">No assets match filter criteria.</div>
          ) : (
            filteredAssets.map((asset) => {
              const isSelected = selectedAsset?.asset_id === asset.asset_id;
              const hasPii = asset.pii_columns_count > 0;
              const isCertified = asset.certification_status === 'CERTIFIED';

              return (
                <button
                  key={asset.asset_id}
                  type="button"
                  onClick={() => setSelectedAsset(asset)}
                  className={`w-full text-left px-3.5 py-3 transition-colors flex flex-col gap-1 border-l-2 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#9ca3af] ${
                    isSelected
                      ? 'bg-[#1b1e24] border-l-[#eceef2]'
                      : 'hover:bg-[#181a1e] border-l-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#eceef2] truncate">
                      {asset.name}
                    </span>
                    {isCertified ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#6ee7b7] bg-[#13261d] border border-[#1f3d2e] px-1.5 py-0.5 rounded shrink-0">
                        <CheckCircle2 className="w-2.5 h-2.5" /> CERT
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-[#9ca3af] bg-[#1f2228] border border-[#2c3038] px-1.5 py-0.5 rounded shrink-0">
                        DRAFT
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-[#9ca3af] line-clamp-1">
                    {asset.description}
                  </p>

                  <div className="flex items-center gap-2 pt-0.5 text-[10px] text-[#6b7280] tabular-nums">
                    <span>{asset.total_columns} cols</span>
                    <span>·</span>
                    <span className="truncate">{asset.owner || 'Unassigned'}</span>
                    {hasPii && (
                      <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-medium text-[#fca5a5] bg-[#2b1414] border border-[#4a2020] px-1.5 py-0.5 rounded shrink-0">
                        <ShieldAlert className="w-2.5 h-2.5" /> {asset.pii_columns_count} PII
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Detail Pane */}
      <section className="flex-1 min-w-0 flex flex-col overflow-y-auto">
        {selectedAsset ? (
          <div className="p-5 sm:p-6 max-w-5xl w-full space-y-5">
            {/* Asset Header Card */}
            <div className="bg-[#181a1e] border border-[#2c3038] rounded p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-semibold font-mono text-[#eceef2] break-all">
                      {selectedAsset.name}
                    </h1>
                    {selectedAsset.certification_status === 'CERTIFIED' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-[#13261d] border border-[#1f3d2e] text-[#6ee7b7] px-2 py-0.5 rounded">
                        <CheckCircle2 className="w-3 h-3" /> Certified Asset
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-[#292011] border border-[#453418] text-[#fcd34d] px-2 py-0.5 rounded">
                        Draft / Uncertified
                      </span>
                    )}
                    {selectedAsset.pii_columns_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-[#2b1414] border border-[#4a2020] text-[#fca5a5] px-2 py-0.5 rounded tabular-nums">
                        <ShieldAlert className="w-3 h-3" /> {selectedAsset.pii_columns_count} PII Columns
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6b7280] font-mono mt-1 break-all">
                    {selectedAsset.asset_id}
                  </p>
                </div>

                {/* Measured Quality & Owner */}
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-[#6b7280] font-semibold">
                      Quality Score
                    </div>
                    <div
                      className={`text-base font-semibold font-mono tabular-nums ${
                        selectedAsset.quality_score !== null && selectedAsset.quality_score !== undefined
                          ? 'text-[#eceef2]'
                          : 'text-[#6b7280]'
                      }`}
                    >
                      {qualityDisplay}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-[#2c3038]" />
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-[#6b7280] font-semibold">
                      Owner
                    </div>
                    <div className="text-xs font-medium text-[#d1d5db] font-mono">
                      {selectedAsset.owner || 'null'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="mt-4 pt-4 border-t border-[#272a31]">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6b7280] mb-1">
                  Business Description
                </h3>
                <p className="text-sm text-[#d1d5db] leading-relaxed">
                  {selectedAsset.description}
                </p>
              </div>
            </div>

            {/* Governed MCP Context Simulation */}
            <div className="bg-[#181a1e] border border-[#2c3038] rounded p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#272a31]">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#9ca3af]" />
                  <h3 className="text-sm font-semibold text-[#eceef2]">
                    Governed MCP Context &amp; Role-Based Masking
                  </h3>
                </div>

                {/* Role Switcher */}
                <div className="flex items-center gap-1 bg-[#0f1012] p-1 border border-[#272a31] rounded">
                  <span className="text-[11px] text-[#6b7280] px-2 font-medium">Caller Role:</span>
                  <button
                    type="button"
                    onClick={() => setSimRole('ANALYST')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-sm font-medium border transition-colors focus-visible:outline-2 focus-visible:outline-[#9ca3af] ${
                      simRole === 'ANALYST'
                        ? 'bg-[#262a33] text-[#eceef2] border-[#3a3f4b]'
                        : 'text-[#9ca3af] border-transparent hover:text-[#eceef2]'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>ANALYST</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimRole('COMPLIANCE_STEWARD')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-sm font-medium border transition-colors focus-visible:outline-2 focus-visible:outline-[#9ca3af] ${
                      simRole === 'COMPLIANCE_STEWARD'
                        ? 'bg-[#292011] text-[#fcd34d] border-[#453418]'
                        : 'text-[#9ca3af] border-transparent hover:text-[#eceef2]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>STEWARD</span>
                  </button>
                </div>
              </div>

              <div className="mt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9ca3af] mb-2">
                  <span className="font-mono">
                    MCP get_asset_context(role=&quot;{simRole}&quot;)
                  </span>
                  {simRole === 'ANALYST' ? (
                    <span className="text-[#fca5a5] font-medium flex items-center gap-1">
                      <Lock className="w-3 h-3" /> POL-006 Redaction Active
                    </span>
                  ) : (
                    <span className="text-[#fcd34d] font-medium flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Privileged Steward View
                    </span>
                  )}
                </div>

                <div className="bg-[#0f1012] border border-[#272a31] rounded p-3 font-mono text-xs text-[#d1d5db] overflow-auto max-h-52">
                  {contextLoading ? (
                    <div className="text-[#6b7280]">Querying MCP protocol server...</div>
                  ) : contextError ? (
                    <div className="text-[#fca5a5]">{contextError}</div>
                  ) : effectiveAssetContext ? (
                    <pre className="whitespace-pre-wrap break-words">
                      {JSON.stringify(effectiveAssetContext, null, 2)}
                    </pre>
                  ) : (
                    <div className="text-[#6b7280]">Context unavailable.</div>
                  )}
                </div>
              </div>
            </div>

            {/* Column Schema Specification Table */}
            <div className="bg-[#181a1e] border border-[#2c3038] rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-[#272a31] flex items-center justify-between bg-[#141619]">
                <h3 className="text-sm font-semibold text-[#eceef2] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#9ca3af]" />
                  <span>Columns &amp; Governed Classification</span>
                </h3>
                <span className="text-xs text-[#6b7280] font-mono tabular-nums">
                  {displayColumns.length} / {selectedAsset.total_columns} columns
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#141619] border-b border-[#272a31] text-[#6b7280] uppercase tracking-wider font-semibold">
                      <th className="py-2.5 px-4 font-mono">Column Name</th>
                      <th className="py-2.5 px-4 font-mono">Type</th>
                      <th className="py-2.5 px-4">PII Classification</th>
                      <th className="py-2.5 px-4">Masking</th>
                      <th className="py-2.5 px-4">Governed Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#23262d]">
                    {displayColumns.map((col) => (
                      <tr key={col.column_asset_id} className="hover:bg-[#1f2228] transition-colors">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#eceef2]">
                          {col.column_name}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[#9ca3af]">
                          {col.data_type}
                        </td>
                        <td className="py-2.5 px-4">
                          {col.is_pii ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2b1414] text-[#fca5a5] border border-[#4a2020] font-medium text-[11px]">
                              <ShieldAlert className="w-3 h-3" /> {col.pii_type}
                            </span>
                          ) : (
                            <span className="text-[#6b7280] text-[11px]">Non-PII</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px]">
                          {col.is_masked ? (
                            <span className="text-[#fcd34d]">[MASKED]</span>
                          ) : (
                            <span className="text-[#6b7280]">Direct</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-[#d1d5db]">
                          {col.description}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-[#6b7280] text-sm p-6">
            Select an asset from the directory to inspect governed metadata.
          </div>
        )}
      </section>
    </div>
  );
};
