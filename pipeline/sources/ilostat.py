"""Official ILOSTAT Open REST API fetcher for All-India employment & earnings by field.

Pulls official India (IND) microdata-processed Periodic Labour Force Survey (PLFS)
and ILO Modelled Estimates directly from https://rplumber.ilo.org (zero API keys,
CC BY 4.0 / ILOSTAT Open Data):
  - EMP_TEMP_SEX_ECO_NB_A     : PLFS employment by 20 ISIC Rev. 4 fields (thousands)
  - EMP_2EMP_SEX_ECO_NB_A     : ILO Modelled employment (Nov 2025 pop-calibrated, thousands)
  - EAR_EMTA_SEX_ECO_NB_A     : PLFS mean nominal monthly employee earnings by field (INR)
  - EAR_EMTM_SEX_ECO_NB_A     : PLFS median nominal monthly employee earnings by field (INR)
  - EMP_NIFL_SEX_ECO_RT_A     : PLFS informal employment rate by field (%)
  - EMP_TEMP_SEX_STE_ECO_NB_A : PLFS status in employment (Salaried vs Employers vs Own-Account)
  - EMP_TEMP_SEX_ECO_GEO_NB_A : PLFS rural vs urban employment by broad sector
  - EMP_TEMP_SEX_OCU_NB_A     : PLFS employment by ISCO-08 occupation tier (thousands)
  - EAR_EMTA_SEX_OCU_NB_A     : PLFS mean monthly earnings by occupation tier (INR)
  - EAR_EMTM_SEX_OCU_NB_A     : PLFS median monthly earnings by occupation tier (INR)
"""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

ILOSTAT_BASE_URL = "https://rplumber.ilo.org/data/indicator/"
HTTP_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; CareerPulseIndia/1.0)"}

ILOSTAT_INDICATORS = [
    "EMP_TEMP_SEX_ECO_NB_A",
    "EMP_2EMP_SEX_ECO_NB_A",
    "EAR_EMTA_SEX_ECO_NB_A",
    "EAR_EMTM_SEX_ECO_NB_A",
    "EMP_NIFL_SEX_ECO_RT_A",
    "EMP_TEMP_SEX_STE_ECO_NB_A",
    "EMP_TEMP_SEX_ECO_GEO_NB_A",
    "EMP_TEMP_SEX_OCU_NB_A",
    "EAR_EMTA_SEX_OCU_NB_A",
    "EAR_EMTM_SEX_OCU_NB_A",
]

