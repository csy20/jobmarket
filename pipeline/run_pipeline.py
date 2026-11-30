"""Main ETL orchestrator for CareerPulse India.

Combines:
  1. Curated 2025–2026 India career intelligence (₹ LPA Entry/Mid/Senior bands,
     Indian hiring hubs, Indian education pathways & catalysts)
  2. Official O*NET 31.0 skills, Hot Technologies, tasks & work-activity indices
  3. Official BLS 2025–2035 global trajectory & Table 1.12 AI utilization notes (reference benchmark)
  4. Live World Bank Open Data 10-year India (IND) macroeconomic series
  5. Live Remotive/Arbeitnow global remote tech tags + optional Adzuna India (`in`) API
"""

from __future__ import annotations

import argparse
import json
import shutil
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

from sources.bls import load_bls_data
from sources.ilostat import load_ilostat_india
from sources.live_jobs import fetch_live_job_pulse
from sources.macro import fetch_india_macro
from sources.onet import load_onet_data
from transform.scoring import score_india_careers
from validate import validate_outputs

ROOT = Path(__file__).resolve().parent.parent
PIPELINE_DIR = ROOT / "pipeline"
RAW_DIR = ROOT / "data" / "raw"
SNAPSHOT_DIR = ROOT / "data" / "snapshots"
PUBLIC_DATA_DIR = ROOT / "site" / "public" / "data"
SRC_DATA_DIR = ROOT / "site" / "src" / "data"


def estimate_india_annual_inhand_lakh(ctc_lpa: float) -> float:
    """Exact parity with site/src/lib/format.ts estimateIndiaInHand (FY 2025-26 New Tax Regime)."""
    ctc_rs = max(1.5, float(ctc_lpa)) * 100_000.0
    fixed_ratio = 0.89 if ctc_lpa >= 35 else (0.91 if ctc_lpa >= 18 else 0.93)
    fixed_gross = round(ctc_rs * fixed_ratio)
    taxable = max(0, fixed_gross - 75_000)

    base_tax = 0.0
    if taxable > 1_200_000:
        slabs = [
            (400_000, 800_000, 0.05),
            (800_000, 1_200_000, 0.10),
            (1_200_000, 1_600_000, 0.15),
            (1_600_000, 2_000_000, 0.20),
            (2_000_000, 2_400_000, 0.25),
            (2_400_000, float("inf"), 0.30),
        ]
        for lo, hi, rate in slabs:
            if taxable > lo:
                base_tax += (min(taxable, hi) - lo) * rate
        excess = taxable - 1_200_000
        if base_tax > excess:
            base_tax = excess
        if taxable > 10_000_000:
            base_tax *= 1.15
        elif taxable > 5_000_000:
            base_tax *= 1.10

    annual_tax = round(base_tax * 1.04)
    annual_pf_pt = round(min(21_600, fixed_gross * 0.05) + 2_400)
    annual_inhand = max(0, fixed_gross - annual_tax - annual_pf_pt)
    return annual_inhand / 100_000.0


def simulate_ten_year_wealth(
    lpa_entry: float,
    lpa_mid: float,
    lpa_senior: float,
    savings_rate: float = 0.35,
    cagr: float = 0.12,
) -> dict[str, float]:
    """10-year progression: Yr 1-2 Entry, Yr 3-6 Mid, Yr 7-10 Senior (FY 2025-26 post-tax)."""
    ctcs = [lpa_entry] * 2 + [lpa_mid] * 4 + [lpa_senior] * 4
    gross_total = sum(ctcs)
    inhand_total = 0.0
    corpus = 0.0
    for ctc in ctcs:
        inhand = estimate_india_annual_inhand_lakh(ctc)
        inhand_total += inhand
        saved = inhand * savings_rate
        corpus = (corpus + saved) * (1.0 + cagr)
    return {
        "ten_year_gross_lakh": round(gross_total, 1),
        "ten_year_inhand_lakh": round(inhand_total, 1),
        "ten_year_net_worth_lakh": round(corpus, 1),
    }


