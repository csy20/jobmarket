import React, { useEffect, useMemo, useRef, useState } from 'react';
import echarts, { ensureEcharts } from '../lib/echarts';
import type { IndiaCareer, SiteMeta, WeightConfig } from '../lib/types';
import {
  AI_CATEGORY_COLORS,
  WEIGHT_PRESETS,
  computeWeightedOpportunity,
  estimateIndiaInHand,
  formatHiringK,
  formatINRMonthly,
  formatLPA,
  formatSignedPct,
  getAICategoryColor,
  withBase,
} from '../lib/format';
import SalaryRangeDumbbell from './ui/SalaryRangeDumbbell';
import ScoreArcGauge from './ui/ScoreArcGauge';
import CustomFilterSelect from './ui/CustomFilterSelect';
import CompareToggleButton from './ui/CompareToggleButton';
import MarketHeatmap from './MarketHeatmap';

interface Props {
  catalog: IndiaCareer[];
  meta: SiteMeta;
  base: string;
}

const INTENT_FILTERS = [
  { id: 'all', label: 'All 69 India Roles' },
  { id: 'top_tech', label: '₹18L+ AI & GCC Tech' },
  { id: 'deeptech', label: 'Semiconductor, EV & Solar' },
  { id: 'no_code', label: 'Non-Coding High Growth' },
  { id: 'ai_proof', label: 'AI-Proof Moats' },
  { id: 'watchlist', label: 'BPO / Automation Risk' },
];

const LANDMARK_LABELS: Record<string, string> = {
  'genai-llm-engineer': 'GenAI Eng',
  'ai-ml-engineer': 'AI / ML',
  'vlsi-semiconductor-engineer': 'VLSI Chips',
  'product-manager-tech': 'Product Mgr',
  'commercial-airline-pilot': 'Airline Pilot',
  'solar-renewable-energy-engineer': 'Solar Eng',
  'chartered-accountant': 'CA',
  'manual-data-entry-bpo-executive': 'Manual BPO',
  'l1-voice-chat-customer-support': 'L1 Support',
};

