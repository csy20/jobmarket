import React, { useEffect, useMemo, useRef, useState } from 'react';
import echarts, { ensureEcharts } from '../lib/echarts';
import type { SiteMeta } from '../lib/types';
import { formatHiringK, formatLPA, formatSignedPct, withBase } from '../lib/format';
import IndiaHubMap from './IndiaHubMap';

interface Props {
  trends: any;
  skills: any;
  meta: SiteMeta;
  base: string;
}

function isDarkMode(): boolean {
  return false;
}

export default function TrendsDashboard({ trends, skills, meta, base }: Props) {
  const wbChartRef = useRef<HTMLDivElement | null>(null);
  const divergeChartRef = useRef<HTMLDivElement | null>(null);
  const wbInstance = useRef<echarts.ECharts | null>(null);
  const divergeInstance = useRef<echarts.ECharts | null>(null);

  const wbKeys = Object.keys(trends.worldbank_india || {});
  const [selectedTab, setSelectedTab] = useState<string>('workforce_shift');
  const [dark, setDark] = useState(false);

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

  // 1. Live World Bank India 10-Year Chart (Multi-series Workforce Shift + Individual Metrics)
  useEffect(() => {
    if (!wbChartRef.current) return;
    if (!wbInstance.current) wbInstance.current = ensureEcharts().init(wbChartRef.current);

    const textColor = dark ? '#e2e8f0' : '#111827';
    const subColor = dark ? '#94a3b8' : '#64748b';
    const gridColor = dark ? 'rgba(148,163,184,0.13)' : 'rgba(148,163,184,0.22)';

    const wb = trends.worldbank_india || {};

    if (
      selectedTab === 'workforce_shift' &&
      wb.services_employment_pct &&
      wb.industry_employment_pct &&
      wb.agri_employment_pct
    ) {
      const years = wb.services_employment_pct.history.map((h: any) => h.year);
      wbInstance.current.setOption(
        {
          animationDuration: 400,
          grid: { left: 42, right: 16, top: 44, bottom: 30 },
          legend: { type: 'scroll', top: 4, left: 'center', textStyle: { color: textColor, fontSize: 11 } },
          tooltip: {
            trigger: 'axis',
            confine: true,
            backgroundColor: '#ffffff',
            borderColor: '#cbd5e1',
            textStyle: { color: textColor, fontSize: 12 },
          },
          xAxis: {
            type: 'category',
            data: years,
            axisLabel: { color: subColor, fontSize: 11.5 },
            axisLine: { lineStyle: { color: gridColor } },
          },
          yAxis: {
            type: 'value',
            axisLabel: { color: subColor, fontSize: 11, formatter: (v: number) => `${v}%` },
            splitLine: { lineStyle: { color: gridColor } },
          },
          series: [
            {
              name: 'Services %',
              type: 'line',
              smooth: true,
              symbolSize: 6,
              data: wb.services_employment_pct.history.map((h: any) => h.value),
              lineStyle: { width: 3, color: '#0f766e' },
              itemStyle: { color: '#0f766e' },
            },
            {
              name: 'Industry & Mfg %',
              type: 'line',
              smooth: true,
              symbolSize: 6,
              data: wb.industry_employment_pct.history.map((h: any) => h.value),
              lineStyle: { width: 3, color: '#ea580c' },
              itemStyle: { color: '#ea580c' },
            },
            {
              name: 'Agriculture %',
              type: 'line',
              smooth: true,
              symbolSize: 6,
              data: wb.agri_employment_pct.history.map((h: any) => h.value),
              lineStyle: { width: 2.5, type: 'dashed', color: '#64748b' },
              itemStyle: { color: '#64748b' },
            },
          ],
        },
        true
      );
    } else {
      const sObj = wb[selectedTab] || wb.gdp_growth_pct;
      if (!sObj) return;
      const years = sObj.history.map((h: any) => h.year);
      const vals = sObj.history.map((h: any) => h.value);

      wbInstance.current.setOption(
        {
          animationDuration: 380,
          grid: { left: 54, right: 24, top: 24, bottom: 32 },
          tooltip: {
            trigger: 'axis',
            backgroundColor: dark ? '#0f172a' : '#ffffff',
            borderColor: dark ? '#31466d' : '#e4e1d8',
            textStyle: { color: textColor, fontSize: 12 },
            formatter: (params: any) => {
              const p = params[0];
              if (!p) return '';
              return `<strong>India · ${p.axisValue}</strong><br/>${sObj.label}: <strong>${p.data}%</strong>`;
            },
          },
          xAxis: {
            type: 'category',
            data: years,
            axisLabel: { color: subColor, fontSize: 11.5 },
            axisLine: { lineStyle: { color: gridColor } },
          },
          yAxis: {
            type: 'value',
            scale: true,
            axisLabel: { color: subColor, fontSize: 11, formatter: (v: number) => `${v}%` },
            splitLine: { lineStyle: { color: gridColor } },
          },
          series: [
            {
              name: sObj.label,
              type: 'line',
              smooth: true,
              symbol: 'circle',
              symbolSize: 7,
              data: vals,
              itemStyle: { color: dark ? '#fb923c' : '#ea580c' },
              lineStyle: { width: 3, color: dark ? '#2dd4bf' : '#0f766e' },
              areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: dark ? 'rgba(45,212,191,0.30)' : 'rgba(15,118,110,0.22)' },
                  { offset: 1, color: 'rgba(15,118,110,0.01)' },
                ]),
              },
            },
          ],
        },
        true
      );
    }

    const onResize = () => wbInstance.current?.resize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [selectedTab, trends, dark]);

  // 2. India Fastest Growing vs AI-Disrupted Watchlist Diverging Chart
  const divergingRows = useMemo(() => {
    const grow = (trends.fastest_growing || []).slice(0, 9);
    const decl = (trends.fastest_declining || []).slice(0, 6).reverse();
    return [...decl, ...grow.reverse()];
  }, [trends]);

  useEffect(() => {
    if (!divergeChartRef.current || !divergingRows.length) return;
    if (!divergeInstance.current) {
      divergeInstance.current = ensureEcharts().init(divergeChartRef.current);
      divergeInstance.current.on('click', (params: any) => {
        const slug = params?.data?.slug;
        if (slug) window.location.href = withBase(`careers/${slug}/`, base);
      });
    }

    const renderDiverge = () => {
      const w = divergeChartRef.current?.clientWidth || 720;
      const isMobile = w < 560;
      const textColor = '#09090b';
      const subColor = '#64748b';
      const gridColor = '#e2e8f0';

      divergeInstance.current?.setOption({
        animationDuration: 380,
        grid: isMobile
          ? { left: 132, right: 18, top: 10, bottom: 28 }
          : { left: 220, right: 36, top: 14, bottom: 32 },
        tooltip: {
          trigger: 'axis',
          confine: true,
          axisPointer: { type: 'shadow' },
          backgroundColor: '#ffffff',
          borderColor: '#cbd5e1',
          textStyle: { color: textColor, fontSize: 12 },
          formatter: (params: any) => {
            const d = params[0]?.data;
            if (!d) return '';
            return `<strong>${d.fullTitle}</strong><br/>India Velocity: <strong>${formatSignedPct(d.value)}</strong><br/>CTC: <strong>${formatLPA(d.entry)} → ${formatLPA(d.mid)} → ${formatLPA(d.senior)}</strong>`;
          },
        },
        xAxis: {
          type: 'value',
          splitNumber: isMobile ? 4 : 6,
          axisLabel: { color: subColor, fontSize: isMobile ? 10 : 11, formatter: (v: number) => `${v > 0 ? '+' : ''}${v}%` },
          splitLine: { lineStyle: { color: gridColor } },
        },
        yAxis: {
          type: 'category',
          data: divergingRows.map((r: any) => {
            const maxLen = isMobile ? 18 : 31;
            return r.title.length > maxLen ? `${r.title.slice(0, maxLen - 1)}…` : r.title;
          }),
          axisLabel: { color: textColor, fontSize: isMobile ? 10 : 11.5 },
          axisTick: { show: false },
        },
        series: [
          {
            type: 'bar',
            barWidth: isMobile ? 13 : 16,
            data: divergingRows.map((r: any) => ({
              value: r.india_growth_pct,
              slug: r.slug,
              fullTitle: r.title,
              entry: r.lpa_entry,
              mid: r.lpa_mid,
              senior: r.lpa_senior,
              itemStyle: {
                color: r.india_growth_pct >= 0 ? '#0f766e' : '#e11d48',
                borderRadius: r.india_growth_pct >= 0 ? [0, 5, 5, 0] : [5, 0, 0, 5],
              },
            })),
          },
        ],
      });
    };

    renderDiverge();

    const onResize = () => {
      renderDiverge();
      divergeInstance.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [divergingRows, dark, base]);

  useEffect(() => {
    return () => {
      wbInstance.current?.dispose();
      divergeInstance.current?.dispose();
    };
  }, []);

  const wbTabs = [
    { key: 'workforce_shift', label: 'Workforce Shift (Multi-Line)' },
    ...wbKeys
      .filter((k) => !['services_employment_pct', 'industry_employment_pct', 'agri_employment_pct'].includes(k))
      .map((k) => ({
        key: k,
        label: (trends.worldbank_india[k]?.label || k)
          .replace('India ', '')
          .replace(' (ILO Modeled)', ''),
      })),
  ];

  const activeWbSingle = selectedTab !== 'workforce_shift' ? trends.worldbank_india?.[selectedTab] : null;

  return (
    <div className="space-y-8">
      {/* 1. Interactive SVG India Metro Corridor Map + City Spotlight */}
      <IndiaHubMap hubs={trends.india_hubs || []} base={base} />

      {/* 2. Live World Bank India 10-Year Macro Series */}
      <section className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              Live World Bank Open Data API · India (IND) 10-Year Series
            </span>
            <h2 className="mt-0.5 text-xl font-extrabold text-[var(--text-primary)]">
              {selectedTab === 'workforce_shift'
                ? 'India Structural Workforce Shift (Services vs. Industry vs. Agri)'
                : activeWbSingle?.label || 'India Macro Indicator'}
            </h2>
            {activeWbSingle && (
              <p className="text-xs text-[var(--text-secondary)]">
                Latest ({activeWbSingle.latest_year}):{' '}
                <strong className="font-mono-code text-[var(--text-primary)]">{activeWbSingle.latest_value}%</strong> · Change since {activeWbSingle.start_year}:{' '}
                <strong className={activeWbSingle.change_over_period >= 0 ? 'text-[var(--tone-emerald)]' : 'text-[var(--tone-amber)]'}>
                  {activeWbSingle.change_over_period >= 0 ? '+' : ''}{activeWbSingle.change_over_period} pts
                </strong>
              </p>
            )}
          </div>
        </div>

        {/* Single-Row Scrollable Tab Bar */}
        <div className="control-well p-1.5">
          <div className="pill-scroller gap-1">
            {wbTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelectedTab(t.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  selectedTab === t.key
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-2xs ring-1 ring-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={wbChartRef} className="h-[300px] w-full" aria-label="Live World Bank India 10-year macro chart" />

        {/* Hairline Bento Policy Highlights */}
        <div className="bento-hairline grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {(trends.india_highlights || []).map((h: any) => (
            <div key={h.label} className="bento-cell p-4 space-y-1">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">{h.label}</div>
              <div className="font-display text-lg font-extrabold text-[var(--text-primary)]">{h.value}</div>
              <div className="text-[11px] leading-snug text-[var(--text-secondary)]">{h.sub}</div>
              <div className="pt-1 text-[10px] font-mono-code text-[var(--accent-primary)]">{h.source}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Fastest Growing vs Automation-Disrupted India Roles + GCC Pay Arbitrage */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="surface-card p-5 lg:col-span-8 space-y-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              India Structural Divergence (2026–2035)
            </span>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              Fastest-Growing Careers vs. AI-Disrupted Roles in India
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">Click any bar to jump to the India dossier &amp; ₹ LPA roadmap.</p>
          </div>
          <div ref={divergeChartRef} className="h-[460px] w-full" aria-label="India growing vs declining careers chart" />
        </div>

        <div className="space-y-5 lg:col-span-4">
          <div className="surface-accent p-5 space-y-3 border-t-[3px] border-t-orange-500">
            <span className="inline-flex rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-700">
              India Pay Arbitrage Insight
            </span>
            <h3 className="text-base font-extrabold text-slate-950">Product / GCC vs. IT Services Gap</h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Across Indian tech, data, and VLSI engineering, <strong className="text-slate-950">2,100+ Global Capability Centres</strong> and product firms pay <strong className="text-teal-700">1.5x to 2.2x</strong> more than traditional IT services at the same experience band.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1 tabular-nums text-xs">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
                <div className="text-[10px] font-semibold text-slate-500">IT Services (3–5y)</div>
                <div className="mt-0.5 font-mono-code text-base font-bold text-slate-900">₹7L – ₹12L</div>
              </div>
              <div className="rounded-xl bg-teal-50 p-3 border border-teal-200">
                <div className="text-[10px] font-semibold text-teal-800">GCC / Product (3–5y)</div>
                <div className="mt-0.5 font-mono-code text-base font-bold text-teal-800">₹18L – ₹34L</div>
              </div>
            </div>
          </div>

          <div className="surface-card p-5 space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              Live Remote &amp; Tech Feed ({meta.live_postings_sampled} postings)
            </span>
            <h3 className="text-base font-extrabold text-[var(--text-primary)]">Trending Hiring Keywords</h3>
            <div className="flex flex-wrap gap-1.5">
              {(skills.live_trending_tags || []).slice(0, 18).map((t: any) => (
                <a
                  key={t.tag}
                  href={withBase(`explore/?q=${encodeURIComponent(t.tag)}`, base)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-well)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]"
                >
                  <span>{t.tag}</span>
                  <span className="font-mono-code text-[10px] text-[var(--text-muted)]">{t.mentions}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Hairline Bento Sector Benchmark */}
      <section className="cv-section space-y-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
            India Cross-Sector Benchmark
          </span>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">Sector-Wise Opportunity &amp; ₹ LPA Median</h2>
        </div>
        <div className="bento-hairline grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {(trends.sector_summary || []).map((sec: any) => (
            <a
              key={sec.sector}
              href={withBase(`explore/?sector=${encodeURIComponent(sec.sector)}`, base)}
              className="bento-cell p-4 transition hover:bg-[var(--bg-subtle)]"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-xs leading-snug text-[var(--text-primary)]">{sec.sector}</h3>
                <span className="rounded-md bg-[var(--accent-primary-soft)] px-2 py-0.5 font-mono-code text-xs font-bold text-[var(--accent-primary)]">
                  {sec.avg_opportunity_score}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5 text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">Growth</div>
                  <div className={`font-mono-code font-bold ${sec.avg_growth_pct >= 18 ? 'text-[var(--tone-emerald)]' : sec.avg_growth_pct < 0 ? 'text-[var(--tone-rose)]' : ''}`}>
                    {formatSignedPct(sec.avg_growth_pct)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">Med CTC</div>
                  <div className="font-mono-code font-bold">{formatLPA(sec.median_lpa_mid)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--text-muted)]">Hiring</div>
                  <div className="font-mono-code font-bold">{formatHiringK(sec.total_annual_hiring_k)}</div>
                </div>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* 5. O*NET Hot Technologies Mapped to India ₹ LPA */}
      <section className="cv-section surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              O*NET 31.0 In-Demand Stack × India Compensation
            </span>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">Highest-Leverage Technologies Across Indian Roles</h2>
          </div>
          <a href={withBase('pivot/', base)} className="text-xs font-bold text-[var(--accent-primary)] hover:underline">
            Match your skills in Pivot Finder →
          </a>
        </div>
        <div className="bento-hairline grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {(skills.hot_technologies || []).slice(0, 12).map((t: any) => (
            <a
              key={t.name}
              href={withBase(`explore/?q=${encodeURIComponent(t.name)}`, base)}
              className="bento-cell p-3.5 transition hover:bg-[var(--bg-subtle)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-sm text-[var(--text-primary)] truncate">{t.name}</div>
                <span className="shrink-0 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                  {t.tracked_careers_count} roles
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-secondary)] truncate">{t.category}</div>
              <div className="mt-2.5 flex items-center justify-between text-xs font-mono-code tabular-nums">
                <span className="font-bold text-[var(--text-primary)]">Avg {formatLPA(t.avg_lpa_mid)}</span>
                <span className={t.avg_growth_pct >= 18 ? 'font-bold text-[var(--tone-emerald)]' : 'text-[var(--text-secondary)]'}>
                  {formatSignedPct(t.avg_growth_pct)}
                </span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
