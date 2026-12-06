"""
There are no accounts: History belongs to the browser (its X-Device-Id). A device sees, opens and deletes only
its own scans; a missing or malformed id sees nothing. Runs offline on the throwaway test database.
"""
import secrets
import unittest

from fastapi import HTTPException

from backend.app.api.endpoints import history as history_ep
from backend.app.api.endpoints import scam as scam_ep
from backend.app.api.endpoints import scan as scan_ep
from backend.app.database.session import SessionLocal
from backend.app.schemas.scam import JobScanRequest
from backend.app.schemas.scan import ScanRequest
from backend.app.security.device import get_device_id

URL = "http://paypa1-account-verification.xyz/login.php"


def new_device() -> str:
    return secrets.token_urlsafe(24)


class TestDeviceHistory(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        self.addCleanup(self.db.close)
        self.a, self.b = new_device(), new_device()

    def _scan(self, device):
        return scan_ep.scan_url(ScanRequest(url=URL), self.db, device).id

    def _ids(self, device):
        return [i.id for i in history_ep.get_history(None, None, 50, 0, self.db, device).items]

    def test_each_device_sees_only_its_own_scans(self):
        a_id, b_id = self._scan(self.a), self._scan(self.b)
        self.assertEqual(self._ids(self.a), [a_id])
        self.assertEqual(self._ids(self.b), [b_id])

    def test_scan_without_a_device_id_is_in_nobodys_history(self):
        anon = scan_ep.scan_url(ScanRequest(url=URL), self.db, None).id
        self.assertNotIn(anon, self._ids(self.a))
        self.assertEqual(self._ids(None), [])  # and no id means an empty list, not everyone's scans

    def test_other_devices_record_looks_like_it_does_not_exist(self):
        a_id = self._scan(self.a)
        self.assertEqual(history_ep.get_history_detail(a_id, self.db, self.a).id, a_id)
        for call in (
            lambda: history_ep.get_history_detail(a_id, self.db, self.b),
            lambda: history_ep.get_history_detail(a_id, self.db, None),
            lambda: history_ep.delete_history_item(a_id, self.db, self.b),
        ):
            with self.assertRaises(HTTPException) as ctx:
                call()
            self.assertEqual(ctx.exception.status_code, 404)
        self.assertEqual(self._ids(self.a), [a_id])

    def test_delete_and_clear_only_touch_the_callers_own_scans(self):
        a1, a2, b1 = self._scan(self.a), self._scan(self.a), self._scan(self.b)
        history_ep.delete_history_item(a1, self.db, self.a)
        self.assertEqual(self._ids(self.a), [a2])
        history_ep.clear_all_history(self.db, self.a)
        self.assertEqual(self._ids(self.a), [])
        self.assertEqual(self._ids(self.b), [b1])
        history_ep.clear_all_history(self.db, None)  # no id: nothing is cleared
        self.assertEqual(self._ids(self.b), [b1])

    def test_scam_history_is_per_device(self):
        scam_ep.scan_job_offer(JobScanRequest(text="Pay a registration fee to get the job"), self.db, self.a)
        a_items = scam_ep.get_scam_history("", "ALL", "ALL", 50, 0, self.db, self.a).items
        self.assertEqual(len(a_items), 1)
        self.assertEqual(scam_ep.get_scam_history("", "ALL", "ALL", 50, 0, self.db, self.b).items, [])
        self.assertEqual(scam_ep.get_scam_history("", "ALL", "ALL", 50, 0, self.db, None).items, [])
        with self.assertRaises(HTTPException):
            scam_ep.get_scam_history_item(a_items[0]["id"], self.db, self.b)
        with self.assertRaises(HTTPException):
            scam_ep.delete_scam_history_item(a_items[0]["id"], self.db, self.b)
        scam_ep.delete_scam_history_item(a_items[0]["id"], self.db, self.a)
        self.assertEqual(scam_ep.get_scam_history("", "ALL", "ALL", 50, 0, self.db, self.a).items, [])

    def test_device_id_header_is_validated(self):
        good = new_device()
        self.assertEqual(get_device_id(good), good)
        for bad in (None, "", "short", "has spaces in it which is not allowed", "x" * 65, "../../etc/passwd" + "a" * 10):
            self.assertIsNone(get_device_id(bad))


if __name__ == "__main__":
    unittest.main()
