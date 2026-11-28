import type { AssetSummary, AssetContextResponse, Proposal, HealthStatus } from './types';

const API_BASE = '/api';

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error(`Health check failed: ${res.statusText}`);
  return res.json();
}

export async function fetchAssets(query?: string, piiOnly: boolean = false): Promise<{ total: number; assets: AssetSummary[] }> {
  const params = new URLSearchParams();
  if (query) params.set('query', query);
  if (piiOnly) params.set('pii_only', 'true');
  const res = await fetch(`${API_BASE}/assets?${params.toString()}`);
  if (!res.ok) throw new Error(`Failed to fetch assets: ${res.statusText}`);
  return res.json();
}

export async function fetchAssetContext(assetId: string, role: string = 'ANALYST'): Promise<AssetContextResponse> {
  const res = await fetch(`${API_BASE}/assets/${encodeURIComponent(assetId)}/context?role=${encodeURIComponent(role)}`);
  if (!res.ok) throw new Error(`Failed to fetch asset context: ${res.statusText}`);
  return res.json();
}

export async function fetchApprovalQueue(): Promise<{ pending_count: number; queue: Proposal[] }> {
  const res = await fetch(`${API_BASE}/approval-queue`);
  if (!res.ok) throw new Error(`Failed to fetch approval queue: ${res.statusText}`);
  return res.json();
}

export async function reviewProposal(
  proposalId: string,
  decision: 'APPROVED' | 'REJECTED',
  notes: string,
  stewardToken: string = 'steward-demo-secure',
  stewardName: string = 'ComplianceSteward'
): Promise<{ status: string; proposal: Proposal }> {
  const res = await fetch(`${API_BASE}/approval-queue/${encodeURIComponent(proposalId)}/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Steward-Token': stewardToken,
    },
    body: JSON.stringify({
      decision,
      notes,
      steward_token: stewardToken,
      steward_name: stewardName,
    }),
  });

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(errorBody.detail || `Review action failed with status ${res.status}`);
  }

  return res.json();
}
