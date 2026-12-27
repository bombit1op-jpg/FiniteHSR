"""Unified HSR data fetcher.

Pulls every external source this repo uses into hsr-data/, and regenerates the local
artifacts derived from it (src/core/presets.ts, docs/combat_mechanics).

Usage:
  python hsr-data/fetch.py chars [--only a,b] [--no-notes] [--no-enrich]
  python hsr-data/fetch.py tags [--only a,b]
  python hsr-data/fetch.py clean
  python hsr-data/fetch.py lightcones
  python hsr-data/fetch.py relicsets
  python hsr-data/fetch.py combat
  python hsr-data/fetch.py hits
  python hsr-data/fetch.py eidolon-icons [--force]
  python hsr-data/fetch.py status-icons [--force]
  python hsr-data/fetch.py ability-icons [--force]
  python hsr-data/fetch.py cone-icons [--force]
  python hsr-data/fetch.py tutorials [--pages 1-7] [--out DIR]
  python hsr-data/fetch.py presets
  python hsr-data/fetch.py mechanics
  python hsr-data/fetch.py all

Sources:
  static.nanoka.cc              characters, light cones, relic sets, skill tags
  honkai-star-rail.fandom.com   gameplay notes, combat mechanics, hit splits, icons
  alioth.wiki                   in-game tutorials

`chars` refreshes characters.json (skills/ranks/memosprite/bonus abilities/teams +
nanoka skill tags), then light cones and relic sets, then name enrichment.
`tags` refreshes only the nanoka `extra` tags of an existing characters.json.
`presets` and `mechanics` are local generators (no network).
"""
import argparse
import html as html_lib
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HSR_DIR = os.path.join(ROOT, "hsr-data")
CHAR_PATH = os.path.join(HSR_DIR, "characters.json")
DATA_DIR = os.path.join(HSR_DIR, "data")
DOCS_DIR = os.path.join(ROOT, "docs")
ICONS_ROOT = os.path.join(ROOT, "public", "icons")
ICONS_MANIFEST = os.path.join(ICONS_ROOT, "_manifest.json")
STATUS_SOURCES = os.path.join(HSR_DIR, "status-icon-sources.json")
PRESETS_TS = os.path.join(ROOT, "src", "core", "presets.ts")
COMBAT_DIR = os.path.join(HSR_DIR, "combat_mechanics")

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"}
UA_BOT = {"User-Agent": "Mozilla/5.0 (compatible; FiniteHSR data sync)"}
FANDOM_API = "https://honkai-star-rail.fandom.com/api.php"
NANOKA_MANIFEST = "https://static.nanoka.cc/manifest.json"
TUTORIAL_URL = "https://alioth.wiki/en/sr/tutorial?page={page}"


# тФАтФА shared helpers тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def fetch(url, retries=3, binary=False, timeout=30, headers=UA):
    """GET url. Text mode raises on failure; binary mode returns None."""
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
            return raw if binary else raw.decode("utf-8")
        except Exception:
            if attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
            elif binary:
                return None
            else:
                raise


_version = None


def nanoka_base():
    global _version
    if _version is None:
        _version = json.loads(fetch(NANOKA_MANIFEST))["hsr"]["latest"]
        print(f"hsr version: {_version}")
    return f"https://static.nanoka.cc/hsr/{_version}"


def strip_html(s):
    if not s:
        return s
    for pat, repl in [
        (r'<color=[^>]*>', ''), (r'</color>', ''), (r'<unbreak>', ''), (r'</unbreak>', ''),
        (r'<u>', ''), (r'</u>', ''), (r'\\"', '"'), (r'\\n', '\n'),
    ]:
        s = re.sub(pat, repl, s)
    return s.strip()


def resolve_params(desc, params):
    if not desc:
        return desc
    result = desc
    if params:
        for idx, p in enumerate(params):
            if not isinstance(p, (int, float)):
                continue
            n = idx + 1
            ph_i = f"#{n}[i]"
            if ph_i in result:
                pos = result.find(ph_i)
                after = pos + len(ph_i)
                is_pct = after < len(result) and result[after] == '%'
                result = result.replace(ph_i, str(int(round(p * 100))) if is_pct else str(int(round(p))) if abs(p - round(p)) < 1e-9 else str(p))
            for fmt, mult, dec in [('[f1]', 100, 1), ('[f2]', 100, 2)]:
                tag = f"#{n}{fmt}"
                if tag in result:
                    result = result.replace(tag, f"{p*mult:.{dec}f}" if 0 < p <= 1 else f"{p:.{dec}f}")
            result = result.replace(f"#{n}", str(p))
    return strip_html(result)


def safe_name(s):
    s = re.sub(r'[<>:"/\\|?*#%]', "", s or "")
    return re.sub(r"\s+", " ", s).strip() or "Unknown"


