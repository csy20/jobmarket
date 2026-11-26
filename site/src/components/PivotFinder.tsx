import React, { useMemo, useState } from 'react';
import type { IndiaCareer } from '../lib/types';
import {
  AI_CATEGORY_COLORS,
  formatLPA,
  formatLPADelta,
  formatSignedPct,
  withBase,
} from '../lib/format';
import SearchableRoleCombobox from './ui/SearchableRoleCombobox';
import ScoreArcGauge from './ui/ScoreArcGauge';
import CompareToggleButton from './ui/CompareToggleButton';

interface Props {
  catalog: IndiaCareer[];
  skillsData: any;
  base: string;
}

export default function PivotFinder({ catalog, skillsData, base }: Props) {
  const [mode, setMode] = useState<'role' | 'skills'>('role');
  const [currentSlug, setCurrentSlug] = useState<string>(
    catalog.find((c) => c.slug === 'legacy-manual-software-tester')?.slug ||
      catalog.find((c) => c.slug === 'l1-voice-chat-customer-support')?.slug ||
      catalog[0]?.slug
  );
  const [selectedSkills, setSelectedSkills] = useState<string[]>([
    'Python',
    'SQL',
    'Power BI / Tableau',
    'AWS / Azure',
  ]);
  const [skillFilter, setSkillFilter] = useState('');
  const [onlyUpgrades, setOnlyUpgrades] = useState(true);

  const vectors: Record<string, { india_skills: string[]; tech: string[] }> =
    skillsData.career_skill_vectors || {};
  const pool: { name: string; type: string; career_count: number }[] = skillsData.pivot_skill_pool || [];
  const currentCareer = useMemo(() => catalog.find((c) => c.slug === currentSlug), [catalog, currentSlug]);

  const userSkills = useMemo(() => {
    if (mode === 'role' && currentSlug && vectors[currentSlug]) {
      return [...vectors[currentSlug].india_skills];
    }
    return selectedSkills;
  }, [mode, currentSlug, vectors, selectedSkills]);

  const recommendations = useMemo(() => {
    if (!userSkills.length) return [];
    const userSet = new Set(userSkills.map((s) => s.toLowerCase()));
    const stopWords = new Set(['and', 'the', 'for', 'basic', 'ops', 'mgmt', 'data', 'management', 'systems', 'design', 'analysis']);
    const userTokens = new Set(
      userSkills.flatMap((s) =>
        s
          .toLowerCase()
          .replace(/[/(),&-]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !stopWords.has(w))
      )
    );

    return catalog
      .filter((c) => (mode === 'role' ? c.slug !== currentSlug : true))
      .filter((c) => (mode === 'role' && currentCareer && currentCareer.india_growth_pct < 0 ? c.india_growth_pct > 5 : true))
      .map((c) => {
        const vec = vectors[c.slug] || { india_skills: c.india_skills, tech: c.hot_tech };
        const targetPrimary = vec.india_skills;
        const exactShared = targetPrimary.filter((s) => userSet.has(s.toLowerCase()));
        const tokenShared = targetPrimary.filter((s) => {
          if (userSet.has(s.toLowerCase())) return false;
          const toks = s.toLowerCase().replace(/[/(),&-]/g, ' ').split(/\s+/);
          return toks.some((t) => t.length >= 3 && !stopWords.has(t) && userTokens.has(t));
        });
        const shared = Array.from(new Set([...exactShared, ...tokenShared]));
        const missing = targetPrimary.filter((s) => !shared.includes(s)).slice(0, 4);

        const sameSectorBoost = mode === 'role' && currentCareer && c.sector === currentCareer.sector ? 16 : 0;
        const sameStreamBoost =
          mode === 'role' && currentCareer && c.education_stream === currentCareer.education_stream ? 12 : 0;

        const overlapRaw =
          exactShared.length * 24 + tokenShared.length * 14 + sameSectorBoost + sameStreamBoost;
        const matchPct = Math.round(Math.min(94, Math.max(24, overlapRaw + 14)));
        const pivotScore = matchPct * 0.62 + c.scores.opportunity * 0.38;

        return {
          career: c,
          shared,
          missing,
          matchPct,
          pivotScore,
          lpaDelta: currentCareer && mode === 'role' ? Math.round((c.lpa_mid - currentCareer.lpa_mid) * 10) / 10 : null,
          growthDelta: currentCareer && mode === 'role' ? c.india_growth_pct - currentCareer.india_growth_pct : null,
        };
      })
      .filter((r) => r.shared.length >= 1 || (mode === 'role' && r.matchPct >= 34))
      .filter((r) => {
        if (mode === 'role' && onlyUpgrades && currentCareer) {
          return r.career.scores.opportunity >= currentCareer.scores.opportunity;
        }
        return true;
      })
      .sort((a, b) => b.pivotScore - a.pivotScore)
      .slice(0, 12);
  }, [userSkills, catalog, vectors, mode, currentSlug, currentCareer, onlyUpgrades]);

  const toggleSkill = (name: string) => {
    setSelectedSkills((prev) => (prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]));
  };

  const visiblePool = useMemo(() => {
    const q = skillFilter.trim().toLowerCase();
    return pool.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [pool, skillFilter]);

  return (
    <div className="space-y-6">
      {/* Recessed Control Well — Zero Native <select> */}
      <div className="control-well p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setMode('role')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                mode === 'role'
                  ? 'bg-[var(--accent-primary)] text-white shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Upgrade from Current Role
            </button>
            <button
              type="button"
              onClick={() => setMode('skills')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                mode === 'skills'
                  ? 'bg-[var(--accent-primary)] text-white shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Match by My Skills ({selectedSkills.length})
            </button>
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            100% browser-side skill-vector matching · Zero personal data leaves your device.
          </span>
        </div>

        {mode === 'role' ? (
          <div className="space-y-3.5">
            {/* Common Indian Transitions Scroller */}
            <div className="pill-scroller items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Presets:</span>
              {[
                { label: 'Manual QA → SDET/Tech', slug: 'legacy-manual-software-tester' },
                { label: 'L1 BPO → SaaS/Ops', slug: 'l1-voice-chat-customer-support' },
                { label: 'Tally Clerk → Finance/ERP', slug: 'routine-bookkeeping-tally-clerk' },
                { label: 'Content Writer → Growth/DevRel', slug: 'basic-content-copy-typist' },
                { label: 'Full-Stack → AI/GenAI', slug: 'full-stack-software-engineer' },
              ].map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setCurrentSlug(p.slug)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                    currentSlug === p.slug
                      ? 'border-[var(--accent-warm)] bg-[var(--accent-warm)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-center">
              <div className="md:col-span-7">
                <SearchableRoleCombobox
                  careers={catalog}
                  value={currentSlug}
                  onChange={setCurrentSlug}
                  accentColor="#ea580c"
                  ariaLabel="Select your current career in India"
                />
              </div>
              <div className="md:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyUpgrades}
                    onChange={(e) => setOnlyUpgrades(e.target.checked)}
                    className="rounded accent-[var(--accent-primary)]"
                  />
                  Only show higher-opportunity India upgrades
                </label>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="Filter skills (Python, SQL, VLSI, GST, Figma, Cloud)..."
                className="flex-1 min-w-[220px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--text-primary)]"
              />
              {selectedSkills.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSkills([])}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
                >
                  Clear ({selectedSkills.length})
                </button>
              )}
            </div>
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              {visiblePool.map((item) => {
                const active = selectedSkills.includes(item.name);
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => toggleSkill(item.name)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Pivot Cards with Before -> After ₹ LPA Jump Visuals */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {recommendations.map((rec) => {
          const c = rec.career;
          const aiMeta = AI_CATEGORY_COLORS[c.ai_impact.category];
          return (
            <article key={c.slug} className="surface-card card-interactive p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)]">{c.sector}</div>
                    <h3 className="mt-0.5 text-base font-extrabold text-[var(--text-primary)]">
                      <a href={withBase(`careers/${c.slug}/`, base)} className="hover:text-[var(--accent-primary)]">
                        {c.title}
                      </a>
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="rounded-xl bg-[var(--accent-primary-soft)] px-2.5 py-1 text-right font-mono-code tabular-nums">
                      <div className="text-xs font-extrabold text-[var(--accent-primary)]">{rec.matchPct}% Fit</div>
                    </div>
                    <ScoreArcGauge score={c.scores.opportunity} size="sm" />
                  </div>
                </div>

                {/* Before -> After ₹ LPA Jump Bar */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 p-3.5 space-y-2 tabular-nums">
                  {mode === 'role' && currentCareer && rec.lpaDelta !== null ? (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-mono-code">
                        <span className="text-[var(--text-muted)]">{formatLPA(currentCareer.lpa_mid)}</span>
                        <span className="text-[var(--accent-primary)] font-bold">━━━▶</span>
                        <strong className="text-sm text-[var(--text-primary)]">{formatLPA(c.lpa_mid)}</strong>
                      </div>
                      <span className={`rounded-md px-2 py-0.5 font-mono-code text-[11px] font-extrabold ${rec.lpaDelta >= 0 ? 'bg-emerald-500/12 text-[var(--tone-emerald)]' : 'bg-rose-500/12 text-[var(--tone-rose)]'}`}>
                        {formatLPADelta(rec.lpaDelta)} mid jump
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs font-mono-code">
                      <span className="text-[var(--text-secondary)]">India CTC Ladder</span>
                      <strong className="text-[var(--text-primary)]">{formatLPA(c.lpa_entry)} → {formatLPA(c.lpa_mid)} → {formatLPA(c.lpa_senior)}</strong>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Demand: <strong className="font-mono-code text-[var(--tone-emerald)]">{formatSignedPct(c.india_growth_pct)}</strong></span>
                    <span>Senior Ceiling: <strong className="font-mono-code text-[var(--text-primary)]">{formatLPA(c.lpa_senior)}</strong></span>
                    <span>Hub: <strong className="text-[var(--text-primary)]">{c.hiring_hubs[0]}</strong></span>
                  </div>
                </div>

                {/* Visual Skill Match Chips */}
                <div className="space-y-2 text-[11px]">
                  {rec.shared.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-bold text-teal-700 mr-1">Matched:</span>
                      {rec.shared.slice(0, 4).map((s) => (
                        <span key={s} className="rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 font-medium text-teal-800">
                          ✓ {s}
                        </span>
                      ))}
                    </div>
                  )}
                  {rec.missing.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-bold text-[var(--accent-warm)] mr-1">Bridge:</span>
                      {rec.missing.map((s) => (
                        <span key={s} className="rounded-md bg-[var(--accent-warm-soft)] border border-orange-500/20 px-2 py-0.5 font-medium text-[var(--text-primary)]">
                          + {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs">
                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${aiMeta?.badgeClass ?? ''}`}>
                  {c.ai_impact.category}
                </span>
                <div className="flex items-center gap-2.5">
                  <CompareToggleButton slug={c.slug} />
                  <a href={withBase(`careers/${c.slug}/`, base)} className="font-bold text-[var(--accent-primary)] hover:underline">
                    Dossier →
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
