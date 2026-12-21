import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Key,
  RefreshCw,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { Proposal } from '../types';
import { fetchApprovalQueue, reviewProposal } from '../api';

interface ApprovalQueueProps {
  onQueueUpdated?: (pendingCount: number) => void;
}

export const ApprovalQueue: React.FC<ApprovalQueueProps> = ({ onQueueUpdated }) => {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Steward Auth State
  const [stewardToken, setStewardToken] = useState('steward-demo-secure');
  const [showToken, setShowToken] = useState(false);
  const [stewardName, setStewardName] = useState('ComplianceSteward');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchApprovalQueue();
      const q = data.queue || [];
      setProposals(q);
      onQueueUpdated?.(data.pending_count ?? q.length);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load approval queue');
    } finally {
      setLoading(false);
    }
  }, [onQueueUpdated]);

  useEffect(() => {
    let active = true;
    fetchApprovalQueue()
      .then((data) => {
        if (!active) return;
        const q = data.queue || [];
        setProposals(q);
        setError(null);
        onQueueUpdated?.(data.pending_count ?? q.length);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load approval queue');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onQueueUpdated]);

  const handleDecision = async (proposalId: string, decision: 'APPROVE' | 'REJECT') => {
    try {
      setProcessingId(proposalId);
      setActionBanner(null);
      const note =
        reviewNotes[proposalId]?.trim() ||
        `Decision recorded by ${stewardName.trim() || 'ComplianceSteward'} via Console`;
      await reviewProposal(proposalId, decision, note, stewardToken, stewardName);

      setActionBanner({
        kind: 'ok',
        text: `Proposal ${proposalId.slice(0, 8)}… ${decision === 'APPROVE' ? 'approved and committed' : 'rejected'}.`,
      });
      await loadQueue();
    } catch (err: unknown) {
      setActionBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Review action failed.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-y-auto bg-[#0f1012] text-[#eceef2] p-5 sm:p-6">
      <div className="max-w-5xl mx-auto w-full space-y-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-[#181a1e] border border-[#2c3038] rounded p-5">
          <div>
            <h1 className="text-lg font-semibold flex items-center gap-2 text-[#eceef2]">
              <ShieldCheck className="w-5 h-5 text-[#9ca3af]" />
              <span>Steward Approval Queue</span>
            </h1>
            <p className="text-xs text-[#9ca3af] mt-1">
              Human-in-the-loop gate for policy-flagged PII classifications, schema mutations, and certification updates.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs px-2.5 py-1 bg-[#1f2228] border border-[#2c3038] text-[#d1d5db] rounded font-mono tabular-nums">
              {proposals.length} pending
            </span>
            <button
              type="button"
              onClick={loadQueue}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1f2228] hover:bg-[#272b33] border border-[#2c3038] text-[#eceef2] text-xs font-medium rounded transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#9ca3af]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Steward Credential Bar */}
        <div className="bg-[#141619] border border-[#272a31] rounded p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-[#d1d5db]">
            <Key className="w-4 h-4 text-[#9ca3af]" />
            <span className="font-semibold">Steward Credentials</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <label htmlFor="react-steward-token" className="text-[#9ca3af] font-mono">
                Token:
              </label>
              <div className="flex items-center bg-[#0f1012] border border-[#2c3038] rounded focus-within:border-[#4b5160]">
                <input
                  id="react-steward-token"
                  type={showToken ? 'text' : 'password'}
                  value={stewardToken}
                  onChange={(e) => setStewardToken(e.target.value)}
                  placeholder="Optional steward token..."
                  className="bg-transparent px-2.5 py-1 text-[#eceef2] font-mono text-xs w-44 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showToken ? 'Hide steward token' : 'Show steward token'}
                  onClick={() => setShowToken((v) => !v)}
                  className="px-2 py-1 text-[#6b7280] hover:text-[#eceef2]"
                >
                  {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="react-steward-name" className="text-[#9ca3af] font-mono">
                Steward:
              </label>
              <input
                id="react-steward-name"
                type="text"
                value={stewardName}
                onChange={(e) => setStewardName(e.target.value)}
                className="bg-[#0f1012] border border-[#2c3038] rounded px-2.5 py-1 text-[#eceef2] font-mono text-xs w-36 focus:outline-none focus:border-[#4b5160]"
              />
            </div>

            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6ee7b7] bg-[#13261d] border border-[#1f3d2e] px-2 py-0.5 rounded">
              <Lock className="w-3 h-3" /> POL-002 Active
            </span>
          </div>
        </div>

        {/* Inline Feedback Banner */}
        {actionBanner && (
          <div
            role="status"
            className={`px-4 py-2.5 rounded border text-xs flex items-center justify-between ${
              actionBanner.kind === 'ok'
                ? 'bg-[#13261d] border-[#1f3d2e] text-[#6ee7b7]'
                : 'bg-[#2b1414] border-[#4a2020] text-[#fca5a5]'
            }`}
          >
            <div className="flex items-center gap-2">
              {actionBanner.kind === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{actionBanner.text}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setActionBanner(null)}
              className="px-1.5 py-0.5 rounded hover:bg-black/20"
            >
              ✕
            </button>
          </div>
        )}

        {/* Proposals List */}
        {loading ? (
          <div className="p-10 text-center text-sm text-[#6b7280] bg-[#181a1e] border border-[#2c3038] rounded">
            Loading pending proposals...
          </div>
        ) : error ? (
          <div className="p-4 text-xs text-[#fca5a5] bg-[#2b1414] border border-[#4a2020] rounded flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadQueue}
              className="px-2.5 py-1 rounded bg-[#1f2228] border border-[#2c3038] text-[#eceef2]"
            >
              Retry
            </button>
          </div>
        ) : proposals.length === 0 ? (
          <div className="bg-[#181a1e] border border-[#2c3038] rounded p-10 text-center space-y-2.5">
            <CheckCircle className="w-9 h-9 text-[#2e9e66] mx-auto" />
            <h3 className="text-sm font-semibold text-[#eceef2]">Approval Queue Clear</h3>
            <p className="text-xs text-[#9ca3af] max-w-md mx-auto">
              All pending pipeline and agent proposals have been reviewed and recorded in the SHA-256 audit chain.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {proposals.map((item) => {
              const isPiiTag = Boolean(item.payload.is_pii) || item.change_type === 'ADD_TAG';
              const confVal = item.payload.confidence;
              const confidenceDisplay =
                confVal !== null && confVal !== undefined ? `${Math.round(confVal * 100)}%` : 'null';
              const approvalReasons = item.evaluation?.approval_reasons ?? [];
              const violations = item.evaluation?.violations ?? [];
              const isBusy = processingId === item.proposal_id;

              return (
                <article
                  key={item.proposal_id}
                  className="bg-[#181a1e] border border-[#2c3038] rounded p-5 space-y-4"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#272a31]">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#eceef2] break-all">
                          {item.proposal_id}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-[#1f2228] border border-[#2c3038] text-[#d1d5db] uppercase">
                          {item.change_type}
                        </span>
                        {isPiiTag && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#2b1414] text-[#fca5a5] border border-[#4a2020]">
                            PII Gate
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#9ca3af] font-mono break-all">
                        Target: <span className="text-[#eceef2] font-medium">{item.asset_id}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 text-xs shrink-0 tabular-nums">
                      <span className="flex items-center gap-1 text-[#9ca3af] font-mono">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(item.created_at).toLocaleTimeString()}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-mono bg-[#1f2228] text-[#d1d5db] border border-[#2c3038]">
                        Confidence: {confidenceDisplay}
                      </span>
                    </div>
                  </div>

                  {/* Payload & Policy Evaluation */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#0f1012] border border-[#272a31] rounded p-3 text-xs space-y-2 min-w-0">
                      <div className="text-[#6b7280] font-semibold text-[11px] uppercase tracking-wider">
                        Proposed Payload
                      </div>
                      <pre className="font-mono text-[#d1d5db] overflow-x-auto text-[11px] bg-[#141619] border border-[#23262d] p-2.5 rounded">
                        {JSON.stringify(item.payload, null, 2)}
                      </pre>
                      <div className="text-[11px] text-[#9ca3af]">
                        Proposed by: <span className="text-[#eceef2] font-mono">{item.proposed_by}</span>
                      </div>
                    </div>

                    <div className="bg-[#0f1012] border border-[#272a31] rounded p-3 text-xs space-y-2 flex flex-col justify-between min-w-0">
                      <div>
                        <div className="text-[#6b7280] font-semibold text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#c28a26]" />
                          <span>Policy Gate Reasons</span>
                        </div>
                        <ul className="mt-2 space-y-1.5 text-[11px] text-[#d1d5db]">
                          {approvalReasons.length > 0 ? (
                            approvalReasons.map((reason, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="text-[#c28a26] font-bold">•</span>
                                <span>{reason}</span>
                              </li>
                            ))
                          ) : (
                            <li className="text-[#9ca3af]">Routed for human steward sign-off.</li>
                          )}
                          {violations.map((v, idx) => (
                            <li key={`v-${idx}`} className="flex items-start gap-1.5 text-[#fca5a5]">
                              <span className="font-bold">!</span>
                              <span>
                                <b>{v.policy_id}:</b> {v.message}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-2 border-t border-[#23262d] text-[10px] text-[#6b7280] font-mono">
                        Audit Log: SHA-256 hash-chained on decision
                      </div>
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="pt-3 border-t border-[#272a31] flex flex-wrap items-center justify-between gap-3">
                    <input
                      type="text"
                      aria-label={`Reviewer note for ${item.asset_id}`}
                      placeholder="Add reviewer justification or audit note..."
                      value={reviewNotes[item.proposal_id] || ''}
                      onChange={(e) =>
                        setReviewNotes({ ...reviewNotes, [item.proposal_id]: e.target.value })
                      }
                      className="flex-1 min-w-[200px] bg-[#0f1012] border border-[#2c3038] rounded px-3 py-1.5 text-xs text-[#eceef2] placeholder-[#6b7280] focus:outline-none focus:border-[#4b5160]"
                    />

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDecision(item.proposal_id, 'REJECT')}
                        disabled={isBusy}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2b1414] hover:bg-[#3a1b1b] border border-[#4a2020] text-[#fca5a5] text-xs font-medium rounded transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#9ca3af]"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Processing...' : 'Reject'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDecision(item.proposal_id, 'APPROVE')}
                        disabled={isBusy}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-[#e5e7eb] hover:bg-[#d1d5db] border border-[#e5e7eb] text-[#0f1012] text-xs font-semibold rounded transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#9ca3af]"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Committing...' : 'Approve & Commit'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
