import React, { useState } from 'react';
import type { NationalSnapshot } from '../lib/types';

interface Props {
  snapshot: NationalSnapshot;
  defaultExpanded?: boolean;
}

type BreakdownTab = 'rural_urban' | 'naukri' | 'jobspiq' | 'all';

export default function NationalPulseSection({ snapshot, defaultExpanded = false }: Props) {
  const [activeTab, setActiveTab] = useState<BreakdownTab>(defaultExpanded ? 'all' : 'rural_urban');

  const { plfs, naukri_jobspeak: naukri, jobspiq_remote: jobspiq, sources } = snapshot;
  const urbanRuralGap = Math.round((plfs.youth_unemployment_urban_pct - plfs.youth_unemployment_rural_pct) * 10) / 10;
  const maxSectorYoy = Math.max(...naukri.sector_yoy.map((s) => s.yoy_pct), 40);

  const showRuralUrban = activeTab === 'all' || activeTab === 'rural_urban';
  const showNaukri = activeTab === 'all' || activeTab === 'naukri';
  const showJobspiq = activeTab === 'all' || activeTab === 'jobspiq';

  return (
    <section
      aria-label="Verified All-India October 2026 national job market snapshot"
      className="surface-card p-4 sm:p-6 space-y-4 sm:space-y-5 tabular-nums"
    >
      {/* Unified Header with Default Scope + Direct Source Links */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 font-mono-code text-[10px] font-bold uppercase tracking-wider text-teal-800 whitespace-nowrap">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
              {snapshot.scope} · {snapshot.reference_period}
            </span>
            <span className="text-[11px] font-semibold text-slate-500">Verified National Snapshot</span>
          </div>
          <h2 className="font-display text-lg font-extrabold text-slate-950 sm:text-xl">
            All-India Job Market Pulse ({snapshot.short_period})
          </h2>
        </div>

        <div className="pill-scroller items-center gap-1.5 text-[10.5px] font-semibold">
          <a
            href={sources.plfs.url}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 transition hover:border-teal-600 hover:text-teal-800"
          >
            PLFS · {sources.plfs.period} ↗
          </a>
          <a
            href={sources.naukri.url}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 transition hover:border-orange-500 hover:text-orange-700"
          >
            Naukri · {sources.naukri.period} ↗
          </a>
          <a
            href={sources.jobspiq.url}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 transition hover:border-sky-500 hover:text-sky-700"
          >
            Jobspiq · {sources.jobspiq.period} ↗
          </a>
        </div>
      </div>

      {/* 1. Unified 6-Card Executive Bento: All Verified Headline Signals + Inline Source & Period */}
      <div className="bento-hairline grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        {/* Card 1: PLFS Unemployment (15+) */}
        <div className="bento-cell p-3 sm:p-3.5 flex flex-col justify-between gap-2">
          <div>
            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Unemployment (15+)
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono-code text-xl sm:text-2xl font-extrabold text-slate-950">
                {plfs.unemployment_15plus_pct.toFixed(1)}%
              </span>
              <span className="whitespace-nowrap rounded bg-emerald-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-bold text-emerald-700">
                ▼ vs 5.0%
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-600">
              Down from <strong className="text-slate-800">{plfs.unemployment_sep_2026_pct.toFixed(1)}%</strong> (Sep) &amp;{' '}
              <strong className="text-slate-800">{plfs.unemployment_oct_2025_pct.toFixed(1)}%</strong> (Oct &apos;25)
            </p>
          </div>
          <a
            href={sources.plfs.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center rounded bg-teal-50/85 px-1.5 py-0.5 font-mono-code text-[8.5px] sm:text-[9.5px] font-semibold text-teal-800 whitespace-nowrap hover:underline"
          >
            MoSPI PLFS · {sources.plfs.period} ↗
          </a>
        </div>

        {/* Card 2: PLFS Share Working (15+) */}
        <div className="bento-cell p-3 sm:p-3.5 flex flex-col justify-between gap-2">
          <div>
            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Share Working (15+)
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono-code text-xl sm:text-2xl font-extrabold text-teal-700">
                {plfs.working_share_15plus_pct.toFixed(1)}%
              </span>
              <span className="whitespace-nowrap rounded bg-emerald-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-bold text-emerald-700">
                ▲ +0.3pp
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-600">
              Up from <strong className="text-slate-800">{plfs.working_share_sep_2026_pct.toFixed(1)}%</strong> in Sep (All India WPR)
            </p>
          </div>
          <a
            href={sources.plfs.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center rounded bg-teal-50/85 px-1.5 py-0.5 font-mono-code text-[8.5px] sm:text-[9.5px] font-semibold text-teal-800 whitespace-nowrap hover:underline"
          >
            MoSPI PLFS · {sources.plfs.period} ↗
          </a>
        </div>

        {/* Card 3: PLFS Labour Force Participation (15+) */}
        <div className="bento-cell p-3 sm:p-3.5 flex flex-col justify-between gap-2">
          <div>
            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Labour Force (15+)
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono-code text-xl sm:text-2xl font-extrabold text-slate-950">
                {plfs.lfpr_15plus_pct.toFixed(1)}%
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-code text-[9.5px] font-bold text-slate-600">
                LFPR
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-600">
              All-India labour force participation, ages 15+
            </p>
          </div>
          <a
            href={sources.plfs.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center rounded bg-teal-50/85 px-1.5 py-0.5 font-mono-code text-[8.5px] sm:text-[9.5px] font-semibold text-teal-800 whitespace-nowrap hover:underline"
          >
            MoSPI PLFS · {sources.plfs.period} ↗
          </a>
        </div>

        {/* Card 4: PLFS Youth Unemployment (15–29) + Rural/Urban */}
        <div className="bento-cell p-3 sm:p-3.5 flex flex-col justify-between gap-2">
          <div>
            <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Youth Unemp (15–29)
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono-code text-xl sm:text-2xl font-extrabold text-orange-600">
                {plfs.youth_unemployment_15_29_pct.toFixed(1)}%
              </span>
              <span className="whitespace-nowrap rounded bg-orange-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-bold text-orange-700">
                All India
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-600">
              Rural <strong className="text-teal-700">{plfs.youth_unemployment_rural_pct.toFixed(1)}%</strong> · Urban{' '}
              <strong className="text-orange-700">{plfs.youth_unemployment_urban_pct.toFixed(1)}%</strong>
            </p>
          </div>
          <a
            href={sources.plfs.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center rounded bg-teal-50/85 px-1.5 py-0.5 font-mono-code text-[8.5px] sm:text-[9.5px] font-semibold text-teal-800 whitespace-nowrap hover:underline"
          >
            MoSPI PLFS · {sources.plfs.period} ↗
          </a>
        </div>

        {/* Card 5: Naukri JobSpeak — Explicitly Labeled Platform Hiring Index */}
        <div className="bento-cell p-3 sm:p-3.5 flex flex-col justify-between gap-2 bg-[#fffcf8]">
          <div>
            <div className="text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider text-orange-700 leading-tight">
              {naukri.signal_type}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono-code text-xl sm:text-2xl font-extrabold text-slate-950">
                {naukri.index_value.toLocaleString('en-IN')}
              </span>
              <span className="whitespace-nowrap rounded bg-emerald-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-bold text-emerald-700">
                +{naukri.yoy_pct}% YoY
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-600">
              <strong className="text-rose-700">{naukri.mom_pct}%</strong> vs Sep · Auto <strong className="text-slate-900">+36%</strong>, AI/ML <strong className="text-slate-900">+32%</strong>, IT <strong className="text-slate-900">+5%</strong>
            </p>
          </div>
          <a
            href={sources.naukri.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center rounded bg-orange-50 border border-orange-200/70 px-1.5 py-0.5 font-mono-code text-[8.5px] sm:text-[9.5px] font-semibold text-orange-800 whitespace-nowrap hover:underline"
          >
            Naukri · {sources.naukri.period} ↗
          </a>
        </div>

        {/* Card 6: Jobspiq Remote — Explicitly Labeled Share of Posting Sample */}
        <div className="bento-cell p-3 sm:p-3.5 flex flex-col justify-between gap-2 bg-[#f8fcff]">
          <div>
            <div className="text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider text-sky-800 leading-tight">
              {jobspiq.signal_type}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
              <span className="font-mono-code text-xl sm:text-2xl font-extrabold text-sky-900">
                {jobspiq.fully_remote_pct.toFixed(1)}%
              </span>
              <span className="whitespace-nowrap rounded bg-sky-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-bold text-sky-800">
                +{jobspiq.hybrid_pct.toFixed(1)}% Hybrid
              </span>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-600">
              Remote &amp; hybrid shares across <strong className="text-slate-900">{jobspiq.sample_postings.toLocaleString('en-US')}</strong> tech postings
            </p>
          </div>
          <a
            href={sources.jobspiq.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center rounded bg-sky-50 border border-sky-200/70 px-1.5 py-0.5 font-mono-code text-[8.5px] sm:text-[9.5px] font-semibold text-sky-800 whitespace-nowrap hover:underline"
          >
            Jobspiq · {sources.jobspiq.period} ↗
          </a>
        </div>
      </div>

      {/* 2. Interactive Breakdown Switcher (Compact Tabbed Drawer on Homepage · Expandable to All 3) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="October 2026 national snapshot breakdowns"
            className="pill-scroller items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1 w-full sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rural_urban'}
              onClick={() => setActiveTab('rural_urban')}
              className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                activeTab === 'rural_urban'
                  ? 'bg-white text-teal-800 shadow-2xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Rural vs. Urban Youth
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'naukri'}
              onClick={() => setActiveTab('naukri')}
              className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                activeTab === 'naukri'
                  ? 'bg-white text-orange-700 shadow-2xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Naukri Sector Movers
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'jobspiq'}
              onClick={() => setActiveTab('jobspiq')}
              className={`rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                activeTab === 'jobspiq'
                  ? 'bg-white text-sky-800 shadow-2xs ring-1 ring-slate-200'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Jobspiq Remote Sample
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => setActiveTab('all')}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              All 3
            </button>
          </div>

          <span className="hidden md:inline text-[11px] text-slate-500">
            Tap any lens to inspect rural/urban splits, sector YoY movers &amp; posting shares
          </span>
        </div>

        {/* Panel A: Rural vs. Urban Youth Unemployment Breakdown (MoSPI PLFS · Oct 2026) */}
        {showRuralUrban && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/75 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600">
                  Rural vs. Urban Breakdown · Ages 15–29
                </span>
                <h3 className="text-sm font-extrabold text-slate-950">
                  Urban youth unemployment ({plfs.youth_unemployment_urban_pct.toFixed(1)}%) runs {urbanRuralGap.toFixed(1)} pts above rural India ({plfs.youth_unemployment_rural_pct.toFixed(1)}%)
                </h3>
              </div>
              <a
                href={sources.plfs.url}
                target="_blank"
                rel="noopener noreferrer"
                className="whitespace-nowrap font-mono-code text-[10.5px] font-semibold text-teal-700 hover:underline"
              >
                MoSPI PLFS · {sources.plfs.period} ↗
              </a>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
              {[
                { label: 'Rural Youth (15–29)', val: plfs.youth_unemployment_rural_pct, bar: 'bg-teal-600', text: 'text-teal-800' },
                { label: 'All India Youth (15–29)', val: plfs.youth_unemployment_15_29_pct, bar: 'bg-slate-800', text: 'text-slate-900' },
                { label: 'Urban Youth (15–29)', val: plfs.youth_unemployment_urban_pct, bar: 'bg-orange-500', text: 'text-orange-700' },
              ].map((row) => (
                <div key={row.label} className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">{row.label}</span>
                    <strong className={`font-mono-code text-sm font-extrabold ${row.text}`}>{row.val.toFixed(1)}%</strong>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${Math.min(100, (row.val / 25) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Panel B & C: Naukri Platform Index + Jobspiq Posting Sample Shares */}
        {(showNaukri || showJobspiq) && (
          <div className={`grid grid-cols-1 gap-3.5 ${showNaukri && showJobspiq ? 'lg:grid-cols-12' : ''}`}>
            {showNaukri && (
              <div
                className={`rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs ${
                  showNaukri && showJobspiq ? 'lg:col-span-7' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono-code text-[10px] font-bold uppercase tracking-wider text-orange-700">
                        {naukri.signal_type}
                      </span>
                      <a
                        href={sources.naukri.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="whitespace-nowrap font-mono-code text-[10.5px] font-semibold text-slate-500 hover:text-teal-700 hover:underline"
                      >
                        Naukri JobSpeak · {sources.naukri.period} ↗
                      </a>
                    </div>
                    <h3 className="mt-1 font-display text-sm sm:text-base font-extrabold text-slate-950">
                      White-Collar Hiring Activity
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 sm:block sm:text-right">
                    <div className="font-mono-code text-xl sm:text-2xl font-extrabold text-slate-950">
                      {naukri.index_value.toLocaleString('en-IN')}
                    </div>
                    <div className="flex flex-wrap sm:justify-end gap-1.5 font-mono-code text-[10px] font-bold">
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                        ▲ +{naukri.yoy_pct}% YoY
                      </span>
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">
                        ▼ {naukri.mom_pct}% vs Sep
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 pt-0.5">
                  {naukri.sector_yoy.map((s) => (
                    <div key={s.sector} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className={s.sector === 'Overall Index' ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'}>
                          {s.sector}
                        </span>
                        <span className="font-mono-code font-extrabold text-emerald-700">+{s.yoy_pct}% YoY</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            s.yoy_pct >= 30
                              ? 'bg-teal-600'
                              : s.sector === 'Overall Index'
                              ? 'bg-slate-700'
                              : 'bg-sky-500'
                          }`}
                          style={{ width: `${Math.max(10, (s.yoy_pct / maxSectorYoy) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showJobspiq && (
              <div
                className={`rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between space-y-3.5 shadow-2xs ${
                  showNaukri && showJobspiq ? 'lg:col-span-5' : ''
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono-code text-[10px] font-bold uppercase tracking-wider text-sky-800">
                      {jobspiq.signal_type}
                    </span>
                    <a
                      href={sources.jobspiq.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="whitespace-nowrap font-mono-code text-[10.5px] font-semibold text-slate-500 hover:text-teal-700 hover:underline"
                    >
                      Jobspiq · {sources.jobspiq.period} ↗
                    </a>
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-950">
                    Remote &amp; Hybrid Tech Hiring
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Work-mode shares among{' '}
                    <strong className="font-mono-code text-slate-950">
                      {jobspiq.sample_postings.toLocaleString('en-US')}
                    </strong>{' '}
                    India tech job postings tracked by Jobspiq in October 2026.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="bg-teal-600"
                      style={{ width: `${jobspiq.fully_remote_pct}%` }}
                      title={`Fully Remote: ${jobspiq.fully_remote_pct}%`}
                    />
                    <div
                      className="bg-sky-500"
                      style={{ width: `${jobspiq.hybrid_pct}%` }}
                      title={`Hybrid: ${jobspiq.hybrid_pct}%`}
                    />
                    <div
                      className="bg-slate-300"
                      style={{ width: `${jobspiq.onsite_or_other_pct}%` }}
                      title={`On-site / Unspecified: ${jobspiq.onsite_or_other_pct}%`}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-2.5">
                      <div className="text-[9.5px] font-bold uppercase text-teal-800">Remote</div>
                      <div className="mt-0.5 font-mono-code text-base sm:text-lg font-extrabold text-teal-900">
                        {jobspiq.fully_remote_pct.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-teal-800/80">Fully remote</div>
                    </div>
                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2.5">
                      <div className="text-[9.5px] font-bold uppercase text-sky-800">Hybrid</div>
                      <div className="mt-0.5 font-mono-code text-base sm:text-lg font-extrabold text-sky-900">
                        {jobspiq.hybrid_pct.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-sky-800/80">Hybrid</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[9.5px] font-bold uppercase text-slate-600">On-site</div>
                      <div className="mt-0.5 font-mono-code text-base sm:text-lg font-extrabold text-slate-900">
                        {jobspiq.onsite_or_other_pct.toFixed(1)}%
                      </div>
                      <div className="text-[10px] text-slate-500">Office / other</div>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-2 text-[10.5px] text-slate-500">
                  Shares of Jobspiq&apos;s <strong className="text-slate-700">120,670</strong> tracked tech postings sample — not total national employment.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
