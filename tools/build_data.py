"""Build docs/data/*.json and docs/img/rooms/ from the parsed game tables.

Inputs (produced by the extraction step in _work/, see README):
  _work/tables/RoomKind.json, _work/tables/Strings.json, _work/sprites/rooms/*.png
"""
import json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, "_work")
SITE = os.path.join(ROOT, "docs")

rooms = json.load(open(os.path.join(WORK, "tables", "RoomKind.json"), encoding="utf-8"))["Sheet1"]
S = json.load(open(os.path.join(WORK, "tables", "Strings.json"), encoding="utf-8"))
# 언어: DMH_LANG=ko(기본)/en/ja. 게임 글은 Strings의 그 언어 칸에서 가져오고(비면 한국어), 결과는 docs/data/<언어>/ 에 쓴다.
# 사이트가 직접 붙인 이름표(시설 종류 등)는 한국어 그대로 두고, 화면에서 i18n.js가 바꾼다.
LANG = os.environ.get("DMH_LANG", "ko")
COL = {"ko": "Kor", "en": "Eng", "ja": "Jpn"}[LANG]
DATA = os.path.join(SITE, "data") if LANG == "ko" else os.path.join(SITE, "data", LANG)
tr = lambda x: x.get(COL) or x["Kor"]
name_ko = {x["ID"]: tr(x) for x in S["ROOM"]}
desc_ko = {x["ID"]: tr(x) for x in S["RUMDSC"]}
buff_ko = {x["ID"][1:].upper(): tr(x) for x in S["BUFF"]}

TYPE_KO = {"eFight": "전투", "eTrap": "함정", "eFunction": "기능", "eShrine": "성소"}


def fmt_num(v):
    return str(int(v)) if float(v).is_integer() else ("%g" % v)


def render_desc(text, r):
    def sub(m):
        tok = m.group(1)
        if tok == "V1":
            return fmt_num(r["Value1"])
        if tok == "V2":
            return fmt_num(r["Value2"])
        if tok == "V1P":
            return fmt_num(round(r["Value1"] * 100, 2)) + "%"
        if tok == "V2P":
            return fmt_num(round(r["Value2"] * 100, 2)) + "%"
        if tok.startswith("B_") and tok[2:] in buff_ko:
            return "〔" + buff_ko[tok[2:]] + "〕"
        # level/run-dependent values ([DMG], [BV], [SOUL] ...) stay as a marker
        return "{" + tok + "}"

    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\[([A-Z0-9_]+)\]", sub, text)


img_src = os.path.join(WORK, "sprites", "rooms")
img_dst = os.path.join(SITE, "img", "rooms")
os.makedirs(img_dst, exist_ok=True)

out = []
for r in rooms:
    if r["Key"] in ("eNone", "eDarkRoad"):
        continue
    recipe = [] if r["Recipe"] in ("-", "", "0") else r["Recipe"].split(",")
    icon = None
    if os.path.exists(os.path.join(img_src, r["Sprite"] + ".png")):
        icon = "img/rooms/%s.png" % r["Sprite"]
        shutil.copyfile(os.path.join(img_src, r["Sprite"] + ".png"), os.path.join(SITE, icon))
    out.append({
        "key": r["Key"],
        "name": name_ko.get(r["Name"], r["Key"]),
        "desc": render_desc(desc_ko.get(r["Desc"], ""), r),
        "type": TYPE_KO.get(r["Type"], r["Type"]),
        "grade": r["Grade"],
        "recipe": recipe,
        "unique": r["Unique"],
        "event": r["Event"],
        "story": r["Story"],
        "showDic": r["ShowDic"],
        "lock": r["Lock"],  # 처음에는 잠겨 있음 (마계 상점·이벤트로 해금)
        "icon": icon,
    })

keys = {f["key"] for f in out}
for f in out:
    for m in f["recipe"]:
        assert m in keys, (f["key"], m)

# 스토리 전용 시설 (eSTAltar* "제단 1~4단계", 레시피 없음)은 일반 제단의 복제라 데이터에서 뺀다 (사용자 결정).
# 예전에 저장된 배치·보관 목록은 app.js의 ALIAS가 일반 시설 키로 바꿔 준다.
story = [f for f in out if f["story"]]
used = {m for f in out for m in f["recipe"]}
assert not any(f["key"] in used for f in story), "story facility used in a recipe"
out = [f for f in out if not f["story"]]
sys.stdout.reconfigure(encoding="utf-8")
print("dropped story facilities:", [f["key"] for f in story])

