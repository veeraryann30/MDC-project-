"""
History belongs to the signed-in account: a user sees, opens and deletes only their own scans,
and scans made while signed out are never shown to anyone. Runs offline on the throwaway test database.
"""
import unittest
import uuid

from fastapi import BackgroundTasks, HTTPException

from backend.app.api.endpoints import auth as auth_ep
from backend.app.api.endpoints import history as history_ep
from backend.app.api.endpoints import scam as scam_ep
from backend.app.api.endpoints import scan as scan_ep
from backend.app.database.models import ScamAnalysisRecord
from backend.app.database.session import SessionLocal
from backend.app.schemas.auth import UserRegisterRequest
from backend.app.schemas.scam import JobScanRequest
from backend.app.schemas.scan import ScanRequest
from backend.app.security.auth import decode_access_token, user_id_from

URL = "http://paypa1-account-verification.xyz/login.php"


class TestAccountHistory(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        self.addCleanup(self.db.close)
        self.alice = self._signup("alice")
        self.bob = self._signup("bob")

    def _signup(self, name):
        email = f"{name}-{uuid.uuid4().hex[:8]}@example.com"
        tok = auth_ep.register(UserRegisterRequest(email=email, password="a-long-passphrase", full_name=name), BackgroundTasks(), self.db)
        return decode_access_token(tok.access_token)

    def _scan(self, user):
        return scan_ep.scan_url(ScanRequest(url=URL), self.db, user).id

    def _urls(self, user):
        return [i.id for i in history_ep.get_history(None, None, 50, 0, self.db, user).items]

    def test_each_user_sees_only_their_own_scans(self):
        a_id, b_id = self._scan(self.alice), self._scan(self.bob)
        self.assertEqual(self._urls(self.alice), [a_id])
        self.assertEqual(self._urls(self.bob), [b_id])

    def test_scan_made_while_signed_out_is_in_nobodys_history(self):
        anon_id = scan_ep.scan_url(ScanRequest(url=URL), self.db, None).id
        self.assertNotIn(anon_id, self._urls(self.alice))
        self.assertNotIn(anon_id, self._urls(self.bob))

    def test_other_users_record_looks_like_it_does_not_exist(self):
        a_id = self._scan(self.alice)
        self.assertEqual(history_ep.get_history_detail(a_id, self.db, self.alice).id, a_id)
        with self.assertRaises(HTTPException) as ctx:
            history_ep.get_history_detail(a_id, self.db, self.bob)
        self.assertEqual(ctx.exception.status_code, 404)
        with self.assertRaises(HTTPException):
            history_ep.delete_history_item(a_id, self.db, self.bob)
        self.assertEqual(self._urls(self.alice), [a_id])  # still there

    def test_user_can_delete_their_own_scan_and_clear_only_their_own(self):
        a1, a2, b1 = self._scan(self.alice), self._scan(self.alice), self._scan(self.bob)
        history_ep.delete_history_item(a1, self.db, self.alice)
        self.assertEqual(self._urls(self.alice), [a2])
        history_ep.clear_all_history(self.db, self.alice)
        self.assertEqual(self._urls(self.alice), [])
        self.assertEqual(self._urls(self.bob), [b1])

    def test_scam_history_is_per_account(self):
        scam_ep.scan_job_offer(JobScanRequest(text="Pay a registration fee to get the job"), self.db, self.alice)
        alice_items = scam_ep.get_scam_history("", "ALL", "ALL", 50, 0, self.db, self.alice).items
        bob_items = scam_ep.get_scam_history("", "ALL", "ALL", 50, 0, self.db, self.bob).items
        self.assertEqual(len(alice_items), 1)
        self.assertEqual(bob_items, [])
        self.assertEqual(alice_items[0]["user_id"], user_id_from(self.alice))
        with self.assertRaises(HTTPException):
            scam_ep.get_scam_history_item(alice_items[0]["id"], self.db, self.bob)

    def test_signed_out_scam_record_is_not_listed(self):
        scam_ep.scan_job_offer(JobScanRequest(text="Pay a registration fee to get the job"), self.db, None)
        anon = self.db.query(ScamAnalysisRecord).filter(ScamAnalysisRecord.user_id.is_(None)).count()
        self.assertGreaterEqual(anon, 1)
        listed = scam_ep.get_scam_history("", "ALL", "ALL", 50, 0, self.db, self.alice).items
        self.assertTrue(all(i["user_id"] == user_id_from(self.alice) for i in listed))


if __name__ == "__main__":
    unittest.main()
