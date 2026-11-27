import React, { useEffect, useMemo, useState } from 'react';
import type { IndiaCareer } from '../lib/types';
import { formatLPA, withBase } from '../lib/format';
import {
  clearCompareSlugs,
  getCompareSlugs,
  removeCompareSlug,
  subscribeCompare,
} from '../lib/compareStore';

interface Props {
  catalog: IndiaCareer[];
  base: string;
}

export default function CompareDock({ catalog, base }: Props) {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [hiddenOnCompare, setHiddenOnCompare] = useState(false);

  useEffect(() => {
    setSlugs(getCompareSlugs());
    setHiddenOnCompare(window.location.pathname.includes('/compare'));
    return subscribeCompare(setSlugs);
  }, []);

  const items = useMemo(
    () => slugs.map((s) => catalog.find((c) => c.slug === s)).filter(Boolean) as IndiaCareer[],
    [slugs, catalog]
  );

  if (hiddenOnCompare || items.length === 0) return null;

  return (
    <aside
      aria-label="Active career comparison dock"
      className="fixed bottom-[68px] lg:bottom-4 left-1/2 z-40 w-[min(94vw,760px)] -translate-x-1/2 rounded-2xl border border-teal-600/35 bg-white/96 px-3.5 py-2.5 text-slate-900 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.22)] backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="shrink-0 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 font-mono-code text-[11px] font-bold text-teal-800">
            {items.length}/3
          </span>
          <span className="sm:hidden truncate text-xs font-semibold text-slate-700">
            {items.length} {items.length === 1 ? 'role' : 'roles'} queued
          </span>
          <div className="hidden sm:flex flex-wrap items-center gap-1.5 min-w-0">
            {items.map((c) => (
              <span
                key={c.slug}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900"
              >
                <span className="max-w-[130px] truncate">{c.title}</span>
                <span className="font-mono-code text-[10px] font-bold text-teal-700">{formatLPA(c.lpa_mid)}</span>
                <button
                  type="button"
                  onClick={() => removeCompareSlug(c.slug)}
                  className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label={`Remove ${c.title} from comparison`}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => clearCompareSlugs()}
            className="rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-950 cursor-pointer"
          >
            Clear
          </button>
          <a
            href={withBase(`compare/?roles=${items.map((i) => i.slug).join(',')}`, base)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-teal-800"
          >
            <span>Compare</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    </aside>
  );
}
