"""Fetch status/trace icons from the Honkai: Star Rail Fandom wiki.

Source list: `hsr-data/status-icon-sources.json` ({display name: File:<title>}).
Only exact, hand-reviewed file titles are downloaded; a failed fetch leaves the icon
missing instead of substituting another entity's art.

Usage:
  python hsr-data/fetch_status_icons.py            # skip existing files
  python hsr-data/fetch_status_icons.py --force    # re-download
"""
from __future__ import annotations

import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = os.path.join(ROOT, "hsr-data", "status-icon-sources.json")
MANIFEST_PATH = os.path.join(ROOT, "public", "icons", "_manifest.json")
ICONS_ROOT = os.path.join(ROOT, "public", "icons")
API = "https://honkai-star-rail.fandom.com/api.php"
FORCE = "--force" in sys.argv
UA = {"User-Agent": "Mozilla/5.0 (compatible; FiniteHSR icon sync)"}


def fetch(url: str, retries: int = 3) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as resp:
                return resp.read()
        except Exception:
            if attempt < retries - 1:
                time.sleep(0.5 * (attempt + 1))
    return None


def safe_name(s: str) -> str:
    s = re.sub(r'[<>:"/\\|?*#%]', "", s or "")
    return re.sub(r"\s+", " ", s).strip() or "Unknown"


def image_url(title: str) -> str | None:
    q = urllib.parse.urlencode({
        "action": "query", "titles": title, "prop": "imageinfo",
        "iiprop": "url", "format": "json",
    })
    raw = fetch(f"{API}?{q}")
    if not raw:
        return None
    try:
        data = json.loads(raw)
        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            info = page.get("imageinfo") or []
            if info and info[0].get("url"):
                return info[0]["url"]
    except Exception:
        return None
    return None


def main() -> None:
    sources = json.load(open(SOURCES, encoding="utf-8"))
    manifest = json.load(open(MANIFEST_PATH, encoding="utf-8"))
    existing = {e["name"]: e for e in manifest["states"]["icons"]}
    added = 0
    failed = []
    for name, title in sources.items():
        rel = f"states/{safe_name(name)}.png"
        out = os.path.join(ICONS_ROOT, rel)
        if not FORCE and os.path.exists(out) and os.path.getsize(out) > 0:
            if name not in existing:
                manifest["states"]["icons"].append({"file": rel, "name": name})
                existing[name] = {"file": rel, "name": name}
                added += 1
            continue
        url = image_url(title)
        raw = fetch(url) if url else None
        if not raw:
            failed.append(f"{name} <- {title}")
            continue
        try:
            os.makedirs(os.path.dirname(out), exist_ok=True)
            Image.open(io.BytesIO(raw)).convert("RGBA").save(out, "PNG")
        except Exception as exc:
            failed.append(f"{name}: {exc}")
            continue
        if name not in existing:
            manifest["states"]["icons"].append({"file": rel, "name": name})
            existing[name] = {"file": rel, "name": name}
            added += 1
        print(f"  ok {name} -> {rel}")
    manifest["states"]["count"] = len(manifest["states"]["icons"])
    json.dump(manifest, open(MANIFEST_PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    open(MANIFEST_PATH, "a", encoding="utf-8").write("\n")
    print(f"added {added}, failed {len(failed)}")
    for line in failed:
        print("  !!", line)


if __name__ == "__main__":
    main()
