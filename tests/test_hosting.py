import pytest

from backend.serve import validate_environment


def test_host_configuration(tmp_path, monkeypatch):
    monkeypatch.setenv("STAFF_TOKEN", "x" * 40)
    monkeypatch.setenv("DB_PATH", str(tmp_path / "reports.db"))
    monkeypatch.setenv("USE_FIXTURES", "false")
    validate_environment()
    for name, value in [("STAFF_TOKEN", ""), ("STAFF_TOKEN", "too-short"),
                        ("DB_PATH", "local.db"), ("USE_FIXTURES", "typo")]:
        with monkeypatch.context() as env:
            env.setenv(name, value)
            with pytest.raises(SystemExit):
                validate_environment()