# Clean human-readable labels, macro groupings, and links into jobmarket's 8 tracked career sectors
ISIC4_FIELD_META: dict[str, dict[str, Any]] = {
    "A": {
        "name": "Agriculture, Forestry & Fishing",
        "short_name": "Agriculture",
        "macro_group": "Primary",
        "tracked_sector": "Clean Energy & Infra",
        "wealth_note": "India's largest employer (41.5% of workers), 98.6% informal with lowest median wage; wealth concentrates only in large agri-business, processing & agri-tech supply chains.",
    },
    "B": {
        "name": "Mining & Quarrying",
        "short_name": "Mining & Quarrying",
        "macro_group": "Industry",
        "tracked_sector": "Clean Energy & Infra",
        "wealth_note": "Small capital-intensive workforce (~0.3%) with strong PSU/corporate engineering salaries and high economic output per worker.",
    },
    "C": {
        "name": "Manufacturing",
        "short_name": "Manufacturing",
        "macro_group": "Industry",
        "tracked_sector": "Semiconductors, EV & Deep-Tech",
        "wealth_note": "2nd-largest employer (12.5%). Mass shop-floor wages sit at ₹15K median, while factory owners, industrial promoters & deep-tech R&D engineers build top-tier wealth.",
    },
    "D": {
        "name": "Electricity, Gas & Energy Utilities",
        "short_name": "Energy & Power Utilities",
        "macro_group": "Industry",
        "tracked_sector": "Clean Energy & Infra",
        "wealth_note": "71.7% formal workforce with strong utility & renewable-grid pay; major wealth growth in solar, BESS, and green-hydrogen infrastructure.",
    },
    "E": {
        "name": "Water Supply & Waste Management",
        "short_name": "Water & Waste Utilities",
        "macro_group": "Industry",
        "tracked_sector": "Clean Energy & Infra",
        "wealth_note": "Fast-expanding urban infrastructure segment (+64% employment since 2018) with municipal & environmental EPC opportunities.",
    },
    "F": {
        "name": "Construction & Real-Asset Building",
        "short_name": "Construction",
        "macro_group": "Industry",
        "tracked_sector": "Clean Energy & Infra",
        "wealth_note": "3rd-largest employer (11.8%) absorbing rural-to-urban transition; 96.7% informal labor, while EPC contractors & BIM/infra engineers capture the upside.",
    },
    "G": {
        "name": "Wholesale & Retail Trade",
        "short_name": "Wholesale & Retail Trade",
        "macro_group": "Services",
        "tracked_sector": "Product, Design & Digital Growth",
        "wealth_note": "4th-largest employer (11.2%) with high business ownership (6.3% employers + 51.5% own-account); wealth accrues to distributors, D2C & quick-commerce operators.",
    },
    "H": {
        "name": "Transportation, Logistics & Storage",
        "short_name": "Transport & Logistics",
        "macro_group": "Services",
        "tracked_sector": "Modern Skilled Trades",
        "wealth_note": "2.19 Cr PLFS workforce spanning trucking/delivery to aviation & cold-chain; massive internal spread from gig riders to airline pilots & fleet owners.",
    },
    "I": {
        "name": "Accommodation & Food Services",
        "short_name": "Hospitality & Food",
        "macro_group": "Services",
        "tracked_sector": "Product, Design & Digital Growth",
        "wealth_note": "Fast-growing urban consumption sector (+63% jobs since 2018) with #2 highest employer/owner share (7.5%) but low salaried wages (₹14K median).",
    },
    "J": {
        "name": "Information & Communication (IT, Software, Telecom)",
        "short_name": "IT, Software & Telecom",
        "macro_group": "Services",
        "tracked_sector": "AI, Software & GCC Tech",
        "wealth_note": "#1 highest-paying field in India (₹47,032/mo mean, ₹40K median), #1 fastest job growth (+83.7% since 2018) & 75.1% formal—plus RSUs/ESOPs in GCCs & SaaS.",
    },
    "K": {
        "name": "Financial & Insurance Activities (BFSI)",
        "short_name": "Finance & Insurance (BFSI)",
        "macro_group": "Services",
        "tracked_sector": "BFSI, FinTech & Legal",
        "wealth_note": "Top salaried + bonus wealth engine (₹33,915/mo All-India mean, 67.6% formal); investment banking, quant, private equity & FinTech create outsized individual fortunes.",
    },
    "L": {
        "name": "Real Estate Activities",
        "short_name": "Real Estate",
        "macro_group": "Services",
        "tracked_sector": "Clean Energy & Infra",
        "wealth_note": "#1 highest employer/business-owner density (8.9% employers) in India; modest salaried payrolls mask huge developer, REIT & brokerage asset wealth.",
    },
    "M": {
        "name": "Professional, Scientific & Technical (CA, Law, Consulting, R&D)",
        "short_name": "Law, CA, Consulting & R&D",
        "macro_group": "Services",
        "tracked_sector": "BFSI, FinTech & Legal",
        "wealth_note": "#3 highest employee earnings (₹35,285/mo mean) + 6.9% partner/employer share—compounding into partner equity across law firms, CA practices & MBB consulting.",
    },
    "N": {
        "name": "Administrative & Support Services (BPO, Staffing, Facilities)",
        "short_name": "BPO & Admin Support",
        "macro_group": "Services",
        "tracked_sector": "BPO & Traditional Ops (Watchlist)",
        "wealth_note": "Large entry-level urban bridge (₹15K median); routine back-office & L1 voice roles face heavy AI automation—pivoting into analytics/SaaS triples earnings.",
    },
    "O": {
        "name": "Public Administration & Defence",
        "short_name": "Public Admin & Defence",
        "macro_group": "Services",
        "tracked_sector": "BFSI, FinTech & Legal",
        "wealth_note": "#1 most formal sector (78.1% formal) and #2 highest all-India median pay (₹32,500/mo) with pension/job stability, though lower top-end wealth ceiling than equity tracks.",
    },
    "P": {
        "name": "Education",
        "short_name": "Education",
        "macro_group": "Services",
        "tracked_sector": "Product, Design & Digital Growth",
        "wealth_note": "6th-largest employer (3.4% of India) with sharp dual pay: govt/university faculty lift mean to ₹28.9K while private school & coaching wages sit near ₹18K median.",
    },
    "Q": {
        "name": "Human Health & Social Work",
        "short_name": "Healthcare & Clinical",
        "macro_group": "Services",
        "tracked_sector": "Healthcare, Pharma & Biotech",
        "wealth_note": "#2 fastest-growing employer (+78.1% since 2018) with India's widest internal wage spread (Gini 0.5): allied staff pull median to ₹14.5K while specialist doctors & pharma founders build huge wealth.",
    },
    "R": {
        "name": "Arts, Entertainment & Recreation",
        "short_name": "Arts, Media & Creator",
        "macro_group": "Services",
        "tracked_sector": "Product, Design & Digital Growth",
        "wealth_note": "Small total headcount (0.3%) with winner-take-most creator/media economics; high informality (89.7%) outside top studios and brand agencies.",
    },
    "S": {
        "name": "Other Personal & Community Services",
        "short_name": "Personal & Local Services",
        "macro_group": "Services",
        "tracked_sector": "Modern Skilled Trades",
        "wealth_note": "Repair, wellness, salons & local personal services—97.0% informal with ₹10K median employee wage; wealth comes only from multi-outlet franchising.",
    },
    "T": {
        "name": "Domestic & Household Staff",
        "short_name": "Household Services",
        "macro_group": "Services",
        "tracked_sector": "BPO & Traditional Ops (Watchlist)",
        "wealth_note": "99.4% informal domestic employment with the lowest median monthly wage (₹7,500/mo) in India.",
    },
}

