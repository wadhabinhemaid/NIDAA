import pytest

from backend import analysis


@pytest.fixture(autouse=True)
def fresh_analysis_cache():
    """Each test starts with an empty server-side analysis cache (Python may reuse the id of a
    replaced fake engine, so a stale entry must never carry over between tests)."""
    analysis._cache.clear()
    yield
    analysis._cache.clear()
