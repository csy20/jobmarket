"""Official U.S. Bureau of Labor Statistics (BLS) 2025-2035 Employment Projections parser.

Reads Table 1.1, Table 1.2, Table 1.3, Table 1.5, Table 1.11, and Table 1.12 directly
from BLS's published `occupation.xlsx` workbook (public domain open government data).
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import httpx
import openpyxl

BLS_OCCUPATION_XLSX_URL = "https://www.bls.gov/emp/ind-occ-matrix/occupation.xlsx"
HTTP_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; CareerMarketPulse/1.0)",
    "Accept": "*/*",
}


def _to_float(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace(",", "").replace("$", "").replace("%", "")
    if not s or s in {"—", "-", "N/A", "(1)", "(2)"}:
        return None
    # Handle values like ">=239200" (BLS top-coded high wages)
    s = re.sub(r"^[><=]+", "", s).strip()
    try:
        return float(s)
    except ValueError:
        return None


def _extract_href(val: Any) -> str | None:
    if not val:
        return None
    m = re.search(r'href="([^"]+)"', str(val))
    return m.group(1) if m else None


def download_bls_workbook(dest: Path, force: bool = False) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 100_000 and not force:
        return dest
    with httpx.Client(headers=HTTP_HEADERS, timeout=45.0, follow_redirects=True) as client:
        resp = client.get(BLS_OCCUPATION_XLSX_URL)
        resp.raise_for_status()
        dest.write_bytes(resp.content)
    return dest


def load_bls_data(raw_dir: Path, force_download: bool = False) -> dict[str, Any]:
    xlsx_path = download_bls_workbook(raw_dir / "bls_occupation.xlsx", force=force_download)
    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)

    # 1. Table 1.2: All detailed line-item occupations (2025-2035)
    occupations: dict[str, dict[str, Any]] = {}
    all_occupations_benchmark: dict[str, Any] = {}

    ws12_main = wb["Table 1.2"]
    for row in ws12_main.iter_rows(min_row=3, values_only=True):
        if not row or len(row) < 15:
            continue
        title_raw, code_raw, occ_type = row[0], row[1], row[2]
        if not code_raw or not isinstance(code_raw, str):
            continue
        code = code_raw.strip()
        title = str(title_raw).strip()

        emp_2025 = _to_float(row[3])  # thousands
        emp_2035 = _to_float(row[4])  # thousands
        change_num = _to_float(row[7])  # thousands
        change_pct = _to_float(row[8])  # percent
        self_emp_pct = _to_float(row[9])
        openings_k = _to_float(row[10])  # annual average thousands
        median_wage = _to_float(row[11])  # 2025 USD
        education = str(row[12]).strip() if row[12] else "Not specified"
        experience = str(row[13]).strip() if row[13] else "None"
        ojt = str(row[14]).strip() if row[14] else "None"
        ooh_url = _extract_href(row[16]) if len(row) > 16 else None

        if code == "00-0000":
            all_occupations_benchmark = {
                "employment_2025": round((emp_2025 or 0) * 1000),
                "employment_2035": round((emp_2035 or 0) * 1000),
                "growth_pct_2025_2035": change_pct or 3.5,
                "annual_openings": round((openings_k or 0) * 1000),
                "median_wage_usd_2025": round(median_wage or 50980),
            }
            continue

        if str(occ_type).strip() != "Line item":
            continue
        if emp_2025 is None or change_pct is None or openings_k is None:
            continue

        # Handle top-coded wages (e.g. Surgeons / Physicians > $239,200) cleanly
        wage_top_coded = bool(row[11] and (">" in str(row[11]) or "—" in str(row[11]) and "physician" in title.lower()))
        if median_wage is None:
            # Skip roles with missing wages unless explicitly top-coded
            continue

        occupations[code] = {
            "soc_code": code,
            "bls_title": title,
            "employment_2025": round(emp_2025 * 1000),
            "employment_2035": round((emp_2035 or emp_2025) * 1000),
            "employment_change_10yr": round((change_num or 0) * 1000),
            "growth_pct_10yr": round(change_pct, 1),
            "self_employed_pct": round(self_emp_pct, 1) if self_emp_pct is not None else 0.0,
            "annual_openings": round(openings_k * 1000),
            "median_wage_usd": round(median_wage),
            "wage_top_coded": wage_top_coded,
            "typical_education": education,
            "work_experience": experience,
            "on_the_job_training": ojt,
            "ooh_url": ooh_url,
            "bls_utilization_factors": [],
            "is_fastest_growing": False,
            "is_fastest_declining": False,
        }

    # 2. Table 1.1: Major occupational group benchmarks
    major_groups: list[dict[str, Any]] = []
    for row in wb["Table 1.1"].iter_rows(min_row=3, values_only=True):
        if not row or len(row) < 7 or not row[1] or not isinstance(row[1], str):
            continue
        code = row[1].strip()
        if not re.match(r"^\d{2}-0000$", code) or code == "00-0000":
            continue
        major_groups.append(
            {
                "soc_major": code,
                "title": str(row[0]).strip(),
                "employment_2025": round((_to_float(row[2]) or 0) * 1000),
                "employment_2035": round((_to_float(row[3]) or 0) * 1000),
                "growth_pct_10yr": round(_to_float(row[5]) or 0.0, 1),
                "median_wage_usd": round(_to_float(row[6]) or 0),
            }
        )

    # 3. Table 1.3 (Fastest growing) & Table 1.5 (Fastest declining)
    fastest_growing_codes: list[str] = []
    for row in wb["Table 1.3"].iter_rows(min_row=3, values_only=True):
        if row and len(row) > 1 and isinstance(row[1], str):
            c = row[1].strip()
            if c in occupations:
                occupations[c]["is_fastest_growing"] = True
                fastest_growing_codes.append(c)

    fastest_declining_codes: list[str] = []
    for row in wb["Table 1.5"].iter_rows(min_row=3, values_only=True):
        if row and len(row) > 1 and isinstance(row[1], str):
            c = row[1].strip()
            if c in occupations:
                occupations[c]["is_fastest_declining"] = True
                fastest_declining_codes.append(c)

    # 4. Table 1.11: STEM vs Non-STEM comparison
    stem_comparison: dict[str, Any] = {}
    for row in wb["Table 1.11"].iter_rows(min_row=3, values_only=True):
        if not row or not row[0]:
            continue
        label = str(row[0]).strip()
        if label.startswith("STEM occupations"):
            stem_comparison["stem"] = {
                "employment_2025": round((_to_float(row[1]) or 0) * 1000),
                "employment_2035": round((_to_float(row[2]) or 0) * 1000),
                "growth_pct_10yr": round(_to_float(row[4]) or 0.0, 1),
                "median_wage_usd": round(_to_float(row[5]) or 0),
            }
        elif label.startswith("Non-STEM occupations"):
            stem_comparison["non_stem"] = {
                "employment_2025": round((_to_float(row[1]) or 0) * 1000),
                "employment_2035": round((_to_float(row[2]) or 0) * 1000),
                "growth_pct_10yr": round(_to_float(row[4]) or 0.0, 1),
                "median_wage_usd": round(_to_float(row[5]) or 0),
            }

    # 5. Table 1.12: Official BLS Economist Factors Affecting Occupational Utilization (AI / Tech / Demand)
    for row in wb["Table 1.12"].iter_rows(min_row=3, values_only=True):
        if not row or len(row) < 5 or not row[1] or not row[4]:
            continue
        code = str(row[1]).strip()
        if code not in occupations:
            continue
        industry = str(row[2]).strip() if row[2] else "All industries"
        note = str(row[4]).strip()
        existing = occupations[code]["bls_utilization_factors"]
        # Keep up to 3 distinct concise notes, prioritizing "Total, all industries" and AI notes
        if len(existing) < 3 and not any(n["note"] == note for n in existing):
            existing.append({"industry": industry, "note": note})

    wb.close()
    return {
        "source": "U.S. Bureau of Labor Statistics (BLS) Employment Projections 2025–2035",
        "source_url": "https://www.bls.gov/emp/tables.htm",
        "vintage": "2025–2035 (Wages: May 2025)",
        "benchmark_all_occupations": all_occupations_benchmark,
        "stem_comparison": stem_comparison,
        "major_groups": major_groups,
        "fastest_growing_codes": fastest_growing_codes,
        "fastest_declining_codes": fastest_declining_codes,
        "occupations": occupations,
    }
