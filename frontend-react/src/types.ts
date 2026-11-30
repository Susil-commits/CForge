export interface ColumnMeta {
  column_asset_id: string;
  column_name: string;
  description: string;
  data_type: string;
  is_pii: boolean;
  pii_type: string;
  is_masked?: boolean;
  masking_policy?: string | null;
}

export interface AssetSummary {
  asset_id: string;
  name: string;
  display_name: string;
  description: string;
  owner: string | null;
  certification_status: string;
  quality_score: number | null;
  version: number;
  total_columns: number;
  pii_columns_count: number;
  pii_columns: ColumnMeta[];
  columns: ColumnMeta[];
}

export interface AssetContextResponse {
  asset_id: string;
  name: string;
  description?: string;
  owner?: string;
  certification_status?: string;
  quality_score?: number | null;
  caller_role?: string;
  columns?: Array<{
    column_asset_id: string;
    column_name: string;
    data_type: string;
    description: string;
    is_pii: boolean;
    pii_type: string;
    is_masked: boolean;
    masking_policy?: string | null;
  }>;
  tags?: Array<{
    name: string;
    value: string | null;
    confidence: number | null;
    source: string;
    reason: string | null;
  }>;
}

export interface ProposalPayload {
  is_pii?: boolean;
  pii_type?: string;
  confidence?: number | null;
  description?: string;
  [key: string]: unknown;
}

export interface PolicyEvaluationSummary {
  passed: boolean;
  can_write: boolean;
  requires_approval: boolean;
  approval_reasons?: string[];
  violations?: Array<{
    policy_id: string;
    policy_name: string;
    severity: string;
    message: string;
    blocked: boolean;
  }>;
  policies_checked_count?: number;
}

export interface Proposal {
  proposal_id: string;
  asset_id: string;
  change_type: string;
  proposed_by: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'AUTO_APPROVED';
  created_at: string;
  payload: ProposalPayload;
  evaluation?: PolicyEvaluationSummary | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_notes?: string | null;
}

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  storage_engine: string;
  architecture: string;
  cloud_backend: string;
  db_healthy: boolean;
  db_latency_ms: number | null;
  db_error?: string | null;
  audit_chain_verified: boolean;
  audit_chain_length: number;
}
