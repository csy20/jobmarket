import type { CareerScores, WeightConfig } from './types';

export function withBase(path: string, base: string): string {
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${cleanBase}${cleanPath}`;
}

export function formatLPA(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  return Number.isInteger(rounded) ? `₹${rounded}L` : `₹${rounded.toFixed(1)}L`;
}

export function formatLPADelta(delta: number): string {
  const abs = Math.abs(Math.round(delta * 10) / 10);
  const num = Number.isInteger(abs) ? `${abs}` : abs.toFixed(1);
  return delta >= 0 ? `+₹${num}L` : `-₹${num}L`;
}

export function formatHiringK(k: number): string {
  if (k >= 100) return `${k}K+`;
  return `${k}K`;
}

export function formatSignedPct(v: number): string {
  const sign = v > 0 ? '+' : '';
  return `${sign}${v.toFixed(0)}%`;
}

export interface IndiaInHandBreakdown {
  ctcLpa: number;
  fixedGrossRs: number;
  annualTaxRs: number;
  annualPfPtRs: number;
  annualInHandRs: number;
  monthlyInHandRs: number;
  effectiveTaxPct: number;
}

/**
 * Estimates realistic Indian monthly in-hand salary from annual CTC (₹ LPA)
 * using FY 2025–26 New Tax Regime slabs (₹75K standard deduction + Sec 87A rebate up to ₹12L taxable)
 * and standard Indian fixed-cash / statutory PF + Professional Tax structure.
 */
export function estimateIndiaInHand(ctcLpa: number): IndiaInHandBreakdown {
  const ctcRs = Math.max(1.5, ctcLpa) * 100_000;
  // Typical Indian fixed cash share of CTC (excludes employer PF, gratuity & performance variable)
  const fixedRatio = ctcLpa >= 35 ? 0.89 : ctcLpa >= 18 ? 0.91 : 0.93;
  const fixedGrossRs = Math.round(ctcRs * fixedRatio);

  // Salaried standard deduction (₹75,000 under FY 2025-26 New Tax Regime)
  const taxable = Math.max(0, fixedGrossRs - 75_000);

  let baseTax = 0;
  if (taxable > 1_200_000) {
    const slabs: [number, number, number][] = [
      [400_000, 800_000, 0.05],
      [800_000, 1_200_000, 0.10],
      [1_200_000, 1_600_000, 0.15],
      [1_600_000, 2_000_000, 0.20],
      [2_000_000, 2_400_000, 0.25],
      [2_400_000, Infinity, 0.30],
    ];
    for (const [lo, hi, rate] of slabs) {
      if (taxable > lo) {
        baseTax += (Math.min(taxable, hi) - lo) * rate;
      }
    }
    // Marginal relief right above ₹12L taxable threshold
    const excessAbove12L = taxable - 1_200_000;
    if (baseTax > excessAbove12L) {
      baseTax = excessAbove12L;
    }
    // Surcharge above ₹50L taxable
    if (taxable > 10_000_000) {
      baseTax *= 1.15;
    } else if (taxable > 5_000_000) {
      baseTax *= 1.10;
    }
  }

  const annualTaxRs = Math.round(baseTax * 1.04); // 4% Health & Education Cess
  const annualPfPtRs = Math.round(Math.min(21_600, fixedGrossRs * 0.05) + 2_400); // Statutory capped EPF + Prof Tax
  const annualInHandRs = Math.max(0, fixedGrossRs - annualTaxRs - annualPfPtRs);
  const monthlyInHandRs = Math.round(annualInHandRs / 12);
  const effectiveTaxPct = fixedGrossRs > 0 ? Math.round((annualTaxRs / fixedGrossRs) * 1000) / 10 : 0;

  return {
    ctcLpa: Math.round(ctcLpa * 10) / 10,
    fixedGrossRs,
    annualTaxRs,
    annualPfPtRs,
    annualInHandRs,
    monthlyInHandRs,
    effectiveTaxPct,
  };
}

export function formatINRMonthly(rs: number): string {
  if (rs >= 100_000) {
    return `₹${(rs / 100_000).toFixed(2)}L/mo`;
  }
  return `₹${Math.round(rs / 1000)}K/mo`;
}

export function formatINRExact(rs: number): string {
  return `₹${Math.round(rs).toLocaleString('en-IN')}`;
}

export function formatPeopleIndian(thousands: number): string {
  const crores = thousands / 10_000;
  if (crores >= 1) {
    return `${crores.toFixed(crores >= 10 ? 1 : 2)} Cr`;
  }
  const lakhs = thousands / 100;
  return `${lakhs.toFixed(1)} L`;
}

export function formatWealthLakhs(lakhs: number): string {
  if (lakhs >= 100) {
    return `₹${(lakhs / 100).toFixed(2)} Cr`;
  }
  return `₹${Math.round(lakhs * 10) / 10}L`;
}

export function simulateCareerWealth(
  lpaEntry: number,
  lpaMid: number,
  lpaSenior: number,
  savingsRatePct: number,
  cagrPct: number,
  horizonYears = 10
): { grossLakh: number; inHandLakh: number; netWorthLakh: number } {
  const sRate = Math.max(0.05, Math.min(0.8, savingsRatePct / 100));
  const cagr = Math.max(0, Math.min(0.25, cagrPct / 100));
  let gross = 0;
  let inHand = 0;
  let corpus = 0;

  for (let yr = 1; yr <= horizonYears; yr++) {
    const ctc = yr <= 2 ? lpaEntry : yr <= 6 ? lpaMid : lpaSenior;
    gross += ctc;
    const annualInHandLakh = estimateIndiaInHand(ctc).annualInHandRs / 100_000;
    inHand += annualInHandLakh;
    corpus = (corpus + annualInHandLakh * sRate) * (1 + cagr);
  }

  return {
    grossLakh: Math.round(gross * 10) / 10,
    inHandLakh: Math.round(inHand * 10) / 10,
    netWorthLakh: Math.round(corpus * 10) / 10,
  };
}

export function computeWeightedOpportunity(scores: CareerScores, weights: WeightConfig): number {
  const total =
    weights.growth +
    weights.compensation +
    weights.momentum +
    weights.ai_resilience +
    weights.accessibility;
  if (total <= 0) return scores.opportunity;
  const val =
    (scores.growth * weights.growth +
      scores.compensation * weights.compensation +
      scores.momentum * weights.momentum +
      scores.ai_resilience * weights.ai_resilience +
      scores.accessibility * weights.accessibility) /
    total;
  return Math.round(val * 10) / 10;
}

export const AI_CATEGORY_COLORS: Record<string, { hex: string; badgeClass: string; dotClass: string }> = {
  'AI Tailwind': {
    hex: '#0f766e',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    dotClass: 'bg-teal-600',
  },
  'AI Augmented': {
    hex: '#0284c7',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-600',
  },
  'Human & Physical Moat': {
    hex: '#4f46e5',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-600',
  },
  'AI Transforming': {
    hex: '#ea580c',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-600',
  },
  'High Automation Risk': {
    hex: '#e11d48',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-600',
  },
};

export function getAICategoryColor(category: string): string {
  return AI_CATEGORY_COLORS[category]?.hex ?? '#64748b';
}

export const WEIGHT_PRESETS: Record<string, { label: string; desc: string; weights: WeightConfig }> = {
  balanced: {
    label: 'India Balanced',
    desc: 'Default blend across India growth velocity, ₹ LPA pay, hiring momentum, AI safety & entry access.',
    weights: { growth: 28, compensation: 24, momentum: 20, ai_resilience: 16, accessibility: 12 },
  },
  high_ctc: {
    label: 'Max ₹ LPA Package',
    desc: 'Prioritize top mid-career & senior CTC ceilings across GCCs, IB, Tech & Medicine.',
    weights: { growth: 20, compensation: 48, momentum: 14, ai_resilience: 14, accessibility: 4 },
  },
  fast_entry: {
    label: 'Accessible / Non-IIT Path',
    desc: 'Prioritize lower barrier pathways (Any Graduate, Diploma, Skill-first) with strong growth.',
    weights: { growth: 24, compensation: 14, momentum: 16, ai_resilience: 16, accessibility: 30 },
  },
  ai_safe: {
    label: 'AI-Proof Moat',
    desc: 'Prioritize roles riding the AI tailwind or shielded by strong physical/human moats.',
    weights: { growth: 24, compensation: 18, momentum: 14, ai_resilience: 36, accessibility: 8 },
  },
};
