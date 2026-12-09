"""Fetch missing eidolon / EX-eidolon icons from the nanoka skill-icon CDN.

Output paths mirror public/icons/_manifest.json (`eidolons/<Character>/E<n>_<Name>.png`);
E3/E5 have no dedicated in-game icon, so the generic stats/Eidolon.png is used.

Usage:
  python hsr-data/fetch_icons.py            # skip existing files
  python hsr-data/fetch_icons.py --force    # re-download
"""
from __future__ import annotations

import io
import json
import os
import re
import sys
import time
import urllib.request

from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST_PATH = os.path.join(ROOT, "public", "icons", "_manifest.json")
CHARS_PATH = os.path.join(ROOT, "hsr-data", "characters.json")
ICONS_ROOT = os.path.join(ROOT, "public", "icons")
GENERIC_PATH = os.path.join(ICONS_ROOT, "stats", "Eidolon.png")
FORCE = "--force" in sys.argv
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"}


def fetch(url: str, retries: int = 3):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as resp:
                return resp.read()
        except Exception:
            if attempt < retries - 1:
                time.sleep(0.5 * (attempt + 1))
            else:
                return None


def norm(s: str) -> str:
    s = re.sub(r"<[^>]+>", "", s or "")
    return re.sub(r"[^a-z0-9]+", "", s.lower())


def safe_name(s: str) -> str:
    s = re.sub(r'[<>:"/\\|?*#%]', "", s or "")
    return re.sub(r"\s+", " ", s).strip() or "Unknown"


def write_png(rel_file: str, url: str | None) -> str:
    out = os.path.join(ICONS_ROOT, rel_file)
    if not FORCE and os.path.exists(out) and os.path.getsize(out) > 0:
        return "skip"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    raw = fetch(url) if url else None
    if raw:
        try:
            Image.open(io.BytesIO(raw)).convert("RGBA").save(out, "PNG")
            return "ok"
        except Exception:
            pass
    with open(GENERIC_PATH, "rb") as f:
        generic = f.read()
    with open(out, "wb") as f:
        f.write(generic)
    return "generic"


def main() -> None:
    manifest = json.load(open(MANIFEST_PATH, encoding="utf-8"))
    chars = json.load(open(CHARS_PATH, encoding="utf-8"))
    by_norm = {norm(c.get("name", "")): c for c in chars if c.get("name")}

    def raw_for(name: str):
        if name.startswith("Trailblazer ("):
            path = name[len("Trailblazer ("):-1]
            return next((c for c in chars if c.get("name") == "{NICKNAME}" and c.get("base_type") == path), None)
        n = norm(name)
        if n in by_norm:
            return by_norm[n]
        cands = [(k, v) for k, v in by_norm.items() if k.startswith(n) or n.startswith(k)]
        if not cands:
            cands = [(k, v) for k, v in by_norm.items() if n in k or k in n]
        return sorted(cands, key=lambda kv: abs(len(kv[0]) - len(n)))[0][1] if cands else None

    version = json.loads(fetch("https://static.nanoka.cc/manifest.json"))["hsr"]["latest"]
    base = f"https://static.nanoka.cc/hsr/{version}/en/character"
    icons_base = "https://static.nanoka.cc/assets/hsr/skillicons"

    grouped = {}
    for it in manifest["eidolons"]["icons"]:
        grouped.setdefault(it.get("character") or "?", []).append(it)

    # New raw characters not present in the committed manifest get a six-entry group.
    for c in chars:
        name = c.get("name") or ""
        if name == "{NICKNAME}":
            continue
        if not any(norm(it.get("character", "")) == norm(name) for it in manifest["eidolons"]["icons"]):
            grouped[name] = []

    counts = {"ok": 0, "generic": 0, "skip": 0, "fail": 0}
    ex_entries = []
    total = sum(max(6, len(v)) for v in grouped.values())
    done = 0
    for character, entries in grouped.items():
        raw = raw_for(character)
        avatar = ((raw or {}).get("relics") or {}).get("avatar_id") or (raw or {}).get("id")
        if not avatar:
            print(f"  !! no avatar id for {character}")
            counts["fail"] += max(6, len(entries))
            continue
        data = fetch(f"{base}/{avatar}.json")
        if not data:
            print(f"  !! no nanoka data for {character} ({avatar})")
            counts["fail"] += max(6, len(entries))
            continue
        detail = json.loads(data)
        ranks = detail.get("ranks") or {}

        if not entries:
            # Build the six manifest entries for a newly fetched character.
            for n in range(1, 7):
                rank = ranks.get(str(n)) or {}
                nm = safe_name(rank.get("name") or f"E{n}")
                rel = f"eidolons/{safe_name(character)}/E{n}_{nm}.png"
                entries.append({"file": rel, "name": rank.get("name") or f"E{n}", "character": character})
                manifest["eidolons"]["icons"].append(entries[-1])

        for it in entries:
            done += 1
            m = re.search(r"/E(\d+)_", it["file"])
            n = int(m.group(1)) if m else 0
            icon = (ranks.get(str(n)) or {}).get("icon") if 1 <= n <= 6 else None
            url = f"{icons_base}/{icon[:-4]}.webp" if icon and icon.lower().endswith(".png") else (f"{icons_base}/{icon}.webp" if icon else None)
            result = write_png(it["file"], url)
            counts[result] += 1
            if done % 50 == 0:
                print(f"  [{done}/{total}] {character} E{n}: {result}")

        ex = detail.get("ex_ranks") or {}
        for idx, rank in ex.items():
            icon = rank.get("icon") or ""
            n = int((re.search(r"ExRank(\d+)", icon) or [None, str(idx) or "1"])[1])
            nm = safe_name(rank.get("name") or f"EX{n}")
            rel = f"eidolons/{safe_name(character)}/EX{n}_{nm}.png"
            url = f"{icons_base}/{icon[:-4]}.webp" if icon.lower().endswith(".png") else (f"{icons_base}/{icon}.webp" if icon else None)
            result = write_png(rel, url)
            counts[result] += 1
            ex_entries.append({"file": rel, "name": rank.get("name") or nm, "character": character})

    if ex_entries:
        manifest["exEidolons"] = {"label": "EX Eidolons", "count": len(ex_entries), "icons": ex_entries}
    manifest["eidolons"]["count"] = len(manifest["eidolons"]["icons"])
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"done: {counts['ok']} downloaded, {counts['generic']} generic (E3/E5), "
          f"{counts['skip']} existing, {counts['fail']} failed; EX {len(ex_entries)}")


if __name__ == "__main__":
    main()
