"""India-First Opportunity Scoring, Quadrant Classification & Skill-Overlap Pivot Engine."""

from __future__ import annotations

import math
from typing import Any


def percentile_ranks(values: list[float]) -> list[float]:
    n = len(values)
    if n <= 1:
        return [50.0] * n
    indexed = sorted(enumerate(values), key=lambda x: x[1])
    ranks = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j + 1 < n and indexed[j + 1][1] == indexed[i][1]:
            j += 1
        avg_rank = (i + j) / 2.0
        pct = round((avg_rank / (n - 1)) * 100.0, 1)
        for k in range(i, j + 1):
            ranks[indexed[k][0]] = pct
        i = j + 1
    return ranks


def compute_india_accessibility(stream: str, pathway: str, job_zone: int) -> float:
    """Higher score = faster / more accessible entry path in India (0–100)."""
    s = stream.lower()
    p = pathway.lower()
    if "diploma" in s or "iti" in s:
        base = 88.0
        if "cpl" in p or "50–85l" in p:
            base = 28.0  # Commercial Pilot has high capital barrier
    elif "any graduate" in s:
        base = 84.0
    elif "commerce" in s:
        base = 64.0
        if "ca final" in p or "iim" in p or "tier-1" in p or "llb" in p:
            base = 44.0
    elif "b.tech" in s:
        base = 60.0
        if "iit" in p or "m.tech" in p or "actuarial" in p:
            base = 38.0
    elif "medical" in s:
        base = 52.0
        if "mbbs" in p or "neet-pg" in p:
            base = 16.0
        elif "b.sc nursing" in p or "bpt" in p:
            base = 70.0
    else:
        base = 60.0

    jz_pts = max(15.0, min(95.0, (6 - job_zone) * 19.0))
    return round(max(12.0, min(96.0, 0.72 * base + 0.28 * jz_pts)), 1)


def classify_quadrant(india_growth: float, lpa_mid: float) -> str:
    if india_growth < 0:
        return "AI-Disrupted / Cooling"
    if india_growth >= 20.0 and lpa_mid >= 14.0:
        return "Breakout Winners"
    if lpa_mid >= 14.0:
        return "High-Pay Specialists"
    if india_growth >= 18.0:
        return "High-Growth Accessible"
    return "Steady Core"


def ai_rationale_for(category: str, bls_notes: list[dict[str, str]]) -> str:
    if category == "AI Tailwind":
        return "Directly propelled by India's AI, cloud, GCC, cybersecurity, or semiconductor build-out with accelerating demand."
    if category == "High Automation Risk":
        return "High concentration of repetitive digital, voice, or clerical tasks being rapidly automated across Indian BPOs and IT services."
    if category == "Human & Physical Moat":
        return "Anchored in licensed clinical care, field engineering, physical execution, or high-trust human relationships hard to automate."
    if category == "AI Augmented":
        return "AI copilots increase output per professional while expanding strategic scope and value for skilled practitioners."
    return "Workflows are actively shifting toward automation; upskilling into modern tools and higher-judgment tasks is critical."


