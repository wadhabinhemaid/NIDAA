"""Download openly licensed landmark photos from Wikimedia Commons.

    python -m ai.vision.fetch_commons [--ref 12 --test 3 --unknown 15]

* Only CC0 / Public domain / CC BY / CC BY-SA files are kept.
* Each file goes to EITHER reference/ OR test/ (never both).
* Every downloaded file is logged in data/SOURCES.csv (file, landmark, split,
  title, author, license, page URL) for attribution.
Existing files are skipped, so re-running is safe.
"""
from __future__ import annotations

import argparse
import csv
import html
import json
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from .config import DATA_DIR, REFERENCE_DIR, TEST_DIR

API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "nidaa-hackathon-dataset/0.1 (python urllib; research use)"}
THUMB_WIDTH = 800
OK_LICENSE = re.compile(r"^(cc0|public domain|pd|cc by(-sa)? [0-9.]+)", re.I)
# Skip museum artefacts, maps, drawings and historical photos: not what a visitor shoots.
NOT_A_VISITOR_PHOTO = re.compile(
    r"khalili|manuscript|\bmap\b|drawing|engraving|painting|postcard|\bplan\b|\bold|"
    r"18[0-9]{2}|19[0-6][0-9]", re.I)

# landmark_id -> Commons categories (from Wikidata P373)
LANDMARK_CATEGORIES = {
    "masjid_nabawi": ["Al-Masjid an-Nabawi"],
    "quba_mosque": ["Quba Mosque"],
    "qiblatayn_mosque": ["Qiblatayn Mosque"],
    "mount_uhud": ["Mount Uhud"],
    "baqi_cemetery": ["Al-Baqi'"],
    "miqat_mosque": ["Dhul Hulaifah Miqat Mosque"],
    "sayyid_shuhada_mosque": ["Sayyid Ash-Shuhada Mosque"],
    "ghamama_mosque": ["Mosque of Al-Ghamama"],
    "seven_mosques": ["The Seven Mosques (Madinah)"],
    "jumuah_mosque": ["Al-Jum'ah Mosque (Medina)"],
}
# Places NOT in the catalogue, used only to test rejection.
UNKNOWN_CATEGORIES = ["Abraj Al Bait Towers", "Kingdom Centre (Riyadh)", "Masmak fort",
                      "Streets in Medina", "Hotels in Medina", "Al Faisaliyah Center"]


def _get(params: dict, retries: int = 4) -> dict:
    url = API + "?" + urllib.parse.urlencode({**params, "format": "json"})
    for i in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == retries - 1:
                raise
            time.sleep(5 * (i + 1))
    return {}


def _download(url: str, dest: Path, retries: int = 4) -> None:
    for i in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read()
            dest.write_bytes(data)
            return
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == retries - 1:
                raise
            time.sleep(5 * (i + 1))


def _clean(text: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", text or "")).strip()


def list_files(category: str, limit: int = 200) -> list[dict]:
    out, cont = [], {}
    while len(out) < limit:
        r = _get({"action": "query", "generator": "categorymembers",
                  "gcmtitle": f"Category:{category}", "gcmtype": "file", "gcmlimit": 50,
                  "prop": "imageinfo", "iiprop": "url|mime|extmetadata",
                  "iiurlwidth": THUMB_WIDTH, **cont})
        for page in (r.get("query", {}).get("pages", {}) or {}).values():
            info = (page.get("imageinfo") or [{}])[0]
            meta = info.get("extmetadata", {})
            lic = _clean(meta.get("LicenseShortName", {}).get("value", ""))
            if (info.get("mime") != "image/jpeg" or not OK_LICENSE.match(lic)
                    or NOT_A_VISITOR_PHOTO.search(page["title"])):
                continue
            out.append({"title": page["title"], "thumb": info.get("thumburl"),
                        "page": info.get("descriptionurl"), "license": lic,
                        "author": _clean(meta.get("Artist", {}).get("value", ""))[:120]})
        if "continue" not in r:
            break
        cont = r["continue"]
        time.sleep(1)
    return out


def _safe_name(title: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", title.removeprefix("File:"))
    return (stem[:80].rsplit(".", 1)[0] or "img") + ".jpg"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--ref", type=int, default=12)
    ap.add_argument("--test", type=int, default=3)
    ap.add_argument("--unknown", type=int, default=15)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args(argv)
    rng = random.Random(args.seed)

    sources = DATA_DIR / "SOURCES.csv"
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    new_file = not sources.exists()
    # Re-runs only top up: a title already logged is never fetched again, so a file
    # can never move between reference/ and test/.
    have: dict[tuple[str, str], int] = {}
    seen: set[str] = set()
    if not new_file:
        with sources.open(encoding="utf-8") as fh:
            for row in csv.DictReader(fh):
                seen.add(row["title"])
                key = (row["landmark"], row["split"])
                have[key] = have.get(key, 0) + 1
    with sources.open("a", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        if new_file:
            w.writerow(["file", "landmark", "split", "title", "author", "license", "source_url"])

        def save(item, folder: Path, landmark: str, split: str) -> bool:
            folder.mkdir(parents=True, exist_ok=True)
            dest = folder / _safe_name(item["title"])
            if dest.exists() or not item["thumb"]:
                return False
            try:
                _download(item["thumb"], dest)
            except Exception as e:  # keep going; report
                print(f"   skip {item['title']}: {e}")
                return False
            w.writerow([dest.relative_to(DATA_DIR).as_posix(), landmark, split,
                        item["title"], item["author"], item["license"], item["page"]])
            time.sleep(0.5)
            return True

        def fill(pool: list, need: int, folder: Path, landmark: str, split: str) -> int:
            got = 0
            while pool and got < need:
                item = pool.pop()
                seen.add(item["title"])
                got += save(item, folder, landmark, split)
            return got

        for lm_id, cats in LANDMARK_CATEGORIES.items():
            pool = [f for c in cats for f in list_files(c) if f["title"] not in seen]
            rng.shuffle(pool)
            n_t = fill(pool, args.test - have.get((lm_id, "test"), 0), TEST_DIR / lm_id, lm_id, "test")
            n_r = fill(pool, args.ref - have.get((lm_id, "reference"), 0),
                       REFERENCE_DIR / lm_id, lm_id, "reference")
            print(f"{lm_id:<18} new candidates={len(pool) + n_t + n_r:<4} reference+{n_r} test+{n_t}")

        need_u = args.unknown - have.get(("unknown", "test"), 0)
        per_cat = max(0, -(-need_u // len(UNKNOWN_CATEGORIES)))
        n_u = 0
        for c in UNKNOWN_CATEGORIES:
            if n_u >= need_u:
                break
            pool = [f for f in list_files(c, limit=50) if f["title"] not in seen]
            rng.shuffle(pool)
            got = fill(pool, min(per_cat, need_u - n_u), TEST_DIR / "unknown", "unknown", "test")
            n_u += got
            print(f"unknown <- {c:<22} +{got}")
        print(f"unknown total +{n_u}\nAttribution log: {sources}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
