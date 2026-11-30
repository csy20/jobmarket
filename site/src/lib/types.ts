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
  isic_field_count?: number;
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
    ilo_total_employed_cr?: number;
    plfs_total_employed_cr?: number;
    plfs_national_mean_monthly_inr?: number;
    plfs_national_median_monthly_inr?: number;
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

export interface FieldEmploymentRecord {
  isic_code: string;
  name: string;
  short_name: string;
  macro_group: 'Primary' | 'Industry' | 'Services' | string;
  tracked_sector: string;
  wealth_note: string;
  plfs_employed_k: number;
  plfs_employed_cr: number;
  plfs_employed_lakhs: number;
  ilo_scaled_employed_k: number;
  ilo_scaled_employed_cr: number;
  ilo_scaled_employed_lakhs: number;
  workforce_share_pct: number;
  employment_growth_since_2018_pct: number;
  mean_monthly_inr: number;
  median_monthly_inr: number;
  mean_annual_lpa: number;
  median_annual_lpa: number;
  vs_national_median_x: number;
  top_skew_ratio: number;
  wage_growth_since_2018_pct: number;
  formal_pct: number;
  informal_pct: number;
  salaried_pct: number;
  employer_pct: number;
  own_account_pct: number;
  history: { year: string; plfs_lakhs: number; mean_monthly_inr: number }[];
}

export interface OccupationTierRecord {
  isco_code: string;
  title: string;
  skill_band: string;
  plfs_employed_cr: number;
  ilo_scaled_employed_cr: number;
  workforce_share_pct: number;
  mean_monthly_inr: number;
  median_monthly_inr: number;
  mean_annual_lpa: number;
}

export interface RuralUrbanSectorRecord {
  sector: string;
  plfs_national_cr: number;
  ilo_scaled_cr: number;
  rural_pct: number;
  urban_pct: number;
}

export interface GvaProductivitySector {
  id: string;
  name: string;
  short_name: string;
  isic_codes: string[];
  gva_lakh_cr: number;
  gva_fy25_lakh_cr: number;
  gva_yoy_pct: number;
  gva_share_pct: number;
  workforce_share_pct: number;
  plfs_employed_cr: number;
  ilo_employed_cr: number;
  gva_per_worker_lpa: number;
  gva_per_worker_plfs_lpa: number;
  output_to_jobs_ratio: number;
  wealth_insight: string;
}

export interface SectorWealthSummary {
  sector: string;
  career_count: number;
  avg_10yr_net_worth_lakh: number;
  avg_10yr_inhand_lakh: number;
  median_lpa_mid: number;
  max_lpa_senior: number;
  total_annual_hiring_k: number;
  top_wealth_career: {
    slug: string;
    title: string;
    lpa_senior: number;
    ten_year_net_worth_lakh: number;
  };
  primary_engine: string;
  equity_upside: string;
  capital_required: string;
  wealth_verdict: string;
}

export interface CareerWealthRanking {
  slug: string;
  title: string;
  sector: string;
  education_stream: string;
  ai_category: string;
  india_growth_pct: number;
  annual_hiring_k: number;
  lpa_entry: number;
  lpa_mid: number;
  lpa_senior: number;
  gcc_premium: string;
  ten_year_gross_lakh: number;
  ten_year_inhand_lakh: number;
  ten_year_net_worth_lakh: number;
}

export interface FieldWealthDataset {
  generated_at: string;
  scope: string;
  reference_year: string;
  base_growth_year: string;
  sources: Record<
    string,
    {
      id: string;
      name: string;
      full_name: string;
      period: string;
      signal_type: string;
      url: string;
      license: string;
    }
  >;
  workforce_summary: {
    plfs_total_employed_k: number;
    plfs_total_employed_cr: number;
    ilo_modelled_total_employed_k: number;
    ilo_modelled_total_employed_cr: number;
    pop_scale_factor: number;
    national_mean_monthly_inr: number;
    national_median_monthly_inr: number;
    national_formal_pct: number;
    national_informal_pct: number;
    field_count: number;
    overall_gva_per_worker_lpa: number;
    methodology_note: string;
  };
  fields: FieldEmploymentRecord[];
  occupations: OccupationTierRecord[];
  rural_urban_sectors: RuralUrbanSectorRecord[];
  mospi_gva_productivity: {
    reference_period: string;
    base_year: string;
    total_nominal_gva_lakh_cr: number;
    total_nominal_gdp_lakh_cr: number;
    real_gdp_growth_pct: number;
    methodology_note: string;
    sectors: GvaProductivitySector[];
  };
  hurun_wealth_2026: {
    edition: string;
    threshold_label: string;
    total_entrants_2026: number;
    total_entrants_2025: number;
    usd_billionaires_2026: number;
    ai_debut_new_entrants: number;
    takeaway: string;
    top_verified_sectors: {
      sector: string;
      entrants_2026: number;
      entrants_2025: number;
      new_entrants_2026: number | null;
      wealth_mechanism: string;
      note: string;
    }[];
    other_major_wealth_engines: {
      sector: string;
      highlight: string;
      wealth_mechanism: string;
    }[];
  };
  nasscom_tech_benchmark: {
    fy25_direct_tech_million: number;
    fy26_projected_tech_million: number;
    gcc_workforce_million: number;
    active_gcc_centers: number;
    revenue_usd_billion: number;
    note: string;
  };
  wealth_model_defaults: {
    savings_rate_pct: number;
    cagr_pct: number;
    horizon_years: number;
    progression: string;
  };
  sector_wealth_summary: SectorWealthSummary[];
  career_wealth_rankings: CareerWealthRanking[];
}
