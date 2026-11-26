"""Live job market pulse fetcher tailored for India (Remotive/Arbeitnow live tech tags + optional Adzuna India API).

Works out-of-the-box with ZERO API keys for live global/remote engineering & digital skill buzz,
and automatically activates live Adzuna India (`in`, currency INR) job counts & salary histograms
when ADZUNA_APP_ID and ADZUNA_APP_KEY are configured in GitHub Secrets.
"""

from __future__ import annotations

import os
import re
from collections import Counter
from datetime import datetime, timezone
from typing import Any

import httpx

HTTP_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; CareerPulseIndia/1.0)"}

KEYWORD_TO_SLUGS: list[tuple[re.Pattern[str], list[str]]] = [
    (re.compile(r"\b(llm|genai|agentic|rag|generative ai)\b", re.I), ["genai-llm-engineer", "ai-ml-engineer"]),
    (re.compile(r"\b(ai|ml|machine learning|deep learning|pytorch|mlops)\b", re.I), ["ai-ml-engineer", "data-scientist"]),
    (re.compile(r"\b(data scien|analytics|bi analyst|tableau|power bi)\b", re.I), ["data-scientist", "bi-analytics-engineer"]),
    (re.compile(r"\b(data engineer|spark|databricks|snowflake|kafka|dbt|airflow)\b", re.I), ["data-engineer"]),
    (re.compile(r"\b(software|full[- ]?stack|backend|frontend|react|node|golang|java|python)\b", re.I), ["full-stack-software-engineer"]),
    (re.compile(r"\b(android|ios|flutter|react native|mobile)\b", re.I), ["mobile-app-engineer"]),
    (re.compile(r"\b(devops|sre|cloud|kubernetes|aws|gcp|azure|terraform)\b", re.I), ["cloud-devops-sre"]),
    (re.compile(r"\b(security|cyber|infosec|appsec|devsecops|soc)\b", re.I), ["cybersecurity-analyst"]),
    (re.compile(r"\b(product manager|product lead|apm)\b", re.I), ["product-manager-tech"]),
    (re.compile(r"\b(ui/ux|ux design|product design|figma)\b", re.I), ["ui-ux-product-designer"]),
    (re.compile(r"\b(qa|test automation|playwright|sdet|selenium)\b", re.I), ["qa-automation-sdet"]),
    (re.compile(r"\b(sap|erp|salesforce|workday)\b", re.I), ["sap-erp-consultant"]),
    (re.compile(r"\b(vlsi|semiconductor|fpga|asic|rtl|verilog)\b", re.I), ["vlsi-semiconductor-engineer"]),
    (re.compile(r"\b(embedded|firmware|rtos|automotive|ev |battery|bms)\b", re.I), ["embedded-systems-firmware", "ev-battery-powertrain-engineer"]),
    (re.compile(r"\b(marketing|seo|growth|performance|demand gen)\b", re.I), ["performance-growth-marketer"]),
    (re.compile(r"\b(sales|account executive|saas sales|business development)\b", re.I), ["b2b-enterprise-saas-sales"]),
    (re.compile(r"\b(customer success|account manager)\b", re.I), ["customer-success-saas"]),
    (re.compile(r"\b(finance|fp&a|accounting|audit|investment|risk)\b", re.I), ["fpa-corporate-finance-analyst", "chartered-accountant"]),
    (re.compile(r"\b(hr|people partner|recruiter|talent)\b", re.I), ["hr-analytics-people-partner"]),
    (re.compile(r"\b(supply chain|logistics|operations)\b", re.I), ["supply-chain-quick-commerce-ops"]),
    (re.compile(r"\b(technical writer|devrel|documentation)\b", re.I), ["technical-writer-devrel"]),
    (re.compile(r"\b(program manager|project manager|scrum)\b", re.I), ["project-program-manager"]),
]

ADZUNA_INDIA_QUERIES = [
    ("ai-ml-engineer", "machine learning engineer"),
    ("data-scientist", "data scientist"),
    ("data-engineer", "data engineer"),
    ("full-stack-software-engineer", "software engineer"),
    ("cloud-devops-sre", "devops cloud engineer"),
    ("cybersecurity-analyst", "cyber security"),
    ("vlsi-semiconductor-engineer", "vlsi engineer"),
    ("product-manager-tech", "product manager"),
    ("chartered-accountant", "chartered accountant"),
    ("solar-renewable-energy-engineer", "solar engineer"),
    ("ev-battery-powertrain-engineer", "electric vehicle engineer"),
    ("critical-care-nurse-practitioner", "staff nurse"),
]