def write_json(path: Path, data: Any, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        if compact:
            json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
        else:
            json.dump(data, f, indent=2, ensure_ascii=False)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build CareerPulse India static datasets.")
    parser.add_argument("--force-download", action="store_true", help="Re-download BLS & O*NET archives")
    args = parser.parse_args()

    cfg = yaml.safe_load((PIPELINE_DIR / "config" / "india_careers.yaml").read_text(encoding="utf-8"))
    national_snapshot = yaml.safe_load(
        (PIPELINE_DIR / "config" / "national_snapshot.yaml").read_text(encoding="utf-8")
    )
    field_wealth_cfg = yaml.safe_load(
        (PIPELINE_DIR / "config" / "field_wealth.yaml").read_text(encoding="utf-8")
    )

    print("[1/6] Loading O*NET 31.0 standardized skills, software & tasks...")
    onet = load_onet_data(RAW_DIR, force_download=args.force_download)

    print("[2/6] Loading BLS 2025–2035 global benchmark & AI economist notes...")
    try:
        bls = load_bls_data(RAW_DIR, force_download=args.force_download)
    except Exception as exc:
        print(f"      [warn] Live BLS workbook unavailable ({exc}); reusing verified BLS reference fields from existing careers_full.json.")
        bls = {"occupations": {}}
        existing_full = SRC_DATA_DIR / "careers_full.json"
        if existing_full.exists():
            for rec in json.loads(existing_full.read_text(encoding="utf-8")):
                soc = rec.get("soc_code")
                if soc and soc not in bls["occupations"]:
                    bls["occupations"][soc] = {
                        "growth_pct_10yr": rec.get("bls_global_growth_pct"),
                        "bls_utilization_factors": rec.get("bls_utilization_factors") or [],
                    }

    print("[3/6] Fetching live 10-year World Bank India (IND) macro labor series...")
    india_macro = fetch_india_macro()
    print(f"      Fetched {len(india_macro['worldbank_series'])} live World Bank India series.")

    print("[4/6] Fetching live ILOSTAT / MoSPI PLFS India employment & earnings across 20 ISIC fields...")
    ilostat_india = load_ilostat_india(RAW_DIR, force_download=args.force_download)
    print(
        f"      Loaded {ilostat_india['summary']['field_count']} ISIC fields "
        f"({ilostat_india['summary']['ilo_modelled_total_employed_cr']} Cr ILO / "
        f"{ilostat_india['summary']['plfs_total_employed_cr']} Cr PLFS · {ilostat_india['reference_year']})."
    )

    print("[5/6] Fetching live job market pulse (Remotive + Arbeitnow + optional Adzuna India)...")
    live_pulse = fetch_live_job_pulse()
    print(f"      Sampled {live_pulse['total_live_postings_sampled']} live job postings.")

    print("[6/6] Merging India career taxonomy, field wealth models, scoring & validating...")
    merged: list[dict[str, Any]] = []
    for spec in cfg["careers"]:
        soc = spec["soc"]
        o = onet["occupations"].get(soc, {})
        b = bls["occupations"].get(soc, {})

        # Fallback description if SOC not found
        desc = o.get("description") or (
            f"{spec['title']} professionals drive {spec['sector'].lower()} outcomes across India's growing enterprises and GCCs."
        )

        # Blend optional live Adzuna India openings if enabled
        adzuna_rec = (live_pulse["adzuna_india"].get("openings_by_slug") or {}).get(spec["slug"])

        merged.append(
            {
                "slug": spec["slug"],
                "soc_code": soc,
                "title": spec["title"],
                "sector": spec["sector"],
                "description": desc,
                "lpa_entry": float(spec["lpa_entry"]),
                "lpa_mid": float(spec["lpa_mid"]),
                "lpa_senior": float(spec["lpa_senior"]),
                "india_growth_pct": float(spec["india_growth_pct"]),
                "bls_global_growth_pct": b.get("growth_pct_10yr"),
                "annual_hiring_k": int(spec["annual_hiring_k"]),
                "hiring_hubs": list(spec["hiring_hubs"]),
                "education_stream": spec["education_stream"],
                "india_pathway": spec["india_pathway"],
                "ai_category": spec["ai_category"],
                "ai_resilience": float(spec["ai_resilience"]),
                "catalyst": spec["catalyst"],
                "gcc_premium": spec["gcc_premium"],
                "india_skills": list(spec["india_skills"]),
                "job_zone": int(o.get("job_zone", 4)),
                "top_skills": o.get("top_skills", [])[:10],
                "software_skills": o.get("software_skills", [])[:12],
                "core_tasks": o.get("core_tasks", [])[:6],
                "emerging_tasks": o.get("emerging_tasks", [])[:3],
                "bls_utilization_factors": b.get("bls_utilization_factors", [])[:2],
                "digital_cognitive_intensity": float(o.get("digital_cognitive_intensity", 55.0)),
                "human_physical_moat": float(o.get("human_physical_moat", 55.0)),
                "adzuna_india_live": adzuna_rec,
            }
        )

    enriched = score_india_careers(
        records=merged,
        default_weights=cfg["default_weights"],
        live_slug_mentions=live_pulse["slug_live_mentions"],
    )

    # Sector summaries
    sector_buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in enriched:
        sector_buckets[r["sector"]].append(r)

    sector_summary = []
    for sec, items in sorted(
        sector_buckets.items(),
        key=lambda kv: sum(i["scores"]["opportunity"] for i in kv[1]) / len(kv[1]),
        reverse=True,
    ):
        avg_score = round(sum(i["scores"]["opportunity"] for i in items) / len(items), 1)
        avg_growth = round(sum(i["india_growth_pct"] for i in items) / len(items), 1)
        med_lpa = round(sorted(i["lpa_mid"] for i in items)[len(items) // 2], 1)
        tot_hiring_k = sum(i["annual_hiring_k"] for i in items)
        top_role = items[0]
        sector_summary.append(
            {
                "sector": sec,
                "career_count": len(items),
                "avg_opportunity_score": avg_score,
                "avg_growth_pct": avg_growth,
                "median_lpa_mid": med_lpa,
                "total_annual_hiring_k": tot_hiring_k,
                "top_career": {"slug": top_role["slug"], "title": top_role["title"], "lpa_mid": top_role["lpa_mid"]},
            }
        )

    # India Hiring Hubs summaries
    hub_meta = {h["name"]: h for h in cfg["india_hubs"]}
    india_hubs_summary = []
    for hub_name, hinfo in hub_meta.items():
        roles = [r for r in enriched if hub_name in r["hiring_hubs"] and r["india_growth_pct"] > 0]
        if not roles:
            continue
        avg_mid = round(sum(r["lpa_mid"] for r in roles) / len(roles), 1)
        top_roles = [{"slug": r["slug"], "title": r["title"], "lpa_mid": r["lpa_mid"], "score": r["scores"]["opportunity"]} for r in roles[:4]]
        india_hubs_summary.append(
            {
                "name": hub_name,
                "tagline": hinfo["tagline"],
                "strengths": hinfo["strengths"],
                "role_count": len(roles),
                "avg_lpa_mid": avg_mid,
                "top_roles": top_roles,
            }
        )

    # Compact catalog for fast frontend load
    catalog = [
        {
            "rank": r["rank"],
            "slug": r["slug"],
            "soc_code": r["soc_code"],
            "title": r["title"],
            "sector": r["sector"],
            "quadrant": r["quadrant"],
            "lpa_entry": r["lpa_entry"],
            "lpa_mid": r["lpa_mid"],
            "lpa_senior": r["lpa_senior"],
            "india_growth_pct": r["india_growth_pct"],
            "bls_global_growth_pct": r["bls_global_growth_pct"],
            "annual_hiring_k": r["annual_hiring_k"],
            "hiring_hubs": r["hiring_hubs"],
            "education_stream": r["education_stream"],
            "india_pathway": r["india_pathway"],
            "catalyst": r["catalyst"],
            "gcc_premium": r["gcc_premium"],
            "job_zone": r["job_zone"],
            "live_mentions": r["live_mentions"],
            "scores": r["scores"],
            "ai_impact": r["ai_impact"],
            "india_skills": r["india_skills"],
            "hot_tech": [sw["name"] for sw in r["software_skills"] if sw["hot"] or sw["in_demand"]][:5],
        }
        for r in enriched
    ]

    # Build India Skills & Hot Tech Radar + Pivot Skill Pool
    india_skill_counts: Counter[str] = Counter()
    tech_career_map: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for r in enriched:
        for sk in r["india_skills"]:
            india_skill_counts[sk] += 1
        for sw in r["software_skills"][:10]:
            if sw["hot"] or sw["in_demand"]:
                tech_career_map[sw["name"]].append(
                    {"slug": r["slug"], "title": r["title"], "lpa_mid": r["lpa_mid"], "growth": r["india_growth_pct"]}
                )

    hot_tech_radar = []
    for t in onet["top_technologies"]:
        matched = tech_career_map.get(t["name"], [])
        if not matched:
            continue
        hot_tech_radar.append(
            {
                "name": t["name"],
                "category": t["category"],
                "tracked_careers_count": len(matched),
                "avg_lpa_mid": round(sum(m["lpa_mid"] for m in matched) / len(matched), 1),
                "avg_growth_pct": round(sum(m["growth"] for m in matched) / len(matched), 1),
                "sample_careers": matched[:3],
            }
        )
    hot_tech_radar.sort(key=lambda x: (x["tracked_careers_count"], x["avg_lpa_mid"]), reverse=True)

    # Clean curated skill pool for Pivot Finder (India-native skills + O*NET Hot Tech)
    pivot_skill_pool = [
        {"name": name, "type": "india_skill", "career_count": cnt}
        for name, cnt in india_skill_counts.most_common(65)
    ]
    existing_names = {p["name"].lower() for p in pivot_skill_pool}
    for t in hot_tech_radar[:25]:
        if t["name"].lower() not in existing_names:
            pivot_skill_pool.append({"name": t["name"], "type": "tech", "career_count": t["tracked_careers_count"]})
            existing_names.add(t["name"].lower())

    now_iso = datetime.now(timezone.utc).isoformat()
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    skills_payload = {
        "generated_at": now_iso,
        "hot_technologies": hot_tech_radar[:32],
        "live_trending_tags": live_pulse["trending_tags"],
        "pivot_skill_pool": pivot_skill_pool,
        "career_skill_vectors": {
            r["slug"]: {
                "india_skills": r["india_skills"],
                "tech": [sw["name"] for sw in r["software_skills"] if sw["hot"] or sw["in_demand"]][:6],
            }
            for r in enriched
        },
    }

    # Save compact snapshot for weekly longitudinal history
    wb_s = india_macro["worldbank_series"]
    snapshot = {
        "date": today_str,
        "generated_at": now_iso,
        "india_gdp_growth_pct": (wb_s.get("gdp_growth_pct") or {}).get("latest_value"),
        "india_unemployment_ilo_pct": (wb_s.get("unemployment_ilo_pct") or {}).get("latest_value"),
        "live_postings_sampled": live_pulse["total_live_postings_sampled"],
        "top_10_india_careers": [
            {"slug": c["slug"], "score": c["scores"]["opportunity"], "lpa_mid": c["lpa_mid"]}
            for c in catalog[:10]
        ],
    }
    write_json(SNAPSHOT_DIR / f"{today_str}.json", snapshot)

    trends_payload = {
        "generated_at": now_iso,
        "scope": national_snapshot["scope"],
        "reference_period": national_snapshot["reference_period"],
        "national_snapshot": national_snapshot,
        "worldbank_india": india_macro["worldbank_series"],
        "india_highlights": india_macro["india_highlights"],
        "india_hubs": india_hubs_summary,
        "sector_summary": sector_summary,
        "fastest_growing": sorted(catalog, key=lambda c: c["india_growth_pct"], reverse=True)[:12],
        "fastest_declining": sorted([c for c in catalog if c["india_growth_pct"] < 0], key=lambda c: c["india_growth_pct"]),
        "highest_paying": sorted(catalog, key=lambda c: c["lpa_mid"], reverse=True)[:12],
        "live_trending_tags": live_pulse["trending_tags"],
        "adzuna_india_enabled": live_pulse["adzuna_india"]["enabled"],
    }

    # Build Field Workforce & Wealth Intelligence payload (ILOSTAT PLFS 2025 + MoSPI FY26 GVA + Hurun 2026 + 69-Role Wealth Model)
    isic_map = {f["isic_code"]: f for f in ilostat_india["fields"]}
    gva_cfg = field_wealth_cfg["mospi_gva_fy26"]
    total_gva_lakh_cr = float(gva_cfg["total_nominal_gva_lakh_cr"])
    ilo_total_cr = float(ilostat_india["summary"]["ilo_modelled_total_employed_cr"])

    gva_sectors_enriched = []
    for sec in gva_cfg["sectors"]:
        codes = sec["isic_codes"]
        wf_share = round(sum(isic_map[c]["workforce_share_pct"] for c in codes if c in isic_map), 2)
        plfs_cr = round(sum(isic_map[c]["plfs_employed_cr"] for c in codes if c in isic_map), 2)
        ilo_cr = round(sum(isic_map[c]["ilo_scaled_employed_cr"] for c in codes if c in isic_map), 2)
        gva_val = float(sec["gva_lakh_cr"])
        gva_prev = float(sec["gva_fy25_lakh_cr"])
        gva_share = round((gva_val / total_gva_lakh_cr) * 100.0, 1)
        gva_yoy = round(((gva_val - gva_prev) / gva_prev) * 100.0, 1) if gva_prev > 0 else 0.0
        # 1 Lakh Crore / 1 Crore workers = 1 Lakh INR per worker per year
        gva_per_worker_lpa = round(gva_val / ilo_cr, 2) if ilo_cr > 0 else 0.0
        gva_per_worker_plfs_lpa = round(gva_val / plfs_cr, 2) if plfs_cr > 0 else 0.0
        gva_sectors_enriched.append(
            {
                "id": sec["id"],
                "name": sec["name"],
                "short_name": sec["short_name"],
                "isic_codes": codes,
                "gva_lakh_cr": gva_val,
                "gva_fy25_lakh_cr": gva_prev,
                "gva_yoy_pct": gva_yoy,
                "gva_share_pct": gva_share,
                "workforce_share_pct": wf_share,
                "plfs_employed_cr": plfs_cr,
                "ilo_employed_cr": ilo_cr,
                "gva_per_worker_lpa": gva_per_worker_lpa,
                "gva_per_worker_plfs_lpa": gva_per_worker_plfs_lpa,
                "output_to_jobs_ratio": round(gva_share / wf_share, 2) if wf_share > 0 else 0.0,
                "wealth_insight": sec["wealth_insight"],
            }
        )
    gva_sectors_enriched.sort(key=lambda x: x["gva_per_worker_lpa"], reverse=True)

    # 10-year personal wealth model across all 69 careers & 8 tracked sectors
    career_wealth_rankings = []
    for c in catalog:
        sim = simulate_ten_year_wealth(c["lpa_entry"], c["lpa_mid"], c["lpa_senior"])
        career_wealth_rankings.append(
            {
                "slug": c["slug"],
                "title": c["title"],
                "sector": c["sector"],
                "education_stream": c["education_stream"],
                "ai_category": c["ai_impact"]["category"],
                "india_growth_pct": c["india_growth_pct"],
                "annual_hiring_k": c["annual_hiring_k"],
                "lpa_entry": c["lpa_entry"],
                "lpa_mid": c["lpa_mid"],
                "lpa_senior": c["lpa_senior"],
                "gcc_premium": c["gcc_premium"],
                **sim,
            }
        )
    career_wealth_rankings.sort(key=lambda x: x["ten_year_net_worth_lakh"], reverse=True)

    mechanics_map = field_wealth_cfg["sector_wealth_mechanics"]
    sector_wealth_summary = []
    cw_by_sector: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for cw in career_wealth_rankings:
        cw_by_sector[cw["sector"]].append(cw)

    for sec_name, items in cw_by_sector.items():
        items_sorted = sorted(items, key=lambda x: x["ten_year_net_worth_lakh"], reverse=True)
        n = len(items_sorted)
        avg_10y_nw = round(sum(i["ten_year_net_worth_lakh"] for i in items_sorted) / n, 1)
        avg_10y_inhand = round(sum(i["ten_year_inhand_lakh"] for i in items_sorted) / n, 1)
        max_senior = round(max(i["lpa_senior"] for i in items_sorted), 1)
        med_mid = round(sorted(i["lpa_mid"] for i in items_sorted)[n // 2], 1)
        mech = mechanics_map.get(sec_name, {})
        sector_wealth_summary.append(
            {
                "sector": sec_name,
                "career_count": n,
                "avg_10yr_net_worth_lakh": avg_10y_nw,
                "avg_10yr_inhand_lakh": avg_10y_inhand,
                "median_lpa_mid": med_mid,
                "max_lpa_senior": max_senior,
                "total_annual_hiring_k": sum(i["annual_hiring_k"] for i in items_sorted),
                "top_wealth_career": {
                    "slug": items_sorted[0]["slug"],
                    "title": items_sorted[0]["title"],
                    "lpa_senior": items_sorted[0]["lpa_senior"],
                    "ten_year_net_worth_lakh": items_sorted[0]["ten_year_net_worth_lakh"],
                },
                "primary_engine": mech.get("primary_engine", "Salaried Progression"),
                "equity_upside": mech.get("equity_upside", "Medium"),
                "capital_required": mech.get("capital_required", "Low"),
                "wealth_verdict": mech.get("wealth_verdict", ""),
            }
        )
    sector_wealth_summary.sort(key=lambda x: x["avg_10yr_net_worth_lakh"], reverse=True)

    field_wealth_payload = {
        "generated_at": now_iso,
        "scope": "All India",
        "reference_year": ilostat_india["reference_year"],
        "base_growth_year": ilostat_india["base_growth_year"],
        "sources": field_wealth_cfg["sources"],
        "workforce_summary": {
            **ilostat_india["summary"],
            "overall_gva_per_worker_lpa": round(total_gva_lakh_cr / ilo_total_cr, 2) if ilo_total_cr > 0 else 0.0,
            "methodology_note": (
                "MoSPI PLFS microdata processed by ILOSTAT (EMP_TEMP_SEX_ECO_NB_A) reports 47.66 Cr employed on Census-2011 sample weights "
                "across all 20 granular ISIC Rev. 4 fields; ILO Modelled Estimates (EMP_2EMP_SEX_ECO_NB_A, Nov 2025) calibrate India's total employed "
                "workforce to 59.16 Cr on updated UN demographic projections. Both exact figures are shown transparently."
            ),
        },
        "fields": ilostat_india["fields"],
        "occupations": ilostat_india["occupations"],
        "rural_urban_sectors": ilostat_india["rural_urban_sectors"],
        "mospi_gva_productivity": {
            "reference_period": gva_cfg["reference_period"],
            "base_year": gva_cfg["base_year"],
            "total_nominal_gva_lakh_cr": total_gva_lakh_cr,
            "total_nominal_gdp_lakh_cr": gva_cfg["total_nominal_gdp_lakh_cr"],
            "real_gdp_growth_pct": gva_cfg["real_gdp_growth_pct"],
            "methodology_note": gva_cfg["methodology_note"],
            "sectors": gva_sectors_enriched,
        },
        "hurun_wealth_2026": field_wealth_cfg["hurun_wealth_2026"],
        "nasscom_tech_benchmark": field_wealth_cfg["nasscom_tech_benchmark"],
        "wealth_model_defaults": {
            "savings_rate_pct": 35,
            "cagr_pct": 12,
            "horizon_years": 10,
            "progression": "Years 1–2 Entry CTC → Years 3–6 Mid CTC → Years 7–10 Senior CTC (FY 2025–26 New Tax Regime post-tax)",
        },
        "sector_wealth_summary": sector_wealth_summary,
        "career_wealth_rankings": career_wealth_rankings,
    }

    meta_payload = {
        "site_name": "jobmarket",
        "tagline": "All-India Career & Job Market Intelligence (October 2026 Snapshot · 2026–2035 Outlook)",
        "country": "India",
        "scope": national_snapshot["scope"],
        "reference_period": national_snapshot["reference_period"],
        "currency": "INR",
        "generated_at": now_iso,
        "snapshot_date": today_str,
        "career_count": len(catalog),
        "sector_count": len(sector_summary),
        "hub_count": len(india_hubs_summary),
        "isic_field_count": len(ilostat_india["fields"]),
        "default_weights": cfg["default_weights"],
        "national_snapshot": national_snapshot,
        "india_benchmarks": {
            "median_mid_lpa": round(sorted(c["lpa_mid"] for c in catalog)[len(catalog) // 2], 1),
            "avg_growth_pct": round(sum(c["india_growth_pct"] for c in catalog) / len(catalog), 1),
            "plfs_unemp_15plus_pct": national_snapshot["plfs"]["unemployment_15plus_pct"],
            "plfs_working_share_15plus_pct": national_snapshot["plfs"]["working_share_15plus_pct"],
            "plfs_lfpr_15plus_pct": national_snapshot["plfs"]["lfpr_15plus_pct"],
            "plfs_youth_unemp_15_29_pct": national_snapshot["plfs"]["youth_unemployment_15_29_pct"],
            "plfs_youth_rural_pct": national_snapshot["plfs"]["youth_unemployment_rural_pct"],
            "plfs_youth_urban_pct": national_snapshot["plfs"]["youth_unemployment_urban_pct"],
            "naukri_jobspeak_index": national_snapshot["naukri_jobspeak"]["index_value"],
            "naukri_jobspeak_yoy_pct": national_snapshot["naukri_jobspeak"]["yoy_pct"],
            "jobspiq_remote_pct": national_snapshot["jobspiq_remote"]["fully_remote_pct"],
            "jobspiq_hybrid_pct": national_snapshot["jobspiq_remote"]["hybrid_pct"],
            "jobspiq_sample_postings": national_snapshot["jobspiq_remote"]["sample_postings"],
            "ilo_total_employed_cr": ilostat_india["summary"]["ilo_modelled_total_employed_cr"],
            "plfs_total_employed_cr": ilostat_india["summary"]["plfs_total_employed_cr"],
            "plfs_national_mean_monthly_inr": ilostat_india["summary"]["national_mean_monthly_inr"],
            "plfs_national_median_monthly_inr": ilostat_india["summary"]["national_median_monthly_inr"],
            "gdp_growth_pct": (wb_s.get("gdp_growth_pct") or {}).get("latest_value"),
            "gdp_year": (wb_s.get("gdp_growth_pct") or {}).get("latest_year"),
            "ict_exports_pct": (wb_s.get("ict_exports_share_pct") or {}).get("latest_value"),
            "ilo_unemp_pct": (wb_s.get("unemployment_ilo_pct") or {}).get("latest_value"),
            "services_share_pct": (wb_s.get("services_employment_pct") or {}).get("latest_value"),
            "industry_share_pct": (wb_s.get("industry_employment_pct") or {}).get("latest_value"),
            "agri_share_pct": (wb_s.get("agri_employment_pct") or {}).get("latest_value"),
        },
        "live_postings_sampled": live_pulse["total_live_postings_sampled"],
        "data_sources": [
            {
                "name": "MoSPI Periodic Labour Force Survey (PLFS) — All-India Monthly Bulletin",
                "vintage": "October 2026 (Official National Household Survey)",
                "url": national_snapshot["sources"]["plfs"]["url"],
                "license": "Government of India / PIB Public Release",
                "role": "Primary All-India ages 15+ unemployment (4.9%), share of people working (53.0%), labour force participation (55.7%), and ages 15–29 youth unemployment (14.7% overall; 13.0% rural vs 18.3% urban).",
            },
            {
                "name": "ILOSTAT Open Data — India PLFS Microdata & ILO Modelled Estimates",
                "vintage": f"{ilostat_india['reference_year']} (20 ISIC Rev. 4 Fields & 9 ISCO-08 Tiers)",
                "url": field_wealth_cfg["sources"]["ilostat_plfs"]["url"],
                "license": "CC BY 4.0 / ILOSTAT Open Data",
                "role": "Live REST API series giving exact India employment headcounts (47.66 Cr PLFS / 59.16 Cr ILO-calibrated), mean & median monthly INR wages, formality rates, and employer/salaried mix across all 20 economic fields.",
            },
            {
                "name": "MoSPI National Accounts — Annual GVA by Economic Activity (Base 2022–23)",
                "vintage": "FY 2025–26 Provisional Estimates (₹314.87 Lakh Cr Nominal GVA)",
                "url": field_wealth_cfg["sources"]["mospi_gva"]["url"],
                "license": "Government of India / PIB Public Release",
                "role": "Official sector-wise Gross Value Added (Current Prices) paired with workforce shares to compute macro economic output (wealth created) per worker across 8 national account sectors.",
            },
            {
                "name": "M3M Hurun India Rich List 2026 & NASSCOM Strategic Review",
                "vintage": "2026 (1,810 ₹1,000 Cr+ Entrants · 6.0M Tech Workforce)",
                "url": field_wealth_cfg["sources"]["hurun_2026"]["url"],
                "license": "Public Research Attribution",
                "role": "Ultra-wealth promoter/founder sector census (Industrial Products 166, Chemicals 142, Pharma 136, plus AI/Software/FinTech) and NASSCOM direct IT & GCC headcount benchmarks.",
            },
            {
                "name": "Naukri JobSpeak — White-Collar Hiring Index",
                "vintage": "October 2026 (Platform Hiring Index)",
                "url": national_snapshot["sources"]["naukri"]["url"],
                "license": "Public Research Report Attribution",
                "role": "Platform hiring index (2,836 in Oct 2026; +14% YoY, -7.1% vs Sep) tracking formal white-collar recruitment across sectors (Automotive +36%, AI/ML +32%, IT/Software +5% YoY).",
            },
            {
                "name": "Jobspiq — State of Tech Hiring India",
                "vintage": "October 2026 (Share of 120,670 Posting Sample)",
                "url": national_snapshot["sources"]["jobspiq"]["url"],
                "license": "Public Research Attribution",
                "role": "Work-mode shares of a 120,670 tracked tech job posting sample (12.0% fully remote, 5.9% hybrid, 82.1% on-site/unspecified).",
            },
            {
                "name": "World Bank Open Data — India (IND) 10-Year Structural Macro Context",
                "vintage": f"Live API series through {(wb_s.get('gdp_growth_pct') or {}).get('latest_year', '2025')}",
                "url": "https://data.worldbank.org/country/india",
                "license": "CC BY 4.0",
                "role": "Long-run 10-year context: India GDP growth, services/industry/agriculture workforce transition, female LFPR & ICT service export share.",
            },
            {
                "name": "India Compensation Benchmarks (Michael Page India, AmbitionBox & Instahyre Synthesis)",
                "vintage": "2025–2026 ₹ LPA Bands",
                "url": "https://www.michaelpage.co.in/",
                "license": "Curated Industry Benchmark Synthesis",
                "role": "Fresher (0–2y), Mid-Career (3–6y), and Senior (7+y) ₹ Lakhs Per Annum (LPA) ranges plus Product/GCC vs. IT Services pay differentials.",
            },
            {
                "name": "O*NET 31.0 Occupational Skills & BLS 2025–2035 Global Reference",
                "vintage": "O*NET 31.0 · BLS 2025–2035",
                "url": "https://www.onetcenter.org/database.html",
                "license": "CC BY 4.0 / Public Domain",
                "role": "Standardized skills, Hot & In-Demand software stacks, work-activity indices, and Table 1.12 AI utilization notes mapped onto Indian career roles.",
            },
        ],
    }

    validate_outputs(catalog, meta_payload, trends_payload, skills_payload, field_wealth_payload)

    careers_dir = PUBLIC_DATA_DIR / "careers"
    if careers_dir.exists():
        shutil.rmtree(careers_dir)
    careers_dir.mkdir(parents=True, exist_ok=True)

    write_json(PUBLIC_DATA_DIR / "meta.json", meta_payload)
    write_json(PUBLIC_DATA_DIR / "catalog.json", catalog, compact=True)
    write_json(PUBLIC_DATA_DIR / "trends.json", trends_payload, compact=True)
    write_json(PUBLIC_DATA_DIR / "skills.json", skills_payload, compact=True)
    write_json(PUBLIC_DATA_DIR / "field_wealth.json", field_wealth_payload, compact=True)
    for r in enriched:
        write_json(careers_dir / f"{r['slug']}.json", r, compact=True)

    SRC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    write_json(SRC_DATA_DIR / "meta.json", meta_payload)
    write_json(SRC_DATA_DIR / "catalog.json", catalog, compact=True)
    write_json(SRC_DATA_DIR / "trends.json", trends_payload, compact=True)
    write_json(SRC_DATA_DIR / "skills.json", skills_payload, compact=True)
    write_json(SRC_DATA_DIR / "field_wealth.json", field_wealth_payload, compact=True)
    write_json(SRC_DATA_DIR / "careers_full.json", enriched, compact=True)

    print(f"[done] Emitted {len(catalog)} India career dossiers & field wealth datasets to {PUBLIC_DATA_DIR}")


if __name__ == "__main__":
    main()
