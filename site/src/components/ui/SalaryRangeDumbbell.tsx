import React from 'react';
import { formatLPA } from '../../lib/format';

interface Props {
  entry: number;
  mid: number;
  senior: number;
  contracting?: boolean;
  compact?: boolean;
  showAxisTicks?: boolean;
}

const MIN_LPA = 2;
const MAX_LPA = 90;

/** Square-root mapping keeps ₹4L–₹30L visually expressive while still accommodating ₹85L ceilings */
function toPct(val: number): number {
  const clamped = Math.max(MIN_LPA, Math.min(MAX_LPA, val));
  const lo = Math.sqrt(MIN_LPA);
  const hi = Math.sqrt(MAX_LPA);
  return Math.round(((Math.sqrt(clamped) - lo) / (hi - lo)) * 1000) / 10;
}

const INDIA_MEDIAN_PCT = toPct(15);

export default function SalaryRangeDumbbell({
  entry,
  mid,
  senior,
  contracting = false,
  compact = false,
  showAxisTicks = false,
}: Props) {
  const leftPct = toPct(entry);
  const midPct = toPct(mid);
  const rightPct = toPct(senior);
  const spanPct = Math.max(3, rightPct - leftPct);

  const barGradient = contracting
    ? 'bg-gradient-to-r from-rose-400 to-rose-600'
    : 'bg-gradient-to-r from-teal-500 via-teal-600 to-orange-500';

  if (compact) {
    return (
      <div className="min-w-[160px] space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between font-mono-code text-[11px]">
          <span className="text-[var(--text-muted)]">{formatLPA(entry)}</span>
          <strong className="text-[var(--text-primary)]">{formatLPA(mid)}</strong>
          <span className="text-[var(--text-muted)]">{formatLPA(senior)}</span>
        </div>
        <div className="relative h-2 w-full rounded-full bg-[var(--bg-well)] border border-[var(--border-subtle)]/70">
          <span
            className="absolute top-0 bottom-0 w-px bg-[var(--border-strong)]"
            style={{ left: `${INDIA_MEDIAN_PCT}%` }}
            title="India Tracked Median (~₹15L)"
          />
          <span
            className={`absolute top-0 bottom-0 rounded-full ${barGradient}`}
            style={{ left: `${leftPct}%`, width: `${spanPct}%` }}
          />
          <span
            className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border border-[var(--bg-surface)] bg-[var(--text-primary)] shadow-xs"
            style={{ left: `${midPct}%` }}
            title={`Mid-Career Median: ${formatLPA(mid)}`}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 tabular-nums">
      <div className="relative h-3 w-full flex items-center">
        <div className="relative h-2 w-full rounded-full bg-[var(--bg-well)] border border-[var(--border-subtle)]/80">
          {/* India Tracked Median Reference Hairline */}
          <span
            className="absolute -top-0.5 -bottom-0.5 w-px bg-[var(--border-strong)]"
            style={{ left: `${INDIA_MEDIAN_PCT}%` }}
            title="India Tracked Median (~₹15L)"
          />
          {/* Entry -> Senior Span Pill */}
          <span
            className={`absolute top-0 bottom-0 rounded-full ${barGradient}`}
            style={{ left: `${leftPct}%`, width: `${spanPct}%` }}
          />
          {/* Entry Dot */}
          <span
            className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-surface)] bg-teal-600"
            style={{ left: `${leftPct}%` }}
          />
          {/* Mid-Career Diamond Marker */}
          <span
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border-2 border-[var(--bg-surface)] bg-[var(--text-primary)] shadow-xs"
            style={{ left: `${midPct}%` }}
          />
          {/* Senior Ceiling Dot */}
          <span
            className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--bg-surface)] ${contracting ? 'bg-rose-600' : 'bg-orange-500'}`}
            style={{ left: `${rightPct}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 text-[11px] leading-tight">
        <div className="text-left">
          <span className="block text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Fresher</span>
          <strong className="font-mono-code text-[var(--text-primary)]">{formatLPA(entry)}</strong>
        </div>
        <div className="text-center">
          <span className="block text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">Mid (3–6y)</span>
          <strong className="font-mono-code text-[var(--accent-primary)]">{formatLPA(mid)}</strong>
        </div>
        <div className="text-right">
          <span className="block text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Senior</span>
          <strong className="font-mono-code text-[var(--text-primary)]">{formatLPA(senior)}</strong>
        </div>
      </div>

      {showAxisTicks && (
        <div className="relative h-3 text-[9px] font-mono-code text-[var(--text-muted)]">
          {[3, 15, 40, 85].map((tick) => (
            <span
              key={tick}
              className="absolute -translate-x-1/2"
              style={{ left: `${toPct(tick)}%` }}
            >
              ₹{tick}L
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
