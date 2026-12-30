/**
 * Exact TypeScript mappings aligned with server.ts, database/db.ts,
 * and Project 131 (project131_dev) JSON report outputs.
 */

export type PageId =
  | "overview"
  | "upload"
  | "metrics"
  | "graph"
  | "quality"
  | "security"
  | "risk"
  | "impact"
  | "refactoring"
  | "settings";

export interface HealthStatus {
  status: string;
  gateway: string;
  mode: "local_python" | "remote_fastapi";
  python_version?: string;
  python_executable?: string;
  engine_dir?: string;
  engine_available?: boolean;
  python_available?: boolean;
  ruff_available: boolean;
  bandit_available: boolean;
  git_available?: boolean;
  gemini_available: boolean;
  max_upload_mb?: number;
  allow_local_paths?: boolean;
  patches_applied_in_dev?: string[];
  error?: { code: string; message: string };
}

export interface DependencyEdge {
  source: string;
  target: string;
}

export interface DependencyGraph {
  nodes: string[];
  edges: DependencyEdge[];
}

export interface CochangePair {
  file_a: string;
  file_b: string;
  cochange_count: number;
}

export type GitHistoryResult =
  | {
      status: "completed";
      method: "git_commit_pairwise_cochange";
      repository: string;
      commit_count: number;
      max_commits: number;
      min_cochange_count: number;
      cochange_pair_count: number;
      cochange_pairs: CochangePair[];
      interpretation: string;
    }
  | {
      status: "unavailable";
      reason: string;
    };

export interface ChangeImpactResult {
  method: "reverse_dependency_traversal";
  changed_module: string;
  direct_dependents: string[];
  transitive_dependents: string[];
  impacted_modules: string[];
  impact_count: number;
  interpretation: string;
}

export interface DependencyCycleGroup {
  modules: string[];
  size: number;
  type: "self_loop" | "circular_dependency_group";
}

export interface DependencyCyclesResult {
  method: "tarjan_strongly_connected_components";
  cycle_group_count: number;
  cycles: DependencyCycleGroup[];
  interpretation: string;
}

export interface GraphMetrics {
  node_count: number;
  edge_count: number;
  in_degree: Record<string, number>;
  out_degree: Record<string, number>;
  isolated_nodes: string[];
}

export interface FileCodeMetrics {
  file: string;
  lines_of_code: number;
  function_count: number;
  class_count: number;
  import_count: number;
}

export interface ParseErrorItem {
  file: string;
  error: string;
}

export type ToolStatus =
  | "completed"
  | "unavailable"
  | "not_applicable"
  | "timeout"
  | "error";

export interface RuffFinding {
  code?: string;
  message?: string;
  filename?: string;
  location?: { row: number; column: number };
  end_location?: { row: number; column: number };
  url?: string;
  fix?: unknown;
  [key: string]: unknown;
}

export interface BanditFinding {
  code?: string;
  filename?: string;
  issue_confidence?: string;
  issue_severity?: string;
  issue_text?: string;
  line_number?: number;
  test_id?: string;
  test_name?: string;
  more_info?: string;
  [key: string]: unknown;
}

export interface StaticToolResult<TFinding> {
  status: ToolStatus;
  exit_code?: number;
  findings: TFinding[];
  summary?: Record<string, unknown>;
  error?: string;
}

export interface StaticAnalysisResult {
  ruff: StaticToolResult<RuffFinding>;
  bandit: StaticToolResult<BanditFinding>;
}

export interface StructuralRiskIndicator {
  type: string;
  description: string;
}

export interface StructuralRiskFinding {
  file: string;
  in_degree: number;
  out_degree: number;
  lines_of_code: number;
  indicators: StructuralRiskIndicator[];
}

export interface StructuralRiskResult {
  method: "rule_based_structural_indicators";
  thresholds: {
    high_in_degree: number;
    high_out_degree: number;
    large_source_file_lines: number;
  };
  finding_count: number;
  findings: StructuralRiskFinding[];
  interpretation: string;
}

export interface RiskEvidenceItem {
  type: string;
  description: string;
}

export interface RiskBaselineModule {
  file: string;
  review_score: number;
  maximum_score: number;
  review_priority: "low" | "medium" | "high";
  evidence: RiskEvidenceItem[];
}

export interface RiskBaselineResult {
  method: "transparent_rule_based_review_baseline";
  label: "review_priority_not_defect_probability";
  module_count: number;
  results: RiskBaselineModule[];
  interpretation: string;
}

export interface RefactoringRecommendation {
  file: string;
  type: string;
  priority: "low" | "medium" | "high";
  evidence: Record<string, number | string>;
  reason: string;
  recommendation: string;
}

export interface RefactoringRecommendationsResult {
  method: "rule_based_refactoring_recommendations";
  recommendation_count: number;
  recommendations: RefactoringRecommendation[];
  interpretation: string;
}

export interface Project131Report {
  repository: string;
  python_file_count: number;
  dependency_graph: DependencyGraph;
  git_history: GitHistoryResult;
  change_impact: ChangeImpactResult | null;
  dependency_cycles: DependencyCyclesResult;
  graph_metrics: GraphMetrics;
  code_metrics: FileCodeMetrics[];
  parse_errors: ParseErrorItem[];
  static_analysis: StaticAnalysisResult;
  structural_risk: StructuralRiskResult;
  risk_baseline: RiskBaselineResult;
  refactoring_recommendations: RefactoringRecommendationsResult;
  prefix_features: Record<string, unknown> | null;
}

export interface AnalysisSummary {
  id: string;
  repository_name: string;
  source_type: "zip" | "sample" | "local_git";
  engine_mode: "local_python" | "remote_fastapi";
  python_version: string;
  python_file_count: number;
  node_count: number;
  edge_count: number;
  cycle_group_count: number;
  high_priority_count: number;
  ruff_status: ToolStatus;
  bandit_status: ToolStatus;
  ruff_finding_count: number | null;
  bandit_finding_count: number | null;
  changed_module: string | null;
  duration_ms: number;
  report_path: string;
  limitations: string[];
  created_at: string;
}

export interface AnalysisRecord extends AnalysisSummary {
  modernization_summary: Record<string, unknown> | null;
  report: Project131Report;
}

export interface AnalysesListResponse {
  items: AnalysisSummary[];
  total: number;
}

export interface ExplainResponse {
  explanation: string;
  disclaimer: string;
  model: string;
}
