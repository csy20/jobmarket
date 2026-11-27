import React, { useEffect, useMemo, useState } from 'react';
import type { IndiaCareer } from '../lib/types';
import {
  AI_CATEGORY_COLORS,
  formatHiringK,
  formatSignedPct,
  getAICategoryColor,
  withBase,
} from '../lib/format';
import CustomFilterSelect from './ui/CustomFilterSelect';
import SalaryRangeDumbbell from './ui/SalaryRangeDumbbell';
import ScoreArcGauge from './ui/ScoreArcGauge';
import CompareToggleButton from './ui/CompareToggleButton';

interface Props {
  catalog: IndiaCareer[];
  base: string;
}

type SortKey = 'opportunity' | 'lpa_mid' | 'lpa_senior' | 'india_growth_pct' | 'annual_hiring_k' | 'ai_resilience';

export default function CareerExplorer({ catalog, base }: Props) {
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [query, setQuery] = useState('');
  const [sector, setSector] = useState('ALL');
  const [hub, setHub] = useState('ALL');
  const [stream, setStream] = useState('ALL');
  const [aiCat, setAiCat] = useState('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('opportunity');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('q')) setQuery(params.get('q') || '');
    if (params.get('sector')) setSector(params.get('sector') || 'ALL');
    if (params.get('city')) setHub(params.get('city') || 'ALL');
    if (params.get('stream')) setStream(params.get('stream') || 'ALL');
  }, []);

  const aiCategories = ['AI Tailwind', 'AI Augmented', 'Human & Physical Moat', 'AI Transforming', 'High Automation Risk'];

  const sectorOptions = useMemo(() => {
    const counts = new Map<string, number>();
    catalog.forEach((c) => counts.set(c.sector, (counts.get(c.sector) || 0) + 1));
    return [
      { value: 'ALL', label: 'All Sectors', count: catalog.length },
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([k, count]) => ({ value: k, label: k, count })),
    ];
  }, [catalog]);

  const hubOptions = useMemo(() => {
    const counts = new Map<string, number>();
    catalog.forEach((c) => c.hiring_hubs.forEach((h) => counts.set(h, (counts.get(h) || 0) + 1)));
    return [
      { value: 'ALL', label: 'All India', count: catalog.length },
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([k, count]) => ({ value: k, label: k, count })),
    ];
  }, [catalog]);

  const streamOptions = useMemo(() => {
    const counts = new Map<string, number>();
    catalog.forEach((c) => counts.set(c.education_stream, (counts.get(c.education_stream) || 0) + 1));
    return [
      { value: 'ALL', label: 'All Streams', count: catalog.length },
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([k, count]) => ({ value: k, label: k, count })),
    ];
  }, [catalog]);

  const aiOptions = useMemo(() => {
    const counts = new Map<string, number>();
    catalog.forEach((c) => counts.set(c.ai_impact.category, (counts.get(c.ai_impact.category) || 0) + 1));
    return [
      { value: 'ALL', label: 'All Classes', count: catalog.length },
      ...aiCategories.map((a) => ({
        value: a,
        label: a,
        count: counts.get(a) || 0,
        dotColor: getAICategoryColor(a),
      })),
    ];
  }, [catalog]);

  const sortOptions = [
    { value: 'opportunity', label: 'Opportunity Score' },
    { value: 'lpa_mid', label: 'Mid-Career ₹ LPA' },
    { value: 'lpa_senior', label: 'Senior Ceiling ₹ LPA' },
    { value: 'india_growth_pct', label: 'India Demand Growth' },
    { value: 'ai_resilience', label: 'AI Resilience' },
    { value: 'annual_hiring_k', label: 'Annual Hiring Scale' },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = catalog.filter((c) => {
      if (sector !== 'ALL' && c.sector !== sector) return false;
      if (hub !== 'ALL' && !c.hiring_hubs.includes(hub)) return false;
      if (stream !== 'ALL' && c.education_stream !== stream) return false;
      if (aiCat !== 'ALL' && c.ai_impact.category !== aiCat) return false;
      if (q) {
        const hay = [
          c.title,
          c.sector,
          c.education_stream,
          c.india_pathway,
          c.catalyst,
          ...c.hiring_hubs,
          ...c.india_skills,
          ...c.hot_tech,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const getVal = (c: IndiaCareer): number => {
      if (sortBy === 'opportunity') return c.scores.opportunity;
      if (sortBy === 'ai_resilience') return c.scores.ai_resilience;
      return c[sortBy];
    };

    return list.sort((a, b) => (sortDir === 'desc' ? getVal(b) - getVal(a) : getVal(a) - getVal(b)));
  }, [catalog, query, sector, hub, stream, aiCat, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const activeDropdownCount = [sector !== 'ALL', hub !== 'ALL', stream !== 'ALL', aiCat !== 'ALL'].filter(Boolean).length;
  const hasFilters = Boolean(query || activeDropdownCount > 0);

  return (
    <div className="space-y-5">
      {/* Recessed Control Well — Ergonomic Collapsible Filters on Phone · Full Grid on Desktop */}
      <div className="control-well p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-2 md:hidden">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 focus-within:border-[var(--accent-primary)]">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-[var(--text-muted)] shrink-0">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search role, skill (VLSI, SQL, CA)..."
              className="w-full bg-transparent text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((o) => !o)}
            aria-expanded={mobileFiltersOpen}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <span>Filters</span>
            {activeDropdownCount > 0 && (
              <span className="rounded-full bg-teal-700 px-1.5 py-0.5 font-mono-code text-[10px] text-white">
                {activeDropdownCount}
              </span>
            )}
            <span className="text-slate-500">{mobileFiltersOpen ? '▲' : '▾'}</span>
          </button>
        </div>

        <div className={`${mobileFiltersOpen ? 'grid' : 'hidden'} md:grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-12`}>
          <div className="hidden md:block md:col-span-4">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 focus-within:border-[var(--accent-primary)]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-[var(--text-muted)] shrink-0">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search role, skill (VLSI, SQL, CA)..."
                className="w-full bg-transparent text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <CustomFilterSelect label="Sector" value={sector} options={sectorOptions} allLabel="All" onChange={setSector} />
          </div>
          <div className="md:col-span-2">
            <CustomFilterSelect label="Region" value={hub} options={hubOptions} allLabel="All India" onChange={setHub} />
          </div>
          <div className="md:col-span-2">
            <CustomFilterSelect label="Stream" value={stream} options={streamOptions} allLabel="All" onChange={setStream} />
          </div>
          <div className="md:col-span-2">
            <CustomFilterSelect label="AI" value={aiCat} options={aiOptions} allLabel="All" onChange={setAiCat} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 pt-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
            <span>
              Showing <strong className="font-mono-code text-[var(--text-primary)]">{filtered.length}</strong> of {catalog.length} careers
            </span>
            <CustomFilterSelect
              label="Sort"
              value={sortBy}
              options={sortOptions}
              onChange={(v) => setSortBy(v as SortKey)}
              className="w-52"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSector('ALL');
                  setHub('ALL');
                  setStream('ALL');
                  setAiCat('ALL');
                }}
                className="font-bold text-[var(--accent-warm)] hover:underline cursor-pointer"
              >
                Reset All
              </button>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setView('cards')}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                view === 'cards' ? 'bg-[var(--accent-primary)] text-white shadow-2xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setView('table')}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                view === 'table' ? 'bg-[var(--accent-primary)] text-white shadow-2xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              Range Table
            </button>
          </div>
        </div>
      </div>

      {view === 'cards' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const aiMeta = AI_CATEGORY_COLORS[c.ai_impact.category];
            return (
              <article key={c.slug} className="surface-card card-interactive p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        <span className="font-mono-code font-bold text-[var(--accent-warm)]">#{c.rank}</span> · {c.sector}
                      </div>
                      <h2 className="mt-1 text-base font-extrabold text-[var(--text-primary)] leading-snug">
                        <a href={withBase(`careers/${c.slug}/`, base)} className="hover:text-[var(--accent-primary)]">
                          {c.title}
                        </a>
                      </h2>
                    </div>
                    <ScoreArcGauge score={c.scores.opportunity} size="sm" />
                  </div>

                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3">
                    <SalaryRangeDumbbell
                      entry={c.lpa_entry}
                      mid={c.lpa_mid}
                      senior={c.lpa_senior}
                      contracting={c.india_growth_pct < 0}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${aiMeta?.badgeClass ?? ''}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${aiMeta?.dotClass ?? 'bg-slate-400'}`}></span>
                      {c.ai_impact.category}
                    </span>
                    <span className={`font-mono-code font-bold ${c.india_growth_pct >= 20 ? 'text-[var(--tone-emerald)]' : c.india_growth_pct < 0 ? 'text-[var(--tone-rose)]' : 'text-[var(--text-primary)]'}`}>
                      {formatSignedPct(c.india_growth_pct)}
                    </span>
                    <span className="text-[var(--text-secondary)]">· {c.education_stream}</span>
                  </div>

                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                    <strong className="text-[var(--text-primary)]">Hubs:</strong> {c.hiring_hubs.slice(0, 4).join(', ')}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs">
                  <a href={withBase(`careers/${c.slug}/`, base)} className="font-bold text-[var(--accent-primary)] hover:underline">
                    Full Dossier →
                  </a>
                  <CompareToggleButton slug={c.slug} />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby="india-table-caption" className="responsive-table-wrapper">
          <table>
            <caption id="india-table-caption" className="sr-only">India Career Opportunity Range Table</caption>
            <thead>
              <tr>
                <th scope="col">Career &amp; Sector</th>
                <th scope="col">
                  <button type="button" onClick={() => toggleSort('opportunity')} className="cursor-pointer hover:text-[var(--accent-primary)]">
                    Score {sortBy === 'opportunity' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" onClick={() => toggleSort('lpa_mid')} className="cursor-pointer hover:text-[var(--accent-primary)]">
                    ₹ LPA Span (Shared Scale) {sortBy === 'lpa_mid' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" onClick={() => toggleSort('india_growth_pct')} className="cursor-pointer hover:text-[var(--accent-primary)]">
                    Growth {sortBy === 'india_growth_pct' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
                  </button>
                </th>
                <th scope="col">Hiring</th>
                <th scope="col">Top Hubs</th>
                <th scope="col">AI Impact</th>
                <th scope="col">Compare</th>
              </tr>
            </thead>
            <tbody className="text-sm tabular-nums">
              {filtered.map((c) => {
                const aiMeta = AI_CATEGORY_COLORS[c.ai_impact.category];
                return (
                  <tr key={c.slug}>
                    <th scope="row">
                      <div className="min-w-[190px] max-w-[250px]">
                        <a href={withBase(`careers/${c.slug}/`, base)} className="font-bold text-[var(--text-primary)] hover:text-[var(--accent-primary)]">
                          {c.title}
                        </a>
                        <div className="text-[11px] font-normal text-[var(--text-secondary)]">
                          {c.sector} · {c.education_stream}
                        </div>
                      </div>
                    </th>
                    <td data-label="Score">
                      <span className="inline-flex min-w-[44px] justify-center rounded-lg bg-[var(--accent-primary-soft)] px-2 py-0.5 font-mono-code text-xs font-extrabold text-[var(--accent-primary)]">
                        {c.scores.opportunity}
                      </span>
                    </td>
                    <td data-label="₹ LPA Span">
                      <SalaryRangeDumbbell
                        entry={c.lpa_entry}
                        mid={c.lpa_mid}
                        senior={c.lpa_senior}
                        contracting={c.india_growth_pct < 0}
                        compact
                      />
                    </td>
                    <td data-label="Growth" className="font-mono-code font-bold text-xs">
                      <span className={c.india_growth_pct >= 20 ? 'text-[var(--tone-emerald)]' : c.india_growth_pct < 0 ? 'text-[var(--tone-rose)]' : ''}>
                        {formatSignedPct(c.india_growth_pct)}
                      </span>
                    </td>
                    <td data-label="Hiring" className="font-mono-code text-xs">
                      {formatHiringK(c.annual_hiring_k)}/yr
                    </td>
                    <td data-label="Top Hubs" className="text-xs text-[var(--text-secondary)] max-w-[160px]">
                      {c.hiring_hubs.slice(0, 3).join(', ')}
                    </td>
                    <td data-label="AI Impact">
                      <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${aiMeta?.badgeClass ?? ''}`}>
                        {c.ai_impact.category}
                      </span>
                    </td>
                    <td data-label="Compare">
                      <CompareToggleButton slug={c.slug} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
