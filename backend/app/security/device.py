"""
Per-device identity for scan history.

There are no accounts: each browser makes itself a random id the first time it runs and sends it as the
`X-Device-Id` header. Scans are saved against that id, and History only ever returns the rows that match
the id in the request. The id is a long random secret (128 bits), so one device cannot guess another's.
"""

import re
from typing import Optional

from fastapi import Header

DEVICE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{22,64}$")


def get_device_id(x_device_id: Optional[str] = Header(default=None)) -> Optional[str]:
    """The caller's device id, or None when the header is missing or not a well-formed id."""
    if x_device_id and DEVICE_ID_RE.match(x_device_id):
        return x_device_id
    return None
