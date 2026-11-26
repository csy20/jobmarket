import React from 'react';

interface Props {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  tone?: 'auto' | 'dark';
}

export default function ScoreArcGauge({ score, size = 'sm', label, tone = 'auto' }: Props) {
  const clamped = Math.max(0, Math.min(100, score));
  const dims =
    size === 'lg'
      ? { box: 122, r: 50, stroke: 7.5, textClass: 'text-2xl', subClass: 'text-[9px]' }
      : size === 'md'
      ? { box: 72, r: 29, stroke: 5.5, textClass: 'text-base', subClass: 'text-[8.5px]' }
      : { box: 52, r: 20, stroke: 4.5, textClass: 'text-xs', subClass: 'text-[8px]' };

  const cx = dims.box / 2;
  const cy = dims.box / 2;
  const circumference = 2 * Math.PI * dims.r;
  // 240-degree sweep arc (2/3 of full circle)
  const arcLen = circumference * (240 / 360);
  const filledLen = arcLen * (clamped / 100);

  const isDarkSurface = tone === 'dark';

  const strokeColor = isDarkSurface
    ? clamped >= 76
      ? '#2dd4bf'
      : clamped >= 56
      ? '#38bdf8'
      : clamped >= 40
      ? '#fb923c'
      : '#fb7185'
    : clamped >= 76
    ? 'var(--accent-primary)'
    : clamped >= 56
    ? 'var(--tone-sky)'
    : clamped >= 40
    ? 'var(--accent-warm)'
    : 'var(--tone-rose)';

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center select-none tabular-nums"
      style={{ width: dims.box, height: dims.box }}
      title={`India Opportunity Score: ${clamped}/100`}
    >
      <svg width={dims.box} height={dims.box} viewBox={`0 0 ${dims.box} ${dims.box}`} aria-hidden="true">
        {/* Background track rotated so 240° arc opens cleanly at bottom */}
        <circle
          cx={cx}
          cy={cy}
          r={dims.r}
          fill="none"
          stroke={isDarkSurface ? 'rgba(255,255,255,0.12)' : 'var(--border-subtle)'}
          strokeWidth={dims.stroke}
          strokeDasharray={`${arcLen} ${circumference}`}
          strokeLinecap="round"
          transform={`rotate(150 ${cx} ${cy})`}
        />
        {/* Active filled arc */}
        <circle
          cx={cx}
          cy={cy}
          r={dims.r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={dims.stroke}
          strokeDasharray={`${filledLen} ${circumference}`}
          strokeLinecap="round"
          transform={`rotate(150 ${cx} ${cy})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1 leading-none">
        <span
          className={`font-mono-code font-extrabold ${
            isDarkSurface ? 'text-white' : 'text-[var(--text-primary)]'
          } ${dims.textClass}`}
        >
          {size === 'sm' ? Math.round(clamped) : clamped}
        </span>
        {label && (
          <span
            className={`mt-1 font-bold uppercase tracking-wider ${
              isDarkSurface ? 'text-slate-400' : 'text-[var(--text-muted)]'
            } ${dims.subClass}`}
          >
            {label}
          </span>
        )}
      </div>
    </div>
  );
}
