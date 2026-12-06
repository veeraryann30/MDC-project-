"""Test package. Tests must run offline: never read the developer's .env or call paid/limited APIs."""
import atexit
import os
import tempfile

os.environ.setdefault("CTP_SKIP_DOTENV", "1")

# Tests must never write into the developer's real catch_the_phish.db (it feeds the History page).
if "DATABASE_URL" not in os.environ:
    _fd, _test_db = tempfile.mkstemp(prefix="ctp_test_", suffix=".db")
    os.close(_fd)
    os.environ["DATABASE_URL"] = "sqlite:///" + _test_db.replace("\\", "/")

    def _cleanup():
        try:
            os.remove(_test_db)
        except OSError:  # still open on Windows; it lives in the temp folder anyway
            pass

    atexit.register(_cleanup)

    # The throwaway database starts empty: create the tables the app would normally create on start-up.
    from backend.app.database import models  # noqa: E402,F401  (registers every table on Base)
    from backend.app.database.session import Base, engine, ensure_schema_upgrades  # noqa: E402

    Base.metadata.create_all(bind=engine)
    ensure_schema_upgrades()
