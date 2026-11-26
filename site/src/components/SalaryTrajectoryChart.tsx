import React, { useEffect, useRef, useState } from 'react';
import echarts, { ensureEcharts } from '../lib/echarts';
import { formatLPA } from '../lib/format';

interface Props {
  title: string;
  entry: number;
  mid: number;
  senior: number;
  contracting?: boolean;
}

function isDarkMode(): boolean {
  return false;
}

export default function SalaryTrajectoryChart({ title, entry, mid, senior, contracting = false }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const instance = useRef<echarts.ECharts | null>(null);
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

  useEffect(() => {
    if (!ref.current) return;
    if (!instance.current) instance.current = ensureEcharts().init(ref.current);

    const textColor = dark ? '#e2e8f0' : '#111827';
    const subColor = dark ? '#94a3b8' : '#64748b';
    const gridColor = dark ? 'rgba(148,163,184,0.13)' : 'rgba(148,163,184,0.22)';

    const baseCurve = [
      entry,
      Math.round((entry + mid) * 0.52 * 10) / 10,
      mid,
      Math.round((mid + senior) * 0.55 * 10) / 10,
      senior,
    ];
    // Top-quartile Product / GCC / Tier-1 track (flat multiplier for contracting roles)
    const mult = contracting ? 1.15 : 1.38;
    const topQuartileCurve = baseCurve.map((v) => Math.round(v * mult * 10) / 10);

    instance.current.setOption({
      animationDuration: 420,
      grid: { left: 42, right: 14, top: 40, bottom: 28 },
      legend: {
        type: 'scroll',
        top: 2,
        left: 'left',
        textStyle: { color: subColor, fontSize: 10.5 },
        itemWidth: 12,
        itemHeight: 8,
      },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: '#ffffff',
        borderColor: '#cbd5e1',
        textStyle: { color: textColor, fontSize: 12 },
        formatter: (params: any[]) => {
          if (!params?.length) return '';
          const stage = params[0].axisValue;
          const lines = params.map(
            (p) => `<span style="color:${p.color};">●</span> ${p.seriesName}: <strong>${formatLPA(p.data)}</strong>`
          );
          return `<strong>${stage}</strong><br/>${lines.join('<br/>')}`;
        },
      },
      xAxis: {
        type: 'category',
        data: ['Yr 0–1', 'Yr 2–3', 'Yr 4–6', 'Yr 7–8', 'Yr 9+ Lead'],
        axisLabel: { color: subColor, fontSize: 11 },
        axisLine: { lineStyle: { color: gridColor } },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: subColor, fontSize: 11, formatter: (v: number) => `₹${v}L` },
        splitLine: { lineStyle: { color: gridColor } },
      },
      series: [
        {
          name: 'Core India Track',
          type: 'line',
          smooth: true,
          symbolSize: 7,
          data: baseCurve,
          itemStyle: { color: contracting ? '#e11d48' : '#0f766e' },
          lineStyle: { width: 3, color: contracting ? '#e11d48' : '#0f766e' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: contracting ? 'rgba(225,29,72,0.2)' : 'rgba(15,118,110,0.22)' },
              { offset: 1, color: 'rgba(15,118,110,0.01)' },
            ]),
          },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { type: 'dashed', color: subColor, width: 1 },
            label: { formatter: 'India Median ₹15L', color: subColor, fontSize: 10, position: 'insideEndTop' },
            data: [{ yAxis: 15 }],
          },
        },
        {
          name: contracting ? 'Top Employer Band' : 'Top-Quartile GCC / Product',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          data: topQuartileCurve,
          itemStyle: { color: '#ea580c' },
          lineStyle: { width: 2, type: 'dashed', color: '#ea580c' },
        },
      ],
    });

    const onResize = () => instance.current?.resize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [title, entry, mid, senior, contracting, dark]);

  useEffect(() => () => { instance.current?.dispose(); }, []);

  return <div ref={ref} className="h-[235px] w-full" aria-label={`10-year India earnings trajectory chart for ${title}`} />;
}
