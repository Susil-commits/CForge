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
  governance_tier?: string;
  owner?: string;
  certification_status?: string;
  quality_score?: number;
  role_view?: string;
  pii_redacted?: boolean;
  columns?: Array<{
    column_name: string;
    data_type: string;
    description: string;
    is_pii: boolean;
    pii_type: string;
    is_masked: boolean;
    sample_values?: string[];
  }>;
  upstream_lineage?: string[];
  downstream_lineage?: string[];
  glossary_terms?: string[];
  raw_schema?: string;
}

export interface ProposalPayload {
  is_pii?: boolean;
  pii_type?: string;
  confidence?: number;
  description?: string;
  [key: string]: unknown;
}

export interface Proposal {
  proposal_id: string;
  asset_id: string;
  change_type: string;
  proposed_by: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  created_at: string;
  payload: ProposalPayload;
  policy_violations?: string[];
  steward_name?: string | null;
  reviewed_at?: string | null;
  reviewer_notes?: string | null;
}

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  storage_engine: string;
  architecture: string;
  cloud_backend: string;
  db_healthy: boolean;
  db_latency_ms: number;
  audit_chain_verified: boolean;
  audit_chain_length: number;
}
