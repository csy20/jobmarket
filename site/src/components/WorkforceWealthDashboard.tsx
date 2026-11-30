import React, { useEffect, useMemo, useRef, useState } from 'react';
import echarts, { ensureEcharts } from '../lib/echarts';
import type { FieldEmploymentRecord, FieldWealthDataset } from '../lib/types';
import {
  estimateIndiaInHand,
  formatINRExact,
  formatLPA,
  formatPeopleIndian,
  formatSignedPct,
  formatWealthLakhs,
  simulateCareerWealth,
  withBase,
} from '../lib/format';

interface Props {
  data: FieldWealthDataset;
  base: string;
}

type CountMode = 'ilo' | 'plfs';
type FieldChartMode = 'headcount' | 'paradox';
type FieldSortKey =
  | 'employed'
  | 'mean_monthly_inr'
  | 'median_monthly_inr'
  | 'employment_growth_since_2018_pct'
  | 'formal_pct'
  | 'employer_pct';

type SectionId =
  | 'employment-by-field'
  | 'gva-wealth-per-worker'
  | 'personal-wealth-simulator'
  | 'promoter-ultra-wealth';

const WEALTH_PRESETS = [
  { id: 'conservative', label: 'Conservative', sub: '20% · 8% FD/Debt', savings: 20, cagr: 8 },
  { id: 'balanced', label: 'Balanced SIP', sub: '35% · 12% Nifty', savings: 35, cagr: 12 },
  { id: 'fire', label: 'Aggressive FIRE', sub: '50% · 14% Growth', savings: 50, cagr: 14 },
];

const CURVE_BENCHMARKS = [
  { slug: 'quant-risk-analyst', label: 'Quant & Finance', color: '#0f766e' },
  { slug: 'genai-llm-engineer', label: 'GenAI & GCC Tech', color: '#0284c7' },
  { slug: 'b2b-enterprise-saas-sales', label: 'B2B SaaS Sales (Non-Tech)', color: '#ea580c' },
  { slug: 'manual-data-entry-bpo-executive', label: 'Routine BPO (Watchlist)', color: '#e11d48' },
];

function getWageColor(medianMonthly: number): string {
  if (medianMonthly >= 25_000) return '#0f766e';
  if (medianMonthly >= 18_000) return '#0284c7';
  if (medianMonthly >= 13_500) return '#ea580c';
  return '#64748b';
}

function getFormalityColor(formalPct: number): string {
  if (formalPct >= 60) return '#0f766e';
  if (formalPct >= 30) return '#0284c7';
  if (formalPct >= 10) return '#ea580c';
  return '#94a3b8';
}

function buildYearlyCorpusSeries(
  lpaEntry: number,
  lpaMid: number,
  lpaSenior: number,
  savingsRatePct: number,
  cagrPct: number,
  horizonYears: number
): number[] {
  const sRate = Math.max(0.05, Math.min(0.8, savingsRatePct / 100));
  const cagr = Math.max(0, Math.min(0.25, cagrPct / 100));
  let corpus = 0;
  const pts: number[] = [];
  for (let yr = 1; yr <= horizonYears; yr++) {
    const ctc = yr <= 2 ? lpaEntry : yr <= 6 ? lpaMid : lpaSenior;
    const annualInHandLakh = estimateIndiaInHand(ctc).annualInHandRs / 100_000;
    corpus = (corpus + annualInHandLakh * sRate) * (1 + cagr);
    pts.push(Math.round(corpus * 10) / 10);
  }
  return pts;
}

