import React, { useEffect, useState } from 'react';
import { getCompareSlugs, subscribeCompare, toggleCompareSlug } from '../../lib/compareStore';

interface Props {
  slug: string;
  variant?: 'compact' | 'pill';
}

export default function CompareToggleButton({ slug, variant = 'compact' }: Props) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    setActive(getCompareSlugs().includes(slug));
    return subscribeCompare((list) => setActive(list.includes(slug)));
  }, [slug]);

  return (
    <button
      type="button"
      onClick={() => toggleCompareSlug(slug)}
      aria-pressed={active}
      className={
        variant === 'pill'
          ? `inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
              active
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white shadow-xs'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
            }`
          : `inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
              active
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
            }`
      }
    >
      <span>{active ? '✓ Comparing' : '+ Compare'}</span>
    </button>
  );
}