def _fetch_remotive(client: httpx.Client) -> tuple[list[dict[str, Any]], Counter[str]]:
    jobs: list[dict[str, Any]] = []
    tags: Counter[str] = Counter()
    try:
        resp = client.get("https://remotive.com/api/remote-jobs?limit=250")
        resp.raise_for_status()
        for j in resp.json().get("jobs", []):
            title = str(j.get("title", "")).strip()
            cat = str(j.get("category", "")).strip()
            jtags = [str(t).strip() for t in (j.get("tags") or []) if str(t).strip()]
            for t in jtags:
                if 2 <= len(t) <= 30:
                    tags[t] += 1
            jobs.append({"title": title, "category": cat, "tags": jtags})
    except Exception as exc:
        print(f"[warn] Remotive fetch failed: {exc}")
    return jobs, tags


def _fetch_arbeitnow(client: httpx.Client) -> tuple[list[dict[str, Any]], Counter[str]]:
    jobs: list[dict[str, Any]] = []
    tags: Counter[str] = Counter()
    try:
        for page in (1, 2):
            resp = client.get(f"https://www.arbeitnow.com/api/job-board-api?page={page}")
            resp.raise_for_status()
            for j in resp.json().get("data", []):
                title = str(j.get("title", "")).strip()
                jtags = [str(t).strip() for t in (j.get("tags") or []) if str(t).strip()]
                for t in jtags:
                    if 2 <= len(t) <= 30:
                        tags[t] += 1
                jobs.append({"title": title, "category": "", "tags": jtags})
    except Exception as exc:
        print(f"[warn] Arbeitnow fetch failed: {exc}")
    return jobs, tags


def _fetch_adzuna_india_optional(client: httpx.Client) -> dict[str, Any]:
    app_id = os.getenv("ADZUNA_APP_ID", "").strip()
    app_key = os.getenv("ADZUNA_APP_KEY", "").strip()
    if not app_id or not app_key:
        return {"enabled": False, "openings_by_slug": {}}

    out: dict[str, Any] = {}
    for slug, query in ADZUNA_INDIA_QUERIES:
        try:
            url = "https://api.adzuna.com/v1/api/jobs/in/search/1"
            resp = client.get(
                url,
                params={"app_id": app_id, "app_key": app_key, "what": query, "results_per_page": 1},
            )
            resp.raise_for_status()
            data = resp.json()
            out[slug] = {
                "openings_count": int(data.get("count", 0)),
                "mean_inr": round(float(data.get("mean", 0))) if data.get("mean") else None,
            }
        except Exception as exc:
            print(f"[warn] Adzuna India ({query}) failed: {exc}")
    return {"enabled": True, "openings_by_slug": out}


def fetch_live_job_pulse() -> dict[str, Any]:
    with httpx.Client(headers=HTTP_HEADERS, timeout=20.0, follow_redirects=True) as client:
        rem_jobs, rem_tags = _fetch_remotive(client)
        arb_jobs, arb_tags = _fetch_arbeitnow(client)
        adzuna_in = _fetch_adzuna_india_optional(client)

    all_jobs = rem_jobs + arb_jobs
    all_tags = rem_tags + arb_tags

    slug_hits: Counter[str] = Counter()
    for job in all_jobs:
        blob = f"{job['title']} {job['category']} {' '.join(job['tags'])}"
        for pat, slugs in KEYWORD_TO_SLUGS:
            if pat.search(blob):
                for s in slugs:
                    slug_hits[s] += 1

    skip_tags = {"remote", "full-time", "contract", "english", "usa", "europe", "worldwide", "hiring", "german"}
    trending_tags = [
        {"tag": tag, "mentions": count}
        for tag, count in all_tags.most_common(50)
        if tag.lower() not in skip_tags
    ][:24]

    return {
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "total_live_postings_sampled": len(all_jobs),
        "slug_live_mentions": dict(slug_hits),
        "trending_tags": trending_tags,
        "adzuna_india": adzuna_in,
    }
