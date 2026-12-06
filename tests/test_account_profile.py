"""Profile management: name, email and password changes need the right password; deleting an account removes its data."""
import unittest
import uuid

from fastapi import BackgroundTasks, HTTPException
from pydantic import ValidationError

from backend.app.api.endpoints import auth as auth_ep
from backend.app.api.endpoints import history as history_ep
from backend.app.api.endpoints import scan as scan_ep
from backend.app.database.models import ScanRecord, User
from backend.app.database.session import SessionLocal
from backend.app.schemas.auth import (
    ChangeEmailRequest, ChangePasswordRequest, DeleteAccountRequest, UpdateProfileRequest,
    UserLoginRequest, UserRegisterRequest,
)
from backend.app.schemas.scan import ScanRequest
from backend.app.security.auth import decode_access_token

PASSWORD = "a-long-passphrase"


class TestProfile(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        self.addCleanup(self.db.close)
        self.email = f"user-{uuid.uuid4().hex[:8]}@example.com"
        tok = auth_ep.register(UserRegisterRequest(email=self.email, password=PASSWORD, full_name="Old Name"), BackgroundTasks(), self.db)
        self.token = decode_access_token(tok.access_token)

    def _login(self, email, password):
        return auth_ep.login(UserLoginRequest(email=email, password=password), self.db)

    def test_update_name(self):
        out = auth_ep.update_profile(UpdateProfileRequest(full_name="  New Name "), self.db, self.token)
        self.assertEqual(out.full_name, "New Name")
        with self.assertRaises(ValidationError):
            UpdateProfileRequest(full_name="x" * 81)

    def test_change_password_needs_the_current_one(self):
        with self.assertRaises(HTTPException) as ctx:
            auth_ep.change_password(ChangePasswordRequest(current_password="wrong-password-1", new_password="brand-new-passphrase"), self.db, self.token)
        self.assertEqual(ctx.exception.status_code, 403)
        auth_ep.change_password(ChangePasswordRequest(current_password=PASSWORD, new_password="brand-new-passphrase"), self.db, self.token)
        self.assertEqual(self._login(self.email, "brand-new-passphrase").user.email, self.email)
        with self.assertRaises(HTTPException):
            self._login(self.email, PASSWORD)  # the old password no longer works

    def test_new_password_rules(self):
        with self.assertRaises(ValidationError):
            ChangePasswordRequest(current_password=PASSWORD, new_password="short")
        with self.assertRaises(HTTPException):
            auth_ep.change_password(ChangePasswordRequest(current_password=PASSWORD, new_password=PASSWORD), self.db, self.token)

    def test_change_email_needs_password_and_must_be_free(self):
        new_email = f"new-{uuid.uuid4().hex[:8]}@example.com"
        with self.assertRaises(HTTPException) as ctx:
            auth_ep.change_email(ChangeEmailRequest(new_email=new_email, current_password="wrong-password-1"), BackgroundTasks(), self.db, self.token)
        self.assertEqual(ctx.exception.status_code, 403)

        other = f"other-{uuid.uuid4().hex[:8]}@example.com"
        auth_ep.register(UserRegisterRequest(email=other, password=PASSWORD), BackgroundTasks(), self.db)
        with self.assertRaises(HTTPException) as ctx:
            auth_ep.change_email(ChangeEmailRequest(new_email=other, current_password=PASSWORD), BackgroundTasks(), self.db, self.token)
        self.assertEqual(ctx.exception.status_code, 400)

        res = auth_ep.change_email(ChangeEmailRequest(new_email=new_email.upper(), current_password=PASSWORD), BackgroundTasks(), self.db, self.token)
        self.assertEqual(res.user.email, new_email)                       # stored lower-case
        self.assertEqual(decode_access_token(res.access_token)["email"], new_email)
        self.assertEqual(self._login(new_email, PASSWORD).user.id, res.user.id)
        with self.assertRaises(HTTPException):
            self._login(self.email, PASSWORD)                             # old address no longer signs in

    def test_delete_account_removes_the_account_and_its_scans(self):
        scan_ep.scan_url(ScanRequest(url="http://paypa1-account-verification.xyz/login.php"), self.db, self.token)
        uid = int(self.token["sub"])
        self.assertEqual(self.db.query(ScanRecord).filter(ScanRecord.user_id == uid).count(), 1)

        with self.assertRaises(HTTPException) as ctx:
            auth_ep.delete_account(DeleteAccountRequest(password="wrong-password-1"), self.db, self.token)
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertIsNotNone(self.db.query(User).filter(User.id == uid).first())

        auth_ep.delete_account(DeleteAccountRequest(password=PASSWORD), self.db, self.token)
        self.assertIsNone(self.db.query(User).filter(User.id == uid).first())
        self.assertEqual(self.db.query(ScanRecord).filter(ScanRecord.user_id == uid).count(), 0)
        self.assertEqual(history_ep.get_history(None, None, 50, 0, self.db, self.token).total, 0)
        with self.assertRaises(HTTPException):
            self._login(self.email, PASSWORD)
        with self.assertRaises(HTTPException):
            auth_ep.get_current_user_profile(self.token, self.db)  # /me reports it gone, so the app signs the device out


if __name__ == "__main__":
    unittest.main()
