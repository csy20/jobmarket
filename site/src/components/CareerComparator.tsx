import React, { useEffect, useMemo, useRef, useState } from 'react';
import echarts, { ensureEcharts } from '../lib/echarts';
import type { IndiaCareer } from '../lib/types';
import {
  AI_CATEGORY_COLORS,
  formatHiringK,
  formatLPA,
  formatSignedPct,
  withBase,
} from '../lib/format';
import { getCompareSlugs, setCompareSlugs } from '../lib/compareStore';
import SearchableRoleCombobox from './ui/SearchableRoleCombobox';
import SalaryRangeDumbbell from './ui/SalaryRangeDumbbell';

interface Props {
  catalog: IndiaCareer[];
  base: string;
}

const LINE_COLORS = ['#0f766e', '#ea580c', '#4f46e5'];

function isDarkMode(): boolean {
  return false;
}

export default function CareerComparator({ catalog, base }: Props) {
  const defaultSlugs = useMemo(() => {
    const preferred = ['ai-ml-engineer', 'product-manager-tech', 'chartered-accountant'];
    const found = preferred.filter((p) => catalog.some((c) => c.slug === p));
    return found.length >= 2 ? found : catalog.slice(0, 3).map((c) => c.slug);
  }, [catalog]);

  const [slots, setSlots] = useState<string[]>(defaultSlugs);
  const [copied, setCopied] = useState(false);
  const [dark, setDark] = useState(false);

  const radarRef = useRef<HTMLDivElement | null>(null);
  const radarInstance = useRef<echarts.ECharts | null>(null);

  // Hydrate from URL ?roles=... or fallback to persisted Compare Dock basket
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rolesParam = params.get('roles');
    const sourceList = rolesParam
      ? rolesParam.split(',').map((s) => s.trim())
      : getCompareSlugs();

    const valid = sourceList.filter((s) => catalog.some((c) => c.slug === s)).slice(0, 3);
    if (valid.length === 1) {
      const second = defaultSlugs.find((d) => d !== valid[0]) || catalog[0].slug;
      setSlots([valid[0], second]);
    } else if (valid.length >= 2) {
      setSlots(valid);
    }
  }, [catalog, defaultSlugs]);

  // Sync URL query params + store
  useEffect(() => {
    if (typeof window === 'undefined' || !slots.length) return;
    const url = new URL(window.location.href);
    url.searchParams.set('roles', slots.join(','));
    window.history.replaceState({}, '', url.toString());
    setCompareSlugs(slots);
  }, [slots]);

  useEffect(() => {
    setDark(isDarkMode());
    const onTheme = () => setDark(isDarkMode());
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    window.addEventListener('theme-change', onTheme);
    mq.addEventListener('change', onTheme);
    return () => {
      window.removeEventListener('theme-change', onTheme);
      mq.removeEventListener('change', onTheme);
    };
  }, []);

  const selectedCareers = useMemo(
    () => slots.map((s) => catalog.find((c) => c.slug === s)).filter(Boolean) as IndiaCareer[],
    [slots, catalog]
  );

  useEffect(() => {
    if (!radarRef.current || !selectedCareers.length) return;
    if (!radarInstance.current) radarInstance.current = ensureEcharts().init(radarRef.current);

    const renderRadar = () => {
      const w = radarRef.current?.clientWidth || 560;
      const isMobile = w < 460;
      const textColor = '#09090b';
      const subColor = '#64748b';
      const lineColor = 'rgba(148,163,184,0.34)';

      radarInstance.current?.setOption(
        {
          legend: {
            type: isMobile ? 'scroll' : 'plain',
            bottom: 0,
            textStyle: { color: textColor, fontSize: isMobile ? 10.5 : 11.5 },
          },
          tooltip: {
            trigger: 'item',
            confine: true,
            backgroundColor: '#ffffff',
            borderColor: '#cbd5e1',
            textStyle: { color: textColor, fontSize: 12 },
          },
          radar: {
            radius: isMobile ? '48%' : '64%',
            center: ['50%', isMobile ? '44%' : '45%'],
            indicator: [
              { name: isMobile ? 'Growth' : 'India Growth', max: 100 },
              { name: '₹ LPA Pay', max: 100 },
              { name: isMobile ? 'Pulse' : 'Hiring Pulse', max: 100 },
              { name: isMobile ? 'AI Safe' : 'AI Resilience', max: 100 },
              { name: isMobile ? 'Access' : 'Entry Access', max: 100 },
            ],
            axisName: { color: subColor, fontSize: isMobile ? 10 : 11.5, fontWeight: 600 },
            splitLine: { lineStyle: { color: lineColor } },
            splitArea: { show: false },
            axisLine: { lineStyle: { color: lineColor } },
          },
          series: [
            {
              type: 'radar',
              data: selectedCareers.map((c, idx) => ({
                name: c.title,
                value: [
                  c.scores.growth,
                  c.scores.compensation,
                  c.scores.momentum,
                  c.scores.ai_resilience,
                  c.scores.accessibility,
                ],
                lineStyle: { width: 2.5, color: LINE_COLORS[idx % LINE_COLORS.length] },
                itemStyle: { color: LINE_COLORS[idx % LINE_COLORS.length] },
                areaStyle: { opacity: 0.14, color: LINE_COLORS[idx % LINE_COLORS.length] },
              })),
            },
          ],
        },
        true
      );
    };

    renderRadar();

    const onResize = () => {
      renderRadar();
      radarInstance.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [selectedCareers, dark]);

  useEffect(() => () => { radarInstance.current?.dispose(); }, []);

  const updateSlot = (idx: number, slug: string) => {
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = slug;
      return next;
    });
  };

  const addSlot = () => {
    if (slots.length >= 3) return;
    const next = catalog.find((c) => !slots.includes(c.slug));
    if (next) setSlots([...slots, next.slug]);
  };

  const removeSlot = (idx: number) => {
    if (slots.length <= 2) return;
    setSlots(slots.filter((_, i) => i !== idx));
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="space-y-6">
      {/* Recessed Control Well + Searchable Role Comboboxes */}
      <div className="control-well p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">Select 2–3 India Career Tracks</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Type inside any slot to search across all {catalog.length} Indian roles.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {slots.length < 3 && (
              <button
                type="button"
                onClick={addSlot}
                className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold hover:border-[var(--accent-primary)] cursor-pointer"
              >
                + Add 3rd Role
              </button>
            )}
            <button
              type="button"
              onClick={copyLink}
              className="rounded-xl bg-[var(--accent-primary)] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer"
            >
              {copied ? '✓ Share Link Copied' : 'Share Matchup'}
            </button>
          </div>
        </div>

        {/* Popular Matchups Single-Row Scroller */}
        <div className="pill-scroller items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Matchups:</span>
          {[
            { label: 'AI/ML vs Product vs CA', roles: ['ai-ml-engineer', 'product-manager-tech', 'chartered-accountant'] },
            { label: 'VLSI vs EV vs Solar', roles: ['vlsi-semiconductor-engineer', 'ev-battery-powertrain-engineer', 'solar-renewable-energy-engineer'] },
            { label: 'Data Eng vs Cyber vs DevOps', roles: ['data-engineer', 'cybersecurity-analyst', 'cloud-devops-sre'] },
            { label: 'Quant vs IB vs Actuary', roles: ['quant-risk-analyst', 'investment-banking-equity-analyst', 'actuary'] },
          ].map((m) => (
            <button
              key={m.label}
              type="button"
              onClick={() => setSlots(m.roles)}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-warm)] cursor-pointer"
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {slots.map((slug, idx) => (
            <SearchableRoleCombobox
              key={idx}
              careers={catalog}
              value={slug}
              onChange={(newSlug) => updateSlot(idx, newSlug)}
              accentColor={LINE_COLORS[idx % LINE_COLORS.length]}
              onRemove={slots.length > 2 ? () => removeSlot(idx) : undefined}
              ariaLabel={`Career slot ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      {/* Stacked Shared-Scale ₹ LPA Range Dumbbell Comparison */}
      <section className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-primary)]">
              Aligned Scale Comparison (₹2L → ₹90L)
            </span>
            <h3 className="text-base font-extrabold text-[var(--text-primary)]">
              Fresher → Mid-Career → Senior Salary Span Comparison
            </h3>
          </div>
          <span className="text-[11px] font-mono-code text-[var(--text-muted)]">Vertical tick = India Median (~₹15L)</span>
        </div>

        <div className="space-y-4">
          {selectedCareers.map((c, idx) => (
            <div key={c.slug} className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
              <div className="sm:col-span-4 flex items-center gap-2 min-w-0">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }} />
                <a href={withBase(`careers/${c.slug}/`, base)} className="truncate text-xs font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-primary)]">
                  {c.title}
                </a>
              </div>
              <div className="sm:col-span-8">
                <SalaryRangeDumbbell
                  entry={c.lpa_entry}
                  mid={c.lpa_mid}
                  senior={c.lpa_senior}
                  contracting={c.india_growth_pct < 0}
                  showAxisTicks={idx === selectedCareers.length - 1}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Radar + Head-to-Head Obsidian Verdict */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="surface-card p-5 lg:col-span-7">
          <h3 className="text-base font-extrabold text-[var(--text-primary)] mb-2">5-Dimension India Opportunity Radar</h3>
          <div ref={radarRef} className="h-[340px] w-full" aria-label="India career comparison radar chart" />
        </div>

        <div className="surface-accent p-6 lg:col-span-5 flex flex-col justify-between space-y-4 border-t-[3px] border-t-teal-700">
          <div className="space-y-3">
            <span className="inline-flex rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-800">
              Matchup Verdict
            </span>
            <h3 className="text-lg font-extrabold text-slate-950">Head-to-Head Winners</h3>
            {(() => {
              const bestPay = [...selectedCareers].sort((a, b) => b.lpa_senior - a.lpa_senior)[0];
              const fastest = [...selectedCareers].sort((a, b) => b.india_growth_pct - a.india_growth_pct)[0];
              const safest = [...selectedCareers].sort((a, b) => b.scores.ai_resilience - a.scores.ai_resilience)[0];
              const easiest = [...selectedCareers].sort((a, b) => b.scores.accessibility - a.scores.accessibility)[0];
              return (
                <ul className="space-y-2.5 text-xs text-slate-600">
                  <li className="rounded-xl bg-white p-3 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Highest Senior ₹ LPA Ceiling</div>
                    <div className="mt-0.5 font-bold text-slate-950">{bestPay?.title} · <span className="font-mono-code text-teal-700">{formatLPA(bestPay?.lpa_senior || 0)}</span></div>
                  </li>
                  <li className="rounded-xl bg-white p-3 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Fastest India Demand Velocity</div>
                    <div className="mt-0.5 font-bold text-slate-950">{fastest?.title} · <span className="font-mono-code text-emerald-700">{formatSignedPct(fastest?.india_growth_pct || 0)}</span></div>
                  </li>
                  <li className="rounded-xl bg-white p-3 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Strongest AI Resilience</div>
                    <div className="mt-0.5 font-bold text-slate-950">{safest?.title} · <span className="font-mono-code text-orange-600">{safest?.scores.ai_resilience}/100</span></div>
                  </li>
                  <li className="rounded-xl bg-white p-3 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Most Accessible India Entry</div>
                    <div className="mt-0.5 font-bold text-slate-950">{easiest?.title} · <span className="text-sky-700">{easiest?.education_stream}</span></div>
                  </li>
                </ul>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Structured Comparison Matrix */}
      <div className="surface-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-well)]">
              <th className="p-4 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] w-44">Dimension</th>
              {selectedCareers.map((c, idx) => (
                <th key={c.slug} className="p-4">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }} />
                    <a href={withBase(`careers/${c.slug}/`, base)} className="font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-primary)]">
                      {c.title}
                    </a>
                  </div>
                  <div className="text-[11px] font-normal text-[var(--text-secondary)]">{c.sector}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
            <tr>
              <td className="p-4 font-semibold text-xs text-[var(--text-secondary)]">Opportunity Score</td>
              {selectedCareers.map((c) => (
                <td key={c.slug} className="p-4 font-mono-code font-extrabold text-lg text-[var(--accent-primary)]">
                  {c.scores.opportunity} <span className="text-xs font-normal text-[var(--text-secondary)]">/ 100 (#{c.rank})</span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-semibold text-xs text-[var(--text-secondary)]">India Demand &amp; Scale</td>
              {selectedCareers.map((c) => (
                <td key={c.slug} className="p-4 text-xs">
                  <strong className={`font-mono-code ${c.india_growth_pct >= 20 ? 'text-[var(--tone-emerald)]' : c.india_growth_pct < 0 ? 'text-[var(--tone-rose)]' : ''}`}>
                    {formatSignedPct(c.india_growth_pct)}
                  </strong>{' '}
                  · ~{formatHiringK(c.annual_hiring_k)} annual openings
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-semibold text-xs text-[var(--text-secondary)]">Top Indian Hubs</td>
              {selectedCareers.map((c) => (
                <td key={c.slug} className="p-4 text-xs">{c.hiring_hubs.join(', ')}</td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-semibold text-xs text-[var(--text-secondary)]">India Entry Pathway</td>
              {selectedCareers.map((c) => (
                <td key={c.slug} className="p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="block text-[var(--text-primary)] mb-0.5">{c.education_stream}</strong>
                  {c.india_pathway}
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-semibold text-xs text-[var(--text-secondary)]">GCC / Product Premium</td>
              {selectedCareers.map((c) => (
                <td key={c.slug} className="p-4 text-xs leading-relaxed text-[var(--text-secondary)]">{c.gcc_premium}</td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-semibold text-xs text-[var(--text-secondary)]">AI Impact Class</td>
              {selectedCareers.map((c) => (
                <td key={c.slug} className="p-4">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${AI_CATEGORY_COLORS[c.ai_impact.category]?.badgeClass ?? ''}`}>
                    {c.ai_impact.category} ({c.scores.ai_resilience}/100)
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-semibold text-xs text-[var(--text-secondary)]">Core Skills Needed</td>
              {selectedCareers.map((c) => (
                <td key={c.slug} className="p-4">
                  <div className="flex flex-wrap gap-1">
                    {c.india_skills.map((s) => (
                      <span key={s} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-well)] px-2 py-0.5 text-[11px]">
                        {s}
                      </span>
                    ))}
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
