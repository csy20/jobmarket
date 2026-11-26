import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { IndiaCareer } from '../../lib/types';
import { formatLPA, formatSignedPct } from '../../lib/format';

interface Props {
  careers: IndiaCareer[];
  value: string;
  onChange: (slug: string) => void;
  accentColor?: string;
  placeholder?: string;
  onRemove?: () => void;
  ariaLabel?: string;
}

export default function SearchableRoleCombobox({
  careers,
  value,
  onChange,
  accentColor = '#0f766e',
  placeholder = 'Search any India career...',
  onRemove,
  ariaLabel = 'Select an India career',
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(() => careers.find((c) => c.slug === value), [careers, value]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = careers.filter((c) => {
      if (!q) return true;
      return `${c.title} ${c.sector} ${c.hiring_hubs.join(' ')} ${c.india_skills.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
    return list.sort((a, b) => b.scores.opportunity - a.scores.opportunity);
  }, [careers, query]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 shadow-2xs transition focus-within:border-[var(--accent-primary)] hover:border-[var(--border-strong)]">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: accentColor }} />
        <button
          type="button"
          onClick={() => {
            setOpen((o) => !o);
            setQuery('');
          }}
          aria-label={ariaLabel}
          aria-expanded={open}
          className="flex flex-1 min-w-0 items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-[var(--text-primary)]">
              {selected ? selected.title : placeholder}
            </div>
            {selected && (
              <div className="truncate text-[10.5px] text-[var(--text-secondary)] tabular-nums">
                {selected.sector} · <span className="font-mono-code text-[var(--accent-primary)]">{formatLPA(selected.lpa_mid)}</span> · {formatSignedPct(selected.india_growth_pct)}
              </div>
            )}
          </div>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            className={`shrink-0 text-[var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="shrink-0 rounded-md p-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-rose-500 cursor-pointer"
            title="Remove slot"
            aria-label="Remove career slot"
          >
            ✕
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 z-40 mt-1.5 w-full min-w-[290px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl">
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-well)] p-2">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type role, sector, or skill..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {matches.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-[var(--text-secondary)]">No careers match "{query}"</div>
            ) : (
              matches.map((c) => {
                const isSel = c.slug === value;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => {
                      onChange(c.slug);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                      isSel
                        ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                        : 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{c.title}</div>
                      <div className="truncate text-[10px] text-[var(--text-secondary)]">{c.sector}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono-code tabular-nums">
                      <div className="text-[11px] font-bold">{formatLPA(c.lpa_mid)}</div>
                      <div className="text-[9.5px] text-[var(--text-muted)]">Score {c.scores.opportunity}</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
