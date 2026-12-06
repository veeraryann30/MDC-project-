"""
Scan History Endpoints for Catch the Phish
A signed-in user sees, opens, deletes and clears only their own scans, on any device they log in from.
Scans made while signed out are not stored against anyone and never appear here.
"""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc

from backend.app.database.session import get_db
from backend.app.database.models import ScanRecord
from backend.app.schemas.history import HistoryResponse, HistoryItem
from backend.app.security.auth import get_current_user, user_id_from

router = APIRouter()


def _owner_id(user: dict) -> int:
    uid = user_id_from(user)
    if uid is None:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return uid


@router.get("/history", response_model=HistoryResponse)
def get_history(
    search: Optional[str] = None,
    classification: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    query = db.query(ScanRecord).filter(ScanRecord.user_id == _owner_id(user))

    if search:
        s = f"%{search.strip().lower()}%"
        query = query.filter((ScanRecord.url.ilike(s)) | (ScanRecord.domain.ilike(s)))

    if classification and classification.upper() in ["SAFE", "SUSPICIOUS", "PHISHING", "UNVERIFIED"]:
        query = query.filter(ScanRecord.classification == classification.upper())

    total = query.count()
    records = query.order_by(desc(ScanRecord.created_at)).offset(offset).limit(limit).all()

    items = []
    for r in records:
        threats_list = r.detected_threats if isinstance(r.detected_threats, list) else []
        items.append(
            HistoryItem(
                id=r.id,
                url=r.url,
                domain=r.domain,
                risk_score=r.risk_score,
                classification=r.classification,
                ml_score=r.ml_score,
                rule_score=r.rule_score,
                threat_intel_score=r.threat_intel_score,
                detected_threats_count=len(threats_list),
                detected_threats=threats_list,
                detection_method=r.detection_method or "ML + Rule Heuristics",
                created_at=r.created_at,
                verdict=r.verdict,
                scan_type=r.scan_type,
            )
        )

    return HistoryResponse(total=total, items=items)


def _own_record(db: Session, record_id: int, user: dict) -> ScanRecord:
    """The record if it belongs to this user; otherwise 404, so other people's ids are never confirmed."""
    record = (
        db.query(ScanRecord)
        .filter(ScanRecord.id == record_id, ScanRecord.user_id == _owner_id(user))
        .first()
    )
    if not record:
        raise HTTPException(status_code=404, detail="Scan record not found")
    return record


@router.get("/history/{record_id}")
def get_history_detail(record_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    return _own_record(db, record_id, user)


@router.delete("/history/{record_id}")
def delete_history_item(record_id: int, db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    record = _own_record(db, record_id, user)
    db.delete(record)
    db.commit()
    return {"status": "success", "message": f"Scan record {record_id} deleted"}


@router.delete("/history")
def clear_all_history(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    deleted_count = db.query(ScanRecord).filter(ScanRecord.user_id == _owner_id(user)).delete(synchronize_session=False)
    db.commit()
    return {"status": "success", "message": f"Cleared {deleted_count} scan records"}