def _write_icons_manifest(manifest):
    # committed manifest is LF with 1-space indent: keep both icon modes byte-stable
    with open(ICONS_MANIFEST, "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
        f.write("\n")


def _avatar_id(c):
    return (c.get("relics") or {}).get("avatar_id") or c.get("id")


# тФАтФА fandom helpers тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def fandom_parse(page_title):
    data = json.loads(fetch(f"{FANDOM_API}?action=parse&page={urllib.parse.quote(page_title)}&format=json"))
    html = data.get("parse", {}).get("text", {}).get("*", "")
    text = re.sub(r'<[^>]+>', '\n', html)
    text = re.sub(r'&#\d+;', '', text)
    text = re.sub(r'&[a-z]+;', ' ', text)
    return re.sub(r'\n{3,}', '\n\n', text).strip()


def fandom_parse_tables(page_title):
    data = json.loads(fetch(f"{FANDOM_API}?action=parse&page={urllib.parse.quote(page_title)}&format=json&prop=text"))
    html = data.get("parse", {}).get("text", {}).get("*", "")
    tables = []
    for table_match in re.finditer(r'<table[^>]*>(.*?)</table>', html, re.DOTALL):
        table_html = table_match.group(1)
        rows = re.findall(r'<tr[^>]*>(.*?)</tr>', table_html, re.DOTALL)
        if len(rows) < 2:
            continue
        headers = [re.sub(r'<[^>]+>', '', th).strip() for th in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', rows[0], re.DOTALL)]
        table_data = []
        for row in rows[1:]:
            cells = [re.sub(r'<[^>]+>', '', td).strip() for td in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', row, re.DOTALL)]
            if len(cells) == len(headers):
                table_data.append(dict(zip(headers, cells)))
        tables.append(table_data)
    return tables


# тФАтФА gameplay notes (fandom ability-table) тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def _notes_strip(s):
    if not s:
        return s
    s = re.sub(r'<style[\s\S]*?</style>', '', s)
    s = re.sub(r'<script[\s\S]*?</script>', '', s)
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = re.sub(r'</p>', '\n', s)
    s = re.sub(r'</li>', '\n', s)
    s = re.sub(r'</tr>', '\n', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = re.sub(r'&#0?39;', "'", s).replace('&quot;', '"').replace('&lt;', '<').replace('&gt;', '>')
    s = s.replace('&amp;', '&').replace('&#160;', ' ').replace('&#95;', '_')
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r'^\s+$', '', s, flags=re.M)
    return re.sub(r'\n{2,}', '\n', s).strip()


def _norm_name(n):
    return re.sub(r'\s+', ' ', _notes_strip(n)).strip()


def _ab_name(n):
    x = _norm_name(n)
    m = re.search(r' \((Blast|Single Target|AoE|Bounce|Support|Impair|Enhance|ST|ST Blast)\)$', x, re.I)
    return x[:m.start()] if m else x


def _notes_parse_page(title):
    j = json.loads(fetch(f"{FANDOM_API}?action=parse&page={urllib.parse.quote(title)}&format=json&prop=text"))
    return j['parse']['text']['*'] if j.get('parse') and j['parse'].get('text') else None


def _notes_ability_table(html):
    ab = html.find('id="Abilities"')
    if ab < 0:
        return []
    table_start = html.find('<table class="wikitable ability-table', ab)
    if table_start < 0:
        return []
    te = html.find('<h3><span class="mw-headline"', table_start + 10)
    table_end = te if te >= 0 else len(html)
    sec = html[table_start:table_end]
    rows, pos = [], 0
    while True:
        id_at = sec.find('<td id="Ability&#95;', pos)
        if id_at < 0:
            break
        src_at = sec.rfind('<td><span class="srw-icon', 0, id_at)
        m = re.search(r'<td><a[^>]*>([^<]*)</a></td>\s*<td><a href="/wiki/[^"]*" title="([^"]*)">', sec[src_at:id_at]) if src_at >= 0 else None
        if not m:
            pos = id_at + 1
            continue
        type_, name = _norm_name(m.group(1)), _ab_name(m.group(2))
        ctx_end = sec.find('<td id="Ability&#95;', id_at + 1)
        ctx = sec[id_at:ctx_end if ctx_end >= 0 else table_end]
        ul = ctx.find('</ul>')
        notes = None
        if ul >= 0:
            labels = re.findall(r'class="wds-tabs&#95;&#95;tab-label">([^<]*)<', ctx)
            gi = labels.index('Gameplay Notes') if 'Gameplay Notes' in labels else -1
            if gi >= 0:
                parts = ctx[ul + 5:].split('<div class="wds-tab')
                raw = parts[gi + 1] if gi + 1 < len(parts) else None
                if raw:
                    s = _notes_strip(re.sub(r'^&#95;&#95;content[^>]*>', '', raw))
                    notes = None if (s.startswith('s__tab') or 'tab-label' in s or not s) else s
        rows.append((type_, name, notes))
        pos = id_at + 1
    return rows


def _notes_page_title_for(c):
    name = c.get('name')
    if name == 'March 7th':
        b = next((s for s in c.get('skills', {}).values() if s.get('type_name') == 'Basic ATK'), None)
        return 'March 7th/Preservation' if b and _ab_name(b.get('name')) == 'Frigid Cold Arrow' else 'March 7th/The Hunt'
    if name and str(name).startswith('Silver Wolf LV'):
        return 'Silver Wolf LV.999'
    if name == '{NICKNAME}':
        u = next((s for s in c.get('skills', {}).values() if s.get('type_name') == 'Ultimate'), None)
        return {'Stardust Ace': 'Trailblazer', 'War-Flaming Lance': 'Trailblazer/Preservation',
                'All-Out Footlight Parade': 'Trailblazer/Harmony', 'Together, Mem!': 'Trailblazer/Remembrance'
                }.get(_ab_name(u['name']) if u and u.get('name') else '', 'Trailblazer/Elation')
    return name


def _apply_notes(char):
    title = _notes_page_title_for(char)
    html = _notes_parse_page(title)
    if not html or 'id="Abilities"' not in html or 'ability-table' not in html:
        return 0
    rows = _notes_ability_table(html)
    if not rows:
        return 0

    def find_row(t, nm):
        cands = [r for r in rows if r[0] == t and r[1] == nm]
        return (sorted(cands, key=lambda r: 1 if r[2] else 0, reverse=True) or [None])[0]

    def row_by_name(nm):
        cands = [r for r in rows if r[1] == nm]
        return (sorted(cands, key=lambda r: 1 if r[2] else 0, reverse=True) or [None])[0]

    cnt = 0

    def assign(s):
        nonlocal cnt
        if not s or s.get('notes') or not s.get('type_name'):
            return
        r = find_row(s['type_name'], _ab_name(s.get('name'))) or row_by_name(_ab_name(s.get('name')))
        if r and r[2]:
            s['notes'] = r[2]
            cnt += 1

    mem = (char.get('memosprite') or {})
    mem_skills = mem.get('skills') if isinstance(mem, dict) and isinstance(mem.get('skills'), dict) else {}
    for s in list(char.get('skills', {}).values()) + list(mem_skills.values()):
        assign(s)
    return cnt


# тФАтФА skill tags (nanoka `extra` keyword chips: Summon, Action Advance, Territory, тАж) тФАтФА

def _tag_list(extra):
    return [{'id': int(tid), 'name': t.get('name', ''), 'desc': strip_html(t.get('desc', ''))}
            for tid, t in (extra or {}).items() if isinstance(t, dict) and t.get('name')]


def _put_tags(obj, extra):
    tags = _tag_list(extra)
    if tags:
        obj['tags'] = tags
    else:
        obj.pop('tags', None)
    return 1 if tags else 0


def compact_tags(char):
    """Dedupe repeated tag objects into char.tag_defs + tag id refs (no info loss)."""
    defs = {}

    def walk(obj):
        if isinstance(obj, dict):
            tags = obj.get('tags')
            if isinstance(tags, list) and tags:
                ids = []
                for t in tags:
                    if isinstance(t, dict) and 'id' in t:
                        tid = int(t['id'])
                        defs.setdefault(tid, {
                            'id': tid,
                            'name': t.get('name', ''),
                            'desc': t.get('desc', ''),
                        })
                        ids.append(tid)
                    elif isinstance(t, (int, str)) and str(t).isdigit():
                        ids.append(int(t))
                obj['tags'] = ids if ids else None
                if not obj['tags']:
                    obj.pop('tags', None)
            for v in obj.values():
                walk(v)
        elif isinstance(obj, list):
            for it in obj:
                walk(it)

    walk(char)
    if defs:
        char['tag_defs'] = [defs[k] for k in sorted(defs)]
    else:
        char.pop('tag_defs', None)


# тФАтФА characters тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

TARGET_LEVELS = [10, 20, 30, 40, 50, 60, 70, 80]
CHAR_PATH_MAP = {'Warrior': 'Destruction', 'Rogue': 'The Hunt', 'Mage': 'Erudition', 'Shaman': 'Harmony',
                 'Warlock': 'Nihility', 'Knight': 'Preservation', 'Priest': 'Abundance',
                 'Memory': 'Remembrance', 'Elation': 'Elation'}
PROP = {
    "AttackAddedRatio": "ATK%", "DefenceAddedRatio": "DEF%", "HPAddedRatio": "HP%",
    "SpeedDelta": "SPD", "CriticalChanceBase": "CRIT Rate", "CriticalDamageBase": "CRIT DMG",
    "StatusProbabilityBase": "Effect Hit Rate", "StatusResistanceBase": "Effect RES",
    "BreakDamageAddedRatioBase": "Break Effect", "HealRatioBase": "Outgoing Healing",
    "SPRatioBase": "Energy Regen", "AttackDelta": "ATK Flat",
    "FireAddedRatio": "Fire DMG", "IceAddedRatio": "Ice DMG", "ThunderAddedRatio": "Lightning DMG",
    "WindAddedRatio": "Wind DMG", "QuantumAddedRatio": "Quantum DMG", "ImaginaryAddedRatio": "Imaginary DMG",
    "PhysicalAddedRatio": "Physical DMG",
}
SLOT = {"BODY": "body", "FOOT": "foot", "NECK": "neck", "OBJECT": "object"}


def _tier_idx(L):
    return 0 if L <= 20 else (L - 20 + 9) // 10


def compute_byLevel(stats):
    result = {}
    for lvl in TARGET_LEVELS:
        t = stats.get(str(_tier_idx(lvl)))
        if not t:
            continue
        result[str(lvl)] = {
            'hp': int(t['hp_base'] + t['hp_add'] * (lvl - 1)),
            'atk': int(t['attack_base'] + t['attack_add'] * (lvl - 1)),
            'def': int(t['defence_base'] + t['defence_add'] * (lvl - 1)),
            'spd': t['speed_base'],
        }
    return result


def clean_skill(skill):
    cleaned = {}
    for lid, lvl in (skill.get('level') or {}).items():
        cleaned[lid] = {'params': lvl.get('param_list', [])}
    # `desc` is null for sub-skills that only publish `simple_desc` (e.g. Top Loot Box gifts);
    # keep the short description as a field and fall back to it so no skill is left blank.
    raw_desc = skill.get('desc')
    simple_desc = skill.get('simple_desc')
    desc = strip_html(raw_desc if raw_desc else (simple_desc or ''))
    out = {'id': skill.get('id'), 'name': skill.get('name'),
           'type_name': skill.get('type_name'),
           'desc': desc,
           'sp_base': skill.get('sp_base'),
           'bp_need': skill.get('bp_need'), 'bp_add': skill.get('bp_add'), 'levels': cleaned}
    if simple_desc:
        simple = strip_html(simple_desc)
        if simple and simple != desc:
            out['simple_desc'] = simple
    stance = skill.get('show_stance_list')
    if stance and any(v for v in stance):
        out['show_stance_list'] = stance
    _put_tags(out, skill.get('extra'))
    return out


def clean_memosprite(mem):
    if not mem or not mem.get('skills'):
        return None
    for sk in mem['skills'].values():
        if isinstance(sk, dict):
            sk.pop('type', None)
            sk.pop('tag', None)
            _put_tags(sk, sk.pop('extra', None))
    return mem


def enrich_names():
    chars = json.load(open(CHAR_PATH, encoding='utf8'))
    char_by_id = {}
    for c in chars:
        aid = (c.get('relics') or {}).get('avatar_id')
        if aid is not None:
            char_by_id[str(aid)] = c.get('name') or str(aid)
    lc_map = json.load(open(os.path.join(DATA_DIR, 'lightcones.json'), encoding='utf8'))
    rs_map = json.load(open(os.path.join(DATA_DIR, 'relicsets.json'), encoding='utf8'))

    def rs_name(i): return (rs_map.get(str(i)) or {}).get('name') or str(i)
    def lc_name(i): return (lc_map.get(str(i)) or {}).get('name') or str(i)
    def char_name(i): return char_by_id.get(str(i), str(i))

    for c in chars:
        r = c.get('relics')
        if r and ('set4_id_list' in r or 'property_list' in r):
            r['set4'] = [rs_name(i) for i in r.get('set4_id_list', [])]
            r['set2'] = [rs_name(i) for i in r.get('set2_id_list', [])]
            r['main'] = [{'slot': SLOT.get(p.get('relic_type'), p.get('relic_type')),
                          'stat': PROP.get(p.get('property_type'), p.get('property_type'))}
                         for p in r.get('property_list', [])]
            r['subs'] = [PROP.get(p, p) for p in r.get('sub_affix_property_list', [])]
            for k in ('set4_id_list', 'set2_id_list', 'set4_names', 'set2_names',
                      'sub_affix_property_list', 'sub_affix_names', 'score_rank_list',
                      'property_list', 'property_list3', 'property_list4',
                      'property_list5', 'property_list6'):
                r.pop(k, None)
        if isinstance(c.get('lightcones'), list) and any(isinstance(i, int) for i in c['lightcones']):
            c['lightcones'] = [lc_name(i) for i in c['lightcones']]
        # teams: names-only, backup alt per slot (idempotent тАФ skips reshaped records)
        new_teams = []
        for t in c.get('teams') or []:
            ml = t.get('member_list')
            if not ml:
                if t.get('list'):
                    new_teams.append(t)
                continue
            seen, members = set(), []
            for mid in ml:
                if mid in seen:
                    continue
                seen.add(mid)
                members.append(char_name(mid))
            alt = []
            for slot_idx in range(len(ml)):
                bkey = f'backup_list{slot_idx+1}'
                alts = []
                for bid in t.get(bkey) or []:
                    if bid in seen:
                        continue
                    aname = char_name(bid)
                    if aname not in alts:
                        alts.append(aname)
                alt.append(alts)
            entry = {'list': members}
            if any(alt):
                entry['alt'] = alt
            new_teams.append(entry)
        c['teams'] = new_teams

    write_chars(chars)
    print(f'Enriched names ({len(chars)} chars, teams=names-only)')


def fetch_chars(only=None, notes=True, enrich=True):
    base = nanoka_base()
    chars_base = json.loads(fetch(f'{base}/character.json'))
    print(f'Fetching {len(chars_base)} characters...')
    if only:
        def _keep(cid, info):
            return cid in only or (info.get('en') or '').lower() in only
        chars_base = {cid: i for cid, i in chars_base.items() if _keep(cid, i)}
        if not chars_base:
            print('Error: --only matched no characters.'); sys.exit(1)
        print(f'  (--only: {len(chars_base)} chars)')

    all_chars = []
    for i, (cid, info) in enumerate(chars_base.items()):
        name = info.get('en', cid)
        print(f'  [{i+1}/{len(chars_base)}] {name}...', end=' ', flush=True)
        try:
            d = json.loads(fetch(f'{base}/en/character/{cid}.json'))
            enhanced_data = d.get('enhanced') or None
            if enhanced_data and not any(rd.get('skills') for rd in enhanced_data.values()):
                enhanced_data = None
            # skill trees тЖТ stat_bonus + bonus_abilities (use enhanced if available)
            source_trees = d.get('skill_trees', {})
            if enhanced_data:
                for rank_data in enhanced_data.values():
                    est = rank_data.get('skill_trees')
                    if est:
                        source_trees = est
                        break
            stat_bonus, bonus_abilities = {}, []
            for tid, nodes in source_trees.items():
                for nid, node in nodes.items():
                    pt = node.get('point_type')
                    if pt == 1:
                        for s in node.get('status_add_list', []):
                            prop = s.get('property_type', '')
                            stat_bonus[prop] = stat_bonus.get(prop, 0) + s.get('value', 0)
                    elif pt == 3:
                        ba = {'name': node.get('point_name', ''),
                              'desc': resolve_params(node.get('point_desc', ''), node.get('param_list', []))}
                        _put_tags(ba, node.get('extra'))
                        bonus_abilities.append(ba)
            stat_bonus_list = [{'property': k, 'value': round(v, 6)} for k, v in sorted(stat_bonus.items())]
            # Exclusive effect ("McAwolfee 999" etc.): `unique` is keyed by the owning skill id.
            exclusive_effects = []
            for uid, ue in (d.get('unique') or {}).items():
                if not isinstance(ue, dict):
                    continue
                eff = {'id': int(uid) if str(uid).isdigit() else uid,
                       'name': strip_html(ue.get('name', '')),
                       'tag': ue.get('tag'),
                       'desc': strip_html(resolve_params(ue.get('desc', '') or '', ue.get('param') or [])),
                       'exclusive': bool(ue.get('exclusive'))}
                _put_tags(eff, ue.get('extra'))
                exclusive_effects.append(eff)
            source_skills = {}
            if enhanced_data:
                for rd in enhanced_data.values():
                    for sid, sk in (rd.get('skills') or {}).items():
                        source_skills[sid] = sk
            else:
                source_skills = d.get('skills', {})
            skills = {sid: clean_skill(s) for sid, s in source_skills.items()}
            memosprite = clean_memosprite(d.get('memosprite') or None)
            source_ranks = d.get('ranks', {})
            if enhanced_data:
                for rd in enhanced_data.values():
                    erh = rd.get('ranks')
                    if erh:
                        source_ranks = erh
                        break
            ranks = {}
            for rid, rank in source_ranks.items():
                rk = {'id': rank.get('id'), 'name': rank.get('name'),
                      'desc': resolve_params(rank.get('desc', ''), rank.get('param_list', [])),
                      'param_list': rank.get('param_list', [])}
                _put_tags(rk, rank.get('extra'))
                ranks[rid] = rk
            char = {
                'id': d.get('id'), 'name': d.get('name'), 'rarity': d.get('rarity'),
                'base_type': CHAR_PATH_MAP.get(d.get('base_type'), d.get('base_type')),
                'damage_type': d.get('damage_type'), 'sp_need': d.get('sp_need'),
                'skills': skills, 'ranks': ranks,
                'stat_bonus': stat_bonus_list,
                'bonus_abilities': bonus_abilities, 'byLevel': compute_byLevel(d.get('stats') or {}),
            }
            names = d.get('names')
            if names:
                char['names'] = names
            if memosprite:
                char['memosprite'] = memosprite
            relics = d.get('relics')
            if relics:
                char['relics'] = relics
            lightcones = d.get('lightcones')
            if lightcones:
                char['lightcones'] = lightcones
            teams = d.get('teams')
            if teams:
                char['teams'] = teams
            if exclusive_effects:
                char['exclusive_effects'] = exclusive_effects
            if d.get('ex_ranks'):
                char['ex_ranks'] = d.get('ex_ranks')
            note_count = 0
            if notes:
                try:
                    note_count = _apply_notes(char)
                except Exception as ne:
                    print(f'notes FAIL: {ne}')
            reorder_char(char)
            all_chars.append(char)
            print(f'ok (+{note_count} notes)')
        except Exception as e:
            print(f'FAIL: {e}')
        time.sleep(0.15)

    if only and os.path.exists(CHAR_PATH):
        existing = json.load(open(CHAR_PATH, encoding='utf8'))
        fetched = {_avatar_id(c): c for c in all_chars}
        merged = [fetched.pop(_avatar_id(c), c) for c in existing]
        merged.extend(fetched.values())
        print(f'Merged --only results ({len(all_chars)} fetched, {len(existing)} existing)')
        all_chars = merged

    os.makedirs(DATA_DIR, exist_ok=True)
    write_chars(all_chars)
    print(f'Saved {len(all_chars)} characters')

    if not only:
        fetch_lightcones()
        fetch_relicsets()

    if enrich:
        # after light cones / relic sets so freshly fetched ids resolve to display names
        enrich_names()
    else:
        print('--no-enrich: skipping enrichment')


def refresh_tags(only=None):
    """Refresh only the nanoka `extra` tags of an existing characters.json."""
    base = nanoka_base()
    if not os.path.exists(CHAR_PATH):
        print(f'Error: {CHAR_PATH} not found'); sys.exit(1)
    chars = json.load(open(CHAR_PATH, encoding='utf8'))
    total = 0
    for c in chars:
        cid = str((c.get('relics') or {}).get('avatar_id') or '')
        if not cid:
            print(f'  skip {c.get("name")}: no avatar_id'); continue
        if only and cid not in only and (c.get('name') or '').lower() not in only:
            continue
        print(f'  {c.get("name")}...', end=' ', flush=True)
        d = json.loads(fetch(f'{base}/en/character/{cid}.json'))
        src_skills = dict(d.get('skills') or {})
        src_ranks = dict(d.get('ranks') or {})
        src_trees = dict(d.get('skill_trees') or {})
        src_mem = dict((d.get('memosprite') or {}).get('skills') or {})
        for rd in (d.get('enhanced') or {}).values():
            src_skills.update(rd.get('skills') or {})
            src_ranks.update(rd.get('ranks') or {})
            if rd.get('skill_trees'):
                src_trees = rd['skill_trees']
        cnt = 0
        for sid, sk in (c.get('skills') or {}).items():
            cnt += _put_tags(sk, (src_skills.get(sid) or {}).get('extra'))
        for rid, rk in (c.get('ranks') or {}).items():
            cnt += _put_tags(rk, (src_ranks.get(rid) or {}).get('extra'))
        for sid, sk in ((c.get('memosprite') or {}).get('skills') or {}).items():
            if isinstance(sk, dict):
                cnt += _put_tags(sk, sk.pop('extra', None) or (src_mem.get(sid) or {}).get('extra'))
        extra_by_name = {}
        for nodes in src_trees.values():
            for node in nodes.values():
                if node.get('point_type') == 3:
                    extra_by_name[node.get('point_name')] = node.get('extra')
        for b in c.get('bonus_abilities') or []:
            cnt += _put_tags(b, extra_by_name.get(b.get('name')))
        compact_tags(c)
        total += cnt
        print(f'ok ({cnt} tagged)')
        time.sleep(0.15)
    write_chars(chars)
    print(f'Saved tags for {len(chars)} characters ({total} tagged objects)')


SKILL_KEYS = ('id', 'name', 'type_name', 'desc', 'simple_desc', 'sp_base', 'bp_need', 'bp_add', 'show_stance_list', 'levels', 'notes', 'tags')
RANK_KEYS = ('id', 'name', 'desc', 'param_list', 'tags')
EXTRA_ABILITY_KEYS = ('name', 'desc', 'tags')
EXCLUSIVE_KEYS = ('id', 'name', 'tag', 'desc', 'exclusive', 'tags')


def _ordered(d, keys):
    out = {k: d[k] for k in keys if k in d}
    for k, v in d.items():
        if k not in out:
            out[k] = v
    return out


def _inline_json(v):
    """One-line JSON for scalar arrays (and single-key wrappers around them), else None."""
    if isinstance(v, list):
        if all(not isinstance(x, (dict, list)) for x in v):
            return json.dumps(v, ensure_ascii=False, separators=(', ', ': '))
        return None
    if isinstance(v, dict) and len(v) == 1:
        k, val = next(iter(v.items()))
        sub = _inline_json(val)
        if sub is not None:
            return '{' + json.dumps(k, ensure_ascii=False) + ': ' + sub + '}'
    return None


def _dump_json(v, level=0, step=2):
    pad = ' ' * (level * step)
    inner = ' ' * ((level + 1) * step)
    inline = _inline_json(v)
    if inline is not None:
        return inline
    if isinstance(v, dict):
        if not v:
            return '{}'
        items = [inner + json.dumps(k, ensure_ascii=False) + ': ' + _dump_json(val, level + 1, step)
                 for k, val in v.items()]
        return '{\n' + ',\n'.join(items) + '\n' + pad + '}'
    if isinstance(v, list):
        if not v:
            return '[]'
        items = [inner + _dump_json(x, level + 1, step) for x in v]
        return '[\n' + ',\n'.join(items) + '\n' + pad + ']'
    return json.dumps(v, ensure_ascii=False)


def write_chars(chars):
    """Pretty JSON with scalar arrays kept on one line (skill level params)."""
    with open(CHAR_PATH, 'w', encoding='utf-8', newline='\n') as f:
        f.write(_dump_json(chars))


def _ordered_tail(d):
    """Keep source order but put notes/tags last (memosprite skills carry raw fields)."""
    out = {k: v for k, v in d.items() if k not in ('notes', 'tags')}
    for k in ('notes', 'tags'):
        if k in d:
            out[k] = d[k]
    return out


def _compact_levels(s):
    """Rewrite a raw skill level table to the committed shape:
    `{level: {n: {level, param_list}}}` -> `{levels: {n: {params: [...]}}}` (key keeps its place)."""
    lv = s.get('level')
    if not isinstance(lv, dict):
        return s
    out = {}
    for k, v in s.items():
        if k == 'level':
            out['levels'] = {lk: {'params': lv2.get('params') or lv2.get('param_list') or []}
                             for lk, lv2 in lv.items()}
        else:
            out[k] = v
    return out


def reorder_char(c):
    """Stable key order, so a regeneration without data changes produces no diff."""
    for k, s in list((c.get('skills') or {}).items()):
        (c['skills'])[k] = _compact_levels(s)
    c['skills'] = {k: _ordered(s, SKILL_KEYS) for k, s in (c.get('skills') or {}).items()}
    c['ranks'] = {k: _ordered(r, RANK_KEYS) for k, r in (c.get('ranks') or {}).items()}
    c['bonus_abilities'] = [_ordered(b, EXTRA_ABILITY_KEYS) for b in (c.get('bonus_abilities') or [])]
    if c.get('exclusive_effects'):
        c['exclusive_effects'] = [_ordered(x, EXCLUSIVE_KEYS) for x in c['exclusive_effects']]
    mem = c.get('memosprite') or {}
    if mem.get('skills'):
        for k, s in list(mem['skills'].items()):
            mem['skills'][k] = _compact_levels(s)
        mem['skills'] = {k: _ordered_tail(s) for k, s in mem['skills'].items()}
    compact_tags(c)
    if 'tag_defs' in c:
        td = c.pop('tag_defs')
        c['tag_defs'] = td


def clean_raw_enums():
    """Drop raw source enums (`type`, `tag`) from an existing characters.json (offline)."""
    chars = json.load(open(CHAR_PATH, encoding='utf8'))
    dropped = 0
    for c in chars:
        for s in (c.get('skills') or {}).values():
            dropped += 'type' in s
            dropped += 'tag' in s
            s.pop('type', None)
            s.pop('tag', None)
        for s in ((c.get('memosprite') or {}).get('skills') or {}).values():
            if isinstance(s, dict):
                dropped += 'type' in s
                dropped += 'tag' in s
                s.pop('type', None)
                s.pop('tag', None)
        reorder_char(c)
    write_chars(chars)
    print(f'Dropped {dropped} raw skill enum fields; type_name and tags kept')


# тФАтФА light cones / relic sets тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def fetch_lightcones():
    base = nanoka_base()
    print('\n=== Light Cones ===')
    lc_base = json.loads(fetch(f'{base}/lightcone.json'))
    first_lid = next(iter(lc_base))
    try:
        json.loads(fetch(f'{base}/en/lightcone/{first_lid}.json'))
        has_lc_detail = True
    except Exception:
        has_lc_detail = False
    if has_lc_detail and lc_base:
        print(f'Total: {len(lc_base)}')
        lightcones = {}
        for i, (lid, info) in enumerate(lc_base.items()):
            nm = info.get('name') or info.get('en', lid)
            if i % 20 == 0:
                print(f'  [{i+1}/{len(lc_base)}] {nm}...', end=' ', flush=True)
            try:
                det = json.loads(fetch(f'{base}/en/lightcone/{lid}.json'))
                lightcones[lid] = {
                    'id': lid, 'name': det.get('name', nm),
                    'rarity': det.get('rarity', info.get('rank', '')),
                    'base_type': det.get('base_type', info.get('baseType', '')),
                    'names': {k: info.get(k, '') for k in ('en', 'zh', 'ja', 'ko')},
                    'refinements': det.get('refinements', {}),
                    'stats': det.get('stats', []),
                    'desc': det.get('desc', ''),
                }
                if i % 20 == 0:
                    print('ok')
            except Exception as e:
                if i % 20 == 0:
                    print(f'FAIL: {e}')
                lightcones[lid] = {'id': lid, 'name': nm, 'rarity': info.get('rank', ''),
                                   'base_type': info.get('baseType', ''),
                                   'names': {k: info.get(k, '') for k in ('en', 'zh', 'ja', 'ko')}}
            time.sleep(0.15)
        for lc in lightcones.values():
            if lc.get('base_type') in CHAR_PATH_MAP:
                lc['base_type'] = CHAR_PATH_MAP[lc['base_type']]
            if lc.get('desc'):
                lc['desc'] = strip_html(lc['desc'])
            refs = lc.get('refinements')
            if isinstance(refs, dict):
                if refs.get('desc'):
                    refs['desc'] = strip_html(refs['desc'])
                for ref in (refs.get('level') or {}).values():
                    if isinstance(ref, dict) and ref.get('desc'):
                        ref['desc'] = strip_html(ref['desc'])
            for s in lc.get('stats', []):
                s.pop('promotion_cost_list', None)
        with open(os.path.join(DATA_DIR, 'lightcones.json'), 'w', encoding='utf-8') as f:
            json.dump(lightcones, f, indent=2, ensure_ascii=False)
        print(f'Saved {len(lightcones)} light cones')
    else:
        print('Detail/bulk endpoints unavailable тАФ keeping existing data/lightcones.json')


def fetch_relicsets():
    base = nanoka_base()
    print('\n=== Relic Sets ===')
    rs_base = json.loads(fetch(f'{base}/relicset.json'))
    first_rid = next(iter(rs_base))
    try:
        json.loads(fetch(f'{base}/en/relicset/{first_rid}.json'))
        has_rs_detail = True
    except Exception:
        has_rs_detail = False
    if has_rs_detail and rs_base:
        print(f'Total: {len(rs_base)}')
        relicsets = {}
        for i, (rid, info) in enumerate(rs_base.items()):
            nm = info.get('name') or info.get('en', rid)
            try:
                det = json.loads(fetch(f'{base}/en/relicset/{rid}.json'))
                relicsets[rid] = {'id': rid, 'name': det.get('name', nm),
                                  'names': {k: info.get(k, '') for k in ('en', 'zh', 'ja', 'ko')},
                                  'icon': info.get('icon', ''), 'parts': det.get('parts', {}),
                                  'set_bonuses': det.get('require_num', {})}
                print(f'  ok: {nm}')
            except Exception as e:
                print(f'  FAIL: {e}')
                relicsets[rid] = {'id': rid, 'name': nm,
                                  'names': {k: info.get(k, '') for k in ('en', 'zh', 'ja', 'ko')},
                                  'icon': info.get('icon', ''), 'set_bonuses': info.get('set', {})}
            time.sleep(0.15)
        with open(os.path.join(DATA_DIR, 'relicsets.json'), 'w', encoding='utf-8') as f:
            json.dump(relicsets, f, indent=2, ensure_ascii=False)
        print(f'Saved {len(relicsets)} relic sets')
    else:
        print('Detail/bulk endpoints unavailable тАФ keeping existing data/relicsets.json')


# тФАтФА fandom combat mechanics + relic stats тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def fetch_combat():
    os.makedirs(COMBAT_DIR, exist_ok=True)
    os.makedirs(DATA_DIR, exist_ok=True)
    print('=== Combat Mechanics (fandom) ===')
    cat_data = json.loads(fetch(f'{FANDOM_API}?action=query&list=categorymembers&cmtitle=Category:Combat&cmlimit=100&format=json'))
    members = [m for m in cat_data['query']['categorymembers'] if m['ns'] == 0]
    print(f'Found {len(members)} combat articles')
    combat_data = {}
    for i, m in enumerate(members):
        title = m['title']
        print(f'  [{i+1}/{len(members)}] {title} ...', end=' ', flush=True)
        try:
            text = fandom_parse(title)
            tables = fandom_parse_tables(title)
            combat_data[title] = {'text': text, 'tables': tables}
            with open(os.path.join(COMBAT_DIR, f"{title.replace('/', '_').replace(':', '_')}.txt"), 'w', encoding='utf-8') as f:
                f.write(text)
            print(f'ok ({len(text)} chars, {len(tables)} tables)')
        except Exception as e:
            print(f'FAIL: {e}')
        time.sleep(0.3)
    with open(os.path.join(DATA_DIR, 'combat_mechanics.json'), 'w', encoding='utf-8') as f:
        json.dump(combat_data, f, indent=2, ensure_ascii=False)

    print('=== Relic/Stats (fandom) ===')
    relic_stats_text = fandom_parse('Relic/Stats')
    relic_stats_tables = fandom_parse_tables('Relic/Stats')
    with open(os.path.join(DATA_DIR, 'relic_stats.txt'), 'w', encoding='utf-8') as f:
        f.write(relic_stats_text)
    with open(os.path.join(DATA_DIR, 'relic_stats.json'), 'w', encoding='utf-8') as f:
        json.dump({'text': relic_stats_text, 'tables': relic_stats_tables}, f, indent=2, ensure_ascii=False)
    print(f'  Relic/Stats: {len(relic_stats_text)} chars, {len(relic_stats_tables)} tables')
    relic_general_text = fandom_parse('Relic')
    with open(os.path.join(DATA_DIR, 'relic_general.txt'), 'w', encoding='utf-8') as f:
        f.write(relic_general_text)
    print(f'  Relic: {len(relic_general_text)} chars')


# тФАтФА hit splits (fandom ability subpages) тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

HIT_KITS = [
    ("seele", "Seele"), ("jingyuan", "Jing_Yuan"), ("firefly", "Firefly"), ("bronya", "Bronya"),
    ("pela", "Pela"), ("guinaifen", "Guinaifen"), ("sparkle", "Sparkle"), ("gallagher", "Gallagher"),
    ("huohuo", "Huohuo"), ("march7th", "March_7th_(Imaginary)"), ("danheng", "Dan_Heng"),
    ("himeko", "Himeko"), ("welt", "Welt"), ("kafka", "Kafka"), ("silverwolf", "Silver_Wolf"),
    ("luocha", "Luocha"), ("yukong", "Yukong"), ("blade", "Blade"), ("luka", "Luka"),
    ("danhengil", "Dan_Heng_Imbibitor_Lunae"), ("fuxuan", "Fu_Xuan"), ("lynx", "Lynx"),
    ("topaz", "Topaz_and_Numby"), ("jingliu", "Jingliu"), ("tingyun", "Tingyun"),
]
HIT_SLOTS = ["basic", "skill", "ult", "talent"]
HIT_SLOT_KEY = {"Basic ATK": "basic", "Skill": "skill", "Ultimate": "ult", "Talent": "talent"}
HIT_TYPE_MAP = {"single target": "single", "aoe": "aoe", "blast": "blast",
                "bounce": "bounce", "fan": "aoe", "all allies": "allies"}


def _hit_fetch(page):
    url = f"{FANDOM_API}?format=json&formatversion=2&action=parse&page={urllib.parse.quote(page)}&prop=text"
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _hit_plain(text_html):
    txt = re.sub(r"<[^>]+>", " ", text_html)
    return re.sub(r"\s+", " ", txt)


def _parse_ability_page(page):
    try:
        d = _hit_fetch(page)
    except Exception as e:
        return None, None, str(e)
    text = d["parse"]["text"]
    text = text if isinstance(text, str) else text.get("*", "")
    txt = _hit_plain(text)
    tag = None
    tm = re.search(r"Tag\s*\n\s*(Single Target|AoE|Blast|Bounce|Fan|All allies|Self)", txt)
    if tm:
        tag = HIT_TYPE_MAP.get(tm.group(1).lower(), "single")
    hits, dist = 1, None
    hm = re.search(r"Hit Split([^\n]*\|)", txt)
    if hm:
        cells = re.findall(r"\|\s*(\d+(?:\.\d+)?)\s*%", hm.group(1))
        if cells:
            hits, dist = len(cells), [int(x) for x in cells]
    return tag, {"hits": hits, "dist": dist}, None


def _parse_char_page(page):
    try:
        d = _hit_fetch(page)
    except Exception as e:
        return None, str(e)
    text = d["parse"]["text"]
    text = text if isinstance(text, str) else text.get("*", "")
    txt = _hit_plain(text)
    out = {}
    for m in re.finditer(r"\*\*(Basic ATK|Skill|Ultimate|Talent)\*\*", txt):
        slot = HIT_SLOT_KEY[m.group(1)]
        if slot in out:
            continue
        tail = txt[m.end(): m.end() + 400]
        am = re.search(r"Ability\s+([A-Z0-9][A-Za-z0-9'()._ ,:&\-]{1,80}?)(?=\s{2,}|\|)", tail)
        if am:
            out[slot] = am.group(1).strip()
    return out, None


def fetch_hits():
    os.makedirs(DATA_DIR, exist_ok=True)
    results, multi = {}, []
    for i, (kid, page) in enumerate(HIT_KITS):
        print(f"[{i+1}/{len(HIT_KITS)}] {kid} ({page}) ...", end=" ", flush=True)
        links, err = _parse_char_page(page)
        if links is None:
            print(f"FAIL char: {err}")
            results[kid] = {"error": err}
            continue
        abilities, ok = {}, 0
        for slot in HIT_SLOTS:
            title = links.get(slot)
            tag, hitinfo, hlerr = _parse_ability_page(title) if title else (None, None, f"no link for {slot}")
            if hlerr:
                continue
            abilities[slot] = {"type": tag or "single", "hits": hitinfo["hits"], "dist": hitinfo["dist"]}
            ok += 1
            if hitinfo["hits"] > 1:
                multi.append(f"{kid}.{slot}: {hitinfo['hits']} hits ({', '.join(map(str, hitinfo['dist']))}) [{tag}]")
        print(f"ok  {ok}/4 mapped")
        results[kid] = {"name": next(p for k, p in HIT_KITS if k == kid), "abilities": abilities}
        time.sleep(0.15)
    print("\n== multi-hit abilities (hits > 1) ==")
    for line in multi:
        print(" ", line)
    with open(os.path.join(DATA_DIR, 'skill_hits.json'), 'w', encoding='utf-8') as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    print('\nsaved data/skill_hits.json')


# тФАтФА icons (eidolons + status effects) тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def _norm_name_simple(s):
    s = re.sub(r"<[^>]+>", "", s or "")
    return re.sub(r"[^a-z0-9]+", "", s.lower())


def _write_icon_png(rel_file, url, force, headers=UA):
    from PIL import Image
    out = os.path.join(ICONS_ROOT, rel_file)
    if not force and os.path.exists(out) and os.path.getsize(out) > 0:
        return "skip"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    raw = fetch(url, binary=True, headers=headers) if url else None
    if raw:
        try:
            Image.open(io.BytesIO(raw)).convert("RGBA").save(out, "PNG")
            return "ok"
        except Exception:
            pass
    with open(os.path.join(ICONS_ROOT, "stats", "Eidolon.png"), "rb") as f:
        generic = f.read()
    with open(out, "wb") as f:
        f.write(generic)
    return "generic"


def fetch_eidolon_icons(force=False):
    manifest = json.load(open(ICONS_MANIFEST, encoding="utf-8"))
    chars = json.load(open(CHAR_PATH, encoding="utf-8"))
    by_norm = {_norm_name_simple(c.get("name", "")): c for c in chars if c.get("name")}

    def raw_for(name):
        if name.startswith("Trailblazer ("):
            path = name[len("Trailblazer ("):-1]
            return next((c for c in chars if c.get("name") == "{NICKNAME}" and c.get("base_type") == path), None)
        n = _norm_name_simple(name)
        if n in by_norm:
            return by_norm[n]
        cands = [(k, v) for k, v in by_norm.items() if k.startswith(n) or n.startswith(k)]
        if not cands:
            cands = [(k, v) for k, v in by_norm.items() if n in k or k in n]
        return sorted(cands, key=lambda kv: abs(len(kv[0]) - len(n)))[0][1] if cands else None

    base = f"{nanoka_base()}/en/character"
    icons_base = "https://static.nanoka.cc/assets/hsr/skillicons"

    grouped = {}
    for it in manifest["eidolons"]["icons"]:
        grouped.setdefault(it.get("character") or "?", []).append(it)
    # new raw characters not present in the committed manifest get a six-entry group
    for c in chars:
        name = c.get("name") or ""
        if name == "{NICKNAME}":
            continue
        if not any(_norm_name_simple(it.get("character", "")) == _norm_name_simple(name)
                   for it in manifest["eidolons"]["icons"]):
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
        data = fetch(f"{base}/{avatar}.json", binary=True)
        if not data:
            print(f"  !! no nanoka data for {character} ({avatar})")
            counts["fail"] += max(6, len(entries))
            continue
        detail = json.loads(data)
        ranks = detail.get("ranks") or {}
        if not entries:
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
            result = _write_icon_png(it["file"], url, force)
            counts[result] += 1
            if done % 50 == 0:
                print(f"  [{done}/{total}] {character} E{n}: {result}")
        for idx, rank in (detail.get("ex_ranks") or {}).items():
            icon = rank.get("icon") or ""
            n = int((re.search(r"ExRank(\d+)", icon) or [None, str(idx) or "1"])[1])
            nm = safe_name(rank.get("name") or f"EX{n}")
            rel = f"eidolons/{safe_name(character)}/EX{n}_{nm}.png"
            url = f"{icons_base}/{icon[:-4]}.webp" if icon.lower().endswith(".png") else (f"{icons_base}/{icon}.webp" if icon else None)
            result = _write_icon_png(rel, url, force)
            counts[result] += 1
            ex_entries.append({"file": rel, "name": rank.get("name") or nm, "character": character})

    if ex_entries:
        manifest["exEidolons"] = {"label": "EX Eidolons", "count": len(ex_entries), "icons": ex_entries}
    manifest["eidolons"]["count"] = len(manifest["eidolons"]["icons"])
    _write_icons_manifest(manifest)
    print(f"done: {counts['ok']} downloaded, {counts['generic']} generic (E3/E5), "
          f"{counts['skip']} existing, {counts['fail']} failed; EX {len(ex_entries)}")


def _fandom_image_url(title):
    q = urllib.parse.urlencode({"action": "query", "titles": title, "prop": "imageinfo",
                                "iiprop": "url", "format": "json"})
    raw = fetch(f"{FANDOM_API}?{q}", binary=True, headers=UA_BOT)
    if not raw:
        return None
    try:
        pages = json.loads(raw).get("query", {}).get("pages", {})
        for page in pages.values():
            info = page.get("imageinfo") or []
            if info and info[0].get("url"):
                return info[0]["url"]
    except Exception:
        return None
    return None


def _is_generic_icon(rel_file):
    generic = os.path.join(ICONS_ROOT, "stats", "Eidolon.png")
    path = os.path.join(ICONS_ROOT, rel_file)
    if not os.path.exists(path):
        return False
    with open(path, "rb") as a, open(generic, "rb") as b:
        return a.read() == b.read()


def fetch_ability_icons(force=False):
    """Ability icons into public/icons/abilities. Source: nanoka `skillicons` files, mapped to
    ability names through each character's raw `skill_trees` (skill id -> icon)."""
    manifest = json.load(open(ICONS_MANIFEST, encoding="utf-8"))
    chars = json.load(open(CHAR_PATH, encoding="utf-8"))
    existing = {e["name"]: e for e in manifest["abilities"]["icons"]}
    claimed = {e["file"]: e["name"] for e in manifest["abilities"]["icons"]}
    icons_base = "https://static.nanoka.cc/assets/hsr/skillicons"
    counts = {"ok": 0, "skip": 0, "fail": 0}
    for c in chars:
        name = c.get("name") or ""
        if name == "{NICKNAME}":
            continue
        want = {s.get("name") for s in (c.get("skills") or {}).values() if s.get("name")}
        want = {n for n in want if force or n not in existing
                or not os.path.exists(os.path.join(ICONS_ROOT, existing[n]["file"]))}
        if not want:
            continue
        avatar = (c.get("relics") or {}).get("avatar_id") or c.get("id")
        data = fetch(f"{nanoka_base()}/en/character/{avatar}.json", binary=True)
        if not data:
            print(f"  !! no nanoka data for {name} ({avatar})")
            counts["fail"] += len(want)
            continue
        by_id = {}
        for point in (json.loads(data).get("skill_trees") or {}).values():
            for node in point.values():
                icon = node.get("icon")
                for sid in node.get("level_up_skill_id") or []:
                    if icon:
                        by_id[sid] = icon
        for skill in (c.get("skills") or {}).values():
            raw_nm = skill.get("name")
            nm = re.sub(r"</?unbreak>", "", raw_nm or "").strip()
            if raw_nm not in want and nm not in want:
                continue
            want.discard(raw_nm)
            want.discard(nm)
            icon = by_id.get(skill.get("id"))
            url = f"{icons_base}/{icon[:-4]}.webp" if icon else None
            source = UA
            if not url:
                # memosprite / extra-form rows have no skill_trees icon: fall back to the wiki
                url, source = _fandom_image_url(f"File:Ability {nm}.png"), UA_BOT
            if not url:
                counts["fail"] += 1  # no icon art for this row (Attack/Cancel/End/traces)
                continue
            rel = f"abilities/{safe_name(nm)}.png"
            if claimed.get(rel) not in (None, nm):
                # legacy sibling name already owns this art (e.g. "Foundation: X" vs "Foundation- X")
                stem, ext = os.path.splitext(rel)
                rel = f"{stem} (alt){ext}"
            result = _write_icon_png(rel, url, force, headers=source)
            counts[result if result in counts else "fail"] += 1
            if result != "generic" and _is_generic_icon(rel):
                result = "generic"  # a placeholder left by an earlier run: no art to register
            if result != "generic" and nm not in existing:
                existing[nm] = {"file": rel, "name": nm}
                claimed[rel] = nm
                manifest["abilities"]["icons"].append(existing[nm])
        for nm in want:  # skills with no icon row (e.g. "Attack") stay icon-less
            counts["fail"] += 1
    manifest["abilities"]["icons"].sort(key=lambda e: e["name"])
    manifest["abilities"]["count"] = len(manifest["abilities"]["icons"])
    _write_icons_manifest(manifest)
    print(f"done: {counts['ok']} downloaded, {counts['skip']} existing, {counts['fail']} without icon")


def fetch_cone_icons(force=False):
    """Square light-cone icons into public/icons/lightcones (fandom `Light Cone <name> Icon.png`)."""
    manifest = json.load(open(ICONS_MANIFEST, encoding="utf-8"))
    cones = json.load(open(os.path.join(DATA_DIR, "lightcones.json"), encoding="utf-8"))
    existing = {e["name"]: e for e in manifest["lightcones"]["icons"]}
    counts = {"ok": 0, "skip": 0, "fail": 0}
    for lc in cones.values():
        nm = lc.get("name") or ""
        rel = f"lightcones/{safe_name(nm)}.png"
        # A non-PNG entry is a wrong-format asset (e.g. full splash art): replace it.
        stale = nm in existing and existing[nm]["file"] != rel
        if not force and not stale and os.path.exists(os.path.join(ICONS_ROOT, rel)):
            counts["skip"] += 1
            continue
        url = _fandom_image_url(f"File:Light Cone {nm} Icon.png")
        if not url:
            counts["fail"] += 1  # no wiki icon: keep the chip fallback rather than placeholder art
            continue
        result = _write_icon_png(rel, url, force or stale or not os.path.exists(os.path.join(ICONS_ROOT, rel)),
                                 headers=UA_BOT)
        counts[result if result in counts else "fail"] += 1
        if result != "generic":
            rest = [e for e in manifest["lightcones"]["icons"] if e["name"] != nm]
            manifest["lightcones"]["icons"] = rest + [{"file": rel, "name": nm}]
            existing[nm] = {"file": rel, "name": nm}
    manifest["lightcones"]["icons"].sort(key=lambda e: e["name"])
    manifest["lightcones"]["count"] = len(manifest["lightcones"]["icons"])
    _write_icons_manifest(manifest)
    print(f"done: {counts['ok']} downloaded, {counts['skip']} existing, {counts['fail']} failed")


def fetch_status_icons(force=False):
    from PIL import Image
    sources = json.load(open(STATUS_SOURCES, encoding="utf-8"))
    manifest = json.load(open(ICONS_MANIFEST, encoding="utf-8"))
    existing = {e["name"]: e for e in manifest["states"]["icons"]}
    added = 0
    failed = []
    for name, title in sources.items():
        rel = f"states/{safe_name(name)}.png"
        out = os.path.join(ICONS_ROOT, rel)
        if not force and os.path.exists(out) and os.path.getsize(out) > 0:
            if name not in existing:
                manifest["states"]["icons"].append({"file": rel, "name": name})
                existing[name] = {"file": rel, "name": name}
                added += 1
            continue
        url = _fandom_image_url(title)
        raw = fetch(url, binary=True, headers=UA_BOT) if url else None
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
    _write_icons_manifest(manifest)
    print(f"added {added}, failed {len(failed)}")
    for line in failed:
        print("  !!", line)


# тФАтФА tutorials (alioth.wiki) тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def _tut_decode_entities(s):
    s = re.sub(r'&#x([0-9a-f]+);', lambda m: chr(int(m.group(1), 16)), s, flags=re.I)
    s = re.sub(r'&#(\d+);', lambda m: chr(int(m.group(1))), s)
    return (s.replace('&nbsp;', ' ').replace('&amp;', '&').replace('&quot;', '"')
            .replace('&#39;', "'").replace('&lt;', '<').replace('&gt;', '>'))


def _tut_strip_html(s):
    s = re.sub(
        r'\{LAYOUT_MOBILE#([^{}]*)\}\{LAYOUT_CONTROLLER#([^{}]*)\}\{LAYOUT_KEYBOARD#([^{}]*)\}(?:\{LAYOUT_CONTROLLER_PS#([^{}]*)\})?',
        lambda m: m.group(3) or m.group(4) or m.group(2) or m.group(1) or '', s)
    return re.sub(r'\s+', ' ', _tut_decode_entities(re.sub(r'<[^>]*>', ' ', s))).strip()


def _tut_safe_name(s):
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '', s or '')
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'[. ]+$', '', s).strip()
    return s[:140] or 'Tutorial'


def _tut_image_urls(card):
    urls = []
    for m in re.finditer(r'<img\b[^>]*>', card, re.I):
        tag = m.group(0)
        mm = re.search(r'\bdata-src="([^"]+)"', tag, re.I) or re.search(r'\bsrc="([^"]+)"', tag, re.I)
        if not mm:
            continue
        raw = mm.group(1)
        if raw.startswith('data:'):
            continue
        url = _tut_decode_entities(raw)
        if url and url not in urls:
            urls.append(url)
    return urls


def _tut_download(url, path):
    for attempt in range(3):
        try:
            raw = fetch(url, retries=1, binary=True, timeout=60, headers=UA_BOT)
            if not raw:
                raise RuntimeError('no body')
            if len(raw) < 64:
                raise RuntimeError('short body')
            with open(path, 'wb') as f:
                f.write(raw)
            return True
        except Exception as e:
            if attempt == 2:
                print(f'  !! {url}: {e}')
                return False
            time.sleep(0.25 * (attempt + 1))
    return False


def fetch_tutorials(pages, out_dir):
    seen, count, images, failures = set(), 0, 0, 0
    for page in pages:
        try:
            page_html = fetch(TUTORIAL_URL.format(page=page), headers=UA_BOT, timeout=60)
        except Exception as e:
            print(f'page {page}: {e}')
            continue
        cards = [c for c in page_html.split('<div data-slot="root"')[1:] if re.search(r'<h2[^>]*>', c)]
        print(f'page {page}: {len(cards)} cards')
        for card in cards:
            m = re.search(r'<h2[^>]*>([\s\S]*?)</h2>', card)
            title = _tut_strip_html(m.group(1) if m else '')
            if not title:
                continue
            dir_name, n = _tut_safe_name(title), 2
            while dir_name.lower() in seen:
                dir_name = f'{_tut_safe_name(title)} ({n})'
                n += 1
            seen.add(dir_name.lower())

            paragraphs = [p for p in (_tut_strip_html(x) for x in re.findall(r'<p[^>]*>([\s\S]*?)</p>', card, re.I)) if p]
            items = [p for p in (_tut_strip_html(x) for x in re.findall(r'<li[^>]*>([\s\S]*?)</li>', card, re.I)) if p]

            card_dir = os.path.join(out_dir, dir_name)
            os.makedirs(card_dir, exist_ok=True)
            saved = []
            for i, url in enumerate(_tut_image_urls(card)):
                base = urllib.parse.unquote(url.split('?')[0].split('/')[-1] or f'image_{i+1}.png')
                ext_m = re.search(r'\.(png|webp|jpg|jpeg|gif)$', base, re.I)
                ext = ext_m.group(1).lower() if ext_m else 'png'
                stem = _tut_safe_name(re.sub(r'\.[^.]+$', '', base))
                fname = f'{i+1:02d}_{stem}.{ext}'
                if _tut_download(url, os.path.join(card_dir, fname)):
                    saved.append(fname)
                    images += 1
                else:
                    failures += 1

            lines = [f'# {title}', '', f'Source: https://alioth.wiki/en/sr/tutorial?page={page}', '']
            for p in (paragraphs if paragraphs else items):
                lines += [p, '']
            if saved:
                lines.append('Images:')
                lines += [f'- {s}' for s in saved]
                lines.append('')
            with open(os.path.join(card_dir, f'{dir_name}.txt'), 'w', encoding='utf-8', newline='\n') as f:
                f.write('\n'.join(lines))
            count += 1
            print(f'  {dir_name} ({len(paragraphs)} paragraphs, {len(saved)} images)')
        time.sleep(0.15)
    print(f'done: {count} tutorials, {images} images, {failures} failed downloads')


# тФАтФА presets.ts generator (local) тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

RELIC = {
    "Passerby of Wandering Cloud": "passerby",
    "Musketeer of Wild Wheat": "musketeer",
    "Knight of Purity Palace": "knight",
    "Hunter of Glacial Forest": "hunter_glacial",
    "Champion of Streetwise Boxing": "boxing",
    "Guard of Wuthering Snow": "guard",
    "Firesmith of Lava-Forging": "firesmith",
    "Genius of Brilliant Stars": "genius",
    "Band of Sizzling Thunder": "sizzling",
    "Eagle of Twilight Line": "eagle",
    "Thief of Shooting Meteor": "thief",
    "Wastelander of Banditry Desert": "wastelander",
    "Longevous Disciple": "longevous",
    "Messenger Traversing Hackerspace": "messenger",
    "The Ashblazing Grand Duke": "grand_duke",
    "Prisoner in Deep Confinement": "prisoner",
    "Pioneer Diver of Dead Waters": "pioneer",
    "Watchmaker, Master of Dream Machinations": "watchmaker",
    "Iron Cavalry Against the Scourge": "iron_cavalry",
    "The Wind-Soaring Valorous": "valorous",
    "Scholar Lost in Erudition": "scholar",
    "Hero of Triumphant Song": "hero",
    "Poet of Mourning Collapse": "poet",
    "Warrior Goddess of Sun and Thunder": "warrior_goddess",
    "Wavestrider Captain": "wavestrider",
    "World-Remaking Deliverer": "world_remaking",
    "Self-Enshrouded Recluse": "self_enshrouded",
    "Ever-Glorious Magical Girl": "magical_girl",
    "Diviner of Distant Reach": "diviner",
    "As Navigator Isee Sees It": "navigator",
    "Divine-Querying Master Smith": "smith",
}
PLANAR = {
    "Space Sealing Station": "sss",
    "Fleet of the Ageless": "fleet",
    "Inert Salsotto": "salsotto",
    "Rutilant Arena": "rutilant",
    "Talia: Kingdom of Banditry": "talia",
    "Firmament Frontline Glamoth": "glamoth",
    "Firmament Frontline: Glamoth": "glamoth",
    "Broken Keel": "broken_keel",
    "Sprightly Vonwacq": "vonwacq",
    "Pan-Cosmic Commercial Enterprise": "pan_cosmic",
    "Belobog of the Architects": "belobog",
    "Celestial Differentiator": "celestial",
    "Penacony, Land of the Dreams": "penacony",
    "Sigonia, the Unclaimed Desolation": "sigonia",
    "Izumo Gensei and Takama Divine Realm": "izumo",
    "Duran, Dynasty of Running Wolves": "duran",
    "Forge of the Kalpagni Lantern": "kalpagni",
    "Lushaka, the Sunken Seas": "lushaka",
    "The Wondrous BananAmusement Park": "banana",
    "Giant Tree of Rapt Brooding": "giant_tree",
    "Arcadia of Woven Dreams": "arcadia",
    "Revelry by the Sea": "revelry",
    "Amphoreus, The Eternal Land": "amphoreus",
    "Tengoku@Livestream": "tengoku",
    "Punklorde Stage Zero": "punklorde",
    "City of Converging Stars": "converging",
    "Fallen Star Anchorage": "fallen",
    "Cosmic Life Sciences Institute": "cosmic",
}
LIGHTCONE = {
    "In the Night": "in_the_night",
    "Night of Fright": "night_of_fright",
    "Before Dawn": "before_dawn",
    "Whereabouts Should Dreams Rest": "whereabouts",
    "Earthly Escapade": "earthly_escapade",
    "Cruising in the Stellar Sea": "cruising",
    "Resolution Shines As Pearls of Sweat": "resolution",
    "Dance! Dance! Dance!": "ddd",
    "Planetary Rendezvous": "planetary",
    "Swordplay": "swordplay",
    "Fermata": "fermata",
    "Today Is Another Peaceful Day": "tapd",
}

TEAM_CAP = 20

# hand-tuned corrections to the auto-generated build (main stats / substats) because the
# wiki relic recommendation is not the sim-optimal line for these kits.
TUNE = {
    # aglaea's signature lightcone is not in LIGHTCONE (name miss) - kept from the sim-maintained line
    "aglaea": {"lc": ["time_woven_gold"]},
    "sparxie": {
        "main": {"body": "CRIT Rate", "foot": "SPD", "neck": "ATK%", "object": "ATK%"},
        "subs": ["CRIT Rate", "CRIT DMG", "SPD"],
    },
}
# rationale comments emitted directly above a kit's `main` line in the generated file
COMMENTS = {
    "sparxie": [
        "Elation DMG (dealElationDamage) scales from statValue=1, NOT ATK, and takes no DMG boost:",
        "only CRIT Rate/DMG, SPD and Elation/DEF-pen matter. ATK% stays on neck/object (legal mains,",
        "they only feed the ~1% ATK-scaled Bloom/ult) but the feet and one sub go to SPD.",
    ],
}

# char-name normalisation -> kit id (mirrors src/core/kits/index.ts ids)
ALIAS = {
    "dan heng": "danheng",
    "march 7th": "march7th",
    "imbibitor lunae": "danhengil",
    "dan heng тАв imbibitor lunae": "danhengil",
    "dan heng тАв permansor terrae": "danhengperman",
    "topaz & numby": "topaz",
    "the herta": "the_herta",
    "the dahlia": "the_dahlia",
    "yao guang": "yao_guang",
    "rin tohsaka": "rin",
    "aventurine тАв waveflair": "aventurine_waveflair",
    "himeko тАв nova": "himeko_nova",
    # wiki name has no separator - norm_name() would give "mortenaxblade"
    "mortenax blade": "mortenax_blade",
    # wiki name carries <unbreak> markup: "Silver Wolf LV.<unbreak>999</unbreak>"
    "silver wolf lv.999": "silver_wolf_lv999",
    "robin тАв summeretto": "robin_summeretto",
    "astra yao": "astra_yao",
    "aeon тШЕ aha": "aeon_aha",
}

# same-name records split by base_type (two `name: "March 7th"` entries in characters.json)
ALIAS_BY_TYPE = {
    ("march 7th", "the hunt"): "march7th_the_hunt",
}

KITS = [
    "seele", "jingyuan", "firefly", "bronya", "pela", "guinaifen", "sparkle",
    "gallagher", "huohuo", "march7th", "danheng", "himeko", "welt", "kafka",
    "silverwolf", "luocha", "yukong", "blade", "luka", "fuxuan", "lynx",
    "jingliu", "tingyun", "blackswan", "sparxie", "aglaea", "hyacine",
    "tribbie", "sunday", "cipher", "cerydra", "castorice", "phainon",
    "aventurine", "fugue", "herta", "serval", "gepard", "natasha",
    "clara", "sampo", "hook",
    "danhengil", "asta", "arlan", "topaz", "danhengperman",
    "qingque", "yanqing", "sushang",
    "bailu", "xueyi", "hanya", "misha",
    "jiaoqiu", "feixiao", "yunli", "lingsha",
    "ruanmei", "argenti", "moze", "acheron", "robin", "jade", "boothill", "rappa",
    "saber", "archer", "rin", "gilgamesh",
    "yao_guang", "the_herta", "mydei", "anaxa", "hysilens", "evernight", "cyrene",
    "pearl", "ashveil", "the_dahlia", "evanescia", "mortenax_blade",
    "aventurine_waveflair", "himeko_nova", "silver_wolf_lv999", "robin_summeretto",
    "ellen", "astra_yao", "aeon_aha",
    "march7th_the_hunt",
]

MANUAL = {
    "danhengperman": {
        "relic4": ["wastelander", "boxing", "musketeer"],
        "planar": ["rutilant", "salsotto"],
        "lc": [],
        "main": {"body": "CRIT Rate", "foot": "ATK%", "neck": "Physical DMG", "object": "ATK%"},
        "subs": ["CRIT Rate", "CRIT DMG", "ATK%"],
        "teams": [["phainon"]],
    },
    "trailblazer_destruction": {
        "relic4": ["boxing", "pioneer", "musketeer"],
        "planar": ["rutilant", "salsotto"],
        "lc": ["something_irreplaceable", "secret_vow"],
        "main": {"body": "CRIT Rate", "foot": "SPD", "neck": "Physical DMG", "object": "ATK%"},
        "subs": ["CRIT Rate", "CRIT DMG", "ATK%", "SPD"],
        "teams": [["tribbie", "hyacine"], ["robin", "sunday"]],
    },
    "trailblazer_elation": {
        "relic4": ["magical_girl", "diviner"],
        "planar": ["punklorde", "tengoku"],
        "lc": ["dazzled", "summer_rides_surf"],
        "main": {"body": "CRIT Rate", "foot": "SPD", "neck": "Lightning DMG", "object": "Energy Regen"},
        "subs": ["CRIT Rate", "CRIT DMG", "ATK%", "SPD"],
        "teams": [["sparxie", "hyacine"]],
    },
    "trailblazer_harmony": {
        "relic4": ["messenger", "eagle", "guard"],
        "planar": ["lushaka", "broken_keel", "fleet"],
        "lc": ["past_future", "ddd", "planetary"],
        "main": {"body": "HP%", "foot": "SPD", "neck": "HP%", "object": "Energy Regen"},
        "subs": ["SPD", "HP%", "Effect RES"],
        "teams": [["phainon", "cerydra"]],
    },
    "trailblazer_preservation": {
        "relic4": ["knight", "passerby", "guard"],
        "planar": ["belobog", "broken_keel", "fleet"],
        "lc": ["moment_victory", "texture_memories"],
        "main": {"body": "DEF%", "foot": "SPD", "neck": "DEF%", "object": "Energy Regen"},
        "subs": ["SPD", "DEF%", "Effect RES"],
        "teams": [["phainon", "cerydra"]],
    },
    "trailblazer_remembrance": {
        "relic4": ["hero", "world_remaking", "musketeer"],
        "planar": ["banana", "amphoreus", "fleet"],
        "lc": ["time_woven_gold", "victory_blink"],
        "main": {"body": "CRIT Rate", "foot": "SPD", "neck": "Ice DMG", "object": "Energy Regen"},
        "subs": ["CRIT Rate", "CRIT DMG", "ATK%", "SPD"],
        "teams": [["aglaea", "hyacine"], ["sunday", "tribbie"]],
    },
    "dr_ratio": {
        "relic4": ["wastelander", "musketeer"],
        "planar": ["rutilant", "sss", "salsotto"],
        "lc": [],
        "main": {"body": "CRIT Rate", "foot": "SPD", "neck": "Imaginary DMG", "object": "ATK%"},
        "subs": ["CRIT Rate", "CRIT DMG", "ATK%", "SPD"],
        "teams": [["pela", "kafka"]],
    },
}


def _preset_norm_name(name):
    low = name.lower().strip()
    low = re.sub(r"<[^>]*>", "", low)
    if low in ALIAS:
        return ALIAS[low]
    return "".join(c for c in low if c.isalnum())


def _preset_kit_id(c):
    low = re.sub(r"<[^>]*>", "", c["name"].lower().strip())
    by_type = ALIAS_BY_TYPE.get((low, c.get("base_type", "").lower()))
    return by_type if by_type else _preset_norm_name(c["name"])


def _fmt1(s):
    return f"'{s}'"


def _fmt(a):
    return "[" + ", ".join(f"'{x}'" for x in a) + "]"


def _fmt_teams(teams):
    return "[" + ", ".join(_fmt(t) for t in teams) + "]"


def _write_presets(presets):
    keys = sorted(presets)
    lines = []
    lines.append("// AUTO-GENERATED by hsr-data/fetch.py presets - recommended BUILD (relic sets / lightcones /")
    lines.append("// main stats / substats) and TEAM presets per kit, mapped from hsr-data/characters.json")
    lines.append("// into simulation gear keys. Matched by English name against src/core/gear.ts;")
    lines.append("// rerun the generator after gear updates.")
    lines.append("")
    lines.append("export interface BuildPreset {")
    lines.append("  /** best-first ELEMENTAL-relic-set sim keys (set4_id_list) */")
    lines.append("  relic4: string[]")
    lines.append("  /** best-first PLANAR-set sim keys (set2_id_list) */")
    lines.append("  planar: string[]")
    lines.append("  /** best-first lightcone sim keys */")
    lines.append("  lc: string[]")
    lines.append("  /** recommended main stats per slot (readable labels) */")
    lines.append("  main: { body: string; foot: string; neck: string; object: string }")
    lines.append("  /** preferred substats (readable labels, best first) */")
    lines.append("  subs: string[]")
    lines.append("}")
    lines.append("")
    lines.append("export const PRESETS: Record<string, BuildPreset> = {")
    for k in keys:
        p = presets[k]
        lines.append(f"  {k}: {{")
        lines.append(f"    relic4: {_fmt(p['relic4'])},")
        lines.append(f"    planar: {_fmt(p['planar'])},")
        lines.append(f"    lc: {_fmt(p['lc'])},")
        for c in COMMENTS.get(k, []):
            lines.append(f"    // {c}")
        lines.append(
            f"    main: {{ body: {_fmt1(p['main']['body'])}, foot: {_fmt1(p['main']['foot'])}, "
            f"neck: {_fmt1(p['main']['neck'])}, object: {_fmt1(p['main']['object'])} }},"
        )
        lines.append(f"    subs: {_fmt(p['subs'])},")
        lines.append("  },")
    lines.append("}")
    lines.append("")
    lines.append("/** recommended teams as sibling sim-kit ids (best-usable first); self excluded */")
    lines.append("export const TEAM_PRESETS: Record<string, string[][]> = {")
    for k in keys:
        lines.append(f"  {k}: {_fmt_teams(presets[k]['teams'])},")
    lines.append("}")
    lines.append("")
    lines.append("export function preset(id: string): BuildPreset | undefined {")
    lines.append("  return PRESETS[id]")
    lines.append("}")
    lines.append("")
    lines.append("/** recommended team variants for a kit ([] when none) */")
    lines.append("export function presetTeams(id: string): string[][] {")
    lines.append("  return TEAM_PRESETS[id] ?? []")
    lines.append("}")
    lines.append("")
    lines.append("/** kits whose own kit needs an EARLIER-slot ally of a given Path (Participant-ID gate):")
    lines.append(" *  the carrier's slot decides the gate, so its position in the sim team is load-bearing.")
    lines.append(" *  evanescia A2 тАФ only an Elation-Skill teammate with a LOWER Participant ID converts CB. */")
    lines.append("export const PID_GATE_LEAD: Record<string, string> = { evanescia: 'Elation' }")
    lines.append("")
    lines.append("/** Preset team in SIM order. Returns a COPY (callers pad it up to 4 characters).")
    lines.append(" *  Puts the carrier in when the wiki teams omit it, and moves a gated carrier")
    lines.append(" *  behind the first qualifying ally. Teams that already satisfy the gate keep their order. */")
    lines.append("export function presetTeamOrder(id: string, mates: string[]): string[] {")
    lines.append("  const team = mates.includes(id) ? mates.slice() : [id, ...mates]")
    lines.append("  const gate = PID_GATE_LEAD[id]")
    lines.append("  if (!gate) return team")
    lines.append("  const at = team.indexOf(id)")
    lines.append("  const lead = team.findIndex((m, i) => i < at && KIT_PATH[m] === gate)")
    lines.append("  if (lead >= 0) return team")
    lines.append("  const first = team.findIndex((m) => m !== id && KIT_PATH[m] === gate)")
    lines.append("  if (first < 0) return team")
    lines.append("  team.splice(at, 1)")
    lines.append("  team.splice(first, 0, id)")
    lines.append("  return team")
    lines.append("}")
    lines.append("")
    lines.append("import { KIT_PATH } from './kits'")
    lines.append("")
    with open(PRESETS_TS, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))


