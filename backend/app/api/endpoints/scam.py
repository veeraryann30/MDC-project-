"""
Scam Detection API Endpoints for Catch the Phish
Handles Job and Investment analyses with SQLite persistence.
"""

from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.app.database.session import get_db
from backend.app.database.models import ScamAnalysisRecord
from backend.app.security.device import get_device_id
from backend.app.schemas.scam import (
    JobScanRequest, JobScanResponse,
    InvestmentScanRequest, InvestmentScanResponse,
    ScamHistoryResponse
)
from backend.app.services.job_scam_service import JobScamService
from backend.app.services.investment_scam_service import InvestmentScamService

router = APIRouter(prefix="/scam", tags=["Scam Detection Engines"])


def _can_access(rec, device_id: Optional[str]) -> bool:
    """A record is readable only by the device that made it."""
    return bool(device_id) and rec.device_id == device_id

@router.post("/job", response_model=JobScanResponse)
def scan_job_offer(
    payload: JobScanRequest,
    db: Session = Depends(get_db),
    device_id: Optional[str] = Depends(get_device_id)
):
    result = JobScamService.analyze(payload.text, payload.company_name or "", payload.claimed_salary or "")

    record = ScamAnalysisRecord(
        device_id=device_id,
        analysis_type="JOB",
        content_snippet=payload.text[:250],
        risk_score=result["risk_score"],
        risk_tier=result["risk_tier"],
        scam_category=result["scam_category"],
        confidence_score=result["confidence_score"],
        detected_indicators=result["detected_indicators"],
        highlighted_phrases=result["highlighted_phrases"],
        scam_dna_breakdown=result["scam_dna"],
        recommended_actions=result["recommended_actions"],
        metadata_info={"company_name": payload.company_name, "claimed_salary": payload.claimed_salary},
        created_at=datetime.utcnow()
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    result["id"] = record.id
    result["created_at"] = record.created_at
    return result


@router.post("/investment", response_model=InvestmentScanResponse)
def scan_investment_proposal(
    payload: InvestmentScanRequest,
    db: Session = Depends(get_db),
    device_id: Optional[str] = Depends(get_device_id)
):
    result = InvestmentScamService.analyze(payload.text)

    record = ScamAnalysisRecord(
        device_id=device_id,
        analysis_type="INVESTMENT",
        content_snippet=payload.text[:250],
        risk_score=result["risk_score"],
        risk_tier=result["risk_tier"],
        scam_category=result["scam_category"],
        confidence_score=result["confidence_score"],
        detected_indicators=result["detected_indicators"],
        highlighted_phrases=result["highlighted_phrases"],
        scam_dna_breakdown=result["scam_dna"],
        recommended_actions=result["recommended_actions"],
        metadata_info={},
        created_at=datetime.utcnow()
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    result["id"] = record.id
    result["created_at"] = record.created_at
    return result


@router.get("/history", response_model=ScamHistoryResponse)
def get_scam_history(
    search: str = Query("", description="Search snippet or category"),
    analysis_type: str = Query("ALL", description="Filter by type (ALL, MESSAGE, JOB, INVESTMENT, EMAIL, DNA)"),
    risk_tier: str = Query("ALL", description="Filter by tier (ALL, LOW, MODERATE, HIGH, CRITICAL, INCONCLUSIVE)"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    device_id: Optional[str] = Depends(get_device_id)
):
    query = db.query(ScamAnalysisRecord)

    # History belongs to the browser that made the scans: its own records only.
    query = query.filter(ScamAnalysisRecord.device_id == device_id) if device_id else query.filter(ScamAnalysisRecord.id < 0)

    if search.strip():
        s = f"%{search.strip()}%"
        query = query.filter(
            (ScamAnalysisRecord.content_snippet.ilike(s)) |
            (ScamAnalysisRecord.scam_category.ilike(s))
        )

    if analysis_type != "ALL":
        query = query.filter(ScamAnalysisRecord.analysis_type == analysis_type.upper())

    if risk_tier != "ALL":
        query = query.filter(ScamAnalysisRecord.risk_tier == risk_tier.upper())

    total = query.count()
    records = query.order_by(desc(ScamAnalysisRecord.created_at)).offset(offset).limit(limit).all()

    items = []
    for r in records:
        items.append({
            "id": r.id,
            "analysis_type": r.analysis_type,
            "content_snippet": r.content_snippet,
            "risk_score": r.risk_score,
            "risk_tier": r.risk_tier,
            "scam_category": r.scam_category,
            "confidence_score": r.confidence_score,
            "detected_indicators": r.detected_indicators,
            "highlighted_phrases": r.highlighted_phrases,
            "scam_dna_breakdown": r.scam_dna_breakdown,
            "recommended_actions": r.recommended_actions,
            "metadata_info": r.metadata_info,
            "created_at": r.created_at
        })

    return ScamHistoryResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/history/{record_id}")
def get_scam_history_item(
    record_id: int,
    db: Session = Depends(get_db),
    device_id: Optional[str] = Depends(get_device_id)
):
    rec = db.query(ScamAnalysisRecord).filter(ScamAnalysisRecord.id == record_id).first()
    if not rec or not _can_access(rec, device_id):
        raise HTTPException(status_code=404, detail="Analysis record not found.")
    return {
        "id": rec.id,
        "analysis_type": rec.analysis_type,
        "content_snippet": rec.content_snippet,
        "risk_score": rec.risk_score,
        "risk_tier": rec.risk_tier,
        "scam_category": rec.scam_category,
        "confidence_score": rec.confidence_score,
        "detected_indicators": rec.detected_indicators,
        "highlighted_phrases": rec.highlighted_phrases,
        "scam_dna_breakdown": rec.scam_dna_breakdown,
        "recommended_actions": rec.recommended_actions,
        "metadata_info": rec.metadata_info,
        "created_at": rec.created_at
    }


@router.delete("/history/{record_id}")
def delete_scam_history_item(
    record_id: int,
    db: Session = Depends(get_db),
    device_id: Optional[str] = Depends(get_device_id)
):
    rec = db.query(ScamAnalysisRecord).filter(ScamAnalysisRecord.id == record_id).first()
    if not rec or not _can_access(rec, device_id):
        raise HTTPException(status_code=404, detail="Analysis record not found.")
    db.delete(rec)
    db.commit()
    return {"status": "success", "message": f"Analysis record {record_id} deleted."}


@router.delete("/history")
def clear_scam_history(
    db: Session = Depends(get_db),
    device_id: Optional[str] = Depends(get_device_id)
):
    # Clears only this device's own records.
    if not device_id:
        return {"status": "success", "message": "0 scam analysis records cleared."}
    deleted = db.query(ScamAnalysisRecord).filter(ScamAnalysisRecord.device_id == device_id).delete(synchronize_session=False)
    db.commit()
    return {"status": "success", "message": f"{deleted} scam analysis records cleared."}