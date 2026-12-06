"""
Authentication Endpoints for Catch the Phish
Implements secure user registration, password verification, JWT creation, and profile retrieval.
"""

import hashlib
import logging
import time
from datetime import datetime
from typing import Optional
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.database.session import get_db
from backend.app.database.models import User, ScanRecord, ScamAnalysisRecord, AcademyProgress
from backend.app.schemas.auth import (
    UserRegisterRequest, UserLoginRequest, UserResponse, TokenResponse,
    UpdateProfileRequest, ChangeEmailRequest, ChangePasswordRequest, DeleteAccountRequest,
    ForgotPasswordRequest, ResetPasswordRequest, VerifyEmailRequest,
)
from backend.app.security.auth import (
    hash_password, verify_password, create_access_token, get_current_user_optional, get_current_user, user_id_from,
)

from backend.app.core.config import settings
from backend.app.security.auth import decode_access_token
from backend.app.services import email_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["Authentication"])

RESET_MINUTES = 30
VERIFY_HOURS = 48
MAIL_COOLDOWN_SECONDS = 60  # at most one email per address / account a minute, so nobody can be mail-bombed
_last_mail: dict = {}
_LINK_ERROR = "This link is invalid or has expired. Request a new one."


def _cooldown_ok(key: str) -> bool:
    now = time.monotonic()
    if len(_last_mail) > 5000:  # keep the table small
        for k in [k for k, t in _last_mail.items() if now - t > MAIL_COOLDOWN_SECONDS]:
            _last_mail.pop(k, None)
    if now - _last_mail.get(key, -1e9) < MAIL_COOLDOWN_SECONDS:
        return False
    _last_mail[key] = now
    return True


def _pw_marker(user: User) -> str:
    """Changes whenever the password does, which is what makes a reset link single-use."""
    return hashlib.sha256((user.hashed_password or "").encode()).hexdigest()[:16]


def _mail_token(user: User, purpose: str, ttl_seconds: int) -> str:
    claims = {"sub": str(user.id), "purpose": purpose, "pwv": _pw_marker(user), "email": user.email}
    return create_access_token(claims, expires_delta=ttl_seconds)


def _read_mail_token(token: str, purpose: str, db: Session) -> User:
    """The user a mailed link belongs to, or a 400 for anything wrong, expired, reused or for another address."""
    try:
        claims = decode_access_token(token)
    except HTTPException:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=_LINK_ERROR)
    user = db.query(User).filter(User.id == (user_id_from(claims) or 0)).first()
    if (
        claims.get("purpose") != purpose or not user or not user.is_active
        or claims.get("email") != user.email
        or (purpose == "pwreset" and claims.get("pwv") != _pw_marker(user))
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=_LINK_ERROR)
    return user


def _queue_verification_email(background_tasks: BackgroundTasks, user: User) -> None:
    token = _mail_token(user, "verify", VERIFY_HOURS * 3600)
    link = f"{settings.APP_BASE_URL}/?verify_token={quote(token)}"
    background_tasks.add_task(email_service.send_email_verification, user.email, user.full_name or "", link, VERIFY_HOURS)
# Verified against when the email is unknown, so unknown and wrong-password logins take the same time.
_DUMMY_HASH = hash_password("not-a-real-password")


@router.post("/register", response_model=TokenResponse)
def register(payload: UserRegisterRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == clean_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address is already registered."
        )

    hashed = hash_password(payload.password)
    new_user = User(
        email=clean_email,
        hashed_password=hashed,
        full_name=payload.full_name or clean_email.split('@')[0].capitalize(),
        role="analyst",
        is_active=True,
        created_at=datetime.utcnow()
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    _queue_verification_email(background_tasks, new_user)

    token = create_access_token({"sub": str(new_user.id), "email": new_user.email, "role": new_user.role})

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse(
            id=new_user.id,
            email=new_user.email,
            full_name=new_user.full_name,
            role=new_user.role,
            is_active=new_user.is_active,
            email_verified=bool(new_user.email_verified),
            created_at=new_user.created_at
        )
    )


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLoginRequest, db: Session = Depends(get_db)):
    clean_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == clean_email).first()
    password_ok = verify_password(payload.password, user.hashed_password if user else _DUMMY_HASH)
    if not user or not password_ok or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password."
        )

    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role})

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            is_active=user.is_active,
            email_verified=bool(user.email_verified),
            created_at=user.created_at
        )
    )