ISCO08_LABELS: dict[str, dict[str, str]] = {
    "1": {"title": "Managers & Executives", "skill_band": "Skill Level 3–4 (High)"},
    "2": {"title": "Professionals (Tech, Doctors, CA, Lawyers, Teachers)", "skill_band": "Skill Level 4 (High)"},
    "3": {"title": "Technicians & Associate Professionals", "skill_band": "Skill Level 3 (Upper-Mid)"},
    "4": {"title": "Clerical Support Workers", "skill_band": "Skill Level 2 (Mid)"},
    "5": {"title": "Service & Sales Workers", "skill_band": "Skill Level 2 (Mid)"},
    "6": {"title": "Skilled Agricultural, Forestry & Fishery", "skill_band": "Skill Level 2 (Mid)"},
    "7": {"title": "Craft & Related Trades Workers", "skill_band": "Skill Level 2 (Mid)"},
    "8": {"title": "Plant & Machine Operators", "skill_band": "Skill Level 2 (Mid)"},
    "9": {"title": "Elementary Manual Occupations", "skill_band": "Skill Level 1 (Entry)"},
}


def _download_ilostat_csv(indicator: str, cache_dir: Path, force: bool = False) -> Path:
    cache_dir.mkdir(parents=True, exist_ok=True)
    dest = cache_dir / f"{indicator}.csv"
    if dest.exists() and dest.stat().st_size > 1_000 and not force:
        return dest

    url = f"{ILOSTAT_BASE_URL}?id={indicator}&ref_area=IND&format=.csv&type=label"
    with httpx.Client(headers=HTTP_HEADERS, timeout=45.0, follow_redirects=True) as client:
        resp = client.get(url)
        resp.raise_for_status()
        text = resp.text
        if not text or '"error"' in text[:200]:
            raise RuntimeError(f"ILOSTAT API error for {indicator}: {text[:200]}")
        dest.write_text(text, encoding="utf-8")
    return dest


