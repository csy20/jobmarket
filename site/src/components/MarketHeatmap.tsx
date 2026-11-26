import React, { useMemo } from 'react';
import type { IndiaCareer } from '../lib/types';
import { formatLPA, formatSignedPct } from '../lib/format';

export type ScoredCareer = IndiaCareer & { dynamicScore: number; dynamicRank: number };

interface Props {
  careers: ScoredCareer[];
  onSelect: (slug: string) => void;
}

function shortRoleTitle(title: string): string {
  return title
    .replace(' (AI & Deep Learning)', '')
    .replace(' (LLMs & Agents)', '')
    .replace(' (Cloud & Enterprise)', '')
    .replace(' (Design & Verification)', '')
    .replace(' (Powertrain & Battery)', '')
    .replace(' (Tech & SaaS)', '')
    .replace(' (Manual / Voice)', '')
    .replace(' Executive', '');
}

function getHeatmapStyle(growth: number): {
  tileClass: string;
  titleClass: string;
  pctClass: string;
  accentBar: string;
} {
  if (growth >= 30) {
    return {
      tileClass: 'bg-emerald-50/90 border-emerald-300 hover:bg-emerald-100/80 hover:border-emerald-500',
      titleClass: 'text-emerald-950',
      pctClass: 'text-emerald-700',
      accentBar: 'bg-emerald-600',
    };
  }
  if (growth >= 20) {
    return {
      tileClass: 'bg-teal-50/85 border-teal-200 hover:bg-teal-100/70 hover:border-teal-400',
      titleClass: 'text-teal-950',
      pctClass: 'text-teal-700',
      accentBar: 'bg-teal-600',
    };
  }
  if (growth >= 10) {
    return {
      tileClass: 'bg-sky-50/80 border-sky-200 hover:bg-sky-100/70 hover:border-sky-400',
      titleClass: 'text-sky-950',
      pctClass: 'text-sky-700',
      accentBar: 'bg-sky-500',
    };
  }
  if (growth >= 0) {
    return {
      tileClass: 'bg-amber-50/80 border-amber-200 hover:bg-amber-100/75 hover:border-amber-400',
      titleClass: 'text-amber-950',
      pctClass: 'text-amber-700',
      accentBar: 'bg-amber-500',
    };
  }
  return {
    tileClass: 'bg-rose-50/90 border-rose-300 hover:bg-rose-100/80 hover:border-rose-500',
    titleClass: 'text-rose-950',
    pctClass: 'text-rose-700',
    accentBar: 'bg-rose-600',
  };
}

