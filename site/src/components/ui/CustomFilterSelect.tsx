import React, { useEffect, useRef, useState } from 'react';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
  dotColor?: string;
}

interface Props {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (val: string) => void;
  allLabel?: string;
  className?: string;
}

export default function CustomFilterSelect({
  label,
  value,
  options,
  onChange,
  allLabel = 'All',
  className = '',
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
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

  const activeOpt = options.find((o) => o.value === value);
  const isFiltered = value !== 'ALL';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
          isFiltered
            ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
        }`}
      >
        <div className="min-w-0 flex items-center gap-2">
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {label}
          </span>
          <span className="truncate font-semibold text-[var(--text-primary)]">
            {activeOpt ? activeOpt.label : allLabel}
          </span>
        </div>
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          className={`shrink-0 text-[var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute left-0 z-40 mt-1.5 w-full min-w-[220px] max-h-72 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl"
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                  selected
                    ? 'bg-[var(--accent-primary-soft)] font-bold text-[var(--accent-primary)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  {opt.dotColor && (
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: opt.dotColor }} />
                  )}
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {opt.count !== undefined && (
                    <span className="font-mono-code text-[10px] text-[var(--text-muted)]">{opt.count}</span>
                  )}
                  {selected && <span aria-hidden="true">✓</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
