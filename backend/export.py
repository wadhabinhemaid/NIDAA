import json
from pathlib import Path

import yaml

from .main import app
from .models import Assistance, Location, Report, Created, Failure, Update


def save(path, obj):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    root = Path("contracts")
    for model in (Assistance, Location, Report, Created, Failure, Update):
        save(root / "schemas" / (model.__name__.lower() + ".json"), model.model_json_schema())
    (root / "openapi.yaml").write_text(yaml.safe_dump(app.openapi(), sort_keys=False), encoding="utf8")
    report = Report.model_validate(dict(
        id="11111111-1111-4111-8111-111111111111", status="new", created_at="2026-12-15T00:00:00Z",
        assistance=dict(original_text="Kayboldum", language="tr", arabic_text="[تجربة] أنا تائه",
                        category="lost", priority="normal", route="visitor_support",
                        reply="[FIXTURE] Test only", needs_review=True),
        location=dict(status="unknown", landmark_id=None, landmark_name=None, lat=None, lng=None,
                      similarity=None, source="none", candidates=[]))).model_dump(mode="json")
    for name, data in dict(report=report, reports=[report], assistance=report["assistance"],
                           location=report["location"], created=dict(**report, tracking_token="FIXTURE_ONLY")).items():
        save(root / "fixtures" / (name + ".fixture.json"), dict(ok=True, data=data, error=None))