def gen_presets():
    chars = json.load(open(CHAR_PATH, encoding="utf-8"))
    chars = list(chars.values()) if isinstance(chars, dict) else chars

    kit_char = {}
    for c in chars:
        k = _preset_kit_id(c)
        if k in KITS and k not in kit_char:
            kit_char[k] = c

    name_kit = {}
    for c in chars:
        k = _preset_norm_name(c["name"])
        if k in KITS:
            name_kit[c["name"].lower()] = k

    def map_names(names, kind):
        table = RELIC if kind == "relic" else PLANAR if kind == "planar" else LIGHTCONE
        out = []
        for n in names:
            key = table.get(n)
            if key and key not in out:
                out.append(key)
        return out

    def map_team(member_names):
        team = []
        for name in member_names:
            low = name.lower().strip()
            k = name_kit.get(low) or _preset_norm_name(low)
            if k in KITS and k not in team:
                team.append(k)
        return team

    presets, report = {}, []
    for k in KITS:
        c = kit_char.get(k)
        if not c:
            report.append(f"{k}: NO CHARACTER DATA")
            continue
        rel = c.get("relics") or {}
        relic4 = map_names(rel.get("set4", []), "relic")
        planar = map_names(rel.get("set2", []), "planar")
        lc = map_names(c.get("lightcones") or [], "lightcone")
        main = {"body": "-", "foot": "-", "neck": "-", "object": "-"}
        for p in rel.get("main", []) or []:
            if p.get("slot") in main:
                main[p.get("slot")] = p.get("stat", "-")
        subs = list(rel.get("subs") or [])
        teams = []
        for t in (c.get("teams") or []):
            members = t.get("list") or []
            if not members:
                continue
            team = map_team(members)
            if not team:
                continue
            if team not in teams:
                teams.append(team)
            alts = t.get("alt") or []
            for i in range(len(team)):
                for alt_name in (alts[i] if i < len(alts) else []):
                    ak = name_kit.get(alt_name.lower().strip()) or _preset_norm_name(alt_name)
                    if ak not in KITS or ak in team:
                        continue
                    variant = list(team)
                    variant[i] = ak
                    if variant not in teams:
                        teams.append(variant)
                    if len(teams) >= TEAM_CAP:
                        break
                if len(teams) >= TEAM_CAP:
                    break
            if len(teams) >= TEAM_CAP:
                break
        # some wiki teams list only the OTHER members тАФ the carrier leads the sim team
        teams = [[k] + t for t in teams if k not in t]
        presets[k] = {"relic4": relic4, "planar": planar, "lc": lc,
                      "main": main, "subs": subs, "teams": teams}
        report.append(
            f"{k}: relic4={relic4} planar={planar} lc={lc} "
            f"main={main['body']}/{main['foot']}/{main['neck']}/{main['object']} "
            f"subs={subs} teams={len(teams)}"
        )

    for k, v in TUNE.items():
        if k in presets:
            presets[k].update(v)

    for k, v in MANUAL.items():
        if k not in presets:
            presets[k] = v
            report.append(f"{k}: MANUAL")

    _write_presets(presets)
    print("== coverage ==")
    print(f"kits with preset: {sum(1 for k in KITS if k in presets)}/{len(KITS)}")
    for line in report:
        print(line)