export default function MarketHeatmap({ careers, onSelect }: Props) {
  const sectors = useMemo(() => {
    const map = new Map<string, ScoredCareer[]>();
    for (const c of careers) {
      const list = map.get(c.sector) || [];
      list.push(c);
      map.set(c.sector, list);
    }

    return Array.from(map.entries())
      .map(([name, items]) => {
        const sorted = [...items].sort((a, b) => b.dynamicScore - a.dynamicScore);
        const avgGrowth = Math.round(sorted.reduce((acc, r) => acc + r.india_growth_pct, 0) / sorted.length);
        const avgMid = Math.round((sorted.reduce((acc, r) => acc + r.lpa_mid, 0) / sorted.length) * 10) / 10;
        const isWatchlist = avgGrowth < 0;
        return { name, items: sorted, avgGrowth, avgMid, isWatchlist };
      })
      .sort((a, b) => {
        if (a.isWatchlist !== b.isWatchlist) return a.isWatchlist ? 1 : -1;
        return b.items.length - a.items.length || b.avgGrowth - a.avgGrowth;
      });
  }, [careers]);

  const pulseStats = useMemo(() => {
    const hyper = careers.filter((c) => c.india_growth_pct >= 25).length;
    const steady = careers.filter((c) => c.india_growth_pct >= 0 && c.india_growth_pct < 25).length;
    const watch = careers.filter((c) => c.india_growth_pct < 0).length;
    return { hyper, steady, watch };
  }, [careers]);

  if (careers.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-600">
        No India roles match your current filter combination. Click <strong>Reset</strong> above to view the full heatmap.
      </div>
    );
  }

  return (
    <div className="space-y-4 tabular-nums">
      {/* Crisp White Heatmap Legend & Market Breadth Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono-code font-bold uppercase tracking-wider text-slate-500">Velocity Scale:</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-800 font-semibold">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            +30% Surge
          </span>
          <span className="inline-flex items-center gap-1.5 text-teal-800 font-semibold">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />
            +20% Strong
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-800 font-semibold">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
            +10% Steady
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-800 font-semibold">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
            &lt;0% Contracting
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono-code text-[11px]">
          <span className="text-emerald-700 font-bold">{pulseStats.hyper} Booming</span>
          <span className="text-slate-300">·</span>
          <span className="text-sky-700 font-bold">{pulseStats.steady} Expanding</span>
          <span className="text-slate-300">·</span>
          <span className="text-rose-700 font-bold">{pulseStats.watch} Watchlist</span>
        </div>
      </div>

      {/* Multi-Sector Editorial Bento Heatmap */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {sectors.map((sec) => {
          const wideSector = sec.items.length >= 10;
          return (
            <div
              key={sec.name}
              className={`rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-2xs ${
                wideSector ? 'lg:col-span-2' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      sec.isWatchlist ? 'bg-rose-500' : sec.avgGrowth >= 24 ? 'bg-emerald-600' : 'bg-teal-600'
                    }`}
                  />
                  <h3 className="truncate font-display text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    {sec.name}
                  </h3>
                  <span className="font-mono-code text-[10px] text-slate-500">({sec.items.length})</span>
                </div>
                <div className="flex items-center gap-2.5 font-mono-code text-[11px]">
                  <span className="text-slate-600">Avg {formatLPA(sec.avgMid)}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-bold ${
                      sec.avgGrowth >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {sec.avgGrowth >= 0 ? '▲ ' : '▼ '}
                    {formatSignedPct(sec.avgGrowth)}
                  </span>
                </div>
              </div>

              <div
                className={`grid gap-2 ${
                  wideSector
                    ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
                    : 'grid-cols-2 sm:grid-cols-3'
                }`}
              >
                {sec.items.map((role, idx) => {
                  const tone = getHeatmapStyle(role.india_growth_pct);
                  const isAnchor = idx === 0 && sec.items.length >= 5;
                  return (
                    <button
                      key={role.slug}
                      type="button"
                      onClick={() => onSelect(role.slug)}
                      className={`heatmap-tile group relative overflow-hidden flex flex-col justify-between rounded-xl border p-2.5 text-left cursor-pointer ${tone.tileClass} ${
                        isAnchor ? 'sm:col-span-2' : ''
                      }`}
                    >
                      <span className={`absolute top-0 left-0 right-0 h-[2.5px] ${tone.accentBar}`} aria-hidden="true" />
                      <div className="flex items-start justify-between gap-1.5 pt-0.5">
                        <span className={`font-display text-[11.5px] font-extrabold leading-tight line-clamp-2 ${tone.titleClass}`}>
                          {shortRoleTitle(role.title)}
                        </span>
                        <span className="shrink-0 font-mono-code text-[9.5px] font-bold text-slate-500">
                          #{role.dynamicRank}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-end justify-between gap-1.5 font-mono-code">
                        <div>
                          <span className="block text-[9px] uppercase tracking-wider text-slate-500">Mid CTC</span>
                          <strong className="text-xs font-extrabold text-slate-950">{formatLPA(role.lpa_mid)}</strong>
                        </div>
                        <div className="text-right">
                          <span className={`block text-xs font-extrabold ${tone.pctClass}`}>
                            {role.india_growth_pct >= 0 ? '▲' : '▼'} {formatSignedPct(role.india_growth_pct)}
                          </span>
                          <span className="text-[9px] text-slate-500">Score {Math.round(role.dynamicScore)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
