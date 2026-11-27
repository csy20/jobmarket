import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { IndiaCareer } from '../lib/types';
import {
  estimateIndiaInHand,
  formatHiringK,
  formatINRMonthly,
  formatLPA,
  formatSignedPct,
  withBase,
} from '../lib/format';
import { getCompareSlugs, subscribeCompare, toggleCompareSlug } from '../lib/compareStore';
import ScoreArcGauge from './ui/ScoreArcGauge';

interface Props {
  catalog: IndiaCareer[];
  base: string;
}

const QUICK_PICKS = [
  { slug: 'genai-llm-engineer', label: 'GenAI' },
  { slug: 'ai-ml-engineer', label: 'AI / ML' },
  { slug: 'vlsi-semiconductor-engineer', label: 'VLSI' },
  { slug: 'product-manager-tech', label: 'Product' },
  { slug: 'chartered-accountant', label: 'CA' },
  { slug: 'solar-renewable-energy-engineer', label: 'Solar' },
  { slug: 'manual-data-entry-bpo-executive', label: 'BPO Risk' },
];

function pctOnScale(lpa: number): number {
  const min = Math.sqrt(2);
  const max = Math.sqrt(90);
  const v = Math.sqrt(Math.max(2, Math.min(90, lpa)));
  return Math.round(((v - min) / (max - min)) * 1000) / 10;
}