# тФАтФА docs/combat_mechanics generator (local) тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def _decode_entities(text):
    text = re.sub(r'&#x([0-9a-fA-F]+);', lambda m: chr(int(m.group(1), 16)), text)
    return html_lib.unescape(text)


def _clean_text(text):
    text = text.replace('\r\n', '\n').replace('\r', '\n')
    out = []
    for line in text.split('\n'):
        stripped = line.rstrip()
        if stripped and not all(c in '\t ' for c in stripped):
            out.append(stripped)
    result, blank = [], 0
    for line in out:
        if line == '':
            blank += 1
            if blank <= 1:
                result.append('')
        else:
            blank = 0
            result.append(line)
    return '\n'.join(result)


def _extract_displaystyle(text):
    def fmt(content):
        inner = content[len('{\\displaystyle '):-1]
        inner = re.sub(r'\\text\{([^}]*)\}', r'\1', inner)
        inner = re.sub(r'\\d?frac\{([^}]*)\}\{([^}]*)\}', r'(\1)/(\2)', inner)
        inner = re.sub(r'\\times', '├Ч', inner)
        inner = re.sub(r'\\cdot', '┬╖', inner)
        inner = re.sub(r'\\max', 'max', inner)
        inner = re.sub(r'\\min', 'min', inner)
        inner = re.sub(r'\\leq', 'тЙд', inner)
        inner = re.sub(r'\\geq', 'тЙе', inner)
        inner = re.sub(r'\\neq', 'тЙа', inner)
        inner = re.sub(r'\\[a-zA-Z]+', ' ', inner)
        inner = inner.replace('{', '').replace('}', '')
        inner = inner.strip()
        inner = re.sub(r'^\s*aligned\s*', '', inner)
        inner = re.sub(r'\s*aligned\s*$', '', inner)
        inner = re.sub(r'\s+', ' ', inner).strip()
        return f'**`{inner}`**'
    result = []
    i = 0
    while i < len(text):
        m = re.search(r'\{\\displaystyle\s', text[i:])
        if not m:
            result.append(text[i:])
            break
        start = i + m.start()
        result.append(text[i:start])
        depth = 0
        j = start
        while j < len(text):
            if text[j] == '{':
                depth += 1
            elif text[j] == '}':
                depth -= 1
                if depth == 0:
                    result.append(fmt(text[start:j+1]))
                    i = j + 1
                    break
            j += 1
        else:
            result.append(text[start:])
            i = len(text)
    return ''.join(result)


