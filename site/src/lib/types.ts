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

export interface SiteMeta {
  site_name: string;
  tagline: string;
  country: string;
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
  india_benchmarks: {
    median_mid_lpa: number;
    avg_growth_pct: number;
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
