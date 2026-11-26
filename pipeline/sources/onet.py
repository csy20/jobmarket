"""Official O*NET 31.0 Database CSV extractor (CC BY 4.0).

Extracts descriptions, Job Zones, reported job titles, essential/transferable skills,
software/Hot Technologies, core & emerging tasks, work activities (for evidence-based
AI exposure / physical-interpersonal moat modeling), and official related occupations.
"""

from __future__ import annotations

import csv
import io
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import httpx

ONET_DB_ZIP_URL = "https://www.onetcenter.org/dl_files/database/db_31_0_csv.zip"
HTTP_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; CareerMarketPulse/1.0)"}

# Work activities empirically associated with cognitive/digital automation vs human/physical moats
# Mapped directly to O*NET Generalized Work Activities (Element IDs)
AUTOMATION_EXPOSED_ACTIVITIES = {
    "4.A.2.a.2",  # Processing Information
    "4.A.2.a.4",  # Analyzing Data or Information
    "4.A.3.b.1",  # Working with Computers
    "4.A.3.b.6",  # Documenting/Recording Information
    "4.A.4.c.1",  # Performing Administrative Activities
    "4.A.1.a.1",  # Getting Information
}

HUMAN_MOAT_ACTIVITIES = {
    "4.A.3.a.1",  # Performing General Physical Activities
    "4.A.3.a.2",  # Handling and Moving Objects
    "4.A.3.a.3",  # Controlling Machines and Processes
    "4.A.3.a.4",  # Operating Vehicles, Mechanized Devices, or Equipment
    "4.A.3.b.4",  # Repairing and Maintaining Mechanical Equipment
    "4.A.3.b.5",  # Repairing and Maintaining Electronic Equipment
    "4.A.4.a.5",  # Assisting and Caring for Others
    "4.A.4.a.4",  # Establishing and Maintaining Interpersonal Relationships
    "4.A.4.a.7",  # Resolving Conflicts and Negotiating with Others
    "4.A.4.b.4",  # Guiding, Directing, and Motivating Subordinates
    "4.A.4.b.5",  # Coaching and Developing Others
    "4.A.2.b.2",  # Thinking Creatively
    "4.A.2.b.1",  # Making Decisions and Solving Problems
}


def download_onet_zip(dest: Path, force: bool = False) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 5_000_000 and not force:
        return dest
    with httpx.Client(headers=HTTP_HEADERS, timeout=90.0, follow_redirects=True) as client:
        resp = client.get(ONET_DB_ZIP_URL)
        resp.raise_for_status()
        dest.write_bytes(resp.content)
    return dest


def _soc6(onet_code: str) -> str:
    return onet_code.strip().split(".")[0]


def _iter_csv(zf: zipfile.ZipFile, filename: str):
    # Handle zip folder prefix dynamically (e.g. db_31_0_csv/occupation_data.csv)
    target = next((n for n in zf.namelist() if n.endswith(f"/{filename}") or n == filename), None)
    if not target:
        return
    with zf.open(target) as raw:
        reader = csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))
        for row in reader:
            yield row


