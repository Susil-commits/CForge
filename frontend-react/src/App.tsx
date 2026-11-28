import React, { useState, useEffect } from 'react';
import { 
  Database, ShieldCheck, ExternalLink, Sparkles, CheckCircle2 
} from 'lucide-react';
import { AssetExplorer } from './components/AssetExplorer';
import { ApprovalQueue } from './components/ApprovalQueue';
import { fetchHealth, fetchApprovalQueue } from './api';
import type { HealthStatus } from './types';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'assets' | 'queue'>('assets');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);

  useEffect(() => {
    // Poll health and queue count
    const checkState = async () => {
      try {
        const h = await fetchHealth();
        setHealth(h);
      } catch (e) {
        console.error('Health check failed', e);
      }

      try {
        const q = await fetchApprovalQueue();
        setPendingCount(q.pending_count);
      } catch (e) {
        console.error('Queue check failed', e);
      }
    };

    checkState();
    const interval = setInterval(checkState, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Application Header */}
      <header className="h-14 border-b border-slate-800 bg-slate-900/90 backdrop-blur px-5 flex items-center justify-between shrink-0 select-none">
        {/* Brand Logo & Title */}
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight text-white font-mono">
                  ContextForge
                </span>
                <span className="text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.2 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/80">
                  React Console
                </span>
              </div>
              <p className="text-[10px] text-slate-400">
                Governed Metadata & Context Engine
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-slate-950/80 p-1 border border-slate-800 rounded-lg">
            <button
              onClick={() => setActiveTab('assets')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-all ${
                activeTab === 'assets'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              Asset Explorer
            </button>

            <button
              onClick={() => setActiveTab('queue')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-all relative ${
                activeTab === 'queue'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Approval Queue
              {pendingCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full bg-rose-600 text-white ml-0.5 animate-pulse">
                  {pendingCount}
                </span>
              )}
            </button>
          </nav>
        </div>

        {/* Right Status Indicator & Classic Console Link */}
        <div className="flex items-center gap-4 text-xs">
          {health && (
            <div className="hidden lg:flex items-center gap-3 bg-slate-950 px-3 py-1 rounded-md border border-slate-800 font-mono text-[11px]">
              <div className="flex items-center gap-1.5 text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Engine: DuckDB Embedded ({health.db_latency_ms}ms)</span>
              </div>
              <span className="text-slate-600">|</span>
              <div className="flex items-center gap-1 text-slate-300">
                <CheckCircle2 className="w-3 h-3 text-indigo-400" />
                <span>Audit Chain: {health.audit_chain_length} Blocks</span>
              </div>
            </div>
          )}

          <a
            href="/"
            className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded text-xs transition-colors border border-slate-700"
            title="Switch to original 4-screen vanilla console"
          >
            <span>Vanilla UI</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </header>

      {/* Main Tab View */}
      <main className="flex-1 flex overflow-hidden">
        {activeTab === 'assets' ? <AssetExplorer /> : <ApprovalQueue />}
      </main>
    </div>
  );
};

export default App;
