import React, { useState, useEffect } from 'react';
import {
  Database,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Layers,
} from 'lucide-react';
import { AssetExplorer } from './components/AssetExplorer';
import { ApprovalQueue } from './components/ApprovalQueue';
import { fetchHealth, fetchApprovalQueue } from './api';
import type { HealthStatus } from './types';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'assets' | 'queue'>('assets');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    const checkState = async () => {
      try {
        const h = await fetchHealth();
        if (active) {
          setHealth(h);
          setHealthError(false);
        }
      } catch {
        if (active) setHealthError(true);
      }

      try {
        const q = await fetchApprovalQueue();
        if (active) setPendingCount(q.pending_count);
      } catch {
        if (active) setPendingCount(null);
      }
    };

    checkState();
    const interval = setInterval(checkState, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0f1012] text-[#eceef2] overflow-hidden">
      {/* Top Application Header (Solid Matte Finish) */}
      <header className="h-13 border-b border-[#272a31] bg-[#141619] px-4 sm:px-5 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4 sm:gap-6 min-w-0">
          {/* Geometric Matte Brand Mark */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded bg-[#1f2228] border border-[#323640] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-[#eceef2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm tracking-tight text-[#eceef2] font-mono truncate">
                  ContextForge
                </span>
                <span className="hidden sm:inline-block text-[10px] uppercase font-medium tracking-wider px-1.5 py-0.5 rounded bg-[#1f2228] text-[#9ca3af] border border-[#2c3038]">
                  Console
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-[#6b7280] truncate">
                Governed Metadata &amp; Context Platform
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav
            aria-label="Primary sections"
            className="flex items-center gap-1 bg-[#0f1012] p-1 border border-[#272a31] rounded"
          >
            <button
              type="button"
              onClick={() => setActiveTab('assets')}
              aria-current={activeTab === 'assets' ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-[#9ca3af] ${
                activeTab === 'assets'
                  ? 'bg-[#262a33] text-[#eceef2] border border-[#3a3f4b]'
                  : 'text-[#9ca3af] hover:text-[#eceef2] hover:bg-[#181a1e] border border-transparent'
              }`}
            >
              <Database className="w-3.5 h-3.5 shrink-0" />
              <span>Asset Explorer</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              aria-current={activeTab === 'queue' ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-[#9ca3af] ${
                activeTab === 'queue'
                  ? 'bg-[#262a33] text-[#eceef2] border border-[#3a3f4b]'
                  : 'text-[#9ca3af] hover:text-[#eceef2] hover:bg-[#181a1e] border border-transparent'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Approval Queue</span>
              {pendingCount !== null && pendingCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-semibold tabular-nums rounded bg-[#292011] text-[#fcd34d] border border-[#453418]">
                  {pendingCount}
                </span>
              )}
            </button>
          </nav>
        </div>

        {/* Right Status Indicator & Classic Console Link */}
        <div className="flex items-center gap-3 text-xs shrink-0">
          {healthError ? (
            <div className="hidden md:flex items-center gap-1.5 bg-[#2b1414] px-2.5 py-1 rounded border border-[#4a2020] font-mono text-[11px] text-[#fca5a5]">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>API Unavailable</span>
            </div>
          ) : (
            health && (
              <div className="hidden lg:flex items-center gap-3 bg-[#0f1012] px-3 py-1 rounded border border-[#272a31] font-mono text-[11px] tabular-nums">
                <div className="flex items-center gap-1.5 text-[#9ca3af]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      health.db_healthy ? 'bg-[#2e9e66]' : 'bg-[#c94a4a]'
                    }`}
                  />
                  <span>
                    DuckDB ({health.db_latency_ms !== null ? `${health.db_latency_ms}ms` : 'null'})
                  </span>
                </div>
                <span className="text-[#2c3038]">|</span>
                <div className="flex items-center gap-1.5 text-[#9ca3af]">
                  <CheckCircle2
                    className={`w-3 h-3 ${
                      health.audit_chain_verified ? 'text-[#2e9e66]' : 'text-[#c94a4a]'
                    }`}
                  />
                  <span>Audit: {health.audit_chain_length} blocks</span>
                </div>
              </div>
            )
          )}

          <a
            href="/"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1f2228] hover:bg-[#272b33] text-[#d1d5db] hover:text-[#eceef2] rounded text-xs font-medium transition-colors border border-[#2c3038] focus-visible:outline-2 focus-visible:outline-[#9ca3af]"
            title="Switch to full 8-view classic governance console"
          >
            <span>Classic Console</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </header>

      {/* Main Tab View */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {activeTab === 'assets' ? (
          <AssetExplorer />
        ) : (
          <ApprovalQueue onQueueUpdated={(count) => setPendingCount(count)} />
        )}
      </main>
    </div>
  );
};

export default App;
