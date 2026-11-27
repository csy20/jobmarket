export interface CareerScores {
  opportunity: number;
  growth: number;
  compensation: number;
  momentum: number;
  ai_resilience: number;
  accessibility: number;
}

export interface AIImpact {
  category:
    | 'AI Tailwind'
    | 'AI Augmented'
    | 'Human & Physical Moat'
    | 'AI Transforming'
    | 'High Automation Risk'
    | string;
  resilience_score: number;
  digital_intensity: number;
  human_moat: number;
  rationale: string;
}

export interface IndiaCareer {
  rank: number;
  slug: string;
  soc_code: string;
  title: string;
  sector: string;
  quadrant: string;
  lpa_entry: number;
  lpa_mid: number;
  lpa_senior: number;
  india_growth_pct: number;
  bls_global_growth_pct: number | null;
  annual_hiring_k: number;
  hiring_hubs: string[];
  education_stream: string;
  india_pathway: string;
  catalyst: string;
  gcc_premium: string;
  job_zone: number;
  live_mentions: number;
  scores: CareerScores;
  ai_impact: AIImpact;
  india_skills: string[];
  hot_tech: string[];
}

export interface FullIndiaCareer extends IndiaCareer {
  description: string;
  top_skills: { name: string; importance: number }[];
  software_skills: { name: string; category: string; hot: boolean; in_demand: boolean }[];
  core_tasks: string[];
  emerging_tasks: string[];
  bls_utilization_factors: { industry: string; note: string }[];
  pivots: {
    slug: string;
    title: string;
    sector: string;
    opportunity_score: number;
    lpa_mid: number;
    lpa_delta: number;
    india_growth_pct: number;
    overlap_pct: number;
    shared_skills: string[];
    skills_to_add: string[];
  }[];
}

export interface SnapshotSource {
  id: string;
  name: string;
  full_name: string;
  period: string;
  reference_period: string;
  signal_type: string;
  url: string;
  license: string;
}

export interface NationalSnapshot {
  scope: string;
  reference_period: string;
  short_period: string;
  updated_note: string;
  sources: {
    plfs: SnapshotSource;
    naukri: SnapshotSource;
    jobspiq: SnapshotSource;
  };
  plfs: {
    scope: string;
    reference_period: string;
    unemployment_15plus_pct: number;
    unemployment_sep_2026_pct: number;
    unemployment_oct_2025_pct: number;
    working_share_15plus_pct: number;
    working_share_sep_2026_pct: number;
    lfpr_15plus_pct: number;
    youth_unemployment_15_29_pct: number;
    youth_unemployment_rural_pct: number;
    youth_unemployment_urban_pct: number;
    unemployment_timeline: { label: string; value: number }[];
  };
  naukri_jobspeak: {
    label: string;
    signal_type: string;
    reference_period: string;
    index_value: number;
    yoy_pct: number;
    mom_pct: number;
    sector_yoy: { sector: string; yoy_pct: number }[];
  };
  jobspiq_remote: {
    label: string;
    signal_type: string;
    reference_period: string;
    sample_postings: number;
    fully_remote_pct: number;
    hybrid_pct: number;
    onsite_or_other_pct: number;
  };
}

export interface SiteMeta {
  site_name: string;
  tagline: string;
  country: string;
  scope?: string;
  reference_period?: string;
  currency: string;
  generated_at: string;
  snapshot_date: string;
  career_count: number;
  sector_count: number;
  hub_count: number;
  default_weights: {
    growth: number;
    compensation: number;
    momentum: number;
    ai_resilience: number;
    accessibility: number;
  };
  national_snapshot: NationalSnapshot;
  india_benchmarks: {
    median_mid_lpa: number;
    avg_growth_pct: number;
    plfs_unemp_15plus_pct?: number;
    plfs_working_share_15plus_pct?: number;
    plfs_lfpr_15plus_pct?: number;
    plfs_youth_unemp_15_29_pct?: number;
    plfs_youth_rural_pct?: number;
    plfs_youth_urban_pct?: number;
    naukri_jobspeak_index?: number;
    naukri_jobspeak_yoy_pct?: number;
    jobspiq_remote_pct?: number;
    jobspiq_hybrid_pct?: number;
    jobspiq_sample_postings?: number;
    gdp_growth_pct: number | null;
    gdp_year: string | null;
    ict_exports_pct: number | null;
    ilo_unemp_pct: number | null;
    services_share_pct: number | null;
    industry_share_pct: number | null;
    agri_share_pct: number | null;
  };
  live_postings_sampled: number;
  data_sources: {
    name: string;
    vintage: string;
    url: string;
    license: string;
    role: string;
  }[];
}

export interface WeightConfig {
  growth: number;
  compensation: number;
  momentum: number;
  ai_resilience: number;
  accessibility: number;
}
