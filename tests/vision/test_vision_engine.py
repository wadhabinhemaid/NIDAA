"""Unit/contract tests for ai.vision.

FIXTURE NOTICE: these tests use a FAKE embedder (mean RGB colour) and
synthetic solid-colour images so they run without torch/CLIP. They test the
decision logic and contract shape only; real accuracy comes from
`python -m ai.vision.evaluate`.
"""
from __future__ import annotations

import io

import pytest

# The vision engine needs numpy (see ai/vision/requirements.txt). Backend CI only
# installs backend/requirements.txt, so skip visibly instead of failing collection.
np = pytest.importorskip("numpy", reason="numpy not installed: pip install -r ai/vision/requirements.txt")

from PIL import Image  # noqa: E402

from ai.vision.config import LANDMARKS_PATH, VisionConfig
from ai.vision.embedder import l2_normalize
from ai.vision.engine import VisionEngine, VisionInputError, VisionUnavailableError
from ai.vision.index import ReferenceIndex, build_index, load_landmarks

CONTRACT_KEYS = {"status", "landmark_id", "landmark_name", "lat", "lng",
                 "similarity", "source", "candidates"}
COLORS = {"masjid_nabawi": (255, 0, 0), "quba_mosque": (0, 255, 0),
          "qiblatayn_mosque": (0, 0, 255)}


class FakeEmbedder:
    model_name = "fake-mean-rgb"

    def embed(self, images):
        return l2_normalize(np.array([np.asarray(i, dtype=np.float32).reshape(-1, 3).mean(0)
                                      for i in images]))


class BrokenEmbedder(FakeEmbedder):
    def embed(self, images):
        raise RuntimeError("CUDA out of memory")


def png(color, size=(32, 32)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(scope="module")
def landmarks():
    return load_landmarks(LANDMARKS_PATH)


@pytest.fixture()
def engine(landmarks, tmp_path):
    for lm_id, c in COLORS.items():
        (tmp_path / lm_id).mkdir()
        Image.new("RGB", (16, 16), c).save(tmp_path / lm_id / "ref1.png")
        # slightly different second reference
        Image.new("RGB", (16, 16), tuple(min(255, v + 20) for v in c)).save(tmp_path / lm_id / "ref2.png")
    idx = build_index(tmp_path, {k: landmarks[k] for k in COLORS}, FakeEmbedder())
    return VisionEngine(idx, landmarks, FakeEmbedder(), VisionConfig(similarity_threshold=0.82))


def assert_contract(out):
    assert set(out) == CONTRACT_KEYS
    assert out["status"] in {"matched", "unknown"}
    assert out["source"] in {"visual", "gps", "fused", "none"}
    assert (out["lat"] is None) == (out["lng"] is None)


def test_visual_match_returns_landmark_coords(engine, landmarks):
    out = engine.analyze(png((250, 10, 10)))
    assert_contract(out)
    assert out["status"] == "matched" and out["source"] == "visual"
    assert out["landmark_id"] == "masjid_nabawi"
    lm = landmarks["masjid_nabawi"]
    assert (out["lat"], out["lng"]) == (lm.lat, lm.lng)
    assert out["similarity"] >= 0.82
    assert out["candidates"][0]["landmark_id"] == "masjid_nabawi"


def test_unknown_place_is_rejected_without_coordinates(engine):
    out = engine.analyze(png((128, 128, 128)))
    assert_contract(out)
    assert out["status"] == "unknown" and out["source"] == "none"
    assert out["lat"] is None and out["landmark_id"] is None and out["similarity"] is None
    assert out["candidates"]  # still shows what it compared against


def test_gps_only_returns_visitor_gps(engine):
    out = engine.analyze(None, 24.47, 39.61)
    assert_contract(out)
    assert out == {**out, "status": "unknown", "source": "gps", "lat": 24.47, "lng": 39.61}


def test_fused_when_gps_near_landmark(engine, landmarks):
    lm = landmarks["quba_mosque"]
    out = engine.analyze(png((5, 250, 5)), lm.lat + 0.002, lm.lng)
    assert out["status"] == "matched" and out["source"] == "fused"
    assert out["landmark_id"] == "quba_mosque"
    assert (out["lat"], out["lng"]) == (lm.lat, lm.lng)  # landmark, not visitor
    assert out["candidates"][0]["distance_m"] < 500


def test_gps_conflict_does_not_guess(engine):
    # image looks like Quba but visitor GPS is ~100 km away
    out = engine.analyze(png((5, 250, 5)), 25.4, 39.6)
    assert out["status"] == "unknown" and out["source"] == "gps"
    assert (out["lat"], out["lng"]) == (25.4, 39.6)


def test_gps_reranks_to_nearby_candidate(engine, landmarks):
    # Colour between red (Nabawi) and blue (Qiblatayn): both pass a low threshold.
    eng = VisionEngine(engine.index, landmarks, FakeEmbedder(),
                       VisionConfig(similarity_threshold=0.6, gps_radius_m=1000))
    q = landmarks["qiblatayn_mosque"]
    out = eng.analyze(png((200, 0, 150)), q.lat, q.lng)
    assert out["candidates"][0]["landmark_id"] == "masjid_nabawi"
    assert out["landmark_id"] == "qiblatayn_mosque" and out["source"] == "fused"


def test_margin_rejects_ambiguous(engine, landmarks):
    eng = VisionEngine(engine.index, landmarks, FakeEmbedder(),
                       VisionConfig(similarity_threshold=0.5, min_margin=0.05))
    out = eng.analyze(png((180, 0, 180)))  # equally red and blue
    assert out["status"] == "unknown"


@pytest.mark.parametrize("lat,lng", [(24.4, None), (None, 39.6), (100, 39.6),
                                     (24.4, 200), ("abc", 1), (float("nan"), 1)])
def test_bad_gps_rejected(engine, lat, lng):
    with pytest.raises(VisionInputError) as e:
        engine.analyze(png((255, 0, 0)), lat, lng)
    assert e.value.code == "INVALID_INPUT"


@pytest.mark.parametrize("data", [b"", b"not an image", b"GIF89a" + b"\x00" * 50])
def test_bad_image_rejected(engine, data):
    with pytest.raises(VisionInputError):
        engine.analyze(data)


def test_gif_format_rejected(engine):
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (255, 0, 0)).save(buf, format="GIF")
    with pytest.raises(VisionInputError):
        engine.analyze(buf.getvalue())


