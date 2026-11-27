import React, { useMemo, useState } from 'react';
import indiaMapData from '../data/india_map_paths.json';
import { formatLPA, withBase } from '../lib/format';
import type { NationalSnapshot } from '../lib/types';

interface HubSummary {
  name: string;
  tagline: string;
  strengths: string[];
  role_count: number;
  avg_lpa_mid: number;
  top_roles: { slug: string; title: string; lpa_mid: number; score: number }[];
}

interface Props {
  hubs: HubSummary[];
  snapshot?: NationalSnapshot;
  topNationalRoles?: { slug: string; title: string; lpa_mid: number; score: number }[];
  totalCareerCount?: number;
  base: string;
}

interface MapStatePath {
  name: string;
  d: string;
}

interface HubCoord {
  x: number;
  y: number;
  states: string[];
}

const mapStates = indiaMapData.states as MapStatePath[];
const hubCoords = indiaMapData.hubs as Record<string, HubCoord>;

const LABEL_OFFSETS: Record<string, { dx: number; dy: number; anchor: 'start' | 'end' | 'middle' }> = {
  'Delhi NCR': { dx: 11, dy: 4, anchor: 'start' },
  'Ahmedabad / GIFT': { dx: -11, dy: -4, anchor: 'end' },
  Mumbai: { dx: -11, dy: 2, anchor: 'end' },
  Pune: { dx: 11, dy: 11, anchor: 'start' },
  Hyderabad: { dx: 12, dy: 3, anchor: 'start' },
  Bengaluru: { dx: -12, dy: 5, anchor: 'end' },
  Chennai: { dx: 12, dy: 5, anchor: 'start' },
};

const CORRIDOR_LINKS: [string, string][] = [
  ['Delhi NCR', 'Ahmedabad / GIFT'],
  ['Ahmedabad / GIFT', 'Mumbai'],
  ['Mumbai', 'Pune'],
  ['Pune', 'Hyderabad'],
  ['Hyderabad', 'Bengaluru'],
  ['Bengaluru', 'Chennai'],
  ['Hyderabad', 'Chennai'],
  ['Delhi NCR', 'Bengaluru'],
];

const STATE_TO_HUB: Record<string, string> = {
  Karnataka: 'Bengaluru',
  Telangana: 'Hyderabad',
  Maharashtra: 'Mumbai',
  Gujarat: 'Ahmedabad / GIFT',
  'Tamil Nadu': 'Chennai',
  Delhi: 'Delhi NCR',
  Haryana: 'Delhi NCR',
};