def _parse_sections(text):
    lines = text.split('\n')
    title, type_, description_lines = '', '', []
    section_markers = [
        'Contents', 'Description', 'Enemies', 'Abilities', 'Bonus Abilities',
        'Eidolons', 'Light Cones', 'Other Languages', 'Change History',
        'Navigation', 'Related Characters', 'Factions',
    ]
    i = 0
    state = 'seeking_title'
    sections = {}
    current_section = None
    found_type = False
    while i < len(lines):
        line = lines[i].strip()
        i += 1
        if not line:
            continue
        if line in ['[', ']', '[ ]', '[  ]']:
            continue
        if line == 'Toggle Descriptions':
            continue
        if re.match(r'^\d+\s*$', line):
            continue
        if state == 'seeking_title' and line == 'Contents':
            while i < len(lines):
                l = lines[i].strip()
                i += 1
                if l in section_markers and l != 'Contents':
                    current_section = l
                    sections[l] = []
                    state = 'in_sections'
                    break
            continue
        if line in ['Combat', 'Status Effect', 'Support'] and not found_type:
            type_ = line
            found_type = True
            continue
        if line == 'Type' and not found_type:
            continue
        if line in section_markers:
            if line == 'Contents':
                while i < len(lines):
                    l = lines[i].strip()
                    i += 1
                    if l in section_markers and l != 'Contents':
                        current_section = l
                        sections[l] = []
                        break
                continue
            current_section = line
            sections[line] = []
            state = 'in_sections'
            continue
        if state == 'seeking_title' and not title:
            if len(line) > 200:
                continue
            title = line
            state = 'got_title'
            continue
        if state in ('got_title',):
            if not re.match(r'^\d+$', line):
                if line != title:
                    description_lines.append(line)
            continue
        if current_section is not None:
            sections[current_section].append(line)
    return {'title': title, 'type': type_,
            'description': ' '.join(description_lines), 'sections': sections}