function MiniSparkline({ points, positive }: { points: { year: string; plfs_lakhs: number }[]; positive: boolean }) {
  if (!points || points.length < 2) return null;
  const vals = points.map((p) => p.plfs_lakhs);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(0.01, max - min);
  const w = 132;
  const h = 34;
  const pad = 4;
  const coords = vals.map((v, i) => {
    const x = pad + (i / (vals.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = positive ? '#0f766e' : '#e11d48';
  const last = coords[coords.length - 1].split(',');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
      <circle cx={last[0]} cy={last[1]} r="3" fill={stroke} />
    </svg>
  );
}

export default function WorkforceWealthDashboard({ data, base }: Props) {
  const fieldChartRef = useRef<HTMLDivElement | null>(null);
  const gvaChartRef = useRef<HTMLDivElement | null>(null);
  const curveChartRef = useRef<HTMLDivElement | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const fieldChartInst = useRef<echarts.ECharts | null>(null);
  const gvaChartInst = useRef<echarts.ECharts | null>(null);
  const curveChartInst = useRef<echarts.ECharts | null>(null);

  const [activeSection, setActiveSection] = useState<SectionId>('employment-by-field');
  const [countMode, setCountMode] = useState<CountMode>('ilo');
  const [fieldChartMode, setFieldChartMode] = useState<FieldChartMode>('headcount');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [fieldQuery, setFieldQuery] = useState<string>('');
  const [fieldSort, setFieldSort] = useState<FieldSortKey>('employed');
  const [selectedIsic, setSelectedIsic] = useState<string>('J');

  // Interactive Personal Wealth Compounding Controls
  const [horizonYears, setHorizonYears] = useState<10 | 15>(10);
  const [savingsRatePct, setSavingsRatePct] = useState<number>(data.wealth_model_defaults.savings_rate_pct || 35);
  const [cagrPct, setCagrPct] = useState<number>(data.wealth_model_defaults.cagr_pct || 12);
  const [streamFilter, setStreamFilter] = useState<string>('ALL');

  const summary = data.workforce_summary;

  // Scroll-spy for sticky section jump bar
  useEffect(() => {
    const ids: SectionId[] = [
      'employment-by-field',
      'gva-wealth-per-worker',
      'personal-wealth-simulator',
      'promoter-ultra-wealth',
    ];
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!els.length || typeof IntersectionObserver === 'undefined') return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id as SectionId);
        }
      },
      { rootMargin: '-18% 0px -60% 0px', threshold: [0.05, 0.25, 0.5] }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const selectedField = useMemo<FieldEmploymentRecord>(() => {
    return data.fields.find((f) => f.isic_code === selectedIsic) || data.fields[0];
  }, [data.fields, selectedIsic]);

  const topPayingField = useMemo(() => {
    return [...data.fields].sort((a, b) => b.mean_monthly_inr - a.mean_monthly_inr)[0];
  }, [data.fields]);

  const largestField = useMemo(() => {
    return [...data.fields].sort((a, b) => b.plfs_employed_k - a.plfs_employed_k)[0];
  }, [data.fields]);

  // Paradox contrast aggregates
  const paradoxStats = useMemo(() => {
    const byCode = new Map(data.fields.map((f) => [f.isic_code, f]));
    const massCodes = ['A', 'F', 'G'];
    const eliteCodes = ['J', 'K', 'M'];
    const massShare = massCodes.reduce((a, c) => a + (byCode.get(c)?.workforce_share_pct || 0), 0);
    const eliteShare = eliteCodes.reduce((a, c) => a + (byCode.get(c)?.workforce_share_pct || 0), 0);
    const massCr = massCodes.reduce(
      (a, c) => a + (countMode === 'ilo' ? byCode.get(c)?.ilo_scaled_employed_cr || 0 : byCode.get(c)?.plfs_employed_cr || 0),
      0
    );
    const eliteCr = eliteCodes.reduce(
      (a, c) => a + (countMode === 'ilo' ? byCode.get(c)?.ilo_scaled_employed_cr || 0 : byCode.get(c)?.plfs_employed_cr || 0),
      0
    );
    return {
      massShare: Math.round(massShare * 10) / 10,
      eliteShare: Math.round(eliteShare * 10) / 10,
      massCr: Math.round(massCr * 10) / 10,
      eliteCr: Math.round(eliteCr * 100) / 100,
    };
  }, [data.fields, countMode]);

  const maxMeanInr = useMemo(
    () => Math.max(...data.fields.map((f) => f.mean_monthly_inr), 1),
    [data.fields]
  );

  const filteredFields = useMemo(() => {
    const q = fieldQuery.trim().toLowerCase();
    const list = data.fields.filter((f) => {
      if (groupFilter === 'HIGH_PAY' && f.mean_monthly_inr < 25_000) return false;
      if (groupFilter !== 'ALL' && groupFilter !== 'HIGH_PAY' && f.macro_group !== groupFilter) return false;
      if (q) {
        const hay = `${f.isic_code} ${f.name} ${f.short_name} ${f.tracked_sector} ${f.wealth_note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (fieldSort === 'employed') {
        const av = countMode === 'ilo' ? a.ilo_scaled_employed_k : a.plfs_employed_k;
        const bv = countMode === 'ilo' ? b.ilo_scaled_employed_k : b.plfs_employed_k;
        return bv - av;
      }
      return (b[fieldSort] as number) - (a[fieldSort] as number);
    });
  }, [data.fields, groupFilter, fieldQuery, fieldSort, countMode]);

  // 1. ECharts: 20-Field Employment Bar Chart OR Workforce-vs-Pay Paradox Bubble Plot
  useEffect(() => {
    if (!fieldChartRef.current || !data.fields.length) return;
    if (!fieldChartInst.current) {
      fieldChartInst.current = ensureEcharts().init(fieldChartRef.current);
      fieldChartInst.current.on('click', (params: any) => {
        const code = params?.data?.isic_code;
        if (code) setSelectedIsic(code);
      });
    }

    const renderChart = () => {
      const w = fieldChartRef.current?.clientWidth || 780;
      const isMobile = w < 560;

      if (fieldChartMode === 'headcount') {
        const ordered = [...data.fields].sort((a, b) => {
          const av = countMode === 'ilo' ? a.ilo_scaled_employed_k : a.plfs_employed_k;
          const bv = countMode === 'ilo' ? b.ilo_scaled_employed_k : b.plfs_employed_k;
          return av - bv;
        });

        fieldChartInst.current?.setOption(
          {
            animationDuration: 340,
            grid: isMobile
              ? { left: 118, right: 48, top: 10, bottom: 26 }
              : { left: 205, right: 72, top: 12, bottom: 30 },
            tooltip: {
              trigger: 'axis',
              confine: true,
              axisPointer: { type: 'shadow' },
              backgroundColor: '#ffffff',
              borderColor: '#cbd5e1',
              textStyle: { color: '#09090b', fontSize: 12 },
              formatter: (params: any) => {
                const d = params[0]?.data;
                if (!d) return '';
                return [
                  `<strong>${d.isic_code}. ${d.fullName}</strong>`,
                  `Employed (${countMode === 'ilo' ? 'ILO Calibrated' : 'PLFS Survey'}): <strong>${formatPeopleIndian(d.empK)}</strong> (${d.share}%)`,
                  `Mean / Median Wage: <strong>${formatINRExact(d.meanInr)}</strong> / ${formatINRExact(d.medianInr)}/mo`,
                  `Formal Jobs: <strong>${d.formalPct}%</strong> · 2018–25 Growth: <strong>${formatSignedPct(d.growthPct)}</strong>`,
                  `<span style="color:#0f766e;font-size:11px;">Click bar to inspect field below</span>`,
                ].join('<br/>');
              },
            },
            xAxis: {
              type: 'value',
              axisLabel: {
                color: '#64748b',
                fontSize: isMobile ? 9.5 : 11,
                formatter: (v: number) => `${v} Cr`,
              },
              splitLine: { lineStyle: { color: '#e2e8f0' } },
            },
            yAxis: {
              type: 'category',
              data: ordered.map((f) => {
                const maxLen = isMobile ? 16 : 27;
                return f.short_name.length > maxLen ? `${f.short_name.slice(0, maxLen - 1)}…` : f.short_name;
              }),
              axisLabel: {
                color: '#09090b',
                fontSize: isMobile ? 9.5 : 11,
                fontWeight: 600,
              },
              axisTick: { show: false },
            },
            series: [
              {
                type: 'bar',
                barWidth: isMobile ? 13 : 16,
                label: {
                  show: true,
                  position: 'right',
                  fontSize: isMobile ? 9.5 : 10.5,
                  fontFamily: 'JetBrains Mono, monospace',
                  fontWeight: 700,
                  color: '#334155',
                  formatter: (p: any) => formatPeopleIndian(p.data.empK),
                },
                data: ordered.map((f) => {
                  const empK = countMode === 'ilo' ? f.ilo_scaled_employed_k : f.plfs_employed_k;
                  const empCr = Math.round((empK / 10_000) * 100) / 100;
                  return {
                    value: empCr,
                    empK,
                    isic_code: f.isic_code,
                    fullName: f.name,
                    share: f.workforce_share_pct,
                    meanInr: f.mean_monthly_inr,
                    medianInr: f.median_monthly_inr,
                    formalPct: f.formal_pct,
                    growthPct: f.employment_growth_since_2018_pct,
                    itemStyle: {
                      color: getWageColor(f.median_monthly_inr),
                      borderRadius: [0, 5, 5, 0],
                      borderWidth: f.isic_code === selectedIsic ? 2 : 0,
                      borderColor: '#09090b',
                    },
                  };
                }),
              },
            ],
          },
          true
        );
      } else {
        const points = data.fields.map((f) => {
          const empK = countMode === 'ilo' ? f.ilo_scaled_employed_k : f.plfs_employed_k;
          const empLakhs = Math.round((empK / 100) * 10) / 10;
          const size = Math.max(15, Math.min(44, 16 + Math.max(0, f.employment_growth_since_2018_pct) * 0.28));
          const highlightCodes = new Set(['A', 'C', 'F', 'G', 'J', 'K', 'M', 'O', 'P', 'Q', 'L']);
          return {
            name: f.short_name,
            value: [empLakhs, f.mean_monthly_inr, size],
            isic_code: f.isic_code,
            fullName: f.name,
            empK,
            share: f.workforce_share_pct,
            medianInr: f.median_monthly_inr,
            formalPct: f.formal_pct,
            growthPct: f.employment_growth_since_2018_pct,
            symbolSize: size,
            itemStyle: {
              color: getFormalityColor(f.formal_pct),
              opacity: f.isic_code === selectedIsic ? 1 : 0.86,
              borderColor: f.isic_code === selectedIsic ? '#09090b' : '#ffffff',
              borderWidth: f.isic_code === selectedIsic ? 2.5 : 1.5,
            },
            label: {
              show: !isMobile && highlightCodes.has(f.isic_code),
              position: f.isic_code === 'A' ? 'left' : 'top',
              formatter: f.short_name,
              fontSize: 10,
              fontWeight: 700,
              color: '#0f172a',
            },
          };
        });

        fieldChartInst.current?.setOption(
          {
            animationDuration: 360,
            grid: isMobile
              ? { left: 50, right: 18, top: 24, bottom: 44 }
              : { left: 68, right: 28, top: 28, bottom: 48 },
            tooltip: {
              trigger: 'item',
              confine: true,
              backgroundColor: '#ffffff',
              borderColor: '#cbd5e1',
              textStyle: { color: '#09090b', fontSize: 12 },
              formatter: (params: any) => {
                const d = params.data;
                if (!d) return '';
                return [
                  `<strong>${d.isic_code}. ${d.fullName}</strong>`,
                  `Employed: <strong>${formatPeopleIndian(d.empK)}</strong> (${d.share}% of India)`,
                  `Mean Pay: <strong>${formatINRExact(d.value[1])}/mo</strong> (Median ${formatINRExact(d.medianInr)})`,
                  `Formal Jobs: <strong>${d.formalPct}%</strong> · 2018–25 Growth: <strong>${formatSignedPct(d.growthPct)}</strong>`,
                ].join('<br/>');
              },
            },
            xAxis: {
              type: 'log',
              name: isMobile ? 'Employed (Log)' : 'People Employed in India (Log Scale · Lakhs / Crores)',
              nameLocation: 'middle',
              nameGap: 30,
              nameTextStyle: { color: '#475569', fontSize: 11, fontWeight: 700 },
              min: 10,
              axisLabel: {
                color: '#64748b',
                fontSize: 10.5,
                formatter: (v: number) => (v >= 100 ? `${v / 100} Cr` : `${v}L`),
              },
              splitLine: { lineStyle: { color: '#e2e8f0', type: 'dashed' } },
            },
            yAxis: {
              type: 'value',
              name: isMobile ? 'Mean ₹/mo' : 'Official Mean Monthly Employee Wage (₹)',
              nameLocation: 'middle',
              nameGap: isMobile ? 38 : 50,
              nameTextStyle: { color: '#475569', fontSize: 11, fontWeight: 700 },
              max: 54_000,
              axisLabel: {
                color: '#64748b',
                fontSize: 10.5,
                formatter: (v: number) => `₹${Math.round(v / 1000)}K`,
              },
              splitLine: { lineStyle: { color: '#e2e8f0' } },
            },
            series: [
              {
                type: 'scatter',
                data: points,
                markLine: {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { color: '#94a3b8', type: 'dashed', width: 1.3 },
                  label: {
                    formatter: `India Mean ₹${(summary.national_mean_monthly_inr / 1000).toFixed(1)}K`,
                    fontSize: 10,
                    color: '#475569',
                    position: 'insideEndTop',
                  },
                  data: [{ yAxis: summary.national_mean_monthly_inr }],
                },
              },
            ],
          },
          true
        );
      }
    };

    renderChart();
    const onResize = () => {
      renderChart();
      fieldChartInst.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [data.fields, countMode, fieldChartMode, selectedIsic, summary.national_mean_monthly_inr]);

  // 2. ECharts: MoSPI GVA Output Share (%) vs Workforce Share (%)
  useEffect(() => {
    if (!gvaChartRef.current || !data.mospi_gva_productivity?.sectors?.length) return;
    if (!gvaChartInst.current) {
      gvaChartInst.current = ensureEcharts().init(gvaChartRef.current);
    }

    const sectors = [...data.mospi_gva_productivity.sectors].sort((a, b) => b.gva_lakh_cr - a.gva_lakh_cr);

    const renderGva = () => {
      const w = gvaChartRef.current?.clientWidth || 720;
      const isMobile = w < 560;
      gvaChartInst.current?.setOption({
        animationDuration: 340,
        legend: {
          top: 2,
          left: 'center',
          textStyle: { color: '#09090b', fontSize: 11, fontWeight: 600 },
        },
        grid: isMobile
          ? { left: 106, right: 18, top: 34, bottom: 26 }
          : { left: 188, right: 36, top: 38, bottom: 30 },
        tooltip: {
          trigger: 'axis',
          confine: true,
          axisPointer: { type: 'shadow' },
          backgroundColor: '#ffffff',
          borderColor: '#cbd5e1',
          textStyle: { color: '#09090b', fontSize: 12 },
          formatter: (params: any) => {
            const idx = params[0]?.dataIndex;
            const s = sectors[idx];
            if (!s) return '';
            return [
              `<strong>${s.name}</strong>`,
              `Economic Output (GVA): <strong>₹${s.gva_lakh_cr} Lakh Cr</strong> (${s.gva_share_pct}% of India)`,
              `Workforce Share: <strong>${s.workforce_share_pct}%</strong> (~${s.ilo_employed_cr} Cr workers)`,
              `Output per Worker: <strong style="color:#0f766e;">₹${s.gva_per_worker_lpa}L / worker / yr</strong> (${s.output_to_jobs_ratio}× share ratio)`,
            ].join('<br/>');
          },
        },
        xAxis: {
          type: 'value',
          axisLabel: { color: '#64748b', fontSize: 10.5, formatter: (v: number) => `${v}%` },
          splitLine: { lineStyle: { color: '#e2e8f0' } },
        },
        yAxis: {
          type: 'category',
          inverse: true,
          data: sectors.map((s) => (isMobile && s.short_name.length > 15 ? `${s.short_name.slice(0, 14)}…` : s.short_name)),
          axisLabel: { color: '#09090b', fontSize: isMobile ? 9.5 : 11, fontWeight: 600 },
          axisTick: { show: false },
        },
        series: [
          {
            name: '% of India Economic Output (GVA)',
            type: 'bar',
            barGap: '15%',
            barWidth: isMobile ? 8 : 11,
            data: sectors.map((s) => s.gva_share_pct),
            itemStyle: { color: '#0f766e', borderRadius: [0, 4, 4, 0] },
          },
          {
            name: '% of India Workforce',
            type: 'bar',
            barWidth: isMobile ? 8 : 11,
            data: sectors.map((s) => s.workforce_share_pct),
            itemStyle: { color: '#ea580c', borderRadius: [0, 4, 4, 0] },
          },
        ],
      });
    };

    renderGva();
    const onResize = () => {
      renderGva();
      gvaChartInst.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [data.mospi_gva_productivity]);

  // 3. ECharts: Live Multi-Track Wealth Compounding Trajectory (Year 1 → Year 10/15)
  useEffect(() => {
    if (!curveChartRef.current) return;
    if (!curveChartInst.current) {
      curveChartInst.current = ensureEcharts().init(curveChartRef.current);
    }

    const bySlug = new Map(data.career_wealth_rankings.map((c) => [c.slug, c]));
    const years = Array.from({ length: horizonYears }, (_, i) => `Yr ${i + 1}`);
    const tracks = CURVE_BENCHMARKS.map((b) => {
      const rec = bySlug.get(b.slug);
      if (!rec) return null;
      return {
        ...b,
        data: buildYearlyCorpusSeries(
          rec.lpa_entry,
          rec.lpa_mid,
          rec.lpa_senior,
          savingsRatePct,
          cagrPct,
          horizonYears
        ),
      };
    }).filter(Boolean) as { slug: string; label: string; color: string; data: number[] }[];

    const renderCurve = () => {
      const w = curveChartRef.current?.clientWidth || 680;
      const isMobile = w < 520;
      curveChartInst.current?.setOption(
        {
          animationDuration: 320,
          legend: {
            type: 'scroll',
            top: 2,
            left: 'center',
            textStyle: { color: '#09090b', fontSize: isMobile ? 10 : 11, fontWeight: 600 },
          },
          grid: isMobile
            ? { left: 48, right: 16, top: 38, bottom: 26 }
            : { left: 60, right: 24, top: 40, bottom: 28 },
          tooltip: {
            trigger: 'axis',
            confine: true,
            backgroundColor: '#ffffff',
            borderColor: '#cbd5e1',
            textStyle: { color: '#09090b', fontSize: 12 },
            formatter: (params: any[]) => {
              if (!params?.length) return '';
              const header = `<strong>${params[0].axisValue} Projected Corpus</strong>`;
              const rows = params.map(
                (p) =>
                  `<span style="display:inline-block;width:8px;height:8px;border-radius:99px;background:${p.color};margin-right:6px;"></span>${p.seriesName}: <strong>${formatWealthLakhs(p.data)}</strong>`
              );
              return [header, ...rows].join('<br/>');
            },
          },
          xAxis: {
            type: 'category',
            data: years,
            axisLabel: { color: '#64748b', fontSize: isMobile ? 10 : 11 },
            axisLine: { lineStyle: { color: '#cbd5e1' } },
          },
          yAxis: {
            type: 'value',
            axisLabel: {
              color: '#64748b',
              fontSize: isMobile ? 9.5 : 10.5,
              formatter: (v: number) => (v >= 100 ? `₹${(v / 100).toFixed(1)}Cr` : `₹${v}L`),
            },
            splitLine: { lineStyle: { color: '#e2e8f0' } },
          },
          series: tracks.map((t, i) => ({
            name: t.label,
            type: 'line',
            smooth: true,
            symbolSize: isMobile ? 4 : 6,
            data: t.data,
            lineStyle: {
              width: i === 3 ? 2 : 3,
              type: i === 3 ? 'dashed' : 'solid',
              color: t.color,
            },
            itemStyle: { color: t.color },
            areaStyle:
              i === 0
                ? {
                    color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                      { offset: 0, color: 'rgba(15,118,110,0.14)' },
                      { offset: 1, color: 'rgba(15,118,110,0.01)' },
                    ]),
                  }
                : undefined,
          })),
        },
        true
      );
    };

    renderCurve();
    const onResize = () => {
      renderCurve();
      curveChartInst.current?.resize();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [data.career_wealth_rankings, horizonYears, savingsRatePct, cagrPct]);

  useEffect(() => {
    return () => {
      fieldChartInst.current?.dispose();
      gvaChartInst.current?.dispose();
      curveChartInst.current?.dispose();
    };
  }, []);

  // 4. Dynamic Personal Wealth Simulation (All 69 Careers + All 8 Career Sectors)
  const simulatedCareers = useMemo(() => {
    return data.career_wealth_rankings
      .map((c) => {
        const sim = simulateCareerWealth(c.lpa_entry, c.lpa_mid, c.lpa_senior, savingsRatePct, cagrPct, horizonYears);
        return {
          ...c,
          simGrossLakh: sim.grossLakh,
          simInHandLakh: sim.inHandLakh,
          simNetWorthLakh: sim.netWorthLakh,
        };
      })
      .sort((a, b) => b.simNetWorthLakh - a.simNetWorthLakh);
  }, [data.career_wealth_rankings, savingsRatePct, cagrPct, horizonYears]);

  const simulatedSectors = useMemo(() => {
    const bySector = new Map<string, typeof simulatedCareers>();
    for (const c of simulatedCareers) {
      const arr = bySector.get(c.sector) || [];
      arr.push(c);
      bySector.set(c.sector, arr);
    }
    return data.sector_wealth_summary
      .map((s) => {
        const items = bySector.get(s.sector) || [];
        const n = Math.max(1, items.length);
        const avgNetWorth = Math.round((items.reduce((acc, r) => acc + r.simNetWorthLakh, 0) / n) * 10) / 10;
        const avgInHand = Math.round((items.reduce((acc, r) => acc + r.simInHandLakh, 0) / n) * 10) / 10;
        const topRole = items[0];
        return {
          ...s,
          simAvgNetWorthLakh: avgNetWorth,
          simAvgInHandLakh: avgInHand,
          simTopRole: topRole,
        };
      })
      .sort((a, b) => b.simAvgNetWorthLakh - a.simAvgNetWorthLakh);
  }, [data.sector_wealth_summary, simulatedCareers]);

  const streamOptions = useMemo(() => {
    const set = new Set<string>();
    data.career_wealth_rankings.forEach((c) => set.add(c.education_stream));
    return ['ALL', ...Array.from(set)];
  }, [data.career_wealth_rankings]);

  const topSimulatedCareers = useMemo(() => {
    return simulatedCareers
      .filter((c) => streamFilter === 'ALL' || c.education_stream === streamFilter)
      .slice(0, 15);
  }, [simulatedCareers, streamFilter]);

  const maxSectorNw = Math.max(...simulatedSectors.map((s) => s.simAvgNetWorthLakh), 1);
  const topSector = simulatedSectors[0];
  const bottomSector = simulatedSectors[simulatedSectors.length - 1];
  const sectorGapRatio =
    topSector && bottomSector && bottomSector.simAvgNetWorthLakh > 0
      ? (topSector.simAvgNetWorthLakh / bottomSector.simAvgNetWorthLakh).toFixed(1)
      : '3.7';

  const sectionLinks: { id: SectionId; num: string; label: string }[] = [
    { id: 'employment-by-field', num: '01', label: 'People Employed (20 Fields)' },
    { id: 'gva-wealth-per-worker', num: '02', label: 'Wealth per Worker (GVA)' },
    { id: 'personal-wealth-simulator', num: '03', label: 'Career Wealth Simulator' },
    { id: 'promoter-ultra-wealth', num: '04', label: '₹1,000 Cr+ Promoter Wealth' },
  ];

  const handleSelectFieldFromTable = (code: string) => {
    setSelectedIsic(code);
    inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <div className="space-y-6 sm:space-y-8 tabular-nums">
      {/* Executive 4-Card Answer Strip */}
      <section aria-label="India workforce and wealth headline numbers" className="bento-hairline grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bento-cell p-4 flex flex-col justify-between gap-2 relative">
          <span className="absolute top-0 left-0 right-0 h-[2.5px] bg-teal-600" aria-hidden="true" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">All-India Employed ({data.reference_year})</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-code text-2xl font-extrabold text-slate-950">
                {summary.ilo_modelled_total_employed_cr} Cr
              </span>
              <span className="rounded bg-teal-50 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-teal-800">
                {summary.field_count} Fields
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-600">
              ILO pop-calibrated ({summary.plfs_total_employed_cr} Cr PLFS raw) ·{' '}
              <strong className="text-slate-900">{summary.national_formal_pct}%</strong> formal workforce overall.
            </p>
          </div>
          <span className="inline-flex w-fit rounded bg-teal-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-semibold text-teal-800">
            ILOSTAT / MoSPI PLFS · {data.reference_year}
          </span>
        </div>

        <div className="bento-cell p-4 flex flex-col justify-between gap-2 relative">
          <span className="absolute top-0 left-0 right-0 h-[2.5px] bg-orange-500" aria-hidden="true" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Biggest Employer</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-code text-2xl font-extrabold text-orange-600">
                {largestField.workforce_share_pct.toFixed(1)}%
              </span>
              <span className="font-display text-xs font-extrabold text-slate-900">Agriculture</span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-600">
              ~<strong className="text-slate-900">{largestField.ilo_scaled_employed_cr} Cr</strong> workers ({largestField.plfs_employed_cr} Cr PLFS),{' '}
              <strong className="text-rose-700">{largestField.informal_pct}% informal</strong>, {formatINRExact(largestField.median_monthly_inr)}/mo median.
            </p>
          </div>
          <span className="inline-flex w-fit rounded bg-orange-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-semibold text-orange-800">
            ISIC Section A · PLFS {data.reference_year}
          </span>
        </div>

        <div className="bento-cell p-4 flex flex-col justify-between gap-2 relative">
          <span className="absolute top-0 left-0 right-0 h-[2.5px] bg-emerald-600" aria-hidden="true" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">#1 Highest-Paying Field</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-code text-2xl font-extrabold text-teal-700">
                {formatINRExact(topPayingField.mean_monthly_inr)}
              </span>
              <span className="font-mono-code text-[10px] font-bold text-slate-500">/mo mean</span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-600">
              <strong className="text-slate-900">{topPayingField.short_name}</strong> ({formatINRExact(topPayingField.median_monthly_inr)} median ·{' '}
              <strong className="text-emerald-700">{topPayingField.vs_national_median_x}× India</strong>) — only{' '}
              <strong className="text-slate-900">{topPayingField.workforce_share_pct}%</strong> of jobs.
            </p>
          </div>
          <span className="inline-flex w-fit rounded bg-emerald-50 px-1.5 py-0.5 font-mono-code text-[9.5px] font-semibold text-emerald-800">
            ISIC Section J · {formatSignedPct(topPayingField.employment_growth_since_2018_pct)} since 2018
          </span>
        </div>

        <div className="bento-cell p-4 flex flex-col justify-between gap-2 bg-[#fffcf8] relative">
          <span className="absolute top-0 left-0 right-0 h-[2.5px] bg-sky-600" aria-hidden="true" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-orange-700">Top Wealth Engines</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-code text-2xl font-extrabold text-slate-950">27.0%</span>
              <span className="text-[11px] font-bold text-slate-700">GVA from 5% jobs</span>
            </div>
            <p className="mt-1 text-[11px] leading-snug text-slate-600">
              <strong className="text-slate-900">Finance, IT &amp; Prof.</strong> lead output/worker;{' '}
              <strong className="text-slate-900">Industrial (166), Chemicals (142) &amp; Pharma (136)</strong> top Hurun 2026.
            </p>
          </div>
          <span className="inline-flex w-fit rounded bg-slate-100 px-1.5 py-0.5 font-mono-code text-[9.5px] font-semibold text-slate-700">
            MoSPI FY26 GVA &amp; Hurun 2026
          </span>
        </div>
      </section>

      {/* Sticky Scroll-Spy Section Switcher */}
      <div className="sticky top-[54px] sm:top-[62px] z-20 -mx-1 px-1 py-1">
        <nav
          aria-label="Workforce and wealth sections"
          className="rounded-2xl border border-slate-200/95 bg-white/92 p-1.5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.18)] backdrop-blur-xl"
        >
          <div className="pill-scroller gap-1.5 text-xs font-bold">
            {sectionLinks.map((sec) => {
              const active = activeSection === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  onClick={() => setActiveSection(sec.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition whitespace-nowrap ${
                    active
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  <span
                    className={`font-mono-code text-[10px] font-extrabold ${
                      active ? 'text-teal-200' : 'text-slate-400'
                    }`}
                  >
                    {sec.num}
                  </span>
                  <span>{sec.label}</span>
                </a>
              );
            })}
          </div>
        </nav>
      </div>

      {/* =====================================================================
          SECTION 1: HOW MANY PEOPLE ARE EMPLOYED IN EACH FIELD (20 ISIC FIELDS)
         ===================================================================== */}
      <section id="employment-by-field" className="scroll-mt-32 surface-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-teal-700">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-600"></span>
              01 · Official All-India Workforce Census · ILOSTAT / MoSPI PLFS ({data.reference_year})
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
              How Many People Are Employed in Each Field in India?
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Every worker in India mapped across <strong className="text-slate-900">20 official ISIC Rev. 4 fields</strong>. Switch views to see why India&apos;s highest-paying fields employ the smallest slice of the workforce.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setFieldChartMode('headcount')}
                className={`rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                  fieldChartMode === 'headcount' ? 'bg-white text-teal-800 shadow-2xs' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Headcount Bars
              </button>
              <button
                type="button"
                onClick={() => setFieldChartMode('paradox')}
                className={`rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                  fieldChartMode === 'paradox' ? 'bg-white text-orange-700 shadow-2xs' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Jobs vs. Pay Paradox
              </button>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setCountMode('ilo')}
                className={`rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                  countMode === 'ilo' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-950'
                }`}
                title="PLFS shares calibrated to ILO Nov 2025 total population workforce (59.16 Cr)"
              >
                ILO Pop ({summary.ilo_modelled_total_employed_cr} Cr)
              </button>
              <button
                type="button"
                onClick={() => setCountMode('plfs')}
                className={`rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                  countMode === 'plfs' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-950'
                }`}
                title="Raw MoSPI PLFS microdata sample-weighted count (47.66 Cr)"
              >
                PLFS Raw ({summary.plfs_total_employed_cr} Cr)
              </button>
            </div>
          </div>
        </div>

        {/* The India Workforce vs. Wealth Paradox 2-Second Contrast Strip */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-orange-200/90 bg-gradient-to-br from-orange-50/70 via-white to-white p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-orange-700">
                Where Mass India Works
              </span>
              <div className="font-display text-sm sm:text-base font-extrabold text-slate-950">
                Agriculture + Construction + Retail Trade
              </div>
              <p className="text-[11px] text-slate-600">
                <strong className="text-slate-900">{paradoxStats.massCr} Cr people</strong> · ₹9K–₹12.5K/mo median · <strong className="text-rose-700">&lt;8% formal</strong>
              </p>
            </div>
            <div className="shrink-0 text-right font-mono-code">
              <div className="text-2xl sm:text-3xl font-extrabold text-orange-600">{paradoxStats.massShare}%</div>
              <div className="text-[10px] font-semibold text-slate-500">of all jobs</div>
            </div>
          </div>

          <div className="rounded-2xl border border-teal-200/90 bg-gradient-to-br from-teal-50/75 via-white to-white p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="font-mono-code text-[10px] font-bold uppercase tracking-wider text-teal-800">
                Where High-Pay Formal Jobs Sit
              </span>
              <div className="font-display text-sm sm:text-base font-extrabold text-slate-950">
                IT / Software + Finance (BFSI) + Law / CA / Consulting
              </div>
              <p className="text-[11px] text-slate-600">
                <strong className="text-slate-900">{paradoxStats.eliteCr} Cr people</strong> · ₹25K–₹40K/mo median · <strong className="text-teal-800">34%–75% formal</strong>
              </p>
            </div>
            <div className="shrink-0 text-right font-mono-code">
              <div className="text-2xl sm:text-3xl font-extrabold text-teal-700">{paradoxStats.eliteShare}%</div>
              <div className="text-[10px] font-semibold text-slate-500">of all jobs</div>
            </div>
          </div>
        </div>

        {/* Chart Color Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-[11px]">
          {fieldChartMode === 'headcount' ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono-code text-[10px] font-bold uppercase text-slate-500">Bar Color = Median Monthly Wage:</span>
              <span className="inline-flex items-center gap-1 font-semibold text-teal-800"><span className="h-2.5 w-2.5 rounded-xs bg-teal-700" /> ₹25K+</span>
              <span className="inline-flex items-center gap-1 font-semibold text-sky-800"><span className="h-2.5 w-2.5 rounded-xs bg-sky-600" /> ₹18K–₹25K</span>
              <span className="inline-flex items-center gap-1 font-semibold text-orange-800"><span className="h-2.5 w-2.5 rounded-xs bg-orange-600" /> ₹13.5K–₹18K</span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-600"><span className="h-2.5 w-2.5 rounded-xs bg-slate-500" /> &lt;₹13.5K</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono-code text-[10px] font-bold uppercase text-slate-500">Bubble Color = Formal % (Size = 2018–25 Job Growth):</span>
              <span className="inline-flex items-center gap-1 font-semibold text-teal-800"><span className="h-2.5 w-2.5 rounded-full bg-teal-700" /> 60%+ Formal</span>
              <span className="inline-flex items-center gap-1 font-semibold text-sky-800"><span className="h-2.5 w-2.5 rounded-full bg-sky-600" /> 30–60%</span>
              <span className="inline-flex items-center gap-1 font-semibold text-orange-800"><span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> 10–30%</span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-600"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> &lt;10% Formal</span>
            </div>
          )}
          <span className="font-mono-code text-[10.5px] text-slate-500">Click any field to inspect ↓</span>
        </div>

        {/* Main ECharts Canvas */}
        <div
          ref={fieldChartRef}
          className={fieldChartMode === 'headcount' ? 'h-[530px] sm:h-[570px] w-full' : 'h-[370px] sm:h-[420px] w-full'}
          aria-label="India employment across 20 ISIC fields chart"
        />

        {/* Selected Field Deep-Dive Inspector with 2018→2025 Sparkline */}
        {selectedField && (
          <div
            ref={inspectorRef}
            className="scroll-mt-32 rounded-2xl border border-teal-200/90 bg-gradient-to-br from-teal-50/55 via-white to-white p-4 sm:p-5 space-y-3.5 shadow-2xs"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-teal-700 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white">
                    ISIC {selectedField.isic_code}
                  </span>
                  <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-700">
                    {selectedField.macro_group}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono-code text-[10px] font-bold ${
                      selectedField.employment_growth_since_2018_pct >= 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {formatSignedPct(selectedField.employment_growth_since_2018_pct)} jobs ({data.base_growth_year}–{data.reference_year})
                  </span>
                </div>
                <h3 className="mt-1.5 font-display text-base sm:text-lg font-extrabold text-slate-950">
                  {selectedField.name}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {selectedField.history?.length >= 2 && (
                  <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
                    <div>
                      <div className="text-[9.5px] font-bold uppercase text-slate-400">2018 → 2025 Trend</div>
                      <div className="font-mono-code text-[11px] font-extrabold text-teal-800">
                        {selectedField.history[0].plfs_lakhs}L → {selectedField.history[selectedField.history.length - 1].plfs_lakhs}L
                      </div>
                    </div>
                    <MiniSparkline
                      points={selectedField.history}
                      positive={selectedField.employment_growth_since_2018_pct >= 0}
                    />
                  </div>
                )}

                <a
                  href={withBase(`explore/?sector=${encodeURIComponent(selectedField.tracked_sector)}`, base)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-teal-800 whitespace-nowrap"
                >
                  <span>Explore {selectedField.tracked_sector} →</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 text-xs">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Employed (ILO / PLFS)</div>
                <div className="mt-0.5 font-mono-code text-base font-extrabold text-slate-950">
                  {formatPeopleIndian(selectedField.ilo_scaled_employed_k)}
                </div>
                <div className="text-[10.5px] text-slate-500">
                  {formatPeopleIndian(selectedField.plfs_employed_k)} PLFS · {selectedField.workforce_share_pct}% share
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Mean / Median Pay</div>
                <div className="mt-0.5 font-mono-code text-base font-extrabold text-teal-800">
                  {formatINRExact(selectedField.mean_monthly_inr)}
                </div>
                <div className="text-[10.5px] text-slate-500">
                  Median {formatINRExact(selectedField.median_monthly_inr)}/mo ({selectedField.vs_national_median_x}× India)
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Formal Jobs</div>
                <div className="mt-0.5 font-mono-code text-base font-extrabold text-slate-950">
                  {selectedField.formal_pct}%
                </div>
                <div className="text-[10.5px] text-slate-500">{selectedField.informal_pct}% informal</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Salaried vs. Solo</div>
                <div className="mt-0.5 font-mono-code text-base font-extrabold text-slate-950">
                  {selectedField.salaried_pct}%
                </div>
                <div className="text-[10.5px] text-slate-500">Salaried · {selectedField.own_account_pct}% solo</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 col-span-2 sm:col-span-1">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Business Owners</div>
                <div className="mt-0.5 font-mono-code text-base font-extrabold text-orange-700">
                  {selectedField.employer_pct}%
                </div>
                <div className="text-[10.5px] text-slate-500">Employers hiring staff</div>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-700">
              <strong className="text-slate-950">Wealth &amp; Market Takeaway:</strong> {selectedField.wealth_note}
            </p>
          </div>
        )}

        {/* Filterable & Sortable 20-Field Directory Table with Inline Proportion Bars & Mobile Card Stacking */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="pill-scroller gap-1.5 text-[11px] font-bold">
              {[
                { id: 'ALL', label: `All ${data.fields.length} Fields` },
                { id: 'Services', label: 'Services' },
                { id: 'Industry', label: 'Industry & Mfg' },
                { id: 'Primary', label: 'Agriculture' },
                { id: 'HIGH_PAY', label: 'High Pay (₹25K+)' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGroupFilter(tab.id)}
                  className={`rounded-lg border px-2.5 py-1.5 transition cursor-pointer whitespace-nowrap ${
                    groupFilter === tab.id
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="search"
                value={fieldQuery}
                onChange={(e) => setFieldQuery(e.target.value)}
                placeholder="Filter field (IT, Health, Finance...)"
                className="w-full sm:w-52 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              <select
                aria-label="Sort 20 fields"
                value={fieldSort}
                onChange={(e) => setFieldSort(e.target.value as FieldSortKey)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-teal-600 focus:outline-none cursor-pointer"
              >
                <option value="employed">Sort: People Employed</option>
                <option value="mean_monthly_inr">Sort: Mean Pay (₹/mo)</option>
                <option value="median_monthly_inr">Sort: Median Pay (₹/mo)</option>
                <option value="employment_growth_since_2018_pct">Sort: 2018–25 Job Growth</option>
                <option value="formal_pct">Sort: Formal Jobs %</option>
                <option value="employer_pct">Sort: Business Owners %</option>
              </select>
            </div>
          </div>

          <div className="responsive-table-wrapper">
            <table className="text-xs">
              <thead>
                <tr>
                  <th>ISIC Economic Field</th>
                  <th className="text-right">Employed ({countMode === 'ilo' ? 'ILO Cal.' : 'PLFS'})</th>
                  <th className="text-right">Share</th>
                  <th className="text-right">2018–25</th>
                  <th className="text-right">Mean ₹/mo</th>
                  <th className="text-right">Median ₹/mo</th>
                  <th className="text-right">Formal</th>
                  <th className="text-right">Owners</th>
                </tr>
              </thead>
              <tbody>
                {filteredFields.map((f) => {
                  const empK = countMode === 'ilo' ? f.ilo_scaled_employed_k : f.plfs_employed_k;
                  const active = f.isic_code === selectedIsic;
                  const wagePct = Math.round((f.mean_monthly_inr / maxMeanInr) * 100);
                  const sharePctBar = Math.min(100, Math.round((f.workforce_share_pct / 42) * 100));
                  return (
                    <tr
                      key={f.isic_code}
                      onClick={() => handleSelectFieldFromTable(f.isic_code)}
                      className={`cursor-pointer transition ${active ? '!bg-teal-50/75' : ''}`}
                    >
                      <th scope="row" className={active ? '!bg-teal-50/75' : ''}>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono-code text-[10px] font-extrabold ${
                              active ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {f.isic_code}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-950">{f.short_name}</div>
                            <div className="text-[10.5px] font-normal text-slate-500 line-clamp-1 max-w-[230px]">
                              {f.name}
                            </div>
                          </div>
                        </div>
                      </th>
                      <td data-label="Employed" className="text-right font-mono-code font-extrabold text-slate-950">
                        <div>{formatPeopleIndian(empK)}</div>
                        <div className="mt-1 ml-auto h-1 w-16 overflow-hidden rounded-full bg-slate-100 hidden sm:block">
                          <div className="h-full rounded-full bg-orange-400" style={{ width: `${Math.max(4, sharePctBar)}%` }} />
                        </div>
                      </td>
                      <td data-label="Workforce Share" className="text-right font-mono-code text-slate-600">
                        {f.workforce_share_pct.toFixed(1)}%
                      </td>
                      <td data-label="2018–25 Growth" className="text-right font-mono-code font-bold">
                        <span
                          className={
                            f.employment_growth_since_2018_pct >= 50
                              ? 'text-emerald-700'
                              : f.employment_growth_since_2018_pct < 0
                              ? 'text-rose-600'
                              : 'text-slate-700'
                          }
                        >
                          {formatSignedPct(f.employment_growth_since_2018_pct)}
                        </span>
                      </td>
                      <td data-label="Mean Monthly Pay" className="text-right font-mono-code font-extrabold text-teal-800">
                        <div>{formatINRExact(f.mean_monthly_inr)}</div>
                        <div className="mt-1 ml-auto h-1 w-16 overflow-hidden rounded-full bg-slate-100 hidden sm:block">
                          <div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.max(6, wagePct)}%` }} />
                        </div>
                      </td>
                      <td data-label="Median Monthly Pay" className="text-right font-mono-code text-slate-700">
                        {formatINRExact(f.median_monthly_inr)}
                      </td>
                      <td data-label="Formal Jobs" className="text-right font-mono-code">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                            f.formal_pct >= 60
                              ? 'bg-emerald-50 text-emerald-800'
                              : f.formal_pct >= 25
                              ? 'bg-sky-50 text-sky-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {f.formal_pct.toFixed(0)}%
                        </span>
                      </td>
                      <td data-label="Business Owners" className="text-right font-mono-code text-slate-700">
                        {f.employer_pct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            <strong className="text-slate-700">Methodology note:</strong> {summary.methodology_note}
          </p>
        </div>

        {/* Companion Breakdown: ISCO-08 Skill Ladder + Rural/Urban + NASSCOM Tech */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 pt-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                  By Skill / Occupation Tier · ISCO-08 ({data.reference_year})
                </span>
                <h3 className="text-sm font-extrabold text-slate-950">
                  Moving from Manual to Professional/Manager Multiplies Pay 3.3×–4.4×
                </h3>
              </div>
              <span className="font-mono-code text-[10px] font-semibold text-slate-500">PLFS / ILOSTAT</span>
            </div>

            <div className="space-y-2 text-xs">
              {data.occupations.map((ocu) => {
                const pctBar = Math.min(100, (ocu.mean_monthly_inr / 55_000) * 100);
                const empCr = countMode === 'ilo' ? ocu.ilo_scaled_employed_cr : ocu.plfs_employed_cr;
                return (
                  <div key={ocu.isco_code} className="rounded-xl border border-slate-200 bg-white px-3 py-2 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-bold text-slate-900">{ocu.title}</span>
                      <div className="flex items-center gap-2.5 font-mono-code">
                        <span className="text-[11px] text-slate-500">
                          {empCr.toFixed(2)} Cr ({ocu.workforce_share_pct}%)
                        </span>
                        <strong className="text-teal-800">{formatINRExact(ocu.mean_monthly_inr)}/mo</strong>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          ocu.mean_monthly_inr >= 35_000
                            ? 'bg-teal-600'
                            : ocu.mean_monthly_inr >= 20_000
                            ? 'bg-sky-500'
                            : 'bg-slate-400'
                        }`}
                        style={{ width: `${pctBar}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600">
                  Rural vs. Urban Workforce Split ({data.reference_year})
                </span>
                <h3 className="text-sm font-extrabold text-slate-950">Where India&apos;s Sectors Sit Geographically</h3>
              </div>
              <div className="space-y-2.5 text-xs">
                {data.rural_urban_sectors.map((ru) => (
                  <div key={ru.sector} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{ru.sector}</span>
                      <span className="font-mono-code text-[11px] text-slate-600">
                        Rural <strong className="text-orange-700">{ru.rural_pct}%</strong> · Urban{' '}
                        <strong className="text-teal-700">{ru.urban_pct}%</strong>
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="bg-orange-400" style={{ width: `${ru.rural_pct}%` }} />
                      <div className="bg-teal-600" style={{ width: `${ru.urban_pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-teal-200 bg-teal-50/45 p-4 space-y-2.5 flex-1">
              <span className="rounded bg-teal-700 px-2 py-0.5 font-mono-code text-[9.5px] font-bold uppercase text-white">
                NASSCOM FY 2025–26 Tech Headcount
              </span>
              <h3 className="text-sm font-extrabold text-slate-950">
                India IT &amp; GCC Ecosystem Inside Section J
              </h3>
              <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
                <div className="rounded-xl border border-teal-200/80 bg-white p-2.5">
                  <div className="font-mono-code text-base font-extrabold text-teal-800">
                    {data.nasscom_tech_benchmark.fy26_projected_tech_million}M
                  </div>
                  <div className="text-[10px] text-slate-500">Direct IT (FY26)</div>
                </div>
                <div className="rounded-xl border border-teal-200/80 bg-white p-2.5">
                  <div className="font-mono-code text-base font-extrabold text-orange-700">
                    {data.nasscom_tech_benchmark.gcc_workforce_million}M+
                  </div>
                  <div className="text-[10px] text-slate-500">GCC Talent</div>
                </div>
                <div className="rounded-xl border border-teal-200/80 bg-white p-2.5">
                  <div className="font-mono-code text-base font-extrabold text-slate-900">
                    {data.nasscom_tech_benchmark.active_gcc_centers.toLocaleString('en-IN')}+
                  </div>
                  <div className="text-[10px] text-slate-500">Active GCCs</div>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600">{data.nasscom_tech_benchmark.note}</p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: MACRO ECONOMIC WEALTH CREATED PER WORKER (MoSPI FY26 GVA)
         ===================================================================== */}
      <section id="gva-wealth-per-worker" className="scroll-mt-32 surface-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-orange-600">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-500"></span>
              02 · Macro Economic Output per Worker · MoSPI {data.mospi_gva_productivity.reference_period}
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
              Where India&apos;s Economic Wealth Is Created vs. Where People Work
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Dividing India&apos;s official <strong className="text-slate-900">₹{data.mospi_gva_productivity.total_nominal_gva_lakh_cr} Lakh Crore</strong> nominal GVA by each sector&apos;s workforce reveals a massive{' '}
              <strong className="text-teal-800">12.4× wealth-per-worker gap</strong> between Finance/IT/Real Estate/Professional Services and Agriculture.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-right font-mono-code text-xs shrink-0">
            <div className="text-[10px] uppercase text-slate-500">All-India Avg Output / Worker</div>
            <div className="text-base font-extrabold text-slate-950">
              ₹{summary.overall_gva_per_worker_lpa}L / yr
            </div>
          </div>
        </div>

        <div
          ref={gvaChartRef}
          className="h-[310px] sm:h-[340px] w-full"
          aria-label="MoSPI FY26 sector GVA share versus workforce share chart"
        />

        <div className="bento-hairline grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {data.mospi_gva_productivity.sectors.map((sec) => (
            <div key={sec.id} className="bento-cell p-4 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-xs font-extrabold text-slate-950 leading-snug">{sec.short_name}</h3>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono-code text-[10px] font-extrabold ${
                      sec.output_to_jobs_ratio >= 2
                        ? 'bg-teal-50 text-teal-800'
                        : sec.output_to_jobs_ratio >= 1
                        ? 'bg-sky-50 text-sky-800'
                        : 'bg-orange-50 text-orange-800'
                    }`}
                  >
                    {sec.output_to_jobs_ratio}× ratio
                  </span>
                </div>
                <div className="mt-2 font-mono-code text-xl font-extrabold text-teal-800">
                  ₹{sec.gva_per_worker_lpa}L
                  <span className="text-[10.5px] font-semibold text-slate-500"> /worker/yr</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono-code text-[10.5px] text-slate-600">
                  <span>GVA: <strong className="text-slate-900">₹{sec.gva_lakh_cr}L Cr</strong> ({sec.gva_share_pct}%)</span>
                  <span>Jobs: <strong className="text-slate-900">{sec.workforce_share_pct}%</strong></span>
                </div>
              </div>
              <p className="text-[11px] leading-snug text-slate-600 border-t border-slate-100 pt-2">
                {sec.wealth_insight}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: PERSONAL WEALTH SIMULATOR (CURVE + 8 SECTORS + TOP 15 ROLES)
         ===================================================================== */}
      <section id="personal-wealth-simulator" className="scroll-mt-32 surface-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-teal-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
              03 · Interactive Career Wealth Compounder · FY 2025–26 Post-Tax Engine
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
              Which Career Field Builds You the Most Personal Wealth?
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Models Fresher (Yr 1–2) → Mid-Career (Yr 3–6) → Senior (Yr 7+) pay after FY 2025–26 Indian income tax &amp; EPF, compounding invested savings annually (excluding bonus RSUs/ESOPs or startup exits).
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold self-start shrink-0">
            <button
              type="button"
              onClick={() => setHorizonYears(10)}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                horizonYears === 10 ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              10-Year Horizon
            </button>
            <button
              type="button"
              onClick={() => setHorizonYears(15)}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                horizonYears === 15 ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              15-Year Horizon
            </button>
          </div>
        </div>

        {/* One-Click Scenario Presets + Custom Sliders */}
        <div className="control-well p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-code text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Quick Wealth Scenarios:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WEALTH_PRESETS.map((p) => {
                const active = savingsRatePct === p.savings && cagrPct === p.cagr;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSavingsRatePct(p.savings);
                      setCagrPct(p.cagr);
                    }}
                    className={`rounded-xl border px-3 py-1.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-teal-700 bg-white text-teal-900 shadow-2xs ring-1 ring-teal-600/20'
                        : 'border-slate-200 bg-white/70 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <span className="block text-[11px] font-extrabold leading-tight">{p.label}</span>
                    <span className="block font-mono-code text-[9.5px] text-slate-500">{p.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 block">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700">Savings &amp; SIP Investment Rate (% of In-Hand)</span>
                <span className="rounded bg-white px-2 py-0.5 font-mono-code text-teal-800 ring-1 ring-slate-200">
                  {savingsRatePct}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={60}
                step={5}
                value={savingsRatePct}
                onChange={(e) => setSavingsRatePct(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
              <div className="flex justify-between font-mono-code text-[10px] text-slate-500">
                <span>15% (High Spend)</span>
                <span>35% (Balanced)</span>
                <span>60% (Aggressive FIRE)</span>
              </div>
            </label>

            <label className="space-y-1.5 block">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700">Expected Investment Return (Annual CAGR)</span>
                <span className="rounded bg-white px-2 py-0.5 font-mono-code text-orange-700 ring-1 ring-slate-200">
                  {cagrPct}% p.a.
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={15}
                step={1}
                value={cagrPct}
                onChange={(e) => setCagrPct(Number(e.target.value))}
                className="w-full accent-orange-600 cursor-pointer"
              />
              <div className="flex justify-between font-mono-code text-[10px] text-slate-500">
                <span>6% (FD/Debt)</span>
                <span>12% (Nifty/Equity SIP)</span>
                <span>15% (Mid-Cap / Growth)</span>
              </div>
            </label>
          </div>
        </div>

        {/* Live Multi-Track Compounding Curve + Dynamic Gap Insight */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-950">
                Live {horizonYears}-Year Net Worth Divergence Curve ({savingsRatePct}% SIP · {cagrPct}% CAGR)
              </h3>
              <p className="text-[11px] text-slate-500">
                Watch how career field choice compounds exponentially after Year 5 across Finance, GenAI Tech, Non-Coding SaaS Sales &amp; Routine BPO.
              </p>
            </div>
            {topSector && bottomSector && (
              <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-mono-code text-[11px] font-extrabold text-emerald-800">
                {sectorGapRatio}× Wealth Gap ({formatWealthLakhs(topSector.simAvgNetWorthLakh)} vs {formatWealthLakhs(bottomSector.simAvgNetWorthLakh)})
              </span>
            )}
          </div>
          <div
            ref={curveChartRef}
            className="h-[260px] sm:h-[290px] w-full"
            aria-label="Multi-track career net worth compounding chart"
          />
        </div>

        {/* 8 Tracked Career Fields Ranked by Projected Compounded Wealth */}
        <div className="space-y-3">
          <h3 className="font-display text-base font-extrabold text-slate-950">
            All 8 Career Fields Ranked by {horizonYears}-Year Salaried Wealth Potential
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {simulatedSectors.map((sec, idx) => {
              const barPct = Math.max(12, (sec.simAvgNetWorthLakh / maxSectorNw) * 100);
              return (
                <div
                  key={sec.sector}
                  className="card-interactive rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-2.5 shadow-2xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-code text-[10px] font-extrabold text-white">
                            #{idx + 1}
                          </span>
                          <h4 className="truncate font-display text-sm font-extrabold text-slate-950">{sec.sector}</h4>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-800">
                            {sec.primary_engine}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">
                            Equity: {sec.equity_upside}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-code text-lg font-extrabold text-teal-800">
                          {formatWealthLakhs(sec.simAvgNetWorthLakh)}
                        </div>
                        <div className="text-[10px] text-slate-500">Avg {horizonYears}y Corpus</div>
                      </div>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${idx < 2 ? 'bg-teal-600' : idx < 5 ? 'bg-sky-500' : 'bg-slate-400'}`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>

                    <p className="text-[11px] leading-snug text-slate-600">
                      {sec.wealth_verdict}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                    <span>
                      {horizonYears}y Take-Home: <strong className="font-mono-code text-slate-900">{formatWealthLakhs(sec.simAvgInHandLakh)}</strong>
                    </span>
                    {sec.simTopRole && (
                      <a
                        href={withBase(`careers/${sec.simTopRole.slug}/`, base)}
                        className="font-bold text-teal-700 hover:underline"
                      >
                        Top: {sec.simTopRole.title.split('(')[0].trim()} ({formatWealthLakhs(sec.simTopRole.simNetWorthLakh)}) →
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top 15 Wealth-Building Individual Careers Leaderboard */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-950">
                Top 15 Wealth-Building Roles in India ({horizonYears}-Year Compounded Corpus)
              </h3>
              <p className="text-[11px] text-slate-500">
                Filter by education background to find the highest-wealth track accessible from your stream.
              </p>
            </div>
            <div className="pill-scroller gap-1.5 text-[11px] font-bold">
              {streamOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStreamFilter(st)}
                  className={`rounded-lg border px-2.5 py-1 transition cursor-pointer whitespace-nowrap ${
                    streamFilter === st
                      ? 'border-orange-600 bg-orange-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {st === 'ALL' ? 'All Streams' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="responsive-table-wrapper">
            <table className="text-xs">
              <thead>
                <tr>
                  <th>Rank &amp; Career Track</th>
                  <th>Stream</th>
                  <th className="text-right">CTC Ladder (Entry → Mid → Sr)</th>
                  <th className="text-right">{horizonYears}y Take-Home</th>
                  <th className="text-right">{horizonYears}y Invested Corpus</th>
                </tr>
              </thead>
              <tbody>
                {topSimulatedCareers.map((c, idx) => (
                  <tr key={c.slug}>
                    <th scope="row">
                      <a href={withBase(`careers/${c.slug}/`, base)} className="group flex items-center gap-2.5">
                        <span className="inline-flex h-5 w-6 shrink-0 items-center justify-center rounded bg-teal-50 font-mono-code text-[10.5px] font-extrabold text-teal-800">
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-slate-950 group-hover:text-teal-700">{c.title}</div>
                          <div className="text-[10.5px] font-normal text-slate-500">{c.sector}</div>
                        </div>
                      </a>
                    </th>
                    <td data-label="Stream" className="text-[11px] font-semibold text-slate-600">
                      {c.education_stream}
                    </td>
                    <td data-label="CTC Ladder" className="text-right font-mono-code text-slate-700">
                      {formatLPA(c.lpa_entry)} → <strong className="text-slate-950">{formatLPA(c.lpa_mid)}</strong> →{' '}
                      <strong className="text-teal-800">{formatLPA(c.lpa_senior)}</strong>
                    </td>
                    <td data-label={`${horizonYears}y Take-Home`} className="text-right font-mono-code font-bold text-slate-800">
                      {formatWealthLakhs(c.simInHandLakh)}
                    </td>
                    <td data-label={`${horizonYears}y Corpus`} className="text-right font-mono-code text-sm font-extrabold text-emerald-700">
                      {formatWealthLakhs(c.simNetWorthLakh)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: SALARIED WEALTH vs. ₹1,000 CR+ PROMOTER WEALTH (HURUN 2026)
         ===================================================================== */}
      <section id="promoter-ultra-wealth" className="scroll-mt-32 surface-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-orange-600">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-500"></span>
              04 · Ultra-Wealth Reality Check · {data.hurun_wealth_2026.edition}
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
              Two Wealth Ladders in India: Salary + ESOPs vs. ₹1,000 Cr+ Ownership
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              {data.hurun_wealth_2026.takeaway}
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono-code text-xs shrink-0">
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-center">
              <div className="text-[9.5px] uppercase text-orange-700">₹1,000 Cr+ Listers</div>
              <div className="text-base font-extrabold text-orange-800">
                {data.hurun_wealth_2026.total_entrants_2026.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-center">
              <div className="text-[9.5px] uppercase text-teal-700">USD Billionaires</div>
              <div className="text-base font-extrabold text-teal-900">
                {data.hurun_wealth_2026.usd_billionaires_2026}
              </div>
            </div>
          </div>
        </div>

        {/* Two Paths Comparison Banner */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="rounded bg-teal-700 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white">
                LADDER A · ZERO CAPITAL NEEDED
              </span>
              <span className="font-mono-code text-[11px] font-bold text-teal-800">₹1.5 Cr – ₹15 Cr+</span>
            </div>
            <h3 className="font-display text-base font-extrabold text-slate-950">
              High-Skill Salaried + RSU / ESOP Compounding
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Best for first-generation earners starting without capital: <strong className="text-slate-900">AI/GCC Engineering, Quant/IB Finance, Product Management, Corporate Law &amp; Specialist Medicine</strong> deliver rapid post-tax cashflow plus public stock RSUs or early-stage ESOP liquidity.
            </p>
          </div>

          <div className="rounded-2xl border border-orange-200 bg-orange-50/40 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="rounded bg-orange-600 px-2 py-0.5 font-mono-code text-[10px] font-bold text-white">
                LADDER B · EQUITY &amp; OWNERSHIP
              </span>
              <span className="font-mono-code text-[11px] font-bold text-orange-800">₹100 Cr – ₹1,000 Cr+</span>
            </div>
            <h3 className="font-display text-base font-extrabold text-slate-950">
              Promoter, Founder &amp; Asset Ownership Wealth
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Dominates Hurun&apos;s ₹1,000 Cr+ rankings: owning scaled companies in <strong className="text-slate-900">Industrial Products, Specialty Chemicals, Pharmaceuticals, Global SaaS/AI, FinTech &amp; Real Estate</strong> converts operating profit into compounding valuation multiples.
            </p>
          </div>
        </div>

        {/* Top 3 Verified Hurun 2026 Sectors */}
        <div className="bento-hairline grid-cols-1 md:grid-cols-3">
          {data.hurun_wealth_2026.top_verified_sectors.map((h, i) => (
            <div key={h.sector} className="bento-cell p-4 space-y-2 relative">
              <span
                className={`absolute top-0 left-0 right-0 h-[3px] ${
                  i === 0 ? 'bg-orange-500' : i === 1 ? 'bg-teal-600' : 'bg-sky-600'
                }`}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="font-mono-code text-[10px] font-bold uppercase text-orange-700">
                  #{i + 1} on Hurun 2026
                </span>
                {h.new_entrants_2026 && (
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-emerald-800">
                    +{h.new_entrants_2026} new in 2026
                  </span>
                )}
              </div>
              <h3 className="font-display text-base font-extrabold text-slate-950">{h.sector}</h3>
              <div className="flex items-baseline gap-2 font-mono-code">
                <span className="text-2xl font-extrabold text-slate-950">{h.entrants_2026}</span>
                <span className="text-[11px] text-slate-500">
                  entrants (up from {h.entrants_2025} in 2025)
                </span>
              </div>
              <p className="text-[11px] leading-snug text-slate-600">{h.wealth_mechanism}</p>
            </div>
          ))}
        </div>

        {/* Other Major Ultra-Wealth Engines */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {data.hurun_wealth_2026.other_major_wealth_engines.map((eng) => (
            <div key={eng.sector} className="rounded-2xl border border-slate-200 bg-slate-50/75 p-4 space-y-1.5">
              <h4 className="font-display text-sm font-extrabold text-slate-950">{eng.sector}</h4>
              <p className="text-[11px] font-semibold text-teal-800">{eng.highlight}</p>
              <p className="text-[11px] leading-snug text-slate-600">{eng.wealth_mechanism}</p>
            </div>
          ))}
        </div>

        {/* Source Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
          <span>
            Sources: ILOSTAT / MoSPI PLFS ({data.reference_year}), MoSPI FY 2025–26 PE National Accounts, M3M Hurun India Rich List 2026 &amp; NASSCOM FY26.
          </span>
          <a
            href={withBase('data/field_wealth.json', base)}
            target="_blank"
            className="font-mono-code font-bold text-teal-700 hover:underline"
          >
            Download field_wealth.json ↗
          </a>
        </div>
      </section>
    </div>
  );
}