export default function HeroMarketSpotlight({ catalog, base }: Props) {
  const [selectedSlug, setSelectedSlug] = useState<string>('genai-llm-engineer');
  const [query, setQuery] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [comparing, setComparing] = useState<string[]>([]);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setComparing(getCompareSlugs());
    return subscribeCompare(setComparing);
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setDropdownOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [dropdownOpen]);

  const role = useMemo(
    () => catalog.find((c) => c.slug === selectedSlug) || catalog[0],
    [catalog, selectedSlug]
  );

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog.slice(0, 7);
    return catalog
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.sector.toLowerCase().includes(q) ||
          c.hiring_hubs.some((h) => h.toLowerCase().includes(q)) ||
          c.india_skills.some((s) => s.toLowerCase().includes(q))
      )
      .slice(0, 7);
  }, [catalog, query]);

  const midTakeHome = useMemo(() => estimateIndiaInHand(role.lpa_mid), [role.lpa_mid]);
  const isComparing = comparing.includes(role.slug);
  const contracting = role.india_growth_pct < 0;

  const leftPct = pctOnScale(role.lpa_entry);
  const midPct = pctOnScale(role.lpa_mid);
  const rightPct = pctOnScale(role.lpa_senior);

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-slate-100/75 p-3.5 sm:p-4 space-y-3 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)]">
      {/* Top Bar: Label + Instant Role Search */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
          <span className="font-mono-code text-[10.5px] font-bold uppercase tracking-widest text-teal-800">
            Instant Role Worth Check
          </span>
        </div>

        <div ref={boxRef} className="relative w-full sm:w-[235px]">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-2xs focus-within:border-teal-600">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" className="text-slate-400 shrink-0">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Check any of 69 roles..."
              aria-label="Search India career role to inspect"
              className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-[10px] text-slate-400 hover:text-slate-900 cursor-pointer"
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          {dropdownOpen && (
            <div className="absolute right-0 z-40 mt-1.5 w-full min-w-[260px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
              {searchMatches.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-500">No India role matched “{query}”.</div>
              ) : (
                searchMatches.map((item) => (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => {
                      setSelectedSlug(item.slug);
                      setQuery('');
                      setDropdownOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                      item.slug === role.slug
                        ? 'bg-teal-50 text-teal-800 font-bold'
                        : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{item.title}</span>
                    <span className="shrink-0 font-mono-code text-[11px] font-bold text-teal-700">
                      {formatLPA(item.lpa_mid)}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quick Switch Pill Strip */}
      <div className="pill-scroller items-center gap-1.5">
        {QUICK_PICKS.map((p) => {
          const active = role.slug === p.slug;
          const isWatch = p.slug === 'manual-data-entry-bpo-executive';
          return (
            <button
              key={p.slug}
              type="button"
              onClick={() => setSelectedSlug(p.slug)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                active
                  ? isWatch
                    ? 'border-rose-600 bg-rose-600 text-white shadow-2xs'
                    : 'border-teal-700 bg-teal-700 text-white shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-teal-500 hover:text-slate-950'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Pure White Spotlight Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-3.5 shadow-xs tabular-nums">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="rounded bg-orange-50 border border-orange-200 px-1.5 py-0.5 font-mono-code font-bold text-orange-700">
                #{role.rank} INDIA
              </span>
              <span className="truncate text-slate-500 font-medium">{role.sector}</span>
            </div>
            <h2 className="mt-1 font-display text-[1.08rem] font-extrabold leading-snug text-slate-950 sm:text-xl line-clamp-2">
              {role.title}
            </h2>
            <p className="mt-1 text-[11.5px] leading-snug text-slate-600 line-clamp-2">{role.catalyst}</p>
          </div>
          <div className="shrink-0">
            <ScoreArcGauge score={role.scores.opportunity} size="md" label="Score" />
          </div>
        </div>

        {/* Crisp India CTC Span Bar + Monthly In-Hand Estimate */}
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] sm:text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-500">India CTC Ladder (₹ LPA)</span>
            <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono-code font-bold text-emerald-800 whitespace-nowrap">
              ~{formatINRMonthly(midTakeHome.monthlyInHandRs)} in-hand @ Mid
            </span>
          </div>

          <div className="relative h-2.5 w-full rounded-full bg-slate-200/90">
            <span
              className={`absolute top-0 bottom-0 rounded-full ${
                contracting
                  ? 'bg-gradient-to-r from-rose-500 to-rose-600'
                  : 'bg-gradient-to-r from-teal-600 via-emerald-500 to-orange-500'
              }`}
              style={{ left: `${leftPct}%`, width: `${Math.max(4, rightPct - leftPct)}%` }}
            />
            <span
              className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border-2 border-white bg-slate-950 shadow-sm"
              style={{ left: `${midPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 text-xs">
            <div>
              <span className="block text-[9.5px] uppercase tracking-wider text-slate-500">Fresher</span>
              <strong className="font-mono-code text-slate-800">{formatLPA(role.lpa_entry)}</strong>
            </div>
            <div className="text-center">
              <span className="block text-[9.5px] uppercase tracking-wider text-teal-700 font-bold">Mid (3–6y)</span>
              <strong className="font-mono-code text-sm text-slate-950">{formatLPA(role.lpa_mid)}</strong>
            </div>
            <div className="text-right">
              <span className="block text-[9.5px] uppercase tracking-wider text-orange-600">Senior</span>
              <strong className="font-mono-code text-slate-800">{formatLPA(role.lpa_senior)}</strong>
            </div>
          </div>
        </div>

        {/* 3 Crisp Metric Tiles */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2">
            <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">Demand</div>
            <div className={`mt-0.5 font-mono-code text-sm font-extrabold ${contracting ? 'text-rose-600' : 'text-emerald-700'}`}>
              {contracting ? '▼ ' : '▲ '}
              {formatSignedPct(role.india_growth_pct)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2">
            <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">Hiring/Yr</div>
            <div className="mt-0.5 font-mono-code text-sm font-extrabold text-slate-950">
              ~{formatHiringK(role.annual_hiring_k)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2">
            <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">AI Safety</div>
            <div className="mt-0.5 font-mono-code text-sm font-extrabold text-teal-700">
              {role.ai_impact.resilience_score}
              <span className="text-[10px] font-normal text-slate-400">/100</span>
            </div>
          </div>
        </div>

        {/* Hubs + Direct Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <div className="flex flex-wrap items-center gap-1">
            {role.hiring_hubs.slice(0, 3).map((hub) => (
              <span
                key={hub}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700"
              >
                {hub.replace(' / GIFT', '')}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleCompareSlug(role.slug)}
              aria-pressed={isComparing}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                isComparing
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-teal-600 hover:text-slate-950'
              }`}
            >
              {isComparing ? '✓ In Compare' : '+ Compare'}
            </button>
            <a
              href={withBase(`careers/${role.slug}/`, base)}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-teal-800"
            >
              <span>Dossier</span>
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
