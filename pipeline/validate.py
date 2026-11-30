"""Strict Pydantic v2 validator for CareerPulse India static datasets."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ScoresModel(BaseModel):
    opportunity: float = Field(ge=0.0, le=100.0)
    growth: float = Field(ge=0.0, le=100.0)
    compensation: float = Field(ge=0.0, le=100.0)
    momentum: float = Field(ge=0.0, le=100.0)
    ai_resilience: float = Field(ge=0.0, le=100.0)
    accessibility: float = Field(ge=0.0, le=100.0)


class AIImpactModel(BaseModel):
    category: str
    resilience_score: float = Field(ge=0.0, le=100.0)
    digital_intensity: float = Field(ge=0.0, le=100.0)
    human_moat: float = Field(ge=0.0, le=100.0)
    rationale: str


class IndiaCatalogCareer(BaseModel):
    rank: int = Field(ge=1)
    slug: str = Field(min_length=2)
    soc_code: str
    title: str = Field(min_length=2)
    sector: str
    quadrant: str
    lpa_entry: float = Field(gt=0.5, le=150.0)
    lpa_mid: float = Field(gt=1.0, le=200.0)
    lpa_senior: float = Field(gt=2.0, le=350.0)
    india_growth_pct: float = Field(ge=-60.0, le=100.0)
    bls_global_growth_pct: float | None = None
    annual_hiring_k: int = Field(ge=1)
    hiring_hubs: list[str] = Field(min_length=1)
    education_stream: str
    india_pathway: str
    catalyst: str
    gcc_premium: str
    job_zone: int = Field(ge=1, le=5)
    live_mentions: int = Field(ge=0)
    scores: ScoresModel
    ai_impact: AIImpactModel
    india_skills: list[str] = Field(min_length=3)
    hot_tech: list[str]


class SnapshotSourceModel(BaseModel):
    id: str
    name: str
    full_name: str
    period: str
    reference_period: str
    signal_type: str
    url: str
    license: str


class NationalSnapshotModel(BaseModel):
    scope: str
    reference_period: str
    short_period: str
    updated_note: str
    sources: dict[str, SnapshotSourceModel]
    plfs: dict[str, Any]
    naukri_jobspeak: dict[str, Any]
    jobspiq_remote: dict[str, Any]


class FieldEmploymentRecord(BaseModel):
    isic_code: str = Field(min_length=1, max_length=2)
    name: str = Field(min_length=2)
    short_name: str = Field(min_length=2)
    macro_group: str
    tracked_sector: str
    plfs_employed_k: float = Field(gt=0.0)
    ilo_scaled_employed_k: float = Field(gt=0.0)
    workforce_share_pct: float = Field(ge=0.0, le=100.0)
    mean_monthly_inr: int = Field(ge=0)
    median_monthly_inr: int = Field(ge=0)
    formal_pct: float = Field(ge=0.0, le=100.0)
    informal_pct: float = Field(ge=0.0, le=100.0)
    salaried_pct: float = Field(ge=0.0, le=100.0)
    employer_pct: float = Field(ge=0.0, le=100.0)
    own_account_pct: float = Field(ge=0.0, le=100.0)


class GvaSectorRecord(BaseModel):
    id: str
    name: str
    short_name: str
    gva_lakh_cr: float = Field(gt=0.0)
    gva_share_pct: float = Field(gt=0.0, le=100.0)
    workforce_share_pct: float = Field(gt=0.0, le=100.0)
    ilo_employed_cr: float = Field(gt=0.0)
    gva_per_worker_lpa: float = Field(gt=0.0)


class CareerWealthRecord(BaseModel):
    slug: str
    title: str
    sector: str
    lpa_entry: float = Field(gt=0.0)
    lpa_mid: float = Field(gt=0.0)
    lpa_senior: float = Field(gt=0.0)
    ten_year_gross_lakh: float = Field(gt=0.0)
    ten_year_inhand_lakh: float = Field(gt=0.0)
    ten_year_net_worth_lakh: float = Field(gt=0.0)


def validate_outputs(
    catalog: list[dict[str, Any]],
    meta: dict[str, Any],
    trends: dict[str, Any],
    skills: dict[str, Any],
    field_wealth: dict[str, Any] | None = None,
) -> None:
    if len(catalog) < 45:
        raise ValueError(f"India catalog too small ({len(catalog)}); expected >= 45.")

    seen: set[str] = set()
    for item in catalog:
        c = IndiaCatalogCareer.model_validate(item)
        if not (c.lpa_entry <= c.lpa_mid <= c.lpa_senior):
            raise ValueError(f"Invalid LPA progression for {c.slug}: {c.lpa_entry}/{c.lpa_mid}/{c.lpa_senior}")
        if c.slug in seen:
            raise ValueError(f"Duplicate slug: {c.slug}")
        seen.add(c.slug)

    if not meta.get("national_snapshot") or not trends.get("national_snapshot"):
        raise ValueError("Missing verified All-India national_snapshot in meta/trends")
    NationalSnapshotModel.model_validate(meta["national_snapshot"])

    if not trends.get("worldbank_india"):
        raise ValueError("Missing World Bank India series")
    if len(trends.get("india_hubs", [])) < 5:
        raise ValueError("Missing India hiring hub summaries")
    if len(skills.get("hot_technologies", [])) < 12:
        raise ValueError("Too few hot technologies")

    if not field_wealth:
        raise ValueError("Missing field_wealth payload")

    fields = field_wealth.get("fields", [])
    if len(fields) < 18:
        raise ValueError(f"Expected >= 18 ISIC Rev. 4 fields, found {len(fields)}")
    share_sum = 0.0
    for f_rec in fields:
        validated = FieldEmploymentRecord.model_validate(f_rec)
        share_sum += validated.workforce_share_pct
    if not (98.5 <= share_sum <= 101.5):
        raise ValueError(f"ISIC field workforce shares sum to {share_sum:.2f}%, expected ~100%")

    gva_sectors = field_wealth.get("mospi_gva_productivity", {}).get("sectors", [])
    if len(gva_sectors) != 8:
        raise ValueError(f"Expected 8 MoSPI GVA sectors, found {len(gva_sectors)}")
    gva_sum = sum(GvaSectorRecord.model_validate(s).gva_lakh_cr for s in gva_sectors)
    if abs(gva_sum - 314.87) > 0.2:
        raise ValueError(f"MoSPI FY26 GVA sectors sum to {gva_sum:.2f} Lakh Cr, expected ~314.87")

    career_wealth = field_wealth.get("career_wealth_rankings", [])
    if len(career_wealth) != len(catalog):
        raise ValueError(f"career_wealth_rankings count ({len(career_wealth)}) != catalog ({len(catalog)})")
    for cw in career_wealth:
        CareerWealthRecord.model_validate(cw)

    print(
        f"[validate] PASSED: {len(catalog)} India careers, "
        f"{len(fields)} ISIC fields (share sum {share_sum:.1f}%), "
        f"{len(gva_sectors)} MoSPI GVA sectors (₹{gva_sum:.2f}L Cr), "
        f"All-India {meta['national_snapshot']['reference_period']} snapshot, "
        f"{len(trends['worldbank_india'])} World Bank IND series, "
        f"{len(trends['india_hubs'])} Indian hiring hubs."
    )