def _read_csv_rows(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def _parse_float(val: str | None) -> float | None:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except ValueError:
        return None


def _extract_isic_letter(label: str) -> str | None:
    if "ISIC-Rev.4): " not in label:
        return None
    tail = label.split("ISIC-Rev.4): ", 1)[1].strip()
    if tail == "Total":
        return "TOTAL"
    if len(tail) >= 2 and tail[0].isalpha() and tail[1] == ".":
        return tail[0].upper()
    return None


def _extract_isco_digit(label: str) -> str | None:
    if "ISCO-08): " not in label:
        return None
    tail = label.split("ISCO-08): ", 1)[1].strip()
    if tail == "Total":
        return "TOTAL"
    if len(tail) >= 2 and tail[0].isdigit() and tail[1] == ".":
        return tail[0]
    return None


def load_ilostat_india(raw_dir: Path, force_download: bool = False) -> dict[str, Any]:
    cache_dir = raw_dir / "ilostat"
    paths: dict[str, Path] = {}
    for ind in ILOSTAT_INDICATORS:
        paths[ind] = _download_ilostat_csv(ind, cache_dir, force=force_download)

    # 1. PLFS Employment by 20 ISIC Rev. 4 fields (thousands)
    emp_rows = _read_csv_rows(paths["EMP_TEMP_SEX_ECO_NB_A"])
    emp_by_code: dict[str, dict[str, float]] = defaultdict(dict)
    for r in emp_rows:
        if r.get("sex.label") != "Total":
            continue
        code = _extract_isic_letter(r.get("classif1.label", ""))
        val = _parse_float(r.get("obs_value"))
        if code and val is not None:
            emp_by_code[code][r["time"]] = val

    available_years = sorted(emp_by_code["TOTAL"].keys())
    latest_year = available_years[-1]
    base_growth_year = "2018" if "2018" in available_years else available_years[max(0, len(available_years) - 6)]
    plfs_total_k = emp_by_code["TOTAL"][latest_year]

    # 2. ILO Modelled Estimates (Nov 2025 population-calibrated total workforce)
    mod_rows = _read_csv_rows(paths["EMP_2EMP_SEX_ECO_NB_A"])
    mod_total_by_year: dict[str, float] = {}
    mod_groups_latest: dict[str, float] = {}
    for r in mod_rows:
        if r.get("sex.label") != "Total":
            continue
        lbl = r.get("classif1.label", "")
        val = _parse_float(r.get("obs_value"))
        if val is None:
            continue
        if lbl == "Economic activity (ISIC-Rev.4): Total":
            mod_total_by_year[r["time"]] = val
    mod_latest_year = sorted(mod_total_by_year.keys())[-1]
    ilo_modelled_total_k = mod_total_by_year[mod_latest_year]
    pop_scale_factor = ilo_modelled_total_k / plfs_total_k if plfs_total_k > 0 else 1.0

    for r in mod_rows:
        if r.get("sex.label") == "Total" and r.get("time") == mod_latest_year and "ISIC-Rev.4): " in r.get("classif1.label", ""):
            tail = r["classif1.label"].split("ISIC-Rev.4): ", 1)[1].strip()
            val = _parse_float(r.get("obs_value"))
            if tail != "Total" and val is not None:
                mod_groups_latest[tail] = val

    # 3. Mean & Median Monthly Earnings (INR) by ISIC Rev. 4 field
    mean_ear_by_code: dict[str, dict[str, float]] = defaultdict(dict)
    for r in _read_csv_rows(paths["EAR_EMTA_SEX_ECO_NB_A"]):
        if r.get("sex.label") != "Total":
            continue
        code = _extract_isic_letter(r.get("classif1.label", ""))
        val = _parse_float(r.get("obs_value"))
        if code and val is not None:
            mean_ear_by_code[code][r["time"]] = val

    med_ear_by_code: dict[str, dict[str, float]] = defaultdict(dict)
    for r in _read_csv_rows(paths["EAR_EMTM_SEX_ECO_NB_A"]):
        if r.get("sex.label") != "Total":
            continue
        code = _extract_isic_letter(r.get("classif1.label", ""))
        val = _parse_float(r.get("obs_value"))
        if code and val is not None:
            med_ear_by_code[code][r["time"]] = val

    national_mean_monthly_inr = round(mean_ear_by_code["TOTAL"].get(latest_year, 22220.0))
    national_median_monthly_inr = round(med_ear_by_code["TOTAL"].get(latest_year, 15000.0))

    # 4. Informality Rate (%) by ISIC Rev. 4 field
    informal_by_code: dict[str, float] = {}
    for r in _read_csv_rows(paths["EMP_NIFL_SEX_ECO_RT_A"]):
        if r.get("sex.label") == "Total" and r.get("time") == latest_year:
            code = _extract_isic_letter(r.get("classif1.label", ""))
            val = _parse_float(r.get("obs_value"))
            if code and val is not None:
                informal_by_code[code] = val
    national_informal_pct = round(informal_by_code.get("TOTAL", 87.2), 1)

    # 5. Status in Employment (Salaried vs Employers vs Own-Account) by ISIC Rev. 4 field
    ste_by_code: dict[str, dict[str, float]] = defaultdict(dict)
    for r in _read_csv_rows(paths["EMP_TEMP_SEX_STE_ECO_NB_A"]):
        if r.get("sex.label") == "Total" and r.get("time") == latest_year:
            code = _extract_isic_letter(r.get("classif2.label", ""))
            status_lbl = r.get("classif1.label", "")
            val = _parse_float(r.get("obs_value"))
            if code and val is not None and "ICSE-93): " in status_lbl:
                st = status_lbl.split("ICSE-93): ", 1)[1].strip()
                ste_by_code[code][st] = val

    # 6. Rural vs Urban breakdown by broad sector
    geo_summary: dict[str, dict[str, float]] = defaultdict(dict)
    for r in _read_csv_rows(paths["EMP_TEMP_SEX_ECO_GEO_NB_A"]):
        if r.get("sex.label") == "Total" and r.get("time") == latest_year:
            cls1 = r.get("classif1.label", "")
            cls2 = r.get("classif2.label", "")
            val = _parse_float(r.get("obs_value"))
            if val is None or "Broad sector): " not in cls1 or "Area type: " not in cls2:
                continue
            sector_name = cls1.split("Broad sector): ", 1)[1].strip()
            area = cls2.split("Area type: ", 1)[1].strip()
            geo_summary[sector_name][area] = val

    rural_urban_sectors = []
    for sec_name in ["Total", "Agriculture", "Industry", "Services"]:
        g = geo_summary.get(sec_name, {})
        nat = g.get("National", 0.0)
        rur = g.get("Rural", 0.0)
        urb = g.get("Urban", 0.0)
        if nat > 0:
            rural_urban_sectors.append(
                {
                    "sector": sec_name,
                    "plfs_national_cr": round(nat / 10_000.0, 2),
                    "ilo_scaled_cr": round((nat * pop_scale_factor) / 10_000.0, 2),
                    "rural_pct": round((rur / nat) * 100.0, 1),
                    "urban_pct": round((urb / nat) * 100.0, 1),
                }
            )

    # Assemble all 20 ISIC Rev. 4 fields
    fields: list[dict[str, Any]] = []
    for code, meta in ISIC4_FIELD_META.items():
        yrs = emp_by_code.get(code, {})
        emp_k = yrs.get(latest_year, 0.0)
        if emp_k <= 0:
            continue
        emp_base_k = yrs.get(base_growth_year, 0.0)
        emp_growth_pct = round(((emp_k - emp_base_k) / emp_base_k) * 100.0, 1) if emp_base_k > 0 else 0.0
        share_pct = round((emp_k / plfs_total_k) * 100.0, 2)
        ilo_scaled_k = round(emp_k * pop_scale_factor, 1)

        mean_m = round(mean_ear_by_code.get(code, {}).get(latest_year, 0.0))
        med_m = round(med_ear_by_code.get(code, {}).get(latest_year, 0.0))
        mean_base = mean_ear_by_code.get(code, {}).get(base_growth_year, 0.0)
        wage_growth_pct = round(((mean_m - mean_base) / mean_base) * 100.0, 1) if mean_base > 0 and mean_m > 0 else 0.0

        informal_pct = round(informal_by_code.get(code, national_informal_pct), 1)
        formal_pct = round(max(0.0, 100.0 - informal_pct), 1)

        st = ste_by_code.get(code, {})
        st_tot = st.get("Total", emp_k) or emp_k
        salaried_pct = round((st.get("1. Employees", 0.0) / st_tot) * 100.0, 1)
        employer_pct = round((st.get("2. Employers", 0.0) / st_tot) * 100.0, 1)
        own_account_pct = round((st.get("3. Own-account workers", 0.0) / st_tot) * 100.0, 1)

        # Clean 2018..2025 employment history (in lakhs) for sparklines/drilldown
        history = [
            {
                "year": y,
                "plfs_lakhs": round(yrs[y] / 100.0, 1),
                "mean_monthly_inr": round(mean_ear_by_code.get(code, {}).get(y, 0.0)),
            }
            for y in available_years
            if y >= base_growth_year and y in yrs
        ]

        fields.append(
            {
                "isic_code": code,
                "name": meta["name"],
                "short_name": meta["short_name"],
                "macro_group": meta["macro_group"],
                "tracked_sector": meta["tracked_sector"],
                "wealth_note": meta["wealth_note"],
                "plfs_employed_k": round(emp_k, 1),
                "plfs_employed_cr": round(emp_k / 10_000.0, 2),
                "plfs_employed_lakhs": round(emp_k / 100.0, 1),
                "ilo_scaled_employed_k": ilo_scaled_k,
                "ilo_scaled_employed_cr": round(ilo_scaled_k / 10_000.0, 2),
                "ilo_scaled_employed_lakhs": round(ilo_scaled_k / 100.0, 1),
                "workforce_share_pct": share_pct,
                "employment_growth_since_2018_pct": emp_growth_pct,
                "mean_monthly_inr": mean_m,
                "median_monthly_inr": med_m,
                "mean_annual_lpa": round((mean_m * 12) / 100_000.0, 2),
                "median_annual_lpa": round((med_m * 12) / 100_000.0, 2),
                "vs_national_median_x": round(med_m / national_median_monthly_inr, 2) if national_median_monthly_inr > 0 else 1.0,
                "top_skew_ratio": round(mean_m / med_m, 2) if med_m > 0 else 1.0,
                "wage_growth_since_2018_pct": wage_growth_pct,
                "formal_pct": formal_pct,
                "informal_pct": informal_pct,
                "salaried_pct": salaried_pct,
                "employer_pct": employer_pct,
                "own_account_pct": own_account_pct,
                "history": history,
            }
        )

    fields.sort(key=lambda x: x["plfs_employed_k"], reverse=True)

    # 7. Occupation Ladder (ISCO-08 9 tiers)
    ocu_emp: dict[str, float] = {}
    for r in _read_csv_rows(paths["EMP_TEMP_SEX_OCU_NB_A"]):
        if r.get("sex.label") == "Total" and r.get("time") == latest_year:
            d = _extract_isco_digit(r.get("classif1.label", ""))
            v = _parse_float(r.get("obs_value"))
            if d and v is not None:
                ocu_emp[d] = v

    ocu_mean: dict[str, float] = {}
    for r in _read_csv_rows(paths["EAR_EMTA_SEX_OCU_NB_A"]):
        if r.get("sex.label") == "Total" and r.get("time") == latest_year:
            d = _extract_isco_digit(r.get("classif1.label", ""))
            v = _parse_float(r.get("obs_value"))
            if d and v is not None:
                ocu_mean[d] = v

    ocu_med: dict[str, float] = {}
    for r in _read_csv_rows(paths["EAR_EMTM_SEX_OCU_NB_A"]):
        if r.get("sex.label") == "Total" and r.get("time") == latest_year:
            d = _extract_isco_digit(r.get("classif1.label", ""))
            v = _parse_float(r.get("obs_value"))
            if d and v is not None:
                ocu_med[d] = v

    occupations: list[dict[str, Any]] = []
    for digit, meta in ISCO08_LABELS.items():
        ek = ocu_emp.get(digit, 0.0)
        if ek <= 0:
            continue
        em = round(ocu_mean.get(digit, 0.0))
        emd = round(ocu_med.get(digit, 0.0))
        occupations.append(
            {
                "isco_code": digit,
                "title": meta["title"],
                "skill_band": meta["skill_band"],
                "plfs_employed_cr": round(ek / 10_000.0, 2),
                "ilo_scaled_employed_cr": round((ek * pop_scale_factor) / 10_000.0, 2),
                "workforce_share_pct": round((ek / plfs_total_k) * 100.0, 1),
                "mean_monthly_inr": em,
                "median_monthly_inr": emd,
                "mean_annual_lpa": round((em * 12) / 100_000.0, 2),
            }
        )
    occupations.sort(key=lambda x: x["mean_monthly_inr"], reverse=True)

    return {
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "reference_year": latest_year,
        "base_growth_year": base_growth_year,
        "ilo_modelled_year": mod_latest_year,
        "summary": {
            "plfs_total_employed_k": round(plfs_total_k, 1),
            "plfs_total_employed_cr": round(plfs_total_k / 10_000.0, 2),
            "ilo_modelled_total_employed_k": round(ilo_modelled_total_k, 1),
            "ilo_modelled_total_employed_cr": round(ilo_modelled_total_k / 10_000.0, 2),
            "pop_scale_factor": round(pop_scale_factor, 4),
            "national_mean_monthly_inr": national_mean_monthly_inr,
            "national_median_monthly_inr": national_median_monthly_inr,
            "national_formal_pct": round(100.0 - national_informal_pct, 1),
            "national_informal_pct": national_informal_pct,
            "field_count": len(fields),
        },
        "fields": fields,
        "occupations": occupations,
        "rural_urban_sectors": rural_urban_sectors,
    }
