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

const COLLAPSE_KEY = 'cp_compare_dock_collapsed_v1';

function isEditorialPage(pathname: string): boolean {
  return (
    pathname.includes('/methodology') ||
    pathname.includes('/wealth') ||
    pathname.includes('/trends')
  );
}

export default function CompareDock({ catalog, base }: Props) {
  const [slugs, setSlugs] = useState<string[]>([]);
  const [hiddenOnCompare, setHiddenOnCompare] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setSlugs(getCompareSlugs());
    const pathname = window.location.pathname;
    setHiddenOnCompare(pathname.includes('/compare'));

    try {
      const saved = sessionStorage.getItem(COLLAPSE_KEY);
      if (saved === '1') {
        setCollapsed(true);
      } else if (saved === '0') {
        setCollapsed(false);
      } else {
        // Default to unobtrusive mini pill on editorial/macro reading pages
        setCollapsed(isEditorialPage(pathname));
      }
    } catch {
      setCollapsed(isEditorialPage(pathname));
    }

    return subscribeCompare(setSlugs);
  }, []);

  const toggleCollapsed = (next: boolean) => {
    setCollapsed(next);
    try {
      sessionStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
    } catch {}
  };

  const items = useMemo(
    () => slugs.map((s) => catalog.find((c) => c.slug === s)).filter(Boolean) as IndiaCareer[],
    [slugs, catalog]
  );

  if (hiddenOnCompare || items.length === 0) return null;

  const compareHref = withBase(`compare/?roles=${items.map((i) => i.slug).join(',')}`, base);

  // Ultra-compact bottom-right mini pill (zero content obstruction)
  if (collapsed) {
    return (
      <aside
        aria-label="Minimized career comparison dock"
        className="fixed bottom-[72px] right-3.5 lg:bottom-4 lg:right-5 z-40 inline-flex items-center gap-1.5 rounded-full border border-teal-600/35 bg-white/96 p-1 pl-2.5 text-slate-900 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.24)] backdrop-blur-xl"
      >
        <button
          type="button"
          onClick={() => toggleCollapsed(false)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 hover:text-teal-800 cursor-pointer whitespace-nowrap"
          title="Expand compared roles"
        >
          <span className="h-2 w-2 rounded-full bg-teal-600" />
          <span className="font-mono-code text-[11px] font-extrabold text-teal-800">{items.length}/3</span>
          <span>Compare</span>
        </button>
        <a
          href={compareHref}
          className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-2.5 py-1 text-[11px] font-extrabold text-white transition hover:bg-teal-800 whitespace-nowrap"
        >
          <span>Open</span>
          <span aria-hidden="true">→</span>
        </a>
      </aside>
    );
  }

  // Single-row slim floating dock (never wraps to 2 rows)
  return (
    <aside
      aria-label="Active career comparison dock"
      className="fixed bottom-[68px] lg:bottom-4 left-1/2 z-40 w-[min(94vw,860px)] -translate-x-1/2 rounded-2xl border border-teal-600/30 bg-white/96 px-3 py-2 text-slate-900 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.22)] backdrop-blur-xl"
    >
      <div className="flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
          <span className="shrink-0 rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 font-mono-code text-[11px] font-bold text-teal-800">
            {items.length}/3
          </span>
          <span className="md:hidden truncate text-xs font-semibold text-slate-700">
            {items.length} {items.length === 1 ? 'role' : 'roles'} queued
          </span>
          <div className="hidden md:flex items-center gap-1.5 min-w-0 flex-nowrap overflow-hidden">
            {items.map((c) => (
              <span
                key={c.slug}
                className="inline-flex items-center gap-1.5 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 text-[11.5px] font-semibold text-slate-900"
              >
                <span className="max-w-[110px] lg:max-w-[125px] truncate">{c.title}</span>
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

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => toggleCollapsed(true)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-500 transition hover:border-slate-300 hover:text-slate-950 cursor-pointer"
            title="Minimize dock"
            aria-label="Minimize comparison dock"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => clearCompareSlugs()}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-950 cursor-pointer whitespace-nowrap"
          >
            Clear
          </button>
          <a
            href={compareHref}
            className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-teal-800 whitespace-nowrap"
          >
            <span>Compare</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    </aside>
  );
}
