import React, { useEffect, useRef, useState } from 'react';
import echarts, { ensureEcharts } from '../lib/echarts';
import type { CareerScores } from '../lib/types';

interface Props {
  title: string;
  scores: CareerScores;
}

function isDarkMode(): boolean {
  return false;
}

export default function CareerRadarChart({ title, scores }: Props) {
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
    if (!instance.current) {
      instance.current = ensureEcharts().init(ref.current);
    }

    const subColor = dark ? '#94a3b8' : '#64748b';
    const lineColor = dark ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.35)';
    const accent = dark ? '#2dd4bf' : '#0d9488';

    instance.current.setOption({
      tooltip: {
        trigger: 'item',
        backgroundColor: dark ? '#0f172a' : '#ffffff',
        borderColor: dark ? '#334155' : '#e2e8f0',
        textStyle: { color: dark ? '#e2e8f0' : '#0f172a', fontSize: 12 },
      },
      radar: {
        radius: '66%',
        indicator: [
          { name: 'India Growth', max: 100 },
          { name: '₹ LPA Pay', max: 100 },
          { name: 'Pulse', max: 100 },
          { name: 'AI Resilience', max: 100 },
          { name: 'Entry Access', max: 100 },
        ],
        axisName: { color: subColor, fontSize: 11, fontWeight: 600 },
        splitLine: { lineStyle: { color: lineColor } },
        splitArea: { show: false },
        axisLine: { lineStyle: { color: lineColor } },
      },
      series: [
        {
          type: 'radar',
          data: [
            {
              name: title,
              value: [
                scores.growth,
                scores.compensation,
                scores.momentum,
                scores.ai_resilience,
                scores.accessibility,
              ],
              lineStyle: { width: 2.5, color: accent },
              itemStyle: { color: accent },
              areaStyle: { opacity: 0.22, color: accent },
            },
          ],
        },
      ],
    });

    const onResize = () => instance.current?.resize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [title, scores, dark]);

  useEffect(() => {
    return () => {
      instance.current?.dispose();
      instance.current = null;
    };
  }, []);

  return <div ref={ref} className="h-[260px] w-full" aria-label={`Opportunity sub-scores radar chart for ${title}`} />;
}