export default function IndiaHubMap({
  hubs,
  snapshot,
  topNationalRoles = [],
  totalCareerCount = 69,
  base,
}: Props) {
  // Default to All India across the map & overview
  const [selectedName, setSelectedName] = useState<string>('All India');
  const [hoveredState, setHoveredState] = useState<string | null>(null);

  const isAllIndia = selectedName === 'All India';

  const activeHub = useMemo(
    () => (isAllIndia ? null : hubs.find((h) => h.name === selectedName) || hubs[0]),
    [hubs, selectedName, isAllIndia]
  );

  const activeStates = useMemo(
    () => new Set(isAllIndia ? [] : hubCoords[selectedName]?.states || []),
    [selectedName, isAllIndia]
  );

  return (
    <div className="grid grid-cols-1 gap-5 lg:gap-6 lg:grid-cols-12">
      {/* Left: Pure White Cartographic Card — Official Survey of India Political Map (28 States & 8 UTs) */}
      <div className="surface-card p-4 sm:p-5 lg:col-span-5 flex flex-col justify-between bg-white">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-teal-700">
              jobmarket · Official India Political Map
            </span>
            <h3 className="text-base font-extrabold text-slate-950">
              {isAllIndia ? 'All India · 7 Hiring Corridors' : `${selectedName} Corridor`}
            </h3>
          </div>
          <span className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono-code text-[10px] font-semibold text-slate-700">
            {hoveredState || selectedName}
          </span>
        </div>

        <div className="my-2 flex items-center justify-center rounded-2xl border border-slate-100 bg-slate-50/50 py-2">
          <svg
            viewBox={indiaMapData.viewBox}
            className="w-full max-w-[360px] sm:max-w-[380px] h-auto select-none"
            role="img"
            aria-label="Official political map of India displaying all 28 states, 8 union territories, and 7 major career hiring hubs"
          >
            {/* Subtle cartographic coordinate graticule */}
            <g stroke="rgba(15, 23, 42, 0.055)" strokeWidth="0.8">
              {[70, 145, 220, 295, 370].map((y) => (
                <line key={`h-${y}`} x1="12" y1={y} x2="408" y2={y} />
              ))}
              {[75, 155, 235, 315].map((x) => (
                <line key={`v-${x}`} x1={x} y1="12" x2={x} y2="448" />
              ))}
            </g>

            {/* All 36 Official Indian States & Union Territories (Classic Survey Royal Blue on Pure White) */}
            <g>
              {mapStates.map((st) => {
                const isActiveState = activeStates.has(st.name);
                const isHovered = hoveredState === st.name;
                const mappedHub = STATE_TO_HUB[st.name];
                return (
                  <path
                    key={st.name}
                    d={st.d}
                    fill={
                      isActiveState
                        ? '#ea580c'
                        : isHovered
                        ? '#0d9488'
                        : '#0b5394'
                    }
                    stroke="#ffffff"
                    strokeWidth={isActiveState ? '1.25' : '0.85'}
                    strokeLinejoin="round"
                    className={mappedHub ? 'cursor-pointer transition-colors duration-150' : 'transition-colors duration-150'}
                    onMouseEnter={() => setHoveredState(st.name)}
                    onMouseLeave={() => setHoveredState(null)}
                    onClick={() => {
                      if (mappedHub) setSelectedName(mappedHub);
                    }}
                  >
                    <title>{st.name}</title>
                  </path>
                );
              })}
            </g>

            {/* Inter-Corridor Hiring Network Arcs */}
            <g strokeDasharray="2.5 3.5" pointerEvents="none">
              {CORRIDOR_LINKS.map(([a, b]) => {
                const pa = hubCoords[a];
                const pb = hubCoords[b];
                if (!pa || !pb) return null;
                const activeLink = isAllIndia || a === selectedName || b === selectedName;
                return (
                  <line
                    key={`${a}-${b}`}
                    x1={pa.x}
                    y1={pa.y}
                    x2={pb.x}
                    y2={pb.y}
                    stroke={activeLink ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.35)'}
                    strokeWidth={isAllIndia ? 1.2 : activeLink ? 1.6 : 0.85}
                  />
                );
              })}
            </g>

            {/* 7 GPS-Accurate Interactive Metro Hub Nodes */}
            {hubs.map((h) => {
              const pos = hubCoords[h.name];
              if (!pos) return null;
              const isSelected = !isAllIndia && h.name === selectedName;
              const r = Math.max(5.5, Math.min(9.5, h.role_count / 7));
              const offset = LABEL_OFFSETS[h.name] || { dx: 11, dy: 4, anchor: 'start' };
              const shortLabel = h.name.replace(' / GIFT', '');

              return (
                <g
                  key={h.name}
                  className="cursor-pointer"
                  onClick={() => setSelectedName(h.name)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${h.name} hiring hub (${h.role_count} roles, avg ${formatLPA(h.avg_lpa_mid)})`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedName(h.name);
                    }
                  }}
                >
                  {isSelected && (
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={r + 5}
                      fill="none"
                      stroke="#ea580c"
                      strokeWidth="2"
                      className="metro-pulse"
                    />
                  )}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={r + 2}
                    fill="rgba(255,255,255,0.9)"
                  />
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={r * 0.68}
                    fill={isSelected ? '#ea580c' : '#14b8a6'}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <text
                    x={pos.x + offset.dx}
                    y={pos.y + offset.dy}
                    textAnchor={offset.anchor}
                    fill="#ffffff"
                    stroke="#ffffff"
                    strokeWidth="3.8"
                    strokeLinejoin="round"
                    fontSize={isSelected ? '11.5' : '10.2'}
                    fontWeight={isSelected ? '800' : '700'}
                    fontFamily="Inter, sans-serif"
                  >
                    {shortLabel}
                  </text>
                  <text
                    x={pos.x + offset.dx}
                    y={pos.y + offset.dy}
                    textAnchor={offset.anchor}
                    fill={isSelected ? '#c2410c' : '#0f172a'}
                    fontSize={isSelected ? '11.5' : '10.2'}
                    fontWeight={isSelected ? '800' : '700'}
                    fontFamily="Inter, sans-serif"
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-[10.5px] text-slate-500">
          <span>Complete 28 States &amp; 8 UTs</span>
          <span className="font-mono-code font-bold text-teal-700">Tap hub or state</span>
        </div>
      </div>

      {/* Right: All-India Default Overview + 7 Metro Corridor Switcher */}
      <div className="lg:col-span-7 flex flex-col justify-between gap-4">
        <div className="control-well p-1.5">
          <div className="pill-scroller gap-1">
            <button
              type="button"
              onClick={() => setSelectedName('All India')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                isAllIndia
                  ? 'bg-teal-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              All India
            </button>
            {hubs.map((h) => {
              const active = !isAllIndia && h.name === selectedName;
              return (
                <button
                  key={h.name}
                  type="button"
                  onClick={() => setSelectedName(h.name)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-white text-orange-600 shadow-2xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {h.name.replace(' / GIFT', '/GIFT')}
                </button>
              );
            })}
          </div>
        </div>

        {isAllIndia && snapshot ? (
          <div className="surface-card flex-1 p-5 sm:p-6 flex flex-col justify-between space-y-5 tabular-nums">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-teal-700">
                    Default Scope · Verified {snapshot.reference_period}
                  </span>
                  <h3 className="mt-0.5 text-2xl font-extrabold text-slate-950">All India National Overview</h3>
                  <p className="text-xs text-slate-600">
                    National PLFS household benchmarks, Rural vs. Urban youth split, and top roles across India.
                  </p>
                </div>
                <span className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 font-mono-code text-xs font-bold text-orange-700">
                  {totalCareerCount} Roles · 7 Hubs
                </span>
              </div>

              {/* Compact All-India Verified PLFS + Naukri Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                  <div className="text-[9.5px] font-bold uppercase text-slate-500">Unemp (15+)</div>
                  <div className="mt-0.5 font-mono-code text-lg font-extrabold text-slate-950">
                    {snapshot.plfs.unemployment_15plus_pct.toFixed(1)}%
                  </div>
                  <div className="text-[9.5px] text-teal-700 font-mono-code">PLFS · Oct 2026</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                  <div className="text-[9.5px] font-bold uppercase text-slate-500">Working (15+)</div>
                  <div className="mt-0.5 font-mono-code text-lg font-extrabold text-teal-700">
                    {snapshot.plfs.working_share_15plus_pct.toFixed(1)}%
                  </div>
                  <div className="text-[9.5px] text-teal-700 font-mono-code">PLFS · Oct 2026</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                  <div className="text-[9.5px] font-bold uppercase text-slate-500">LFPR (15+)</div>
                  <div className="mt-0.5 font-mono-code text-lg font-extrabold text-slate-950">
                    {snapshot.plfs.lfpr_15plus_pct.toFixed(1)}%
                  </div>
                  <div className="text-[9.5px] text-teal-700 font-mono-code">PLFS · Oct 2026</div>
                </div>
                <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3">
                  <div className="text-[9.5px] font-bold uppercase text-orange-700">Youth (15–29)</div>
                  <div className="mt-0.5 font-mono-code text-lg font-extrabold text-orange-700">
                    {snapshot.plfs.youth_unemployment_15_29_pct.toFixed(1)}%
                  </div>
                  <div className="text-[9.5px] text-slate-600 font-mono-code">
                    R {snapshot.plfs.youth_unemployment_rural_pct.toFixed(1)}% · U {snapshot.plfs.youth_unemployment_urban_pct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Top National Career Tracks */}
              {topNationalRoles.length > 0 && (
                <div className="bento-hairline grid-cols-1 sm:grid-cols-2">
                  {topNationalRoles.slice(0, 4).map((r) => (
                    <a
                      key={r.slug}
                      href={withBase(`careers/${r.slug}/`, base)}
                      className="bento-cell flex items-center justify-between gap-3 p-3.5 transition hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-950">{r.title}</div>
                        <div className="text-[10.5px] text-slate-500">Score {r.score}/100</div>
                      </div>
                      <span className="shrink-0 font-mono-code text-xs font-extrabold text-teal-700">
                        {formatLPA(r.lpa_mid)}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs">
              <span className="text-slate-600">
                Select any metro tab above or tap a state on the map to inspect a city corridor.
              </span>
              <a
                href={withBase('explore/', base)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 font-bold text-white shadow-xs hover:bg-teal-800"
              >
                <span>Explore All {totalCareerCount} Roles</span>
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        ) : (
          activeHub && (
            <div className="surface-card flex-1 p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-orange-600">
                      Selected Corridor Spotlight
                    </span>
                    <h3 className="mt-0.5 text-2xl font-extrabold text-slate-950">{activeHub.name}</h3>
                    <p className="text-xs text-slate-600">{activeHub.tagline}</p>
                  </div>

                  <div className="flex items-center gap-2.5 tabular-nums">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-center">
                      <div className="text-[9px] font-bold uppercase text-slate-500">Avg Mid CTC</div>
                      <div className="font-mono-code text-lg font-extrabold text-teal-700">
                        {formatLPA(activeHub.avg_lpa_mid)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-center">
                      <div className="text-[9px] font-bold uppercase text-slate-500">Roles</div>
                      <div className="font-mono-code text-lg font-extrabold text-slate-950">
                        {activeHub.role_count}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {activeHub.strengths.map((st) => (
                    <span
                      key={st}
                      className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800"
                    >
                      {st}
                    </span>
                  ))}
                </div>

                <div className="bento-hairline grid-cols-1 sm:grid-cols-2">
                  {activeHub.top_roles.slice(0, 4).map((r) => (
                    <a
                      key={r.slug}
                      href={withBase(`careers/${r.slug}/`, base)}
                      className="bento-cell flex items-center justify-between gap-3 p-3.5 transition hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-950">{r.title}</div>
                        <div className="text-[10.5px] text-slate-500">Score {r.score}/100</div>
                      </div>
                      <span className="shrink-0 font-mono-code text-xs font-extrabold text-teal-700">
                        {formatLPA(r.lpa_mid)}
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs">
                <span className="text-slate-600">
                  Showing top-ranked tracks hiring in <strong className="text-slate-950">{activeHub.name}</strong>
                </span>
                <a
                  href={withBase(`explore/?city=${encodeURIComponent(activeHub.name)}`, base)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 font-bold text-white shadow-xs hover:bg-teal-800"
                >
                  <span>Explore All {activeHub.role_count} Roles</span>
                  <span aria-hidden="true">→</span>
                </a>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
