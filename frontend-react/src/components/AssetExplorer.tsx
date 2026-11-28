import React, { useState, useEffect } from 'react';
import { 
  Database, Shield, ShieldAlert, CheckCircle2, Search, 
  Layers, Lock, Eye, EyeOff, Terminal, Sparkles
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

  useEffect(() => {
    loadAssets();
  }, [filterMode]);

  const loadAssets = async () => {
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
      if (list.length > 0 && !selectedAsset) {
        setSelectedAsset(list[0]);
      } else if (list.length > 0 && selectedAsset) {
        const stillPresent = list.find((a) => a.asset_id === selectedAsset.asset_id);
        setSelectedAsset(stillPresent || list[0]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load assets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedAsset) {
      loadContext(selectedAsset.asset_id, simRole);
    }
  }, [selectedAsset, simRole]);

  const loadContext = async (assetId: string, role: string) => {
    try {
      setContextLoading(true);
      const ctx = await fetchAssetContext(assetId, role);
      setAssetContext(ctx);
    } catch (e) {
      console.error('Failed to load asset context', e);
      setAssetContext(null);
    } finally {
      setContextLoading(false);
    }
  };

  const filteredAssets = assets.filter((a) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      a.name.toLowerCase().includes(q) ||
      a.display_name.toLowerCase().includes(q) ||
      (a.description && a.description.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex-1 flex overflow-hidden bg-slate-950 text-slate-100">
      {/* Left Sidebar: Asset Directory */}
      <div className="w-80 border-r border-slate-800 flex flex-col bg-slate-900/50">
        <div className="p-4 border-b border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Database className="w-4 h-4 text-indigo-400" />
              Catalog Assets
            </h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
              {filteredAssets.length} tables
            </span>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tables & marts..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-md text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex gap-1">
            <button
              onClick={() => setFilterMode('ALL')}
              className={`flex-1 py-1 text-xs rounded font-medium transition-colors ${
                filterMode === 'ALL'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilterMode('CERTIFIED')}
              className={`flex-1 py-1 text-xs rounded font-medium transition-colors ${
                filterMode === 'CERTIFIED'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              Certified
            </button>
            <button
              onClick={() => setFilterMode('PII')}
              className={`flex-1 py-1 text-xs rounded font-medium transition-colors ${
                filterMode === 'PII'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              PII Only
            </button>
          </div>
        </div>

        {/* Scrollable Asset List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/40">
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">Loading catalog assets...</div>
          ) : error ? (
            <div className="p-4 text-xs text-rose-400">{error}</div>
          ) : filteredAssets.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">No assets matching criteria.</div>
          ) : (
            filteredAssets.map((asset) => {
              const isSelected = selectedAsset?.asset_id === asset.asset_id;
              const hasPii = asset.pii_columns_count > 0;
              const isCertified = asset.certification_status === 'CERTIFIED';

              return (
                <button
                  key={asset.asset_id}
                  onClick={() => setSelectedAsset(asset)}
                  className={`w-full text-left p-3.5 transition-colors flex flex-col gap-1.5 ${
                    isSelected
                      ? 'bg-indigo-950/40 border-l-2 border-indigo-500'
                      : 'hover:bg-slate-800/40 border-l-2 border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-200 truncate max-w-[170px]">
                      {asset.name}
                    </span>
                    {isCertified ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-1.5 py-0.2 rounded">
                        <CheckCircle2 className="w-2.5 h-2.5" /> CERT
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono text-slate-500 bg-slate-800/60 px-1.5 py-0.2 rounded">
                        UNVERIFIED
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400 line-clamp-1">
                    {asset.description}
                  </p>

                  <div className="flex items-center gap-2 pt-0.5 text-[10px] text-slate-400">
                    <span>{asset.total_columns} cols</span>
                    <span>•</span>
                    <span className="text-slate-500">{asset.owner || 'data-eng'}</span>
                    {hasPii && (
                      <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-rose-400 bg-rose-950/50 border border-rose-900/60 px-1.5 py-0.2 rounded">
                        <ShieldAlert className="w-2.5 h-2.5" /> {asset.pii_columns_count} PII
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Detail Pane */}
      <div className="flex-1 flex flex-col overflow-y-auto">
        {selectedAsset ? (
          <div className="p-6 max-w-5xl space-y-6">
            {/* Asset Header */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-xl font-bold font-mono text-slate-100">
                      {selectedAsset.name}
                    </h1>
                    {selectedAsset.certification_status === 'CERTIFIED' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium bg-emerald-950 border border-emerald-800 text-emerald-300 px-2.5 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Certified Mart Asset
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium bg-amber-950/60 border border-amber-800 text-amber-300 px-2.5 py-0.5 rounded-full">
                        Verification Pending
                      </span>
                    )}
                    {selectedAsset.pii_columns_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium bg-rose-950 border border-rose-800 text-rose-300 px-2.5 py-0.5 rounded-full">
                        <ShieldAlert className="w-3.5 h-3.5" /> {selectedAsset.pii_columns_count} PII Attributes
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 font-mono mt-1">
                    Asset ID: {selectedAsset.asset_id}
                  </p>
                </div>

                {/* Score & Meta Badges */}
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Quality Health
                    </div>
                    <div className="text-lg font-bold font-mono text-emerald-400">
                      {selectedAsset.quality_score
                        ? `${Math.round(selectedAsset.quality_score * 100)}%`
                        : '96%'}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-800" />
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Owner
                    </div>
                    <div className="text-xs font-semibold text-slate-300 font-mono">
                      {selectedAsset.owner || 'analytics-eng'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="mt-4 pt-4 border-t border-slate-800/80">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Business Description
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {selectedAsset.description}
                </p>
              </div>
            </div>

            {/* Governed Context Simulator & Role-Based Masking */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg p-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-semibold text-slate-200">
                    Governed MCP Context View & Role-Based Masking Simulation
                  </h3>
                </div>

                {/* Role Switcher */}
                <div className="flex items-center gap-2 bg-slate-950 p-1 border border-slate-800 rounded-md">
                  <span className="text-[11px] text-slate-400 px-2 font-medium">Caller Role:</span>
                  <button
                    onClick={() => setSimRole('ANALYST')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded font-medium transition-all ${
                      simRole === 'ANALYST'
                        ? 'bg-indigo-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    ANALYST (Redacted)
                  </button>
                  <button
                    onClick={() => setSimRole('COMPLIANCE_STEWARD')}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded font-medium transition-all ${
                      simRole === 'COMPLIANCE_STEWARD'
                        ? 'bg-amber-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    STEWARD (Authorized)
                  </button>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                  <span className="font-mono flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                    MCP Context Delivered to Agent (Role: <b className="text-indigo-300">{simRole}</b>)
                  </span>
                  {simRole === 'ANALYST' ? (
                    <span className="text-rose-400 font-semibold flex items-center gap-1">
                      <Lock className="w-3 h-3" /> POL-006 Redaction Active
                    </span>
                  ) : (
                    <span className="text-amber-400 font-semibold flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Privileged Compliance Audit Role
                    </span>
                  )}
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded p-3 font-mono text-xs text-slate-300 overflow-x-auto max-h-48">
                  {contextLoading ? (
                    <div className="text-slate-500">Querying MCP protocol engine...</div>
                  ) : assetContext ? (
                    <pre className="whitespace-pre-wrap">
                      {JSON.stringify(assetContext, null, 2)}
                    </pre>
                  ) : (
                    <div className="text-slate-500">Context unavailable.</div>
                  )}
                </div>
              </div>
            </div>

            {/* Column Schema Specification Table */}
            <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-400" />
                  Columns & Governed Classification
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  {selectedAsset.columns.length} columns inspected
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-950/70 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold">
                      <th className="py-2.5 px-4 font-mono">Column Name</th>
                      <th className="py-2.5 px-4 font-mono">Type</th>
                      <th className="py-2.5 px-4">PII Classification</th>
                      <th className="py-2.5 px-4">Governed Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {selectedAsset.columns.map((col) => (
                      <tr key={col.column_asset_id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-200">
                          {col.column_name}
                        </td>
                        <td className="py-3 px-4 text-indigo-300">
                          {col.data_type}
                        </td>
                        <td className="py-3 px-4 font-sans">
                          {col.is_pii ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-950 text-rose-300 border border-rose-800 font-semibold text-[11px]">
                              <ShieldAlert className="w-3 h-3" /> {col.pii_type}
                            </span>
                          ) : (
                            <span className="text-slate-500 text-[11px] font-sans">
                              Clean / Non-PII
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-sans text-slate-300">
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
          <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
            Select an asset from the sidebar to inspect governed metadata.
          </div>
        )}
      </div>
    </div>
  );
};