def _merge_formula_lines(text):
    lines = text.split('\n')
    result, buf = [], []

    def flush():
        if buf:
            result.append(re.sub(r'\s+', ' ', ' '.join(buf)).strip())
            buf.clear()

    ops = set('= + - ├Ч ┬╖ ( ) [ ] { } / % тЙд тЙе тЙа тЙИ ┬▒'.split())
    ops |= {'=', '+', '-', '├Ч', '┬╖', '(', ')'}

    def is_token(s):
        if not s:
            return False
        return s in ops or bool(re.match(r'^[\d.%тАФтАУ]+[%]?$', s)) or len(s) <= 40

    def is_cont(s):
        if not s:
            return False
        if s in ops or re.match(r'^[\d.%тАФтАУ]+[%]?$', s):
            return True
        return s[0].islower()

    for i, line in enumerate(lines):
        s = line.strip()
        if s == '':
            flush()
            result.append('')
            continue
        if is_token(s) and i + 1 < len(lines):
            ns = lines[i+1].strip()
            if ns and is_cont(lines[i+1]):
                buf.append(s)
                continue
        if buf and is_cont(line):
            buf.append(s)
            continue
        flush()
        result.append(line)
    flush()
    return '\n'.join(result)


def _md_table(rows, headers=None):
    if not rows:
        return ''
    if not headers:
        headers = list(rows[0].keys())
    header_line = '| ' + ' | '.join(headers) + ' |'
    sep_line = '| ' + ' | '.join(['---'] * len(headers)) + ' |'
    data_lines = ['| ' + ' | '.join(str(row.get(h, '')).replace('\n', ' ') for h in headers) + ' |' for row in rows]
    return '\n'.join([header_line, sep_line] + data_lines)