@router.get("/me", response_model=UserResponse)
def get_current_user_profile(
    current_token_payload: dict = Depends(get_current_user_optional),
    db: Session = Depends(get_db)
):
    if not current_token_payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated.")

    user_id = int(current_token_payload.get("sub", 0))
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found.")

    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        email_verified=bool(user.email_verified),
        created_at=user.created_at
    )


def _user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id, email=user.email, full_name=user.full_name, role=user.role,
        is_active=user.is_active, email_verified=bool(user.email_verified), created_at=user.created_at,
    )


def _token_for(user: User) -> TokenResponse:
    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role})
    return TokenResponse(access_token=token, token_type="bearer", user=_user_response(user))


def _signed_in_user(db: Session, payload: dict) -> User:
    user = db.query(User).filter(User.id == (user_id_from(payload) or 0)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated.")
    return user


def _require_password(user: User, password: str) -> None:
    if not verify_password(password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your current password is not correct.")


@router.post("/update-profile", response_model=UserResponse)  # POST: CORS only allows GET/POST/DELETE
def update_profile(payload: UpdateProfileRequest, db: Session = Depends(get_db), token: dict = Depends(get_current_user)):
    user = _signed_in_user(db, token)
    user.full_name = payload.full_name or user.email.split("@")[0].capitalize()
    db.commit()
    db.refresh(user)
    return _user_response(user)


@router.post("/change-email", response_model=TokenResponse)
def change_email(payload: ChangeEmailRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db), token: dict = Depends(get_current_user)):
    user = _signed_in_user(db, token)
    _require_password(user, payload.current_password)
    if payload.new_email == user.email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="That is already your email address.")
    if db.query(User).filter(User.email == payload.new_email, User.id != user.id).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="An account with this email address is already registered.")
    user.email = payload.new_email
    user.email_verified = False  # the new address has to be confirmed again
    db.commit()
    db.refresh(user)
    _queue_verification_email(background_tasks, user)
    return _token_for(user)  # the token carries the email, so hand back a fresh one


@router.post("/change-password")
def change_password(payload: ChangePasswordRequest, db: Session = Depends(get_db), token: dict = Depends(get_current_user)):
    user = _signed_in_user(db, token)
    _require_password(user, payload.current_password)
    if payload.new_password == payload.current_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Choose a password different from your current one.")
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"status": "success", "message": "Your password has been changed."}


@router.post("/delete-account")
def delete_account(payload: DeleteAccountRequest, db: Session = Depends(get_db), token: dict = Depends(get_current_user)):
    """Permanently removes the account and everything saved under it (scans, analyses, quiz progress)."""
    user = _signed_in_user(db, token)
    _require_password(user, payload.password)
    for model in (ScanRecord, ScamAnalysisRecord, AcademyProgress):
        db.query(model).filter(model.user_id == user.id).delete(synchronize_session=False)
    db.delete(user)
    db.commit()
    return {"status": "success", "message": "Your account and its saved data have been deleted."}


# ----------------------------------------------------------------------- password reset & email confirmation
@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Always answers the same way, so it cannot be used to find out which addresses have accounts."""
    user = db.query(User).filter(User.email == payload.email).first()
    if user and user.is_active and _cooldown_ok(f"reset:{user.id}"):
        token = _mail_token(user, "pwreset", RESET_MINUTES * 60)
        link = f"{settings.APP_BASE_URL}/?reset_token={quote(token)}"
        background_tasks.add_task(email_service.send_password_reset, user.email, user.full_name or "", link, RESET_MINUTES)
    return {"status": "success", "message": "If an account exists for that email, we have sent a link to reset the password. It can take a minute to arrive; check your spam folder too."}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    user = _read_mail_token(payload.token, "pwreset", db)
    user.hashed_password = hash_password(payload.new_password)  # also kills this link: it was bound to the old hash
    user.email_verified = True  # only the mailbox owner could have opened the link
    db.commit()
    return {"status": "success", "message": "Your password has been changed. You can log in with it now."}


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    user = _read_mail_token(payload.token, "verify", db)
    user.email_verified = True
    db.commit()
    return {"status": "success", "message": "Your email address is confirmed."}


@router.post("/resend-verification")
def resend_verification(background_tasks: BackgroundTasks, db: Session = Depends(get_db), token: dict = Depends(get_current_user)):
    user = _signed_in_user(db, token)
    if user.email_verified:
        return {"status": "success", "message": "Your email address is already confirmed."}
    if not _cooldown_ok(f"verify:{user.id}"):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="A confirmation email was just sent. Please wait a minute before asking for another.")
    _queue_verification_email(background_tasks, user)
    return {"status": "success", "message": f"We sent a confirmation link to {user.email}."}
