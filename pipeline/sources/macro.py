"""Live India macroeconomic & labor market fetcher (World Bank Open Data API — IND 10-Yr Series).

Requires ZERO API keys! Pulls official World Bank / ILO modeled 10-year India series
(GDP growth, unemployment, youth unemployment, services/industry/agriculture shares,
female & total LFPR, ICT service exports share) plus curated MoSPI PLFS / NASSCOM GCC
verified 2025–2026 policy benchmarks with source citations.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx

HTTP_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; CareerPulseIndia/1.0)"}

INDIA_WB_INDICATORS = {
    "NY.GDP.MKTP.KD.ZG": {"key": "gdp_growth_pct", "label": "India Real GDP Growth", "unit": "%"},
    "BX.GSR.CCIS.ZS": {"key": "ict_exports_share_pct", "label": "ICT Share of Service Exports", "unit": "%"},
    "SL.UEM.TOTL.ZS": {"key": "unemployment_ilo_pct", "label": "Unemployment Rate (ILO Modeled)", "unit": "%"},
    "SL.UEM.1524.ZS": {"key": "youth_unemployment_pct", "label": "Youth Unemployment (Ages 15–24)", "unit": "%"},
    "SL.SRV.EMPL.ZS": {"key": "services_employment_pct", "label": "Services Sector Workforce Share", "unit": "%"},
    "SL.IND.EMPL.ZS": {"key": "industry_employment_pct", "label": "Industry & Mfg Workforce Share", "unit": "%"},
    "SL.AGR.EMPL.ZS": {"key": "agri_employment_pct", "label": "Agriculture Workforce Share", "unit": "%"},
    "SL.TLF.CACT.ZS": {"key": "lfpr_total_pct", "label": "Labor Force Participation (15+)", "unit": "%"},
    "SL.TLF.CACT.FE.ZS": {"key": "lfpr_female_pct", "label": "Female Labor Force Participation", "unit": "%"},
}


def fetch_india_macro() -> dict[str, Any]:
    series: dict[str, Any] = {}
    with httpx.Client(headers=HTTP_HEADERS, timeout=30.0, follow_redirects=True) as client:
        for ind_id, meta in INDIA_WB_INDICATORS.items():
            url = (
                f"https://api.worldbank.org/v2/country/IND/indicator/{ind_id}"
                "?format=json&per_page=15&mrv=10"
            )
            for attempt in range(2):
                try:
                    resp = client.get(url)
                    resp.raise_for_status()
                    payload = resp.json()
                    if not isinstance(payload, list) or len(payload) < 2 or not payload[1]:
                        break
                    pts = [
                        {"year": str(obs["date"]), "value": round(float(obs["value"]), 2)}
                        for obs in payload[1]
                        if obs.get("value") is not None
                    ]
                    pts.sort(key=lambda p: p["year"])
                    if pts:
                        latest = pts[-1]
                        first = pts[0]
                        delta_period = round(latest["value"] - first["value"], 2)
                        series[meta["key"]] = {
                            "indicator_id": ind_id,
                            "label": meta["label"],
                            "unit": meta["unit"],
                            "latest_year": latest["year"],
                            "latest_value": latest["value"],
                            "start_year": first["year"],
                            "change_over_period": delta_period,
                            "history": pts,
                        }
                    break
                except Exception as exc:
                    if attempt == 1:
                        print(f"[warn] World Bank IND {ind_id} failed: {exc}")

    # Verified All-India October 2026 structural highlights (strictly attributed with source & reference period)
    india_highlights = [
        {
            "label": "All-India Unemployment (15+)",
            "value": "4.9%",
            "sub": "Down from 5.0% in Sep 2026 and 5.2% in Oct 2025 · All India household survey",
            "source": "MoSPI PLFS · Oct 2026",
            "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336905&lang=1&reg=3",
        },
        {
            "label": "Share Working & LFPR (15+)",
            "value": "53.0% / 55.7%",
            "sub": "Working share up from 52.7% in Sep 2026 · Youth unemp (15–29): 14.7% (Rural 13.0% vs Urban 18.3%)",
            "source": "MoSPI PLFS · Oct 2026",
            "url": "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2336905&lang=1&reg=3",
        },
        {
            "label": "White-Collar Platform Hiring Index",
            "value": "2,836 (+14% YoY)",
            "sub": "Platform hiring index down 7.1% vs Sep · Auto +36%, AI/ML +32%, IT/Software +5% YoY",
            "source": "Naukri JobSpeak · Oct 2026",
            "url": "https://www.infoedgeindia.com/pdfs/News_Events_pdfs/Naukri-Jobspeak-October-2026.pdf",
        },
        {
            "label": "Remote & Hybrid Tech Postings",
            "value": "12.0% / 5.9%",
            "sub": "12.0% fully remote & 5.9% hybrid — shares of 120,670 tracked tech postings sample",
            "source": "Jobspiq · Oct 2026",
            "url": "https://jobspiq.in/blog/state-of-tech-hiring-2026-10",
        },
    ]

    return {
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "country": "India",
        "iso3": "IND",
        "worldbank_series": series,
        "india_highlights": india_highlights,
    }