def load_onet_data(raw_dir: Path, force_download: bool = False) -> dict[str, Any]:
    zip_path = download_onet_zip(raw_dir / "onet_db_31_0_csv.zip", force=force_download)

    descriptions: dict[str, str] = {}
    onet_titles: dict[str, str] = {}
    job_zones: dict[str, int] = {}
    reported_titles: dict[str, list[str]] = defaultdict(list)
    skills_raw: dict[str, dict[str, float]] = defaultdict(dict)
    software_by_soc: dict[str, list[dict[str, Any]]] = defaultdict(list)
    software_seen: dict[str, set[str]] = defaultdict(set)
    tasks_by_soc: dict[str, list[str]] = defaultdict(list)
    emerging_tasks_by_soc: dict[str, list[str]] = defaultdict(list)
    related_by_soc: dict[str, list[tuple[int, str]]] = defaultdict(list)
    activities_raw: dict[str, dict[str, float]] = defaultdict(dict)

    # Global Hot Technology & In-Demand Software counter across all occupations
    global_hot_tech_counts: Counter[str] = Counter()
    global_hot_tech_category: dict[str, str] = {}
    global_hot_tech_socs: dict[str, set[str]] = defaultdict(set)

    with zipfile.ZipFile(zip_path) as zf:
        # 1. Occupation descriptions (prefer .00 primary code)
        for row in _iter_csv(zf, "occupation_data.csv"):
            code = row["O*NET-SOC Code"].strip()
            soc = _soc6(code)
            if code.endswith(".00") or soc not in descriptions:
                descriptions[soc] = row["Description"].strip()
                onet_titles[soc] = row["Title"].strip()

        # 2. Job Zones (1-5 preparation index)
        for row in _iter_csv(zf, "job_zones.csv"):
            code = row["O*NET-SOC Code"].strip()
            soc = _soc6(code)
            try:
                jz = int(row["Job Zone"].strip())
            except ValueError:
                continue
            if code.endswith(".00") or soc not in job_zones:
                job_zones[soc] = jz

        # 3. Sample of Reported Job Titles (real-world search aliases)
        for row in _iter_csv(zf, "sample_of_reported_titles.csv"):
            soc = _soc6(row["O*NET-SOC Code"])
            title = row["Reported Job Title"].strip()
            if title and title not in reported_titles[soc] and len(reported_titles[soc]) < 10:
                reported_titles[soc].append(title)

        # 4. Essential & Transferable Skills (Importance scale IM, 1-5)
        for fname in ("essential_skills.csv", "transferable_skills.csv"):
            for row in _iter_csv(zf, fname):
                if row.get("Scale ID") != "IM":
                    continue
                if row.get("Recommend Suppress") == "Y" or row.get("Not Relevant") == "Y":
                    continue
                soc = _soc6(row["O*NET-SOC Code"])
                name = row["Element Name"].strip()
                try:
                    val = float(row["Data Value"])
                except ValueError:
                    continue
                prev = skills_raw[soc].get(name, 0.0)
                if val > prev:
                    skills_raw[soc][name] = val

        # 5. Software & Hot Technologies
        for row in _iter_csv(zf, "software_skills.csv"):
            soc = _soc6(row["O*NET-SOC Code"])
            tool = row["Workplace Example"].strip()
            cat = row["Element Name"].strip()
            hot = row.get("Hot Technology", "").strip().upper() == "Y"
            in_demand = row.get("In Demand", "").strip().upper() == "Y"
            if not tool:
                continue
            key = tool.lower()
            if key not in software_seen[soc]:
                software_seen[soc].add(key)
                software_by_soc[soc].append(
                    {
                        "name": tool,
                        "category": cat,
                        "hot": hot,
                        "in_demand": in_demand,
                    }
                )
            if hot or in_demand:
                global_hot_tech_counts[tool] += 2 if (hot and in_demand) else 1
                global_hot_tech_category[tool] = cat
                global_hot_tech_socs[tool].add(soc)

        # 6. Core Tasks & Emerging Tasks
        for row in _iter_csv(zf, "task_statements.csv"):
            code = row["O*NET-SOC Code"].strip()
            soc = _soc6(code)
            task = row["Task"].strip()
            if task and (code.endswith(".00") or len(tasks_by_soc[soc]) < 6):
                if task not in tasks_by_soc[soc] and len(tasks_by_soc[soc]) < 8:
                    tasks_by_soc[soc].append(task)

        for row in _iter_csv(zf, "emerging_tasks.csv"):
            soc = _soc6(row["O*NET-SOC Code"])
            task = row["Task"].strip()
            if task and task not in emerging_tasks_by_soc[soc] and len(emerging_tasks_by_soc[soc]) < 5:
                emerging_tasks_by_soc[soc].append(task)

        # 7. Work Activities (Importance IM for evidence-based AI Exposure / Human Moat)
        for row in _iter_csv(zf, "work_activities.csv"):
            if row.get("Scale ID") != "IM":
                continue
            if row.get("Recommend Suppress") == "Y" or row.get("Not Relevant") == "Y":
                continue
            soc = _soc6(row["O*NET-SOC Code"])
            elem_id = row["Element ID"].strip()
            try:
                val = float(row["Data Value"])
            except ValueError:
                continue
            prev = activities_raw[soc].get(elem_id, 0.0)
            if val > prev:
                activities_raw[soc][elem_id] = val

        # 8. Official Related Occupations
        for row in _iter_csv(zf, "related_occupations.csv"):
            soc = _soc6(row["O*NET-SOC Code"])
            rel = _soc6(row["Related O*NET-SOC Code"])
            if rel == soc:
                continue
            try:
                idx = int(row.get("Index", "99"))
            except ValueError:
                idx = 99
            related_by_soc[soc].append((idx, rel))

    # Build clean per-SOC summaries
    occupations: dict[str, dict[str, Any]] = {}
    all_socs = set(descriptions.keys()) | set(skills_raw.keys()) | set(software_by_soc.keys())
    for soc in all_socs:
        top_skills = sorted(skills_raw[soc].items(), key=lambda x: x[1], reverse=True)[:12]
        # Prioritize Hot + In-Demand tools first
        sw_sorted = sorted(
            software_by_soc[soc],
            key=lambda s: (int(s["in_demand"]) * 2 + int(s["hot"]), s["name"]),
            reverse=True,
        )[:14]

        # Evidence-based activity scores (0-100) from O*NET Work Activities
        acts = activities_raw.get(soc, {})
        exp_vals = [acts[k] for k in AUTOMATION_EXPOSED_ACTIVITIES if k in acts]
        moat_vals = [acts[k] for k in HUMAN_MOAT_ACTIVITIES if k in acts]
        # O*NET IM scale is 1.0 to 5.0 -> normalize to 0..100
        digital_cognitive_intensity = round(((sum(exp_vals) / len(exp_vals)) - 1.0) / 4.0 * 100, 1) if exp_vals else 50.0
        human_physical_moat = round(((sum(moat_vals) / len(moat_vals)) - 1.0) / 4.0 * 100, 1) if moat_vals else 50.0

        # Deduplicate official related occupations preserving rank order
        seen_rel: set[str] = set()
        rel_codes: list[str] = []
        for _, rcode in sorted(related_by_soc.get(soc, []), key=lambda x: x[0]):
            if rcode not in seen_rel:
                seen_rel.add(rcode)
                rel_codes.append(rcode)

        occupations[soc] = {
            "onet_title": onet_titles.get(soc),
            "description": descriptions.get(soc, ""),
            "job_zone": job_zones.get(soc, 3),
            "reported_titles": reported_titles.get(soc, [])[:8],
            "top_skills": [{"name": k, "importance": round(v, 2)} for k, v in top_skills],
            "software_skills": sw_sorted,
            "core_tasks": tasks_by_soc.get(soc, [])[:6],
            "emerging_tasks": emerging_tasks_by_soc.get(soc, [])[:4],
            "digital_cognitive_intensity": max(0.0, min(100.0, digital_cognitive_intensity)),
            "human_physical_moat": max(0.0, min(100.0, human_physical_moat)),
            "related_socs": rel_codes[:12],
        }

    # Global top technologies ranked by breadth across occupations
    top_technologies = [
        {
            "name": name,
            "category": global_hot_tech_category.get(name, "Software"),
            "occupation_count": len(global_hot_tech_socs[name]),
            "demand_weight": count,
        }
        for name, count in global_hot_tech_counts.most_common(60)
    ]

    return {
        "source": "O*NET 31.0 Database (U.S. Department of Labor, CC BY 4.0)",
        "source_url": "https://www.onetcenter.org/database.html",
        "vintage": "O*NET 31.0",
        "occupations": occupations,
        "top_technologies": top_technologies,
    }