def score_india_careers(
    records: list[dict[str, Any]],
    default_weights: dict[str, float],
    live_slug_mentions: dict[str, int],
) -> list[dict[str, Any]]:
    if not records:
        return []

    growth_raw = [float(r["india_growth_pct"]) for r in records]
    hiring_log = [math.log10(max(r["annual_hiring_k"] * 1000, 1000)) for r in records]
    # Compensation blends Mid-Career CTC (65%) + Senior Ceiling (35%) for realistic Indian trajectory
    comp_raw = [0.65 * r["lpa_mid"] + 0.35 * r["lpa_senior"] for r in records]

    momentum_raw = []
    for r in records:
        live_hits = live_slug_mentions.get(r["slug"], 0)
        # Positive structural velocity + live hiring buzz + GCC hub breadth
        hub_breadth = len(r["hiring_hubs"]) * 2.5
        val = r["india_growth_pct"] * 1.9 + math.log1p(live_hits) * 5.0 + hub_breadth
        momentum_raw.append(val)

    g_ranks = percentile_ranks(growth_raw)
    h_ranks = percentile_ranks(hiring_log)
    c_ranks = percentile_ranks(comp_raw)
    m_ranks = percentile_ranks(momentum_raw)

    for i, r in enumerate(records):
        growth_score = round(0.75 * g_ranks[i] + 0.25 * h_ranks[i], 1)
        comp_score = c_ranks[i]
        mom_score = m_ranks[i]
        ai_score = round(float(r["ai_resilience"]), 1)
        access_score = compute_india_accessibility(r["education_stream"], r["india_pathway"], r["job_zone"])

        composite = round(
            default_weights["growth"] * growth_score
            + default_weights["compensation"] * comp_score
            + default_weights["momentum"] * mom_score
            + default_weights["ai_resilience"] * ai_score
            + default_weights["accessibility"] * access_score,
            1,
        )

        r["scores"] = {
            "opportunity": composite,
            "growth": growth_score,
            "compensation": comp_score,
            "momentum": mom_score,
            "ai_resilience": ai_score,
            "accessibility": access_score,
        }
        r["ai_impact"] = {
            "category": r["ai_category"],
            "resilience_score": ai_score,
            "digital_intensity": r["digital_cognitive_intensity"],
            "human_moat": r["human_physical_moat"],
            "rationale": ai_rationale_for(r["ai_category"], r.get("bls_utilization_factors", [])),
        }
        r["quadrant"] = classify_quadrant(r["india_growth_pct"], r["lpa_mid"])
        r["live_mentions"] = live_slug_mentions.get(r["slug"], 0)

    # Build India Pivot Graph (weighting India-specific technical skills heavily!)
    generic_onet = {
        "Reading Comprehension", "Active Listening", "Speaking", "Writing",
        "Critical Thinking", "Complex Problem Solving", "Judgment and Decision Making",
        "Active Learning", "Time Management", "Monitoring", "Coordination",
        "Microsoft Office software", "Microsoft Excel", "Microsoft Word", "Microsoft PowerPoint",
    }

    skill_bags: dict[str, set[str]] = {}
    for r in records:
        bag = set(r["india_skills"]) | {s["name"] for s in r["software_skills"][:6]} | {s["name"] for s in r["top_skills"][:6]}
        skill_bags[r["slug"]] = bag

    for r in records:
        src_bag = skill_bags[r["slug"]]
        src_india = set(r["india_skills"])
        cands = []
        for other in records:
            if other["slug"] == r["slug"]:
                continue
            dst_bag = skill_bags[other["slug"]]
            dst_india = set(other["india_skills"])
            shared = src_bag & dst_bag
            specific_shared = [s for s in shared if s not in generic_onet]
            # Token-level fuzzy match across India skills (e.g. "SQL" in "Advanced SQL")
            src_tokens = {w.lower() for s in src_india for w in s.replace("/", " ").split() if len(w) >= 3}
            dst_tokens = {w.lower() for s in dst_india for w in s.replace("/", " ").split() if len(w) >= 3}
            token_overlap = len(src_tokens & dst_tokens)
            same_sector = other["sector"] == r["sector"]
            same_stream = other["education_stream"] == r["education_stream"]

            sim = (
                len(specific_shared) * 14.0
                + token_overlap * 6.5
                + (18.0 if same_sector else 0.0)
                + (10.0 if same_stream else 0.0)
                + (other["scores"]["opportunity"] * 0.25)
            )
            # Only recommend meaningful transitions (and prefer upgrades from contracting roles)
            if r["india_growth_pct"] < 0 and other["india_growth_pct"] < 5:
                continue
            if sim >= 26.0:
                missing = [s for s in other["india_skills"] if s not in src_india][:4]
                overlap_pct = int(min(94, max(32, round(sim * 0.85))))
                cands.append((sim, other, specific_shared[:4] or list(shared)[:3], missing, overlap_pct))

        cands.sort(key=lambda x: x[0], reverse=True)
        r["pivots"] = [
            {
                "slug": o["slug"],
                "title": o["title"],
                "sector": o["sector"],
                "opportunity_score": o["scores"]["opportunity"],
                "lpa_mid": o["lpa_mid"],
                "lpa_delta": round(o["lpa_mid"] - r["lpa_mid"], 1),
                "india_growth_pct": o["india_growth_pct"],
                "overlap_pct": ov,
                "shared_skills": sh,
                "skills_to_add": ms,
            }
            for _, o, sh, ms, ov in cands[:5]
        ]

    records.sort(key=lambda x: x["scores"]["opportunity"], reverse=True)
    for idx, r in enumerate(records, start=1):
        r["rank"] = idx

    return records