export default function OpportunityMatrix({ catalog, meta, base }: Props) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<echarts.ECharts | null>(null);
  const drawerRef = useRef<HTMLDialogElement | null>(null);

  const [terminalView, setTerminalView] = useState<'matrix' | 'heatmap'>('matrix');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [intent, setIntent] = useState<string>('all');
  const [sector, setSector] = useState<string>('ALL');
  const [hub, setHub] = useState<string>('ALL');
  const [stream, setStream] = useState<string>('ALL');
  const [aiFilter, setAiFilter] = useState<string>('ALL');
  const [preset, setPreset] = useState<string>('balanced');
  const [weights, setWeights] = useState<WeightConfig>(WEIGHT_PRESETS.balanced.weights);
  const [showSliders, setShowSliders] = useState<boolean>(false);
  const [listTab, setListTab] = useState<'winners' | 'declining'>('winners');
  const [listLayout, setListLayout] = useState<'cards' | 'tape'>('cards');
  const [drawerCareer, setDrawerCareer] = useState<(IndiaCareer & { dynamicScore: number; dynamicRank: number }) | null>(null);

  // Default to thumb-friendly Market Heatmap on phones (<768px); desktop keeps Quadrant Matrix
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setTerminalView('heatmap');
    }
  }, []);

  const aiCategories = [
    'AI Tailwind',
    'AI Augmented',
    'Human & Physical Moat',
    'AI Transforming',
    'High Automation Risk',
  ];

  const scoredCatalog = useMemo(() => {
    return catalog
      .map((c) => ({
        ...c,
        dynamicScore: computeWeightedOpportunity(c.scores, weights),
      }))
      .sort((a, b) => b.dynamicScore - a.dynamicScore)
      .map((c, idx) => ({ ...c, dynamicRank: idx + 1 }));
  }, [catalog, weights]);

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
      ...aiCategories.map((cat) => ({
        value: cat,
        label: cat,
        count: counts.get(cat) || 0,
        dotColor: getAICategoryColor(cat),
      })),
    ];
  }, [catalog]);

  const applyIntent = (id: string) => {
    setIntent(id);
    setSector('ALL');
    setHub('ALL');
    setStream('ALL');
    setAiFilter('ALL');
    setListTab(id === 'watchlist' ? 'declining' : 'winners');
  };

  const filtered = useMemo(() => {
    return scoredCatalog.filter((c) => {
      if (intent === 'top_tech' && !(c.lpa_mid >= 16.5 && c.sector === 'AI, Software & GCC Tech')) return false;
      if (
        intent === 'deeptech' &&
        !(c.sector === 'Semiconductors, EV & Deep-Tech' || c.sector === 'Clean Energy & Infra')
      )
        return false;
      if (intent === 'no_code' && !(c.sector !== 'AI, Software & GCC Tech' && c.india_growth_pct >= 15)) return false;
      if (
        intent === 'ai_proof' &&
        !(c.ai_impact.category === 'Human & Physical Moat' || c.ai_impact.resilience_score >= 85)
      )
        return false;
      if (intent === 'watchlist' && c.india_growth_pct >= 0) return false;

      if (sector !== 'ALL' && c.sector !== sector) return false;
      if (hub !== 'ALL' && !c.hiring_hubs.includes(hub)) return false;
      if (stream !== 'ALL' && c.education_stream !== stream) return false;
      if (aiFilter !== 'ALL' && c.ai_impact.category !== aiFilter) return false;
      return true;
    });
  }, [scoredCatalog, intent, sector, hub, stream, aiFilter]);

  const openQuickDrawer = (slug: string) => {
    const found = scoredCatalog.find((c) => c.slug === slug);
    if (!found) return;
    setDrawerCareer(found);
    requestAnimationFrame(() => {
      if (drawerRef.current && !drawerRef.current.open) {
        drawerRef.current.showModal();
      }
    });
  };

  const closeQuickDrawer = () => {
    drawerRef.current?.close();
  };

  const scoredRef = useRef(scoredCatalog);
  scoredRef.current = scoredCatalog;

  // Pure Crisp White Editorial ECharts Quadrant Scatter (Desktop + Mobile Adaptive)
  useEffect(() => {
    if (terminalView !== 'matrix') {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
        chartInstanceRef.current = null;
      }
      return;
    }
    if (!chartContainerRef.current) return;
    if (!chartInstanceRef.current) {
      chartInstanceRef.current = ensureEcharts().init(chartContainerRef.current);
      chartInstanceRef.current.on('click', (params: any) => {
        const slug = params?.data?.slug;
        if (slug) {
          const found = scoredRef.current.find((c) => c.slug === slug);
          if (found) {
            setDrawerCareer(found);
            requestAnimationFrame(() => {
              if (drawerRef.current && !drawerRef.current.open) {
                drawerRef.current.showModal();
              }
            });
          }
        }
      });
    }

    const chart = chartInstanceRef.current;
    const MOBILE_LANDMARKS = new Set([
      'genai-llm-engineer',
      'product-manager-tech',
      'commercial-airline-pilot',
      'manual-data-entry-bpo-executive',
    ]);

    const renderChart = () => {
      const w = chartContainerRef.current?.clientWidth || 800;
      const isMobile = w < 600;
      const textColor = '#09090b';
      const subColor = '#64748b';
      const gridColor = '#e2e8f0';
      const bgTooltip = '#ffffff';
      const borderTooltip = '#cbd5e1';

      const seriesList = aiCategories.map((cat) => {
        const dotColor = getAICategoryColor(cat);
        const points = filtered
          .filter((c) => c.ai_impact.category === cat)
          .map((c) => {
            const pin = LANDMARK_LABELS[c.slug];
            const showPin = Boolean(pin) && (!isMobile || MOBILE_LANDMARKS.has(c.slug));
            return {
              value: [c.india_growth_pct, c.lpa_mid, c.annual_hiring_k, c.dynamicScore],
              slug: c.slug,
              title: c.title,
              sector: c.sector,
              rank: c.dynamicRank,
              lpaEntry: c.lpa_entry,
              lpaMid: c.lpa_mid,
              lpaSenior: c.lpa_senior,
              hubs: c.hiring_hubs.slice(0, 3).join(', '),
              stream: c.education_stream,
              aiCategory: c.ai_impact.category,
              label: showPin
                ? {
                    show: true,
                    formatter: pin,
                    position: c.india_growth_pct > 32 ? 'left' : 'top',
                    distance: isMobile ? 4 : 7,
                    color: '#0f172a',
                    fontSize: isMobile ? 9.5 : 10.5,
                    fontWeight: 700,
                    backgroundColor: 'rgba(255, 255, 255, 0.94)',
                    borderColor: '#cbd5e1',
                    borderWidth: 1,
                    borderRadius: 5,
                    padding: isMobile ? [2, 4] : [3, 6],
                  }
                : { show: false },
            };
          });

        return {
          name: cat,
          type: 'scatter',
          data: points,
          labelLayout: { hideOverlap: true },
          symbolSize: (val: number[]) => {
            const hiringK = val[2] || 15;
            if (isMobile) {
              return Math.max(8, Math.min(20, Math.sqrt(hiringK) * 1.45 + 5));
            }
            return Math.max(13, Math.min(35, Math.sqrt(hiringK) * 2.4 + 9));
          },
          itemStyle: {
            color: dotColor,
            opacity: 0.88,
            borderColor: '#ffffff',
            borderWidth: isMobile ? 1.5 : 2,
            shadowBlur: isMobile ? 5 : 10,
            shadowColor: 'rgba(15, 23, 42, 0.14)',
          },
          emphasis: {
            scale: 1.32,
            itemStyle: { opacity: 1, borderColor: '#09090b', borderWidth: 2 },
          },
          markArea:
            cat === 'AI Tailwind'
              ? {
                  silent: true,
                  data: [
                    [
                      {
                        name: isMobile ? '' : 'BREAKOUT WINNERS',
                        xAxis: 18,
                        yAxis: 14,
                        itemStyle: { color: 'rgba(15, 118, 110, 0.055)' },
                        label: {
                          show: !isMobile,
                          position: 'insideTopRight',
                          distance: 12,
                          color: 'rgba(15, 118, 110, 0.78)',
                          fontSize: 10,
                          fontWeight: 800,
                        },
                      },
                      { xAxis: 50, yAxis: 45 },
                    ],
                    [
                      {
                        name: isMobile ? 'AT RISK' : 'AUTOMATION WATCHLIST',
                        xAxis: -35,
                        yAxis: 0,
                        itemStyle: { color: 'rgba(225, 29, 72, 0.05)' },
                        label: {
                          show: true,
                          position: 'insideTopLeft',
                          distance: isMobile ? 6 : 12,
                          color: 'rgba(190, 18, 60, 0.78)',
                          fontSize: isMobile ? 8.5 : 10,
                          fontWeight: 800,
                        },
                      },
                      { xAxis: 0, yAxis: 45 },
                    ],
                  ],
                }
              : undefined,
          markLine:
            cat === 'AI Tailwind'
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { type: 'dashed', color: '#94a3b8', width: 1.1 },
                  label: { color: '#64748b', fontSize: isMobile ? 9 : 10, fontWeight: 600 },
                  data: [
                    { xAxis: 18, label: { formatter: isMobile ? '+18%' : '+18% Velocity', position: 'insideEndTop' } },
                    { yAxis: 14, label: { formatter: isMobile ? '₹14L' : '₹14L Mid', position: 'insideEndTop' } },
                  ],
                }
              : undefined,
        };
      });

      chart.setOption(
        {
          animationDuration: 360,
          grid: isMobile
            ? { left: 42, right: 14, top: 34, bottom: 44 }
            : { left: 66, right: 24, top: 64, bottom: 52 },
          legend: isMobile
            ? { show: false }
            : {
                top: 6,
                left: 'center',
                itemGap: 18,
                textStyle: { color: textColor, fontSize: 11.5, fontWeight: 600 },
                itemWidth: 10,
                itemHeight: 10,
              },
          tooltip: {
            trigger: 'item',
            confine: true,
            backgroundColor: bgTooltip,
            borderColor: borderTooltip,
            borderWidth: 1,
            padding: isMobile ? 10 : 14,
            textStyle: { color: textColor, fontSize: 12 },
            extraCssText: 'box-shadow: 0 16px 36px -12px rgba(15,23,42,0.18); border-radius: 12px;',
            formatter: (params: any) => {
              const d = params.data;
              if (!d) return '';
              const c = getAICategoryColor(d.aiCategory);
              return `
                <div style="min-width:210px;max-width:270px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                    <strong style="font-size:13px;color:#09090b;">${d.title}</strong>
                    <span style="font-family:monospace;font-weight:700;color:${c};">#${d.rank}</span>
                  </div>
                  <div style="font-size:11px;color:${subColor};margin-bottom:8px;">${d.sector} · ${d.aiCategory}</div>
                  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px;margin-bottom:8px;font-size:11.5px;">
                    <div style="color:${subColor};font-size:10px;margin-bottom:2px;">INDIA CTC LADDER (₹ LPA)</div>
                    <strong style="font-family:monospace;color:#09090b;">${formatLPA(d.lpaEntry)} → ${formatLPA(d.lpaMid)} → ${formatLPA(d.lpaSenior)}</strong>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11.5px;">
                    <div><span style="color:${subColor};">Score:</span> <strong>${d.value[3]}/100</strong></div>
                    <div><span style="color:${subColor};">Growth:</span> <strong style="color:${d.value[0] >= 0 ? '#059669' : '#e11d48'};">${formatSignedPct(d.value[0])}</strong></div>
                    <div><span style="color:${subColor};">Hiring:</span> <strong>${formatHiringK(d.value[2])}/yr</strong></div>
                    <div><span style="color:${subColor};">Stream:</span> <strong>${d.stream}</strong></div>
                  </div>
                  <div style="margin-top:8px;padding-top:7px;border-top:1px solid #e2e8f0;font-size:10.5px;color:${c};font-weight:700;">
                    Tap bubble to Quick-Inspect &amp; Compare →
                  </div>
                </div>
              `;
            },
          },
          xAxis: {
            name: isMobile ? 'India Demand Velocity (%)' : 'India 5–10 Year Demand Velocity (%)',
            nameLocation: 'middle',
            nameGap: isMobile ? 27 : 34,
            nameTextStyle: { color: subColor, fontSize: isMobile ? 10 : 11.5, fontWeight: 600 },
            type: 'value',
            min: intent === 'watchlist' ? -32 : -30,
            max: intent === 'watchlist' ? 5 : 48,
            splitNumber: isMobile ? 4 : 6,
            axisLabel: { color: subColor, fontSize: isMobile ? 10 : 11, formatter: (v: number) => `${v > 0 ? '+' : ''}${v}%` },
            axisLine: { lineStyle: { color: '#cbd5e1' } },
            splitLine: { lineStyle: { color: gridColor } },
          },
          yAxis: {
            name: isMobile ? 'Mid CTC (₹L)' : 'Mid-Career CTC (₹ LPA)',
            nameGap: isMobile ? 12 : 16,
            nameTextStyle: { color: subColor, fontSize: isMobile ? 10 : 11.5, fontWeight: 600, align: 'left' },
            type: 'value',
            min: 0,
            max: 45,
            interval: isMobile ? 15 : undefined,
            axisLabel: { color: subColor, fontSize: isMobile ? 10 : 11, formatter: (v: number) => `₹${v}L` },
            axisLine: { lineStyle: { color: '#cbd5e1' } },
            splitLine: { lineStyle: { color: gridColor } },
          },
          series: seriesList,
        },
        true
      );
    };

    renderChart();

    const handleResize = () => {
      renderChart();
      chart.resize();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [filtered, intent, terminalView]);

  useEffect(() => {
    return () => {
      chartInstanceRef.current?.dispose();
      chartInstanceRef.current = null;
    };
  }, []);

  const handlePresetChange = (key: string) => {
    setPreset(key);
    setWeights(WEIGHT_PRESETS[key].weights);
  };

  const updateWeight = (field: keyof WeightConfig, val: number) => {
    setPreset('custom');
    setWeights((prev) => ({ ...prev, [field]: val }));
  };

  const displayedList = useMemo(() => {
    if (listTab === 'winners') return filtered.slice(0, 12);
    return [...scoredCatalog].filter((c) => c.india_growth_pct < 0).sort((a, b) => a.india_growth_pct - b.india_growth_pct);
  }, [filtered, scoredCatalog, listTab]);

  const activeFilterCount = [sector !== 'ALL', hub !== 'ALL', stream !== 'ALL', aiFilter !== 'ALL'].filter(Boolean).length;
  const hasCustomFilter = intent !== 'all' || activeFilterCount > 0;

  const drawerInHand = useMemo(
    () => (drawerCareer ? estimateIndiaInHand(drawerCareer.lpa_mid) : null),
    [drawerCareer]
  );

  return (
    <div id="india-matrix" className="space-y-8">
      {/* Single-Row Scrollable Intent Bar */}
      <div className="pill-scroller items-center gap-2 py-0.5">
        {INTENT_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => applyIntent(item.id)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              intent === item.id
                ? 'border-orange-600 bg-orange-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-600 hover:border-teal-600 hover:text-slate-950'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Flagship Pure-White 2-Mode Market Terminal (Phone Defaults Heatmap · Desktop Defaults Quadrant Matrix) */}
      <section className="surface-card p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2 w-2 rounded-full bg-teal-600"></span>
              <span className="font-mono-code text-[10px] sm:text-[10.5px] font-bold uppercase tracking-widest text-teal-700">
                All-India Career Terminal · 2026–2035
              </span>
            </div>
            <h2 className="mt-1 font-display text-lg font-extrabold text-slate-950 sm:text-2xl">
              {terminalView === 'matrix'
                ? 'All-India Career Opportunity Matrix'
                : 'All-India Career Market Heatmap'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Showing <strong className="text-slate-950 tabular-nums">{filtered.length}</strong> of {catalog.length} All-India careers ·{' '}
              {terminalView === 'matrix'
                ? 'Bubble size = hiring scale · Tap any bubble to inspect.'
                : 'Grouped by sector & colored by velocity · Tap any tile to inspect.'}
            </p>
          </div>

          <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-2">
            {/* 2-Mode Terminal Switcher */}
            <div
              role="tablist"
              aria-label="Market visualization view"
              className="grid flex-1 sm:flex-none grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={terminalView === 'matrix'}
                onClick={() => setTerminalView('matrix')}
                className={`whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                  terminalView === 'matrix'
                    ? 'bg-white text-teal-700 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true" className="shrink-0">
                  <circle cx="7.5" cy="7.5" r="2.5" />
                  <circle cx="17" cy="10" r="3" />
                  <circle cx="11" cy="17" r="2" />
                </svg>
                <span className="sm:hidden">Matrix</span>
                <span className="hidden sm:inline">Quadrant Matrix</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={terminalView === 'heatmap'}
                onClick={() => setTerminalView('heatmap')}
                className={`whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                  terminalView === 'heatmap'
                    ? 'bg-white text-orange-600 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true" className="shrink-0">
                  <rect x="3" y="3" width="8" height="8" rx="1.5" />
                  <rect x="13" y="3" width="8" height="5" rx="1.5" />
                  <rect x="13" y="10" width="8" height="11" rx="1.5" />
                  <rect x="3" y="13" width="8" height="8" rx="1.5" />
                </svg>
                <span className="sm:hidden">Heatmap</span>
                <span className="hidden sm:inline">Market Heatmap</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasCustomFilter && (
                <button
                  type="button"
                  onClick={() => applyIntent('all')}
                  className="rounded-xl border border-orange-200 bg-orange-50 px-2.5 py-2 text-[11px] sm:text-xs font-bold text-orange-700 hover:bg-orange-100 cursor-pointer"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSliders((s) => !s)}
                className={`whitespace-nowrap rounded-xl border px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                  showSliders
                    ? 'border-teal-600 bg-teal-50 text-teal-800'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-teal-600'
                }`}
              >
                {showSliders ? 'Weights ▲' : 'Weights ⚙'}
              </button>
            </div>
          </div>
        </div>

        {/* Crisp Light Recessed Filter Control Well (Collapsible on Phone · Always Open on Tablet/Desktop) */}
        <div className="control-well p-2.5 sm:p-3 space-y-2.5 sm:space-y-3">
          {/* Mobile Compact Accordion Trigger */}
          <div className="flex sm:hidden items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((o) => !o)}
              aria-expanded={mobileFiltersOpen}
              className="flex flex-1 items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span>Filter All India Roles</span>
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-teal-700 px-1.5 py-0.5 font-mono-code text-[10px] text-white">
                    {activeFilterCount}
                  </span>
                )}
              </span>
              <span className="text-slate-500">{mobileFiltersOpen ? 'Hide ▲' : 'Filters ▾'}</span>
            </button>
          </div>

          <div className={`${mobileFiltersOpen ? 'grid' : 'hidden'} sm:grid grid-cols-1 gap-2 sm:gap-2.5 sm:grid-cols-2 lg:grid-cols-4`}>
            <CustomFilterSelect
              label="Sector"
              value={sector}
              options={sectorOptions}
              allLabel="All Sectors"
              onChange={(v) => {
                setIntent('all');
                setSector(v);
              }}
            />
            <CustomFilterSelect
              label="Region"
              value={hub}
              options={hubOptions}
              allLabel="All India"
              onChange={(v) => {
                setIntent('all');
                setHub(v);
              }}
            />
            <CustomFilterSelect
              label="Stream"
              value={stream}
              options={streamOptions}
              allLabel="All Streams"
              onChange={(v) => {
                setIntent('all');
                setStream(v);
              }}
            />
            <CustomFilterSelect
              label="AI"
              value={aiFilter}
              options={aiOptions}
              allLabel="All Classes"
              onChange={(v) => {
                setIntent('all');
                setAiFilter(v);
              }}
            />
          </div>

          <div className="pill-scroller items-center gap-1.5 border-t border-slate-200/80 pt-2">
            <span className="font-mono-code text-[10.5px] font-bold uppercase tracking-wider text-slate-500 mr-1">
              Rank Lens:
            </span>
            {Object.entries(WEIGHT_PRESETS).map(([key, p]) => (
              <button
                key={key}
                type="button"
                onClick={() => handlePresetChange(key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  preset === key
                    ? 'border-teal-600 bg-white text-teal-700 shadow-2xs'
                    : 'border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-950'
                }`}
                title={p.desc}
              >
                {p.label}
              </button>
            ))}
          </div>

          {showSliders && (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
              {(
                [
                  ['growth', 'India Growth'],
                  ['compensation', '₹ LPA Package'],
                  ['momentum', 'Market Pulse'],
                  ['ai_resilience', 'AI Resilience'],
                  ['accessibility', 'Entry Access'],
                ] as [keyof WeightConfig, string][]
              ).map(([k, label]) => (
                <label key={k} className="block space-y-1.5 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span className="text-slate-600">{label}</span>
                    <span className="font-mono-code text-teal-700 font-bold">{weights[k]}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={weights[k]}
                    onChange={(e) => updateWeight(k, Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Active Terminal Visualization */}
        {terminalView === 'matrix' ? (
          <div className="space-y-2">
            {/* Wrap-proof crisp HTML legend for phone viewports (< 600px) */}
            <div className="flex sm:hidden flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-slate-200 bg-slate-50/75 px-3 py-2 text-[10.5px] font-semibold text-slate-700">
              {aiCategories.map((cat) => (
                <span key={cat} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: getAICategoryColor(cat) }}
                  />
                  <span>{cat}</span>
                </span>
              ))}
            </div>
            <div
              ref={chartContainerRef}
              className="h-[340px] w-full sm:h-[515px]"
              aria-label="All-India Career Opportunity Matrix interactive scatter plot"
            />
          </div>
        ) : (
          <MarketHeatmap careers={filtered} onSelect={openQuickDrawer} />
        )}
      </section>

      {/* Range-Dumbbell Career Leaderboard */}
      <section className="cv-section space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="control-well inline-flex items-center gap-1 p-1">
              <button
                type="button"
                onClick={() => setListTab('winners')}
                className={`whitespace-nowrap rounded-lg px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                  listTab === 'winners'
                    ? 'bg-white text-teal-700 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <span className="sm:hidden">Top ({filtered.length})</span>
                <span className="hidden sm:inline">Top Ranked in India ({filtered.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setListTab('declining')}
                className={`whitespace-nowrap rounded-lg px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                  listTab === 'declining'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <span className="sm:hidden">Risk (6)</span>
                <span className="hidden sm:inline">Automation Watchlist (6)</span>
              </button>
            </div>

            <div className="control-well inline-flex items-center gap-1 p-1">
              <button
                type="button"
                onClick={() => setListLayout('cards')}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                  listLayout === 'cards'
                    ? 'bg-white text-slate-950 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600'
                }`}
              >
                Cards
              </button>
              <button
                type="button"
                onClick={() => setListLayout('tape')}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                  listLayout === 'tape'
                    ? 'bg-white text-slate-950 shadow-2xs ring-1 ring-slate-200'
                    : 'text-slate-600'
                }`}
              >
                <span className="sm:hidden">Table</span>
                <span className="hidden sm:inline">Dense Tape</span>
              </button>
            </div>
          </div>

          <a href={withBase('explore/', base)} className="text-xs font-bold text-teal-700 hover:underline">
            Explore all {catalog.length} careers with Range Table →
          </a>
        </div>

        {listLayout === 'cards' ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {displayedList.map((c) => {
              const aiMeta = AI_CATEGORY_COLORS[c.ai_impact.category];
              return (
                <article key={c.slug} className="surface-card card-interactive flex flex-col justify-between p-5">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                          <span className="font-mono-code font-bold text-orange-600">#{c.dynamicRank}</span>
                          <span>·</span>
                          <span className="truncate">{c.sector}</span>
                        </div>
                        <h3 className="mt-1 text-base font-extrabold leading-snug text-slate-950">
                          <a href={withBase(`careers/${c.slug}/`, base)} className="hover:text-teal-700">
                            {c.title}
                          </a>
                        </h3>
                      </div>
                      <ScoreArcGauge score={c.dynamicScore} size="sm" />
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="mb-1.5 flex items-center justify-between text-[10px]">
                        <span className="font-bold uppercase tracking-wider text-slate-500">
                          India CTC Span (₹2L–₹90L scale)
                        </span>
                        <span
                          className={`font-mono-code font-bold ${
                            c.india_growth_pct >= 20
                              ? 'text-emerald-700'
                              : c.india_growth_pct < 0
                              ? 'text-rose-600'
                              : 'text-slate-900'
                          }`}
                        >
                          {formatSignedPct(c.india_growth_pct)}
                        </span>
                      </div>
                      <SalaryRangeDumbbell
                        entry={c.lpa_entry}
                        mid={c.lpa_mid}
                        senior={c.lpa_senior}
                        contracting={c.india_growth_pct < 0}
                      />
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600 line-clamp-2">{c.catalyst}</p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${aiMeta?.badgeClass ?? ''}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${aiMeta?.dotClass ?? 'bg-slate-400'}`}></span>
                        {c.ai_impact.category}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600">
                        {c.hiring_hubs.slice(0, 2).join(' · ')}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs">
                    <button
                      type="button"
                      onClick={() => openQuickDrawer(c.slug)}
                      className="font-bold text-teal-700 hover:underline cursor-pointer"
                    >
                      Quick Peek · Dossier →
                    </button>
                    <CompareToggleButton slug={c.slug} />
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="responsive-table-wrapper tabular-nums">
            <table>
              <thead>
                <tr>
                  <th>Career Role</th>
                  <th>Score</th>
                  <th>India CTC Ladder</th>
                  <th>Velocity</th>
                  <th>Hiring/Yr</th>
                  <th>AI Verdict</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayedList.map((c) => {
                  const aiMeta = AI_CATEGORY_COLORS[c.ai_impact.category];
                  return (
                    <tr key={c.slug}>
                      <th>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-code text-xs font-bold text-orange-600">#{c.dynamicRank}</span>
                          <div>
                            <a href={withBase(`careers/${c.slug}/`, base)} className="text-xs font-extrabold hover:text-teal-700">
                              {c.title}
                            </a>
                            <div className="text-[10.5px] font-normal text-slate-500">{c.sector}</div>
                          </div>
                        </div>
                      </th>
                      <td data-label="Score">
                        <span className="font-mono-code text-xs font-extrabold text-teal-700">{c.dynamicScore}</span>
                      </td>
                      <td data-label="India CTC">
                        <SalaryRangeDumbbell entry={c.lpa_entry} mid={c.lpa_mid} senior={c.lpa_senior} contracting={c.india_growth_pct < 0} compact />
                      </td>
                      <td data-label="Velocity">
                        <span
                          className={`font-mono-code text-xs font-bold ${
                            c.india_growth_pct >= 20 ? 'text-emerald-700' : c.india_growth_pct < 0 ? 'text-rose-600' : ''
                          }`}
                        >
                          {formatSignedPct(c.india_growth_pct)}
                        </span>
                      </td>
                      <td data-label="Hiring" className="font-mono-code text-xs">
                        ~{formatHiringK(c.annual_hiring_k)}
                      </td>
                      <td data-label="AI Verdict">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${aiMeta?.badgeClass ?? ''}`}>
                          {c.ai_impact.category}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openQuickDrawer(c.slug)}
                            className="text-xs font-bold text-teal-700 hover:underline cursor-pointer"
                          >
                            Peek
                          </button>
                          <CompareToggleButton slug={c.slug} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Crisp White Slide-Over Quick-Peek Drawer */}
      <dialog
        ref={drawerRef}
        className="quick-drawer"
        aria-label={drawerCareer ? `${drawerCareer.title} quick preview` : 'Career quick preview'}
        onClick={(e) => {
          if (e.target === drawerRef.current) closeQuickDrawer();
        }}
      >
        {drawerCareer && (
          <div className="flex h-full flex-col bg-white">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold text-orange-600">
                  <span className="font-mono-code">INDIA RANK #{drawerCareer.dynamicRank}</span>
                  <span>·</span>
                  <span className="truncate text-slate-500">{drawerCareer.sector}</span>
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-slate-950 leading-snug">
                  {drawerCareer.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeQuickDrawer}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
                aria-label="Close quick preview"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <ScoreArcGauge score={drawerCareer.dynamicScore} size="md" label="Score" />
                <div className="grid flex-1 grid-cols-2 gap-2.5 text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-500">India Demand</div>
                    <div
                      className={`font-mono-code text-sm font-extrabold ${
                        drawerCareer.india_growth_pct >= 20
                          ? 'text-emerald-700'
                          : drawerCareer.india_growth_pct < 0
                          ? 'text-rose-600'
                          : 'text-slate-950'
                      }`}
                    >
                      {formatSignedPct(drawerCareer.india_growth_pct)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Annual Hiring</div>
                    <div className="font-mono-code text-sm font-extrabold text-slate-950">
                      ~{formatHiringK(drawerCareer.annual_hiring_k)}/yr
                    </div>
                  </div>
                  <div className="col-span-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        AI_CATEGORY_COLORS[drawerCareer.ai_impact.category]?.badgeClass ?? ''
                      }`}
                    >
                      {drawerCareer.ai_impact.category} · AI Safe {drawerCareer.ai_impact.resilience_score}/100
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                    India CTC Ladder (₹ LPA)
                  </span>
                  {drawerInHand && (
                    <span className="font-mono-code text-[11px] font-bold text-emerald-700">
                      ~{formatINRMonthly(drawerInHand.monthlyInHandRs)} @ Mid
                    </span>
                  )}
                </div>
                <SalaryRangeDumbbell
                  entry={drawerCareer.lpa_entry}
                  mid={drawerCareer.lpa_mid}
                  senior={drawerCareer.lpa_senior}
                  contracting={drawerCareer.india_growth_pct < 0}
                  showAxisTicks
                />
                <p className="pt-1 text-[11px] text-slate-600">
                  <strong className="text-slate-950">GCC / Product Reality:</strong> {drawerCareer.gcc_premium}
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600">India Catalyst</div>
                  <p className="mt-1 leading-relaxed text-slate-900">{drawerCareer.catalyst}</p>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Typical India Pathway
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-600">{drawerCareer.india_pathway}</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Top Indian Hubs</div>
                <div className="flex flex-wrap gap-1.5">
                  {drawerCareer.hiring_hubs.map((city) => (
                    <a
                      key={city}
                      href={withBase(`explore/?city=${encodeURIComponent(city)}`, base)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900 hover:border-teal-600"
                    >
                      {city}
                    </a>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Must-Have India Skills
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {drawerCareer.india_skills.map((sk) => (
                    <span
                      key={sk}
                      className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <CompareToggleButton slug={drawerCareer.slug} variant="pill" />
              <a
                href={withBase(`careers/${drawerCareer.slug}/`, base)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-teal-800"
              >
                <span>Open Full Dossier</span>
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