def _mechanic_to_md(name, entry):
    parsed = _parse_sections(_clean_text(_decode_entities(entry.get('text', ''))))
    tables = entry.get('tables', [])
    lines = []
    lines.append(f"# {parsed['title'] or name}")
    lines.append('')
    if parsed['type']:
        lines.append(f"**Type:** {parsed['type']}")
        lines.append('')
    desc = parsed['description']
    if desc:
        desc = re.sub(r'\d+\s+\w+.*?(?=\w+\s)', '', desc)
        desc = re.sub(r'\s+', ' ', desc).strip()
        if desc:
            lines.append(desc)
            lines.append('')
    formulas = _extract_displaystyle(_decode_entities(entry.get('text', '')))
    formula_blocks = re.findall(r'\*\*`[^`]+`\*\*', formulas)
    if formula_blocks:
        lines.append('## Formulas')
        lines.append('')
        for f in formula_blocks:
            lines.append(f)
            lines.append('')
    if tables:
        for table in tables:
            if not table:
                continue
            headers = list(table[0].keys())
            if len(headers) == 1 and all(not v for row in table for v in row.values()):
                continue
            if 'Language' in headers and 'Official Name' in headers:
                continue
            clean_headers = [h.replace('&#160;', '').strip() for h in headers]
            lines.append(_md_table(table, clean_headers))
            lines.append('')
    return '\n'.join(lines)


def gen_mechanics_docs():
    data_path = os.path.join(DATA_DIR, 'combat_mechanics.json')
    dst_dir = os.path.join(DOCS_DIR, 'combat_mechanics')
    os.makedirs(dst_dir, exist_ok=True)
    with open(data_path, encoding='utf-8') as f:
        data = json.load(f)
    for name, entry in data.items():
        md = _mechanic_to_md(name, entry)
        with open(os.path.join(dst_dir, f'{name}.md'), 'w', encoding='utf-8') as f:
            f.write(md)
        print(f'  {name}.md ({len(md)//1024}KB)')
    print(f'\nDone! {len(data)} files')


# тФАтФА CLI тФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФАтФА

def _only_set(value):
    return {x.strip().lower() for x in value.split(',') if x.strip()} if value else None


def _page_range(value):
    out = []
    for part in value.split(','):
        part = part.strip()
        if '-' in part:
            a, b = part.split('-', 1)
            out += list(range(int(a), int(b) + 1))
        elif part:
            out.append(int(part))
    return out



# ── enemies (fandom skills + alioth order/params) ───────────────────────────

ENEMY_PATH = os.path.join(HSR_DIR, 'enemies.json')

def _parse_kv_template(text, name):
    m = re.search(r'\{\{' + re.escape(name) + r'\s*(.*?)\n\}\}', text, re.S)
    if not m:
        return {}
    body = m.group(1)
    out = {}
    for line in body.split('\n'):
        line = line.strip()
        if not line.startswith('|') or '=' not in line:
            continue
        k, v = line[1:].split('=', 1)
        out[k.strip()] = v.strip()
    return out

def _enemy_skill_entries(wt):
    kv = _parse_kv_template(wt, 'Enemy Skills')
    if not kv:
        kv = {}
        for m in re.finditer(r'\{\{Enemy Skills\s*(.*?)\n\}\}', wt, re.S):
            for line in m.group(1).split('\n'):
                line = line.strip()
                if line.startswith('|') and '=' in line:
                    k, v = line[1:].split('=', 1)
                    kv[k.strip()] = v.strip()
    groups = {}
    for k, v in kv.items():
        m = re.match(r'([a-zA-Z_]+)(\d+)(?:_(\d+))?$', k)
        if not m:
            continue
        field, idx, sub = m.group(1), int(m.group(2)), m.group(3)
        groups.setdefault((idx, sub or '0'), {})[field] = v
    items = []
    for key in sorted(groups.keys()):
        g = groups[key]
        if not g.get('name'):
            continue
        items.append(g)
    return items

def _num(s):
    try:
        if '.' in str(s):
            return float(s)
        return int(s)
    except Exception:
        try:
            return float(s)
        except Exception:
            return s

def _parse_param_array(s):
    m = re.search(r'\[([^\]]+)\]', s)
    if not m:
        return None
    parts = [p.strip() for p in m.group(1).split(',') if p.strip()]
    out = []
    for p in parts:
        p = p.replace('%', '')
        try:
            out.append(_num(p))
        except Exception:
            out.append(p)
    return out

