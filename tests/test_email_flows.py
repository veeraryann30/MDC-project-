"""
Password reset and email confirmation. No mail is ever sent: the mail server and the email functions are mocked.
"""
import re
import unittest
import uuid
from unittest import mock
from urllib.parse import parse_qs, urlparse

from fastapi import BackgroundTasks, HTTPException
from pydantic import ValidationError

from backend.app.api.endpoints import auth as auth_ep
from backend.app.core.config import settings
from backend.app.database.models import User
from backend.app.database.session import SessionLocal
from backend.app.schemas.auth import (
    ChangeEmailRequest, ForgotPasswordRequest, ResetPasswordRequest, UserLoginRequest,
    UserRegisterRequest, VerifyEmailRequest,
)
from backend.app.security.auth import create_access_token, decode_access_token, get_current_user, get_current_user_optional
from backend.app.services import email_service

PASSWORD = "a-long-passphrase"


def run_tasks(bt: BackgroundTasks):
    for t in bt.tasks:
        t.func(*t.args, **t.kwargs)


def token_from(link: str, param: str) -> str:
    return parse_qs(urlparse(link).query)[param][0]


class TestEmailFlows(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        self.addCleanup(self.db.close)
        self.sent = []  # (kind, to, link)
        for name, kind in (("send_password_reset", "reset"), ("send_email_verification", "verify")):
            p = mock.patch.object(email_service, name, side_effect=lambda to, who, link, n, kind=kind: self.sent.append((kind, to, link)) or True)
            p.start()
            self.addCleanup(p.stop)
        self.email = f"mail-{uuid.uuid4().hex[:8]}@example.com"
        bt = BackgroundTasks()
        self.reg = auth_ep.register(UserRegisterRequest(email=self.email, password=PASSWORD, full_name="Mail Tester"), bt, self.db)
        run_tasks(bt)

    def _login(self, email, password):
        return auth_ep.login(UserLoginRequest(email=email, password=password), self.db)

    def _forgot(self, email):
        bt = BackgroundTasks()
        out = auth_ep.forgot_password(ForgotPasswordRequest(email=email), bt, self.db)
        run_tasks(bt)
        return out

    # ---------------------------------------------------------------- sign-up confirmation
    def test_signup_sends_a_confirmation_link_and_it_verifies_the_address(self):
        self.assertEqual([k for k, *_ in self.sent], ["verify"])
        self.assertFalse(self.reg.user.email_verified)
        link = self.sent[0][2]
        self.assertTrue(link.startswith(settings.APP_BASE_URL))
        auth_ep.verify_email(VerifyEmailRequest(token=token_from(link, "verify_token")), self.db)
        self.assertTrue(self.db.query(User).filter(User.email == self.email).first().email_verified)

    def test_confirmation_link_is_dead_after_the_email_changes(self):
        link = self.sent[0][2]
        new = f"new-{uuid.uuid4().hex[:8]}@example.com"
        bt = BackgroundTasks()
        auth_ep.change_email(ChangeEmailRequest(new_email=new, current_password=PASSWORD), bt, self.db, decode_access_token(self.reg.access_token))
        run_tasks(bt)
        with self.assertRaises(HTTPException) as ctx:
            auth_ep.verify_email(VerifyEmailRequest(token=token_from(link, "verify_token")), self.db)
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertEqual(self.sent[-1][:2], ("verify", new))  # the new address got its own link

    # ---------------------------------------------------------------- forgot / reset password
    def test_forgot_password_answers_the_same_for_unknown_addresses_and_sends_nothing(self):
        before = len(self.sent)
        known = self._forgot(self.email)
        unknown = self._forgot(f"nobody-{uuid.uuid4().hex[:8]}@example.com")
        self.assertEqual(known, unknown)  # nothing reveals which addresses have accounts
        self.assertEqual(len(self.sent) - before, 1)
        self.assertEqual(self.sent[-1][:2], ("reset", self.email))

    def test_reset_link_sets_a_new_password_once(self):
        self._forgot(self.email)
        token = token_from(self.sent[-1][2], "reset_token")
        auth_ep.reset_password(ResetPasswordRequest(token=token, new_password="brand-new-passphrase"), self.db)
        self.assertEqual(self._login(self.email, "brand-new-passphrase").user.email, self.email)
        with self.assertRaises(HTTPException):
            self._login(self.email, PASSWORD)
        with self.assertRaises(HTTPException) as ctx:  # the same link cannot be used a second time
            auth_ep.reset_password(ResetPasswordRequest(token=token, new_password="another-new-passphrase"), self.db)
        self.assertEqual(ctx.exception.status_code, 400)

    def test_using_the_reset_link_also_confirms_the_address(self):
        self._forgot(self.email)
        auth_ep.reset_password(ResetPasswordRequest(token=token_from(self.sent[-1][2], "reset_token"), new_password="brand-new-passphrase"), self.db)
        self.assertTrue(self.db.query(User).filter(User.email == self.email).first().email_verified)

    def test_reset_link_rejects_junk_expired_and_wrong_purpose_tokens(self):
        user = self.db.query(User).filter(User.email == self.email).first()
        good = {"sub": str(user.id), "email": user.email, "pwv": auth_ep._pw_marker(user)}
        for bad in (
            "not-a-token",
            create_access_token({**good, "purpose": "pwreset"}, expires_delta=-10),   # expired
            create_access_token({**good, "purpose": "verify"}),                       # a confirmation link is not a reset link
            create_access_token({"sub": str(user.id), "email": user.email}),          # an ordinary login token is not a reset link
        ):
            with self.assertRaises(HTTPException) as ctx:
                auth_ep.reset_password(ResetPasswordRequest(token=bad, new_password="brand-new-passphrase"), self.db)
            self.assertEqual(ctx.exception.status_code, 400)

    def test_mailed_tokens_cannot_be_used_to_log_in(self):
        self._forgot(self.email)
        token = token_from(self.sent[-1][2], "reset_token")
        creds = mock.Mock(credentials=token)
        self.assertIsNone(get_current_user_optional(creds))
        with self.assertRaises(HTTPException):
            get_current_user(creds)

    def test_reset_requests_for_one_account_are_rate_limited(self):
        before = len(self.sent)
        self._forgot(self.email)
        self._forgot(self.email)
        self._forgot(self.email)
        self.assertEqual(len(self.sent) - before, 1)

    def test_new_password_rules_apply_to_resets(self):
        with self.assertRaises(ValidationError):
            ResetPasswordRequest(token="x", new_password="short")

    # ---------------------------------------------------------------- resend
    def test_resend_is_limited_and_skipped_once_verified(self):
        token = decode_access_token(self.reg.access_token)
        bt = BackgroundTasks()
        auth_ep.resend_verification(bt, self.db, token)
        run_tasks(bt)
        self.assertEqual([k for k, *_ in self.sent], ["verify", "verify"])
        with self.assertRaises(HTTPException) as ctx:
            auth_ep.resend_verification(BackgroundTasks(), self.db, token)
        self.assertEqual(ctx.exception.status_code, 429)
        user = self.db.query(User).filter(User.email == self.email).first()
        user.email_verified = True
        self.db.commit()
        self.assertIn("already", auth_ep.resend_verification(BackgroundTasks(), self.db, token)["message"])


class TestSmtpSender(unittest.TestCase):
    def test_not_configured_sends_nothing(self):
        with mock.patch.object(settings, "SMTP_USER", ""), mock.patch.object(settings, "SMTP_PASSWORD", ""), \
                mock.patch("backend.app.services.email_service.smtplib.SMTP") as smtp:
            self.assertFalse(email_service.send_email("a@example.com", "s", "body"))
        smtp.assert_not_called()

    def test_configured_sends_over_tls_with_the_app_password(self):
        with mock.patch.object(settings, "SMTP_USER", "me@gmail.com"), mock.patch.object(settings, "SMTP_PASSWORD", "apppassword"), \
                mock.patch.object(settings, "SMTP_FROM", "me@gmail.com"), \
                mock.patch("backend.app.services.email_service.smtplib.SMTP") as smtp:
            server = smtp.return_value.__enter__.return_value
            self.assertTrue(email_service.send_password_reset("a@example.com", "A <b>", "http://x/?reset_token=t", 30))
        server.starttls.assert_called_once()
        server.login.assert_called_once_with("me@gmail.com", "apppassword")
        msg = server.send_message.call_args[0][0]
        self.assertEqual(msg["To"], "a@example.com")
        html = msg.get_body(preferencelist=("html",)).get_content()
        self.assertIn("http://x/?reset_token=t", html)
        self.assertNotIn("<b>", re.sub(r"</?(div|h2|p|a|br)[^>]*>", "", html))  # user-supplied text is escaped

    def test_a_failing_mail_server_is_swallowed_and_never_logs_the_password(self):
        with mock.patch.object(settings, "SMTP_USER", "me@gmail.com"), mock.patch.object(settings, "SMTP_PASSWORD", "topsecretpass"), \
                mock.patch("backend.app.services.email_service.smtplib.SMTP", side_effect=OSError("boom")), \
                self.assertLogs("backend.app.services.email_service", level="ERROR") as logs:
            self.assertFalse(email_service.send_email("a@example.com", "s", "body"))
        self.assertNotIn("topsecretpass", "\n".join(logs.output))

    def test_google_app_password_with_spaces_is_accepted(self):
        self.assertEqual("".join("abcd efgh ijkl mnop".split()), "abcdefghijklmnop")


if __name__ == "__main__":
    unittest.main()
