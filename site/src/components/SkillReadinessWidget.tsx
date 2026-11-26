import React, { useState } from 'react';
import { withBase } from '../lib/format';

interface Props {
  careerTitle: string;
  skills: string[];
  base: string;
}

export default function SkillReadinessWidget({ careerTitle, skills, base }: Props) {
  const [checked, setChecked] = useState<string[]>([]);

  const toggle = (sk: string) => {
    setChecked((prev) => (prev.includes(sk) ? prev.filter((x) => x !== sk) : [...prev, sk]));
  };

  const total = skills.length || 1;
  const pct = Math.round((checked.length / total) * 100);
  const remaining = total - checked.length;

  const statusText =
    checked.length === 0
      ? 'Tap skills you already know to estimate your readiness'
      : pct >= 75
      ? 'Strong match — ready to target interviews & build portfolio proof'
      : pct >= 40
      ? `Solid base — ${remaining} key skill${remaining > 1 ? 's' : ''} left to bridge`
      : `Early stage — focus on the first 2–3 foundational skills below`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-warm)]">
            Interactive Self-Check
          </span>
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">
            Must-Have Skills for {careerTitle}
          </h2>
        </div>
        <span className="rounded-lg bg-[var(--accent-primary-soft)] px-2.5 py-1 font-mono-code text-xs font-extrabold text-[var(--accent-primary)] tabular-nums">
          {checked.length}/{total} ({pct}%)
        </span>
      </div>

      {/* Live Readiness Bar */}
      <div className="space-y-1.5">
        <div className="h-2 w-full rounded-full bg-[var(--bg-well)] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-teal-500 to-orange-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-xs text-[var(--text-secondary)]">{statusText}</p>
      </div>

      {/* Toggleable Skill Pills */}
      <div className="flex flex-wrap gap-2">
        {skills.map((sk) => {
          const isChecked = checked.includes(sk);
          return (
            <button
              key={sk}
              type="button"
              onClick={() => toggle(sk)}
              aria-pressed={isChecked}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                isChecked
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white shadow-2xs'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              <span aria-hidden="true">{isChecked ? '✓' : '+'}</span>
              <span>{sk}</span>
            </button>
          );
        })}
      </div>

      {checked.length > 0 && remaining > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs">
          <span className="text-[var(--text-secondary)]">
            Want roles that fit your current skills even faster?
          </span>
          <a href={withBase('pivot/', base)} className="shrink-0 font-bold text-[var(--accent-primary)] hover:underline ml-2">
            Open Pivot Finder →
          </a>
        </div>
      )}
    </div>
  );
}