def _clean_enemy_desc(s):
    if not s:
        return s
    s = s.replace("'''", '')
    s = re.sub(r'\{\{Extra Effect\|([^}|]+)(?:\|[^}]*)?\}\}', r'\1', s)
    s = re.sub(r'\{\{Color\|[^|]+\|([^}]+)\}\}', r'\1', s)
    s = re.sub(r'\{\{sic\|([^}]+)\}\}', r'\1', s)
    s = re.sub(r'\{\{[^{}]+\}\}', '', s)
    s = strip_html(s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def parse_enemy_unique_statuses_from_wikitext(wt):
    m = re.search(r'==\s*Unique Status Effects\s*==\s*(.*?)(?=\n==[^=]|\Z)', wt, re.S)
    if not m:
        return []
    sec = m.group(1)
    out = []
    for tm in re.finditer(r'\{\{(Unique Debuff|Unique Status Effect)\s*(.*?)\n\}\}', sec, re.S):
        kind = 'debuff' if 'Debuff' in tm.group(1) else 'other'
        # determine sub-section by looking backwards
        before = sec[:tm.start()].lower()
        sub = 'debuff' if before.rfind('===debuff') > before.rfind('===other') and '===debuff' in before else ('other' if '===other' in before else kind)
        kv = {}
        for line in tm.group(2).split('\n'):
            line = line.strip()
            if line.startswith('|') and '=' in line:
                k, v = line[1:].split('=', 1)
                kv[k.strip()] = v.strip()
        groups = {}
        for k, v in kv.items():
            mm = re.match(r'([a-zA-Z_]+)(\d+)$', k)
            if not mm:
                continue
            field, idx = mm.group(1), int(mm.group(2))
            groups.setdefault(idx, {})[field] = v
        for idx in sorted(groups.keys()):
            g = groups[idx]
            name = strip_html(g.get('name', '')).strip()
            if not name:
                continue
            desc = g.get('desc', '')
            desc = desc.replace("'''", '')
            desc = re.sub(r'\{\{Color\|[^|]+\|([^}]+)\}\}', r'\1', desc)
            desc = re.sub(r'\{\{Extra Effect\|([^}|]+)(?:\|[^}]*)?\}\}', r'\1', desc)
            desc = re.sub(r'\{\{[^{}]+\}\}', '', desc)
            desc = strip_html(desc)
            desc = re.sub(r'\s+', ' ', desc).strip()
            item = {'name': name, 'desc': desc, 'category': sub}
            if g.get('filesuffix'):
                item['variant'] = strip_html(g.get('filesuffix', '')).strip()
            out.append(item)
    return out

def parse_enemy_gameplay_notes_from_wikitext(wt):
    m = re.search(r'==\s*Gameplay Notes\s*==\s*(.*?)(?=\n==[^=]|\Z)', wt, re.S)
    if not m:
        return None
    sec = m.group(1).strip()
    if not sec:
        return None
    # keep bullet/structure as plain text
    lines = []
    for raw in sec.split('\n'):
        line = raw.rstrip()
        if not line.strip():
            continue
        if line.strip().startswith('{{') and line.strip().endswith('}}'):
            # skip templates like Achievements etc accidentally captured? shouldn't happen due to section cut
            continue
        line = line.replace("'''", '')
        line = re.sub(r'\{\{Enemy\|([^}|]+)(?:\|[^}]*)?\}\}', r'\1', line)
        line = re.sub(r'\{\{Color\|[^|]+\|([^}]+)\}\}', r'\1', line)
        line = re.sub(r'\{\{Extra Effect\|([^}|]+)(?:\|[^}]*)?\}\}', r'\1', line)
        line = re.sub(r'\[\[([^\]|]+)\|([^\]]+)\]\]', r'\2', line)
        line = re.sub(r'\[\[([^\]]+)\]\]', r'\1', line)
        line = re.sub(r'\{\{verify\}\}', '[verification needed]', line, flags=re.I)
        line = re.sub(r'\{\{[^{}]+\}\}', '', line)
        line = strip_html(line)
        line = re.sub(r'[ \t]+', ' ', line).strip()
        if line:
            lines.append(line)
    text = '\n'.join(lines).strip()
    return text or None

def parse_enemy_skills_from_wikitext(wt):
    entries = _enemy_skill_entries(wt)
    skills = []
    for g in entries:
        desc = _clean_enemy_desc(g.get('desc', ''))
        sk = {
            'name': strip_html(g.get('name', '')).strip(),
            'type': (g.get('type', '').strip() or None),
            'desc': desc,
        }
        if g.get('energy'):
            sk['energy'] = g['energy']
        if g.get('phase'):
            sk['phase'] = g['phase']
        if g.get('danger'):
            sk['danger'] = g['danger']
        t = (sk.get('type') or '').lower()
        if t in ('charging','charge'):
            sk['cast'] = True
        scalings = [float(x) for x in re.findall(r"(\d+(?:\.\d+)?)%\s*ATK", desc)]
        if scalings:
            sk['scalingAtkPct'] = scalings
        base = [int(x) for x in re.findall(r"(\d+)%\s*Base Chance", desc)]
        if base:
            sk['baseChancePct'] = base
        tough = [int(x) for x in re.findall(r"(\d+)\s*Toughness", desc)]
        if tough:
            sk['toughness'] = tough
        skills.append(sk)
    return skills

_ALIOTH_MONSTER_IDS = None

_ALIOTH_MONSTER_IDS_NORM = None

def _alioth_monster_id_map():
    html = fetch('https://alioth.wiki/en/sr/monster', headers=UA)
    # alioth index uses nuxt devalue payload; IDs/names appear as ,8003020,"Blaze Out of Space"
    pairs = re.findall(r',(\d{7}),"([^"]{2,80})"', html)
    out = {}
    for mid, name in pairs:
        out.setdefault(name, int(mid))
    return out

def alioth_monster_id(name):
    global _ALIOTH_MONSTER_IDS, _ALIOTH_MONSTER_IDS_NORM
    if _ALIOTH_MONSTER_IDS is None:
        try:
            _ALIOTH_MONSTER_IDS = _alioth_monster_id_map()
            _ALIOTH_MONSTER_IDS_NORM = {re.sub(r'[^a-z0-9]', '', k.lower()): v for k, v in _ALIOTH_MONSTER_IDS.items()}
            print(f'alioth monsters: {len(_ALIOTH_MONSTER_IDS)} names')
        except Exception as e:
            print(f'alioth monster index FAIL: {e}')
            _ALIOTH_MONSTER_IDS = {}
            _ALIOTH_MONSTER_IDS_NORM = {}
    if name in _ALIOTH_MONSTER_IDS:
        return _ALIOTH_MONSTER_IDS[name]
    n = re.sub(r'[^a-z0-9]', '', str(name).lower())
    return (_ALIOTH_MONSTER_IDS_NORM or {}).get(n)

def fetch_alioth_monster_skills(monster_id):
    url = f'https://alioth.wiki/en/sr/monster/{monster_id}'
    html = fetch(url, headers=UA)
    skills = []
    name_re = re.compile(r'<span class="text-base sm:text-lg font-bold leading-\[1\.7\]">([^<]+)</span>')
    matches = list(name_re.finditer(html))
    for i, m in enumerate(matches):
        b = html[m.start(): matches[i + 1].start() if i + 1 < len(matches) else m.start() + 4000]
        nm = m.group(1).strip()
        ds = re.search(r'<h2 class="text-sm sm:text-base leading-\[1\.7\] mb-3">([^<]*)</h2>', b)
        sid = re.search(r'<span class="text-xs sm:text-sm font-bold">(Skill\d+)</span>', b)
        tp = re.search(r'<span class="text-\[10px\] sm:text-xs font-bold[^>]*>\s*\[([^\]]+)\]\s*</span>', b)
        en = re.search(r'_ENERGY\.png.*?text-\(--alioth-highlight-color\)">\+?(\d+)</span>', b, re.S)
        pa = re.search(r'<h2 class="text-xs font-bold sm:text-sm">\s*\[([^\]]+)\]\s*</h2>', b)
        sk = {'name': nm}
        if ds:
            sk['desc'] = strip_html(ds.group(1)).strip()
        if sid:
            sk['skillId'] = sid.group(1)
        if tp:
            t = strip_html(tp.group(1)).strip()
            sk['type'] = t
            if t.lower() in ('charging','charge'):
                sk['cast'] = True
        if en:
            sk['energy'] = int(en.group(1))
        if pa:
            arr = _parse_param_array('[' + pa.group(1) + ']')
            if arr is not None:
                sk['params'] = arr
        skills.append(sk)
    return skills

def merge_enemy_skills(fandom_skills, alioth_skills):
    def norm(n):
        return re.sub(r'[^a-z0-9]', '', (n or '').lower())
    by_name = {norm(s.get('name')): s for s in alioth_skills}
    merged = []
    used = set()
    for fs in fandom_skills:
        n = norm(fs.get('name'))
        a = by_name.get(n)
        if not a:
            for k, v in by_name.items():
                if k and (k in n or n in k):
                    a = v
                    break
        item = dict(fs)
        if a:
            used.add(norm(a.get('name')))
            if a.get('skillId'):
                item['skillId'] = a['skillId']
            if a.get('params') is not None:
                item['params'] = a['params']
            if a.get('energy') is not None and not item.get('energy'):
                item['energy'] = a['energy']
            if a.get('desc') and (not item.get('desc') or len(a['desc']) > len(item.get('desc', ''))):
                item['descAlioth'] = a['desc']
        merged.append(item)
    for a in alioth_skills:
        n = norm(a.get('name'))
        if n in used or any(norm(x.get('name')) == n for x in merged):
            continue
        item = {'name': a.get('name'), 'type': None, 'desc': a.get('desc', '')}
        for k in ('skillId', 'params', 'energy'):
            if k in a:
                item[k] = a[k]
        merged.append(item)
    order = [s.get('skillId') for s in alioth_skills if s.get('skillId')]
    return merged, order

def _fetch_one_enemy(e, i, n, with_alioth=True):
    title = e.get('title') or e.get('baseName')
    if not title:
        return False
    try:
        wt_raw = fetch(f"{FANDOM_API}?action=parse&page={urllib.parse.quote(title)}&format=json&prop=wikitext")
        wt = json.loads(wt_raw).get('parse', {}).get('wikitext', {}).get('*', '')
        fandom_skills = parse_enemy_skills_from_wikitext(wt)
        alioth_skills = []
        order = []
        aid = None
        if with_alioth:
            try:
                base_aid = alioth_monster_id(e.get('baseName') or title)
                if base_aid:
                    candidates = [base_aid, base_aid + 1, base_aid + 2]
                    best = []
                    best_id = None
                    for cand in candidates:
                        try:
                            got = fetch_alioth_monster_skills(cand)
                            if len(got) > len(best):
                                best, best_id = got, cand
                            if len(best) >= 4:
                                break
                        except Exception:
                            continue
                    alioth_skills, aid = best, best_id
            except Exception:
                alioth_skills = []
        merged, order = merge_enemy_skills(fandom_skills, alioth_skills) if with_alioth else (fandom_skills, e.get('actionOrder') or [])
        if merged:
            e['skills'] = merged
        if with_alioth and alioth_skills:
            e['aliothSkills'] = alioth_skills
        if with_alioth and order:
            e['actionOrder'] = order
        if with_alioth and aid:
            e['aliothId'] = aid
        unique = parse_enemy_unique_statuses_from_wikitext(wt)
        if unique:
            e['uniqueStatusEffects'] = unique
        notes = parse_enemy_gameplay_notes_from_wikitext(wt)
        if notes:
            e['gameplayNotes'] = notes
        print(f'  [{i+1}/{n}] {title}... ok skills={len(merged)} alioth={len(alioth_skills)} order={len(order)} unique={len(unique)}', flush=True)
        return True
    except Exception as ex:
        print(f'  [{i+1}/{n}] {title}... FAIL: {ex}', flush=True)
        return False


def _compact_json_text(text):
    import re as _re
    pattern = _re.compile(r'\[\n([^\[\]{}]*?)\n\s*\]', _re.S)
    def repl(m):
        inner = m.group(1)
        parts = [p.strip().rstrip(',') for p in inner.strip().split('\n') if p.strip()]
        if not parts: return '[]'
        joined = ', '.join(parts)
        if len(joined) > 220: return m.group(0)
        if any(p.startswith('{') or p.startswith('[') for p in parts): return m.group(0)
        return '[' + joined + ']'
    for _ in range(6):
        text2 = pattern.sub(repl, text)
        if text2 == text: break
        text = text2
    return text

def write_enemies_json(enemies):
    text = json.dumps(enemies, ensure_ascii=False, indent=2) + '\n'
    with open(ENEMY_PATH, 'w', encoding='utf-8', newline='\n') as f:
        f.write(_compact_json_text(text))

def fetch_enemies(only=None, workers=20, with_alioth=True, save_every=25):
    if not os.path.exists(ENEMY_PATH):
        print(f'Error: {ENEMY_PATH} not found')
        sys.exit(1)
    enemies = json.load(open(ENEMY_PATH, encoding='utf8'))
    print(f'fetching {len(enemies)} enemies with {workers} workers (alioth={with_alioth})...', flush=True)
    if with_alioth:
        try:
            alioth_monster_id('__prewarm__')
            print('alioth index ready', flush=True)
        except Exception as e:
            print(f'alioth index unavailable: {e}', flush=True)
    jobs = []
    for i, e in enumerate(enemies):
        title = e.get('title') or e.get('baseName')
        if not title:
            continue
        if only and str(title).lower() not in only and str(e.get('baseName', '')).lower() not in only:
            continue
        jobs.append((i, e))
    total = 0
    done = 0
    lock = __import__('threading').Lock()
    def save():
        write_enemies_json(enemies)
    def run_one(job):
        nonlocal total, done
        i, e = job
        ok = _fetch_one_enemy(e, i, len(enemies), with_alioth=with_alioth)
        with lock:
            done += 1
            if ok:
                total += 1
            if done % max(1, save_every) == 0:
                save()
    from concurrent.futures import ThreadPoolExecutor, as_completed
    with ThreadPoolExecutor(max_workers=max(1, workers)) as ex:
        futs = [ex.submit(run_one, job) for job in jobs]
        for _ in as_completed(futs):
            pass
    save()
    print(f'Saved {len(enemies)} enemies ({total} updated)')


def main():
    ap = argparse.ArgumentParser(description='Unified HSR data fetcher.')
    sub = ap.add_subparsers(dest='cmd', required=True)

    p = sub.add_parser('chars', help='characters.json (skills/ranks/memosprite/teams/tags) + light cones + relic sets')
    p.add_argument('--only', default=None, help='comma-separated char ids or names')
    p.add_argument('--no-notes', action='store_true', help='skip fandom Gameplay Notes')
    p.add_argument('--no-enrich', action='store_true', help='skip name enrichment')

    p = sub.add_parser('tags', help='refresh only nanoka skill tags in characters.json')
    p.add_argument('--only', default=None)

    sub.add_parser('clean', help='drop raw skill `type`/`tag` enums from characters.json (offline)')

    sub.add_parser('lightcones', help='data/lightcones.json')
    sub.add_parser('relicsets', help='data/relicsets.json')
    p = sub.add_parser('enemies', help='enemies.json (fandom skills/descs + alioth order/params)')
    p.add_argument('--only', default=None, help='comma-separated enemy titles/base names')
    p.add_argument('--workers', type=int, default=20, help='parallel fetch workers')
    p.add_argument('--no-alioth', action='store_true', help='skip alioth requests (fandom only, faster)')
    p.add_argument('--save-every', type=int, default=25, help='save every N enemies')
    sub.add_parser('combat', help='fandom combat mechanics + relic stats')
    sub.add_parser('hits', help='data/skill_hits.json (hit splits)')

    p = sub.add_parser('eidolon-icons', help='eidolon / EX icons into public/icons')
    p.add_argument('--force', action='store_true')

    p = sub.add_parser('status-icons', help='status icons into public/icons')
    p.add_argument('--force', action='store_true')

    p = sub.add_parser('ability-icons', help='ability icons into public/icons')
    p.add_argument('--force', action='store_true')

    p = sub.add_parser('cone-icons', help='light-cone icons into public/icons')
    p.add_argument('--force', action='store_true')

    p = sub.add_parser('tutorials', help='docs/tutorials from alioth.wiki')
    p.add_argument('--pages', default='1-7')
    p.add_argument('--out', default=os.path.join(DOCS_DIR, 'tutorials'))

    sub.add_parser('presets', help='regenerate src/core/presets.ts')
    sub.add_parser('mechanics', help='regenerate docs/combat_mechanics')
    sub.add_parser('all', help='chars + combat + hits + icons + tutorials + presets + mechanics')

    args = ap.parse_args()

    if args.cmd == 'chars':
        fetch_chars(only=_only_set(args.only), notes=not args.no_notes, enrich=not args.no_enrich)
    elif args.cmd == 'tags':
        refresh_tags(only=_only_set(args.only))
    elif args.cmd == 'clean':
        clean_raw_enums()
    elif args.cmd == 'lightcones':
        fetch_lightcones()
    elif args.cmd == 'relicsets':
        fetch_relicsets()
    elif args.cmd == 'enemies':
        fetch_enemies(only=_only_set(args.only), workers=getattr(args,'workers',20), with_alioth=not getattr(args,'no_alioth', False), save_every=getattr(args,'save_every',25))
    elif args.cmd == 'combat':
        fetch_combat()
    elif args.cmd == 'hits':
        fetch_hits()
    elif args.cmd == 'eidolon-icons':
        fetch_eidolon_icons(args.force)
    elif args.cmd == 'status-icons':
        fetch_status_icons(args.force)
    elif args.cmd == 'ability-icons':
        fetch_ability_icons(args.force)
    elif args.cmd == 'cone-icons':
        fetch_cone_icons(args.force)
    elif args.cmd == 'tutorials':
        fetch_tutorials(_page_range(args.pages), args.out)
    elif args.cmd == 'presets':
        gen_presets()
    elif args.cmd == 'mechanics':
        gen_mechanics_docs()
    elif args.cmd == 'all':
        fetch_chars()
        fetch_combat()
        fetch_hits()
        fetch_eidolon_icons(False)
        fetch_status_icons(False)
        fetch_ability_icons(False)
        fetch_cone_icons(False)
        fetch_tutorials(_page_range('1-7'), os.path.join(DOCS_DIR, 'tutorials'))
        gen_presets()
        gen_mechanics_docs()


if __name__ == '__main__':
    main()
