import React, { useState, useEffect } from 'react';
import { 
  CheckCircle, XCircle, AlertTriangle, ShieldCheck, Clock, 
  Key, RefreshCw, CheckCircle2, Lock
} from 'lucide-react';
import type { Proposal } from '../types';
import { fetchApprovalQueue, reviewProposal } from '../api';

export const ApprovalQueue: React.FC = () => {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Steward Auth State
  const [stewardToken, setStewardToken] = useState('steward-demo-secure');
  const [stewardName, setStewardName] = useState('ComplianceSteward');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  useEffect(() => {
    loadQueue();
  }, []);

  const loadQueue = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchApprovalQueue();
      setProposals(data.queue || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load approval queue');
    } finally {
      setLoading(false);
    }
  };

  const handleDecision = async (proposalId: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      setProcessingId(proposalId);
      setActionMessage(null);
      const note = reviewNotes[proposalId] || `Decision recorded by ${stewardName} via React Console`;
      await reviewProposal(proposalId, decision, note, stewardToken, stewardName);
      
      setActionMessage(`Proposal ${proposalId} successfully ${decision.toLowerCase()}!`);
      // Reload queue
      await loadQueue();
    } catch (err: unknown) {
      alert(`Action failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto bg-slate-950 text-slate-100 p-6">
      <div className="max-w-5xl mx-auto w-full space-y-6">
        {/* Top Header & Steward Auth Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-lg p-5">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2.5 text-slate-100">
              <ShieldCheck className="w-5 h-5 text-indigo-400" />
              Human-in-the-Loop Steward Approval Queue
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Governed gatekeeper for agent-proposed PII classifications, schema mutations, and data certification.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs px-3 py-1 bg-indigo-950/80 border border-indigo-800 text-indigo-300 rounded-full font-mono font-semibold">
              {proposals.length} Proposals Pending Review
            </span>
            <button
              onClick={loadQueue}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Steward Security Credential Input */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Key className="w-4 h-4 text-amber-400" />
            <span className="font-semibold">Steward Security Credentials:</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-mono">Token:</span>
              <input
                type="password"
                value={stewardToken}
                onChange={(e) => setStewardToken(e.target.value)}
                placeholder="Enter steward secret token..."
                className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-slate-200 font-mono text-xs w-48 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-mono">Steward:</span>
              <input
                type="text"
                value={stewardName}
                onChange={(e) => setStewardName(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-slate-200 font-mono text-xs w-36 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded">
              <Lock className="w-3 h-3" /> POL-002 Enforced
            </span>
          </div>
        </div>

        {/* Success Alert Banner */}
        {actionMessage && (
          <div className="bg-emerald-950/60 border border-emerald-800 text-emerald-300 px-4 py-2.5 rounded-md text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{actionMessage}</span>
            </div>
            <button onClick={() => setActionMessage(null)} className="text-emerald-400 hover:text-white">✕</button>
          </div>
        )}

        {/* Proposals List */}
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading pending proposals...</div>
        ) : error ? (
          <div className="p-4 text-xs text-rose-400 bg-rose-950/30 border border-rose-900 rounded-lg">{error}</div>
        ) : proposals.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-12 text-center space-y-3">
            <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto" />
            <h3 className="text-base font-semibold text-slate-200">Approval Queue Clean</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              All agent proposals have been reviewed and audited. No pending PII classifications or certification requests require action.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {proposals.map((item) => {
              const isPiiTag = item.payload.is_pii || item.change_type === 'ADD_TAG';
              const confidence = item.payload.confidence !== undefined 
                ? `${Math.round(item.payload.confidence * 100)}%` 
                : null;

              return (
                <div
                  key={item.proposal_id}
                  className="bg-slate-900 border border-slate-800 rounded-lg p-5 space-y-4 shadow-sm"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800/80">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-indigo-300">
                          {item.proposal_id}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-800 text-slate-300 uppercase">
                          {item.change_type}
                        </span>
                        {isPiiTag && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-950 text-rose-300 border border-rose-800">
                            PII Classification Gate
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 font-mono">
                        Target Asset: <span className="text-slate-200 font-semibold">{item.asset_id}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="flex items-center gap-1 text-slate-400 font-mono">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(item.created_at).toLocaleTimeString()}
                      </span>
                      {confidence && (
                        <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-indigo-950 text-indigo-300 border border-indigo-800">
                          Confidence: {confidence}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Proposal Details & Policy Triggers */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-950 border border-slate-800/80 rounded p-3 text-xs space-y-2">
                      <div className="text-slate-400 font-semibold text-[11px] uppercase tracking-wider">
                        Proposed Changes (Payload)
                      </div>
                      <pre className="font-mono text-slate-300 overflow-x-auto text-[11px] bg-slate-900/60 p-2 rounded">
                        {JSON.stringify(item.payload, null, 2)}
                      </pre>
                      <div className="text-[11px] text-slate-400">
                        Proposed by agent: <b className="text-slate-200 font-mono">{item.proposed_by}</b>
                      </div>
                    </div>

                    <div className="bg-slate-950 border border-slate-800/80 rounded p-3 text-xs space-y-2 flex flex-col justify-between">
                      <div>
                        <div className="text-slate-400 font-semibold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                          Governance Policy Citations
                        </div>
                        <ul className="mt-2 space-y-1.5 text-[11px] text-slate-300">
                          <li className="flex items-start gap-1.5">
                            <span className="text-amber-400 font-bold">•</span>
                            <span><b>POL-002:</b> Autonomous PII tagging requires compliance steward sign-off before catalog commitment.</span>
                          </li>
                          <li className="flex items-start gap-1.5">
                            <span className="text-indigo-400 font-bold">•</span>
                            <span><b>POL-006:</b> Upon approval, column sensitivity escalates to RESTRICTED and downstream access is redacted.</span>
                          </li>
                        </ul>
                      </div>

                      <div className="pt-2 border-t border-slate-800/60 text-[10px] text-slate-500 font-mono">
                        Audit Trail Record: Signed via Cryptographic SHA-256 Chain
                      </div>
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="text"
                      placeholder="Add reviewer justification or audit note..."
                      value={reviewNotes[item.proposal_id] || ''}
                      onChange={(e) =>
                        setReviewNotes({ ...reviewNotes, [item.proposal_id]: e.target.value })
                      }
                      className="flex-1 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDecision(item.proposal_id, 'REJECTED')}
                        disabled={processingId === item.proposal_id}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 text-xs font-semibold rounded transition-colors disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>

                      <button
                        onClick={() => handleDecision(item.proposal_id, 'APPROVED')}
                        disabled={processingId === item.proposal_id}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded shadow transition-colors disabled:opacity-50"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        Approve & Commit
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
