import React, { useMemo, useState } from 'react';
import { estimateIndiaInHand, formatINRExact, formatLPA } from '../lib/format';

interface Props {
  title: string;
  entry: number;
  mid: number;
  senior: number;
  contracting?: boolean;
}

/** Piecewise-smooth realistic India CTC interpolation across 0–10 years of experience */
function interpolateLPA(years: number, entry: number, mid: number, senior: number): number {
  const y = Math.max(0, Math.min(10, years));
  let base: number;
  if (y <= 4.5) {
    const t = y / 4.5;
    base = entry + (mid - entry) * Math.pow(t, 0.92);
  } else if (y <= 8.5) {
    const t = (y - 4.5) / 4;
    base = mid + (senior - mid) * Math.pow(t, 0.95);
  } else {
    const extra = (y - 8.5) / 1.5;
    base = senior * (1 + extra * 0.14);
  }
  return Math.round(base * 10) / 10;
}

const STAGE_STOPS = [
  { yrs: 0, label: 'Fresher (0y)' },
  { yrs: 2, label: 'Early (2y)' },
  { yrs: 4.5, label: 'Mid (4–5y)' },
  { yrs: 8, label: 'Senior (8y)' },
  { yrs: 10, label: 'Lead (10y)' },
];

export default function IndiaSalaryCalculator({ title, entry, mid, senior, contracting = false }: Props) {
  const [years, setYears] = useState<number>(4.5);
  const [tier, setTier] = useState<'core' | 'gcc'>('core');

  const multiplier = tier === 'gcc' ? (contracting ? 1.15 : 1.38) : 1;
  const estLpa = useMemo(
    () => Math.round(interpolateLPA(years, entry, mid, senior) * multiplier * 10) / 10,
    [years, entry, mid, senior, multiplier]
  );
  const breakdown = useMemo(() => estimateIndiaInHand(estLpa), [estLpa]);

  const totalAnnualRs = Math.max(1, estLpa * 100_000);
  const inHandShare = Math.round((breakdown.annualInHandRs / totalAnnualRs) * 100);
  const taxShare = Math.round((breakdown.annualTaxRs / totalAnnualRs) * 100);
  const retiralShare = Math.max(0, 100 - inHandShare - taxShare);

  return (
    <div className="surface-accent p-5 sm:p-6 space-y-5 tabular-nums border-t-[3px] border-t-teal-700">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-mono-code text-[10px] font-bold uppercase tracking-widest text-teal-700">
            Interactive India Take-Home Estimator
          </span>
          <h3 className="mt-0.5 font-display text-base font-extrabold text-slate-950 sm:text-lg">
            CTC → Monthly In-Hand Calculator
          </h3>
        </div>

        {/* Core India vs GCC / Product Toggle */}
        <div
          role="group"
          aria-label="Employer compensation tier"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-[11px] font-bold"
        >
          <button
            type="button"
            onClick={() => setTier('core')}
            className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
              tier === 'core' ? 'bg-white text-teal-700 shadow-2xs ring-1 ring-slate-200' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Core India
          </button>
          <button
            type="button"
            onClick={() => setTier('gcc')}
            className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
              tier === 'gcc' ? 'bg-orange-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            {contracting ? 'Top Employer' : 'Top GCC / Product'}
          </button>
        </div>
      </div>

      {/* Experience Slider + Stage Presets */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700">Your Experience in {title.split(' (')[0]}</span>
          <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono-code font-bold text-teal-800">
            {years === 0 ? '0 yrs (Fresher)' : `${years} yrs`}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={10}
          step={0.5}
          value={years}
          onChange={(e) => setYears(Number(e.target.value))}
          aria-label="Years of experience in India"
          className="w-full cursor-pointer"
        />

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          {STAGE_STOPS.map((st) => (
            <button
              key={st.yrs}
              type="button"
              onClick={() => setYears(st.yrs)}
              className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition cursor-pointer ${
                Math.abs(years - st.yrs) < 0.3
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-teal-500 hover:text-slate-950'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Giant Primary Output */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Estimated Annual CTC
          </div>
          <div className="mt-1 font-mono-code text-2xl font-extrabold text-slate-950 sm:text-3xl">
            {formatLPA(estLpa)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {tier === 'gcc' ? 'Top-quartile product / GCC band' : 'Core India market median'}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 shadow-2xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
            Est. Monthly In-Hand
          </div>
          <div className="mt-1 font-mono-code text-2xl font-extrabold text-emerald-700 sm:text-3xl">
            {formatINRExact(breakdown.monthlyInHandRs)}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-800/80">
            {breakdown.annualTaxRs === 0
              ? '₹0 income tax (Sec 87A rebate ≤₹12L)'
              : `Eff. tax ~${breakdown.effectiveTaxPct}% (FY25–26 New Regime)`}
          </div>
        </div>
      </div>

      {/* Transparent Stacked Breakdown Bar */}
      <div className="space-y-2">
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="bg-emerald-600" style={{ width: `${inHandShare}%` }} title="In-Hand Take Home" />
          <div className="bg-orange-500" style={{ width: `${taxShare}%` }} title="Income Tax + 4% Cess" />
          <div className="bg-slate-400" style={{ width: `${retiralShare}%` }} title="EPF, PT & Variable/Employer Retirals" />
        </div>

        <div className="grid grid-cols-3 gap-2 text-[10.5px] font-mono-code">
          <div>
            <span className="text-emerald-600">●</span>{' '}
            <span className="font-semibold text-slate-900">Net {inHandShare}%</span>
            <div className="text-[10px] text-slate-500">{formatINRExact(breakdown.monthlyInHandRs)}/mo</div>
          </div>
          <div className="text-center">
            <span className="text-orange-500">●</span>{' '}
            <span className="font-semibold text-slate-900">Tax {taxShare}%</span>
            <div className="text-[10px] text-slate-500">{formatINRExact(Math.round(breakdown.annualTaxRs / 12))}/mo</div>
          </div>
          <div className="text-right">
            <span className="text-slate-400">●</span>{' '}
            <span className="font-semibold text-slate-900">PF/Var {retiralShare}%</span>
            <div className="text-[10px] text-slate-500">
              {formatINRExact(Math.round((totalAnnualRs - breakdown.annualInHandRs - breakdown.annualTaxRs) / 12))}/mo
            </div>
          </div>
        </div>
      </div>

      <p className="border-t border-slate-200 pt-2.5 text-[10.5px] leading-relaxed text-slate-500">
        Approximate FY 2025–26 New Tax Regime estimate (₹75K salaried std deduction, Sec 87A rebate up to ₹12L taxable, 4% cess, statutory EPF). Actual net varies by variable bonus &amp; ESOP mix.
      </p>
    </div>
  );
}
