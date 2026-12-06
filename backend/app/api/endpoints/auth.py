"""
Authentication Endpoints for Catch the Phish
Implements secure user registration, password verification, JWT creation, and profile retrieval.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime

from backend.app.database.session import get_db
from backend.app.database.models import User, ScanRecord, ScamAnalysisRecord, AcademyProgress
from backend.app.schemas.auth import (
    UserRegisterRequest, UserLoginRequest, UserResponse, TokenResponse,
    UpdateProfileRequest, ChangeEmailRequest, ChangePasswordRequest, DeleteAccountRequest,
)
from backend.app.security.auth import (
    hash_password, verify_password, create_access_token, get_current_user_optional, get_current_user, user_id_from,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Verified against when the email is unknown, so unknown and wrong-password logins take the same time.
_DUMMY_HASH = hash_password("not-a-real-password")


@router.post("/register", response_model=TokenResponse)
def register(payload: UserRegisterRequest, db: Session = Depends(get_db)):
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
        created_at=user.created_at
    )


def _user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id, email=user.email, full_name=user.full_name, role=user.role,
        is_active=user.is_active, created_at=user.created_at,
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
def change_email(payload: ChangeEmailRequest, db: Session = Depends(get_db), token: dict = Depends(get_current_user)):
    user = _signed_in_user(db, token)
    _require_password(user, payload.current_password)
    if payload.new_email == user.email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="That is already your email address.")
    if db.query(User).filter(User.email == payload.new_email, User.id != user.id).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="An account with this email address is already registered.")
    user.email = payload.new_email
    db.commit()
    db.refresh(user)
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