def test_oversized_image_rejected(engine, landmarks):
    eng = VisionEngine(engine.index, landmarks, FakeEmbedder(),
                       VisionConfig(max_image_bytes=100))
    with pytest.raises(VisionInputError):
        eng.analyze(png((255, 0, 0), size=(64, 64)))


def test_nothing_sent_rejected(engine):
    with pytest.raises(VisionInputError):
        engine.analyze(None)


def test_model_failure_is_503(engine, landmarks):
    eng = VisionEngine(engine.index, landmarks, BrokenEmbedder())
    with pytest.raises(VisionUnavailableError) as e:
        eng.analyze(png((255, 0, 0)))
    assert e.value.http_status == 503


def test_index_model_mismatch_refused(engine, landmarks):
    class Other(FakeEmbedder):
        model_name = "other"
    with pytest.raises(ValueError):
        VisionEngine(engine.index, landmarks, Other())


def test_index_roundtrip(engine, tmp_path):
    p = tmp_path / "idx.npz"
    engine.index.save(p)
    loaded = ReferenceIndex.load(p)
    assert loaded.model_name == "fake-mean-rgb"
    assert np.allclose(loaded.embeddings, engine.index.embeddings)


def test_test_images_must_not_leak_into_reference(landmarks, tmp_path):
    from ai.vision.index import file_sha256
    (tmp_path / "masjid_nabawi").mkdir()
    p = tmp_path / "masjid_nabawi" / "a.png"
    Image.new("RGB", (8, 8), (255, 0, 0)).save(p)
    with pytest.raises(ValueError, match="test set"):
        build_index(tmp_path, {"masjid_nabawi": landmarks["masjid_nabawi"]},
                    FakeEmbedder(), exclude_hashes={file_sha256(p)})


def test_public_gps_only_needs_no_model():
    from ai.vision import analyze_location
    out = analyze_location(None, 24.46, 39.61)
    assert out["source"] == "gps" and out["status"] == "unknown"


def test_evaluate_metrics():
    from ai.vision.evaluate import compute_metrics
    rows = [{"expected": "a", "top1": "a", "top1_sim": 0.9},
            {"expected": "a", "top1": "b", "top1_sim": 0.85},
            {"expected": "unknown", "top1": "a", "top1_sim": 0.7},
            {"expected": "unknown", "top1": "b", "top1_sim": 0.88}]
    m = compute_metrics(rows, 0.8)
    assert m["top1_raw"] == 0.5 and m["top1_accepted"] == 0.5
    assert m["known_wrong_accept"] == 1
    assert m["correct_rejection"] == 0.5 and m["unknown_false_accept"] == 1