os.makedirs(DATA, exist_ok=True)
json.dump(out, open(os.path.join(DATA, "facilities.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# ---- maps -------------------------------------------------------------
maps_raw = json.load(open(os.path.join(WORK, "tables", "Map.json"), encoding="utf-8"))["Sheet1"]
map_name = {x["ID"]: tr(x) for x in S["MAP"]}
map_desc = {x["ID"]: tr(x) for x in S["MAPDSC"]}
effect_ko = {x["ID"]: tr(x) for x in S["MAPEFFECT"]}
buff_by_key = {x["ID"]: tr(x) for x in S["BUFF"]}


def xy(s):
    x, y = s.split(",")
    return [int(x), int(y)]


def render_effect(spec):
    parts = spec.split(",")
    text = effect_ko.get(parts[0], parts[0])
    args = parts[1:]
    if "[BUFF]" in text and args:
        text = text.replace("[BUFF]", buff_by_key.get(args[0], args[0]))
        args = args[1:]
    if args:
        v = float(args[0])
        text = text.replace("[V1P]", fmt_num(round(v * 100, 2)) + "%").replace("[V1]", fmt_num(v))
    return text


maps = []
for m in maps_raw:
    grid = [xy(c) for c in m["Grid"].split("/")]
    roads = m["Road"].split("/")
    shrines = [] if m["RandomShrine"] == "-" else [xy(c) for c in m["RandomShrine"].split("/")]
    maps.append({
        "key": m["Key"],
        "name": map_name.get(m["Key"], m["Key"]),
        "desc": map_desc.get(m["Key"], "") if m["Key"] != "eNone" else "",
        "cells": [{"x": g[0], "y": g[1], "road": r} for g, r in zip(grid, roads)],
        "shrines": shrines,
        "enter": [xy(c)[1] for c in m["Enter"].split("/")],
        "buff": [] if m["Buff"] == "-" else [render_effect(e) for e in m["Buff"].split("/")],
        "debuff": [] if m["DeBuff"] == "-" else [render_effect(e) for e in m["DeBuff"].split("/")],
    })

# 일반 맵: 게임 데이터는 3x3, 유물 등으로 최대 5x5까지 늘어남 -> 두 가지 프리셋으로 제공
def full_grid(xs, ys):
    cells = []
    for x in xs:
        for y in ys:
            road = "".join(d for d, ok in (("T", y + 1 in ys), ("B", y - 1 in ys), ("L", x + 1 in xs), ("R", x - 1 in xs)) if ok)
            cells.append({"x": x, "y": y, "road": road})
    return cells

normal = maps[0]
assert normal["key"] == "eNone"
normal["name"] = "일반 (3×3)"
# 상단부·하단부까지 넓히면 입구는 맨 위·가운데·맨 아래 줄 (사용자 확인, 2026-12)
# 키는 eNone5 그대로 (저장된 배치 호환). 실제 크기는 가로 6칸 x 세로 5줄 (사용자 확인)
normal5 = dict(normal, key="eNone5", name="일반 (6×5)", cells=full_grid(range(6), range(-2, 3)), enter=[2, 0, -2])
maps.insert(1, normal5)
json.dump(maps, open(os.path.join(DATA, "maps.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# ---- monsters & events --------------------------------------------------
# 몬스터·이벤트는 따로 둔 build_units.py 에서 만든다 (같은 테이블 로더를 쓰지만 시설 데이터와는 독립).
import build_units  # noqa: E402  (tools/ is on sys.path when run as a script)
build_units.build(WORK, SITE, {f["key"] for f in out}, COL, DATA)

sys.stdout.reconfigure(encoding="utf-8")
print("facilities:", len(out), "with recipe:", sum(1 for f in out if f["recipe"]),
      "with icon:", sum(1 for f in out if f["icon"]))
print("maps:", len(maps))
for m in maps:
    print(" ", m["name"], len(m["cells"]), m["buff"], m["debuff"])

# 한국어로 만든 뒤 영어·일본어 판도 만든다 (같은 스크립트를 언어만 바꿔 다시 실행)
if LANG == "ko" and "--ko-only" not in sys.argv:
    import subprocess
    for lang in ("en", "ja"):
        print("==== %s ====" % lang)
        subprocess.run([sys.executable, os.path.abspath(__file__)], env=dict(os.environ, DMH_LANG=lang, PYTHONIOENCODING="utf-8"), check=True)
