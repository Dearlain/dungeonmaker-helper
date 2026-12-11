"""Build docs/data/monsters.json, docs/data/events.json and docs/img/monsters/ from the parsed tables.

Called from build_data.py. Inputs: _work/tables/{Unit,Skill,Keyword,Event,Relic,Book,RoomKind,Strings}.json,
_work/sprites/monsters/*.png (export_sprites.py with _work/monster_sprite_names.json).

Event text keeps links as {{kind:value}} markers; app.js turns them into chips:
  {{room:eKey}} 시설, {{mon:idx}} 몬스터, {{event:eStartKey}} 이벤트, {{relic:eKey}} 유물, {{book:eKey}} 책, {{equip:id}} 장비,
  {{name:표시 이름}} 그 밖의 이름(포로 등)
"""
import json, os, re, shutil, sys
from collections import defaultdict

KIND_KO = {"eMonGirl": "몬스터 소녀", "eMonGeneral": "일반 몬스터", "eHeroFallen": "타락용사"}
FLAG_KO = {"Rogue": "로그라이크", "Repeat": "반복", "ABYSS_POWER": "마계"}
OUTCOME_KO = {"Success": "성공", "Fail": "실패", "Win": "승리", "Lose": "패배", "Use": "성공", "Lost": "실패"}


def fmt(v):
    v = float(v)
    return str(int(v)) if v.is_integer() else ("%g" % round(v, 4))


def pct(v):
    return fmt(round(float(v) * 100, 2)) + "%"


def clean(text):
    text = text.replace("\\n", "\n")
    return re.sub(r"<[^>]+>", "", text).strip()


def build(WORK, SITE, facility_keys, COL="Kor", data=None):
    T = lambda n: json.load(open(os.path.join(WORK, "tables", n + ".json"), encoding="utf-8"))
    S = T("Strings")
    tr = lambda x: x.get(COL) or x["Kor"]  # 게임 글의 언어 칸 (비면 한국어)
    # 게임 글 안에 끼워 넣는 짧은 말 (따로 서는 이름표는 한국어로 두고 화면의 i18n.js가 바꾼다)
    W = {"Eng": {"perlv": " (+%s per level)", "mana": "Mana", "vol": " Vol.%d", "atk": "%s (+ATK×%s)", "cost": " Cost Reduction",
                 "skin": " Costume", "step": " (Step %s)", "equip": "Equipment %d"},
         "Jpn": {"perlv": "（レベルごとに+%s）", "mana": "マナ", "vol": " %d巻", "atk": "%s(+攻撃力×%s)", "cost": " コスト減少",
                 "skin": " コスチューム", "step": "（%s段階）", "equip": "装備 %d"}}.get(COL, {})
    w = lambda k, ko_: W.get(k, ko_)
    from i18n_build import make_K  # 빌드가 만드는 문장의 영어·일본어판
    K = make_K(COL)
    ko = lambda sheet: {x["ID"]: tr(x) for x in S[sheet]}
    unit_ko, skill_ko, skdsc_ko = ko("UNIT"), ko("SKILL"), ko("SKLDSC")
    buff_ko = {x["ID"][1:].upper(): tr(x) for x in S["BUFF"]}
    buff_by_key = ko("BUFF")
    kw_ko, kwdsc_ko, kwsub_ko = ko("KEYWORD"), ko("KEYWORDDESC"), ko("KEYWORDSUBDDESC")
    room_name = {r["Key"]: r["Name"] for r in T("RoomKind")["Sheet1"]}
    room_ko = {k: ko("ROOM").get(v, k) for k, v in room_name.items()}
    relic_ko = {r["Key"]: ko("RELIC").get(r["Name"], r["Key"]) for r in T("Relic")["Sheet1"]}
    book_ko = {b["Key"]: ko("BOOK").get(b["NameKey"], b["Key"]) for b in T("Book")["Sheet1"]}
    equip_ko = ko("EQUIP")
    fallen_tpl = ko("UI").get("ui_fallen", "타락한 [V1]")

    units = T("Unit")["Sheet1"]
    skills = {s["Index"]: s for s in T("Skill")["Data"]}

    def unit_name(idx):
        idx = int(float(idx))
        if str(idx) in unit_ko:
            return unit_ko[str(idx)]
        if 20000 <= idx < 30000 and str(idx - 10000) in unit_ko:  # 타락용사 = "타락한 " + 원래 용사 이름
            return fallen_tpl.replace("[V1]", unit_ko[str(idx - 10000)])
        return "ID %d" % idx

    # ---------------- skills ----------------
    def lv_note(fac):
        return "" if not fac or float(fac) == 0 else w("perlv", " (레벨당 +%s)") % fmt(fac)

    def render_skill(key):
        s = skills.get(key)
        if not s:
            return None
        buffs = [b.split(",") for b in s["BuffID"].split("/") if b and b != "eNone,0" and not b.startswith("eNone")]
        bfac = s["BLvFac"].split(",")
        sbuff = s["StartBuffID"].split("/")[0].split(",")  # 용사 스킬은 "버프,값/조건" 꼴도 있다

        def sub(m):
            tok = m.group(1)
            if tok in ("BV", "BV2", "BV3"):
                i = {"BV": 0, "BV2": 1, "BV3": 2}[tok]
                if i < len(buffs) and len(buffs[i]) > 1:
                    return fmt(buffs[i][1]) + lv_note(bfac[i] if i < len(bfac) else 0)
            if tok == "SBV" and len(sbuff) > 1:
                return fmt(sbuff[1]) + lv_note(s["SBLvFac"].split(",")[0])
            if tok == "V1":
                return fmt(s["Value01"]) + lv_note(s["V1LvFac"])
            if tok == "V1P":
                return pct(s["Value01"]) + ("" if not s["V1LvFac"] else w("perlv", " (레벨당 +%s)") % pct(s["V1LvFac"]))
            if tok == "V2":
                return fmt(s["Value02"])
            if tok == "V2P":
                return pct(s["Value02"])
            if tok == "CHARGE" and s["Charge"]:
                return fmt(s["Charge"])
            if tok == "REPEAT" and s["Repeat"]:
                return fmt(s["Repeat"])
            if tok.startswith("B_") and tok[2:] in buff_ko:
                return "〔" + buff_ko[tok[2:]] + "〕"
            return "{" + tok + "}"

        desc = re.sub(r"\[([A-Z0-9_]+)\]", sub, clean(skdsc_ko.get(key, "")))
        out = {"name": skill_ko.get(key, key), "desc": desc}
        if s["Damage"] or s["AtkFac"]:
            out["dmg"] = [s["Damage"], s["AtkFac"]]
        return out

    # ---------------- keywords (시너지) ----------------
    kw_rows = defaultdict(list)
    for r in T("Keyword")["Sheet1"]:
        kw_rows[r["Name"]].append(r)

    def kw_step(r):
        # Desc = "효과@[토큰]:[값]@..." 를 쉼표로 여러 개. 값: [V1] [V1P] [V2] [V2P], [B1].. = Buff 목록의 n번째
        vals = {"[V1]": fmt(r["V1"]), "[V1P]": pct(r["V1"]), "[V2]": fmt(r["V2"]), "[V2P]": pct(r["V2"])}
        for i, b in enumerate(r["Buff"].split(","), 1):
            vals["[B%d]" % i] = buff_by_key.get(b, b)
        texts = []
        for eff in r["Desc"].split(","):
            parts = eff.split("@")
            text = kwsub_ko.get(parts[0], parts[0])
            for p in parts[1:]:
                tok, _, src = p.partition(":")
                text = text.replace(tok, vals.get(src, src))
            texts.append(re.sub(r"\[B_([A-Z]+)\]", lambda m: buff_ko.get(m.group(1), m.group(1)), text))
        return {"n": r["Stack"], "text": clean(" · ".join(texts))}

    def kw_desc(k):
        d = re.sub(r"\[B_([A-Z]+)\]", lambda m: "〔" + buff_ko.get(m.group(1), m.group(1)) + "〕", kwdsc_ko.get(k, ""))
        return clean(d)

    # ---------------- monsters ----------------
    img_src = os.path.join(WORK, "sprites", "monsters")
    img_dst = os.path.join(SITE, "img", "monsters")
    os.makedirs(img_dst, exist_ok=True)
    mons, used_kw = [], set()
    for u in units:
        if u["UnitType"] not in KIND_KO or u["Flag"] == "rogue" or u["Idx"] < 0:
            continue
        idx = int(u["Idx"])
        icon = None
        png = os.path.join(img_src, u["Sprite"] + "_icon.png")
        if os.path.exists(png):
            icon = "img/monsters/%s.png" % u["Sprite"]
            shutil.copyfile(png, os.path.join(SITE, icon))
        sk = [render_skill(k) for k in u["StartSkill"].split(",") if k not in ("eNone", "-", "")]
        kws = [k for k in u["Keyword"].split(",") if k not in ("-", "eNone", "")]
        used_kw.update(kws)
        mons.append({
            "id": idx,
            "name": unit_name(idx),
            "kind": KIND_KO[u["UnitType"]],
            "grade": u["Grade"],
            "hp": [u["HPBase"], u["HPGrow"]],
            "atk": [u["AtkBase"], u["AtkGrow"]],
            "def": [u["DefBase"], u["DefGrow"]],
            "skills": [s for s in sk if s],
            "keywords": kws,
            "recipe": [] if u["Recipe"] in ("-", "", "0") else [int(x) for x in u["Recipe"].split(",")],
            "event": u["Event"],
            "equip": u["BeEquip"],  # 장비를 낄 수 있는지
            "lock": u["Lock"],  # 처음에는 잠겨 있음
            "showDic": u["ShowDic"],
            "icon": icon,
        })
    ids = {m["id"] for m in mons}
    for m in mons:
        m["recipe"] = [r for r in m["recipe"] if r in ids]
    # Category: eElemental(타락·화염·어둠…) / eJob(암살자·수호자…). 게임 속 분류 이름은 문자열에 없어 속성/직업으로 부른다.
    KW_CAT = {"eElemental": "속성", "eJob": "직업"}
    keywords = {k: {"name": kw_ko.get(k, k), "cat": KW_CAT.get(kw_rows[k][0]["Category"], "") if kw_rows[k] else "",
                    "desc": kw_desc(k), "steps": [kw_step(r) for r in sorted(kw_rows[k], key=lambda r: r["Stack"])]}
                for k in sorted(used_kw)}

    # ---------------- 유물 (로그라이크 전용은 빼 둔다: Flag 에 rogue) ----------------
    # Grade 0~4 의 이름(일반/고급/희귀…)은 코드에서 확인하지 못해 숫자로만 보여 준다.
    rlcdsc_ko = ko("RLCDSC")
    power_ko = {x["ID"][1:].upper(): tr(x) for x in S["POWER"]}
    pw_names = {x["ID"]: tr(x) for x in S["POWER"]}
    for x in T("Power")["Data"]:  # 토큰 이름이 키와 다른 것도 있다 ([P_THNBOLT] = eThunderbolt)
        if x["Replace"].startswith("[P_") and x["ID"] in pw_names:
            power_ko[x["Replace"][3:-1]] = pw_names[x["ID"]]
    mw_name = {m["Idx"]: unit_name(m["MonID"]) for m in T("Mawang")["Sheet1"]}
    r_src = os.path.join(WORK, "sprites", "relics")
    r_dst = os.path.join(SITE, "img", "relics")
    os.makedirs(r_dst, exist_ok=True)

    def relic_desc(r):
        def sub(m):
            tok = m.group(1)
            if tok == "V1":
                return fmt(r["Value01"]) + lv_note(r["V1LV"])
            if tok == "V1P":
                return pct(r["Value01"]) + ("" if not r["V1LV"] else w("perlv", " (레벨당 +%s)") % pct(r["V1LV"]))
            if tok == "V2":
                return fmt(r["Value02"])
            if tok == "V2P":
                return pct(r["Value02"])
            if tok.startswith("B_") and tok[2:] in buff_ko:
                return "〔" + buff_ko[tok[2:]] + "〕"
            if tok.startswith("P_") and tok[2:] in power_ko:  # 마왕 능력 이름
                return "「" + power_ko[tok[2:]] + "」"
            if tok in ("MANACRYSTAL", "EMPTY_MANACRYSTAL"):  # 게임에서는 마나 결정 아이콘
                return w("mana", "마나")
            return "{" + tok + "}"
        return re.sub(r"\[([A-Z0-9_]+)\]", sub, clean(rlcdsc_ko.get(r["Desc"], "")))

    relics = []
    for r in T("Relic")["Sheet1"]:
        if "rogue" in r["Flag"]:
            continue
        icon = None
        png = os.path.join(r_src, r["Sprite"] + ".png")
        if os.path.exists(png):
            icon = "img/relics/%s.png" % r["Sprite"]
            shutil.copyfile(png, os.path.join(SITE, icon))
        relics.append({"key": r["Key"], "name": relic_ko[r["Key"]], "desc": relic_desc(r), "grade": r["Grade"],
                       "event": r["Event"], "lock": r["Lock"], "showDic": r["ShowDic"],
                       "mawang": mw_name.get(r["Special"]) if r["Special"] != "eNone" else None, "icon": icon})
    relic_keys = {r["key"] for r in relics}

    # ---------------- 서적 (Book) ----------------
    # BookGroup 1 = 시리즈(Volume 1→2→…, PreRead = 앞 권)와 한 권짜리(소환서 등), 2 = 효과 책(Garde "0,1,2" 등급마다 V1이 다름).
    # 잠긴 책(Lock)은 마계 상점(RebirthStore) eUnlockBook 으로 푼다: StrValue = 책 키 + 등급 번호(1부터). 소환서 4권은 이벤트로만.
    bookdsc_ko = ko("BOOKDSC")
    store_rows = T("RebirthStore")["Sheet1"]
    book_rows = T("Book")["Sheet1"]
    book_by_key = {b["Key"]: b for b in book_rows}
    book_store = defaultdict(int)
    for r in store_rows:
        if r["SubCategory"] == "eUnlockBook":
            v = r["StrValue"]
            book_store[v if v in book_by_key else re.sub(r"\d+$", "", v)] += 1
    bk_src = os.path.join(WORK, "sprites", "books")
    bk_dst = os.path.join(SITE, "img", "books")
    os.makedirs(bk_dst, exist_ok=True)
    for g in range(5):
        if os.path.exists(os.path.join(bk_src, "Book%d.png" % g)):
            shutil.copyfile(os.path.join(bk_src, "Book%d.png" % g), os.path.join(bk_dst, "Book%d.png" % g))

    def book_name(b):
        name = ko("BOOK").get(b["NameKey"], b["Key"])
        buff = b["Buff"].split(",")[0]
        if "[BUFF]" in name:
            name = name.replace("[BUFF]", buff_by_key.get(buff, buff))
        return name + (w("vol", " %d권") % b["Volume"] if b["Volume"] else "")

    def book_desc(b):
        grades = b["Garde"].split(",")
        v1 = b["V1"].split(",")
        buff = b["Buff"].split(",")

        def val(i, p):
            x = v1[i] if i < len(v1) else v1[0]
            return pct(x) if p else fmt(x)

        def sub(m):
            tok = m.group(1)
            if tok in ("V1", "V1P"):
                vals = [val(i, tok == "V1P") for i in range(len(grades))]
                return " / ".join(dict.fromkeys(vals)) if len(set(vals)) > 1 else vals[0]
            if tok == "BV" and len(buff) > 1:
                return fmt(buff[1])
            if tok == "BUFF" and buff[0] in buff_by_key:
                return "〔" + buff_by_key[buff[0]] + "〕"
            if tok.startswith("B_") and tok[2:] in buff_ko:
                return "〔" + buff_ko[tok[2:]] + "〕"
            return "{" + tok + "}"
        return re.sub(r"\[([A-Z0-9_]+)\]", sub, clean(bookdsc_ko.get(b["DescKey"], "")))

    books_out = []
    for b in book_rows:
        grades = [int(g) for g in b["Garde"].split(",")]
        summon = int(float(b["V1"])) if b["DescKey"] == "bookdsc_get_monster" else None
        books_out.append({
            "key": b["Key"], "name": book_name(b), "series": ko("BOOK").get(b["NameKey"], b["Key"]).replace("[BUFF] ~ ", ""),
            "kind": "소환서" if summon else "효과 책" if b["BookGroup"] == 2 else "시리즈" if b["Volume"] else "한 권",
            "grades": grades, "vol": b["Volume"], "pre": b["PreRead"] if b["PreRead"] in book_by_key else None,
            "desc": book_desc(b), "lock": b["Lock"], "store": book_store.get(b["Key"], 0),
            "buff": b["Buff"].split(",")[0] if b["Buff"].split(",")[0] not in ("eNone", "-") else None,
            "mon": summon if summon in ids else None,
            "icon": "img/books/Book%d.png" % grades[0],
        })
    book_keys = {b["key"] for b in books_out}
    book_full = {b["key"]: b["name"] for b in books_out}

    # ---------------- 장비 (Equipment) ----------------
    # 일반 장비(Origin -1, 이름 = EQUIP 문자열), 보옥(Origin = 몬스터·타락용사 Idx, "[V1]의 보옥"), 키워드 보석(Flag KEYWORD).
    # 로그라이크(Flag rogue)는 뺀다. 잠긴 장비는 마계 상점 eUnlockEquip(Value = 장비 Id)으로 푼다.
    eq_src = os.path.join(WORK, "sprites", "equips")
    eq_dst = os.path.join(SITE, "img", "equips")
    os.makedirs(eq_dst, exist_ok=True)
    gem_tpl = ko("UI").get("ui_monster_equip", "[V1]의 보옥")
    equip_store = {int(r["Value"]) for r in store_rows if r["SubCategory"] == "eUnlockEquip"}
    equips = []
    for r in T("Equipment")["Sheet1"]:
        if r["Flag"] == "rogue":
            continue
        kw = r["Flag"] == "KEYWORD"
        origin = int(r["Origin"]) if r["Origin"] != -1 else None
        icon = None
        png = os.path.join(eq_src, r["Icon"] + ".png")
        if not kw and os.path.exists(png):  # 키워드 보석의 Icon(eVenom 등)은 같은 이름의 다른 그림이라 쓰지 않는다
            icon = "img/equips/%s.png" % r["Icon"]
            shutil.copyfile(png, os.path.join(SITE, icon))
        if origin and unit_name(origin).startswith("ID "):
            continue  # 없는 유닛의 보옥 (Origin 133)
        if origin:
            name = gem_tpl.replace("[V1]", unit_name(origin))
        else:
            name = equip_ko.get(str(r["Id"]), w("equip", "장비 %d") % r["Id"])
        skill = None
        if r["Skill"] == "Random":
            skill = {"name": "무작위", "desc": "얻을 때 스킬 하나가 무작위로 붙습니다."}
        elif r["Skill"] not in ("-", ""):
            skill = render_skill(r["Skill"])
        equips.append({
            "id": r["Id"], "name": name, "kind": "키워드 보석" if kw else "보옥" if origin else "일반 장비",
            "grade": r["Grade"], "hp": r["HP"], "atk": r["Attack"], "def": r["Defence"], "skill": skill,
            "kw": r["Icon"] if kw else None, "mon": origin if origin in ids else None,
            "lock": r["Lock"], "store": r["Id"] in equip_store, "event": r["Event"], "showDic": r["ShowDic"], "icon": icon,
        })
    equip_ids = {e["id"] for e in equips}

    # ---------------- 마왕 (Mawang + Unit + Power + MWRebirthChar 환생 특성 + BeyondTS 초월 특성) ----------------
    m_src = os.path.join(WORK, "sprites", "mawang")
    m_dst = os.path.join(SITE, "img", "mawang")
    os.makedirs(m_dst, exist_ok=True)

    def m_icon(name):
        png = os.path.join(m_src, name + ".png")
        if not os.path.exists(png):
            return None
        shutil.copyfile(png, os.path.join(m_dst, name + ".png"))
        return "img/mawang/%s.png" % name

    def buffs_of(spec):
        return [b.split(",") for b in spec.split("/") if b and not b.startswith("eNone") and b != "-"]

    def tok_common(tok, v1, v2):
        if tok == "V1":
            return fmt(v1)
        if tok == "V1P":
            return pct(v1)
        if tok == "V2":
            return fmt(v2)
        if tok == "V2P":
            return pct(v2)
        if tok.startswith("B_") and tok[2:] in buff_ko:
            return "〔" + buff_ko[tok[2:]] + "〕"
        if tok.startswith("P_") and tok[2:] in power_ko:
            return "「" + power_ko[tok[2:]] + "」"
        return None

    pw_ko, pwdsc_ko = ko("POWER"), ko("PWRDSC")
    powers = {x["ID"]: x for x in T("Power")["Data"]}

    def power_json(k):
        x = powers[k]
        bl = buffs_of(x["Buff"])

        def sub(m):
            tok = m.group(1)
            if tok == "DMG":
                return w("atk", "%s(+공격력×%s)") % (fmt(x["Dmg"]), fmt(x["ATK"])) if x["ATK"] else fmt(x["Dmg"])
            if tok == "VATK":
                return fmt(x["VATK"])
            if tok in ("BV", "BV2", "BV3"):
                i = {"BV": 0, "BV2": 1, "BV3": 2}[tok]
                return fmt(bl[i][1]) if i < len(bl) and len(bl[i]) > 1 else "?"
            if tok in ("BUFF1", "BUFF2", "BUFF3"):
                i = int(tok[-1]) - 1
                return "〔" + buff_by_key.get(bl[i][0], bl[i][0]) + "〕" if i < len(bl) else "?"
            r = tok_common(tok, x["V1"], x["V2"])
            return r if r is not None else "{" + tok + "}"
        return {"key": k, "name": pw_ko.get(k, k), "cost": x["Cost"],
                "desc": re.sub(r"\[([A-Z0-9_]+)\]", sub, clean(pwdsc_ko.get(k, ""))), "icon": m_icon(x["sprite"])}

    mwrc_ko, mwrcdsc_ko = ko("MWRC"), ko("MWRCDSC")
    mwc_store = {r["StrValue"] for r in T("RebirthStore")["Sheet1"] if r["Category"] == "eUnlockMWC"}
    traits = defaultdict(list)
    for r in T("MWRebirthChar")["Sheet1"]:
        desc = re.sub(r"\[([A-Z0-9_]+)\]", lambda m: tok_common(m.group(1), r["Value"], r["V2"]) or "{" + m.group(1) + "}",
                      clean(mwrcdsc_ko.get(r["Index"], "")))
        traits[r["Mawang"]].append({"lv": r["Lv"], "name": mwrc_ko.get(r["Index"], r["Index"]), "desc": desc, "store": r["Index"] in mwc_store})
    bts = {r["Key"]: r for r in T("BeyondTS")["Sheet1"]}
    bts_ko, btsdsc_ko = ko("BEYONDTS"), ko("BEYONDTSDSC")

    def beyond_json(k):
        r = bts[k]
        names = [buff_by_key.get(b, b) for b in r["Buff"].split(",") if b not in ("-", "eNone", "")]
        sub = lambda m: "〔" + names[int(m.group(1))] + "〕" if int(m.group(1)) < len(names) else ""
        val = (pct(r["Value"]) if r["Percent"] else fmt(r["Value"]))
        return {"name": re.sub(r"\[BUFF_(\d)\]", sub, bts_ko.get(k, k)).replace("〔", "").replace("〕", ""),
                "desc": re.sub(r"\[BUFF_(\d)\]", sub, clean(btsdsc_ko.get(k, ""))), "per": val, "max": r["Max"]}

    skin_ko = ko("UNITSKIN")
    unlock_store = {int(r["Value"]) for r in T("RebirthStore")["Sheet1"] if r["Category"] == "eUnlock" and r["Key"].startswith("eMW")}
    chal_ko = ko("CHALLENGEBATTLE")
    chal = defaultdict(list)  # 마왕 idx -> [(도전 이름, 보상 종류)]
    for c in T("ChallengeBattle")["Sheet1"]:
        for col, what in (("RewardNormal", "마왕"), ("RewardHard", "각성"), ("RewardLegend", "초월")):
            kind, _, v = c[col].partition(",")
            if kind in ("eMW", "eMWWake", "eMWBeyond") and v.isdigit():
                chal[int(v)].append({"name": chal_ko.get(c["Key"], c["Key"]), "what": what,
                                     "diff": {"마왕": "보통", "각성": "어려움", "초월": "전설"}[what]})
    unit_by_idx_all = {int(u["Idx"]): u for u in units}
    RACE_KO = {"eDemon": "악마", "eUndead": "언데드"}
    mawangs = []
    for mw in T("Mawang")["Sheet1"]:
        idx = int(mw["MonID"])
        u = unit_by_idx_all[idx]
        mw_chal = [c for c in chal.get(idx, []) if c["what"] == "마왕"]
        if mw_chal:
            unlock = "도전모드에서 해금"
        elif idx in unlock_store:
            unlock = "마계 상점에서 해금"
        elif u["Lock"]:
            unlock = "스토리 진행으로 해금"
        else:
            unlock = "처음부터 사용 가능"
        skins = [skin_ko.get(k, k) for k in (mw["AvbSkin"] + "," + mw["SaleSkin"] + "," + mw["NoneSaleSkin"]).split(",")
                 if k not in ("eNone", "-", "") and not k.endswith("Def")]
        mawangs.append({
            "id": idx, "key": mw["Idx"], "name": unit_name(idx), "race": RACE_KO.get(u["Race"], u["Race"]),
            "icon": m_icon("Mon_%d_icon" % idx), "unlock": unlock, "challenge": chal.get(idx, []),
            "hp": [u["HPBase"], u["HPGrow"]], "atk": [u["AtkBase"], u["AtkGrow"]], "def": [u["DefBase"], u["DefGrow"]],
            "powers": [power_json(k) for k in mw["Power"].split(",") if k in powers],
            "traits": sorted(traits[mw["Idx"]], key=lambda t: t["lv"]),
            "beyond": [[beyond_json(k) for k in tier.split(",") if k in bts] for tier in mw["BeyondTS"].split("/")],
            "skins": skins,
        })

    # ---------------- 상태이상·버프 사전 (Buff + BUFDSC) ----------------
    # 로그라이크 전용 변형(…Rog, 용암 피부)은 로그라이크 모드에서 따로 다룬다.
    # 쓰는 곳(시설·몬스터·유물·권능…)은 app.js 가 설명문 속 〔이름〕 표시를 찾아서 모은다.
    b_src = os.path.join(WORK, "sprites", "buffs")
    b_dst = os.path.join(SITE, "img", "buffs")
    os.makedirs(b_dst, exist_ok=True)
    bufdsc_ko = ko("BUFDSC")
    brows = [r for r in T("Buff")["Sheet1"] if not r["ID"].endswith("Rog") and r["ID"] != "eLavaSkin"]
    anti_of = {r["AntiBuff"]: r["ID"] for r in brows if r["AntiBuff"] not in ("-", "")}
    buffs = []
    for r in brows:
        icon = None
        png = os.path.join(b_src, r["Icon"] + ".png")
        if os.path.exists(png):
            icon = "img/buffs/%s.png" % r["Icon"]
            shutil.copyfile(png, os.path.join(SITE, icon))
        desc = re.sub(r"\[([A-Z0-9_]+)\]", lambda m: tok_common(m.group(1), r["V1"], r["V2"]) or "{" + m.group(1) + "}",
                      clean(bufdsc_ko.get(r["Desc"], "")))
        buffs.append({"key": r["ID"], "name": buff_by_key.get(r["ID"], r["ID"]),
                      "kind": "내성" if r["Anti"] else "이로운 효과" if r["Buff"] else "해로운 효과",
                      "desc": desc, "icon": icon,
                      "anti": r["AntiBuff"] if r["AntiBuff"] not in ("-", "") else None,  # 이 효과가 소모될 때 쌓이는 내성
                      "of": anti_of.get(r["ID"])})  # 내성이면, 그 내성이 막는 효과

    # ---------------- events ----------------
    ev_rows = T("Event")["Sheet1"]
    ev_text, ev_name, cmd_ko = ko("EVENT"), ko("EVENTNAME"), ko("COMMAND")
    node = {e["Key"]: e for e in ev_rows}

    ev_src = os.path.join(WORK, "sprites", "events")
    os.makedirs(os.path.join(SITE, "img", "events"), exist_ok=True)

    def ev_img(name):  # 이벤트 카드의 그림 (Event.Sprite, 256×256)
        png = os.path.join(ev_src, name + ".png")
        if not os.path.exists(png):
            return None
        shutil.copyfile(png, os.path.join(SITE, "img", "events", name + ".png"))
        return "img/events/%s.png" % name

    def L(kind, v):
        return "{{%s:%s}}" % (kind, v)

    def room(k):
        return L("room", k) if k in facility_keys else L("name", room_ko.get(k, k))

    def mon(i):
        i = int(float(i))
        return L("mon", i) if i in ids else L("name", unit_name(i))

    relic = lambda k: L("relic", k) if k in relic_keys else L("name", relic_ko.get(k, k))
    prisoner = lambda i: L("name", unit_name(i))

    # parent choice that leads to each node: used to describe "이벤트 X의 결과" conditions
    parent = {}
    for e in ev_rows:
        for i, sd in (("01", "SubDIst01"), ("02", "SubDist02"), ("03", "SubDist03")):
            for nxt in e[sd].split("/"):
                if nxt not in ("eNone", "-", ""):
                    parent.setdefault(nxt, (e["Key"], cmd_ko.get(e["Dist" + i], e["Dist" + i])))

    def event_ref(k, done=True):
        """'이벤트 X 진행' / 'X에서 「선택지」 선택 (성공)' — done=False 면 부정형"""
        if k not in node:
            return L("name", k)
        st = node[k]["StartEvent"]
        p = parent.get(k)
        if k == st or not p:
            return K("이벤트 %s %s") % (L("event", st), K("진행") if done else K("미진행"))
        s = K("%s에서 「%s」 %s") % (L("event", st), p[1].rstrip("."), K("선택") if done else K("선택 안 함"))
        suf = next((v for suf, v in OUTCOME_KO.items() if k.endswith(suf)), None)
        return s + (" (%s)" % K(suf) if suf else "")

    TERMS = {
        "eNeedRoomCount": lambda a: K("시설 %s개 이상") % a[0],
        "eNeedNoneUpgradeRoom": lambda a: K("개조하지 않은 시설 %s개 이상") % a[0],
        "eNeedMonsterCount": lambda a: K("몬스터 %s마리 이상") % a[0],
        "eNeedGold": lambda a: K("골드 %s 이상") % a[0],
        "eNeedGoldBuyRelic": lambda a: K("골드 %s 이상") % a[0],
        "eNeedGoldSlimeTicket": lambda a: K("골드 %s 이상") % a[0],
        "eNeedGoldPrisonerBuy5": lambda a: K("골드 %s 이상") % a[0],
        "eNeedGoldPrisonerBuy10": lambda a: K("골드 %s 이상") % a[0],
        "eNeedSoul": lambda a: K("영혼 %s 이상") % a[0],
        "eNeedSoulBuyDream": lambda a: K("영혼 %s 이상") % a[0],
        "eNeedPrison": lambda a: K("감옥 보유"),
        "eNeedAlter": lambda a: K("제단 보유"),
        "eNeedRelicCount": lambda a: K("유물 %s개 이상") % a[0],
        "eNeedRelic": lambda a: K("유물 %s 보유") % relic(a[0]),
        "eUnNeedRelic": lambda a: K("유물 %s 없음") % relic(a[0]),
        "eNeedEvent": lambda a: event_ref(a[0]),
        "eUnNeedEvent": lambda a: event_ref(a[0], False),
        "eNeedRoom": lambda a: K("시설 %s 보유") % room(a[0]),
        "eNeedRoomType": lambda a: K("%s 시설 보유") % {"eFight": K("전투"), "eTrap": K("함정"), "eFunction": K("기능"), "eShrine": K("성소")}.get(a[0], a[0]),
        "eNeedMonster": lambda a: K("몬스터 %s 보유") % mon(a[0]),
        "eNeedPrisoner": lambda a: K("포로 %s 보유") % prisoner(a[0]),
        "eNeedPrisonerCount": lambda a: K("포로 %s명 이상") % a[0],
        "eNeedFallenHeroCount": lambda a: K("타락용사 %s명 이상") % a[0],
        "eNeedDifficult": lambda a: K("난이도 %s 이상") % a[0],
        "eNeedDays": lambda a: K("%s일 이상 생존") % a[0],
        "eAfterDay_Get_eHeartofHell": lambda a: K("유물 %s 획득 후 %s일 경과") % (relic("eHeartofHell"), a[0]),
        "eAbleGetBook": lambda a: K("얻을 수 있는 책이 남아 있음"),
        "eAbleReadBook": lambda a: K("읽을 수 있는 책이 있음"),
        "eGoddessRemainMental": lambda a: K("정신력 1 이상인 여신 포로"),
        "eGoddessZeroMentalCount": lambda a: K("정신력 0인 여신 포로"),
        "eMinimunLockAngerStatue": lambda a: K("봉인된 분노 석상 조건 충족"),
        "ePossibleSingTheWar": lambda a: K("전쟁 군주의 영혼 사용 가능"),
    }

    def terms(spec):
        out = []
        for t in spec.split("/"):
            k, *a = t.split(",")
            if k in ("eNone", "ePreviousPass", "-", ""):
                continue
            out.append(TERMS[k](a) if k in TERMS else k)
        return out

    def n(a, i=0):
        return fmt(a[i]) if len(a) > i and a[i] not in ("",) else ""

    CMDS = {
        "eGainGold": lambda a: K("골드 +%s") % n(a),
        "eLoseGold": lambda a: K("골드 −%s") % n(a),
        "eGainSoul": lambda a: K("영혼 +%s") % n(a),
        "eLoseSoul": lambda a: K("영혼 −%s") % n(a),
        "eGainSoulRate": lambda a: K("영혼 획득 (×%s)") % n(a),
        "eBuyDream": lambda a: K("영혼 −%s") % n(a),
        "eSlimeTicket": lambda a: K("참가비 골드 −%s") % n(a),
        "eSlimeHigh": lambda a: K("우승 시 큰 배당 (%s)") % n(a),
        "eSlimeLow": lambda a: K("우승 시 작은 배당 (%s)") % n(a),
        "eBuyRelic": lambda a: K("골드 −%s, 유물 구매") % n(a),
        "eBuyPrisoner5": lambda a: K("골드 −%s, 포로 5명") % n(a),
        "eBuyPrisoner10": lambda a: K("골드 −%s, 포로 10명") % n(a),
        "eGainSpecificRelic": lambda a: K("유물 %s 획득") % relic(a[0]),
        "eRemoveSpecialRelic": lambda a: K("유물 %s 잃음") % relic(a[0]),
        "eGainRelic": lambda a: K("무작위 유물 획득"),
        "eDestroyRelic": lambda a: K("유물 %s개 파괴") % n(a),
        "eGainAmber": lambda a: K("호박석 획득"),
        "eGainMonster": lambda a: K("몬스터 획득"),
        "eGainRareMonster": lambda a: K("희귀 몬스터 획득 (%s)") % n(a),
        "eGainSpecificMonster": lambda a: K("몬스터 %s 획득") % mon(a[0]),
        "eRemoveSpecificMonster": lambda a: K("몬스터 %s 잃음") % mon(a[0]),
        "eGainMonsterRecipe": lambda a: K("몬스터 %s 레시피 획득") % mon(a[0]),
        "eChooseMonster": lambda a: K("몬스터 선택 획득 (%s)") % n(a),
        "ePromoteMonster": lambda a: K("몬스터 %s마리 승급") % n(a),
        "eDestroyMonster": lambda a: K("몬스터 %s마리 제물 (선택)") % n(a),
        "eDestroyRandMonster": lambda a: K("무작위 몬스터 %s마리 잃음") % n(a),
        "eUpgradeMonsterAll": lambda a: K("모든 몬스터 강화"),
        "eMonsterLevel": lambda a: K("몬스터 레벨 +%s") % n(a),
        "eMonsterHPRate": lambda a: K("몬스터 생명력 +%s") % pct(a[0]),
        "eMonsterATKRate": lambda a: K("몬스터 공격력 +%s") % pct(a[0]),
        "eMonsterDEFRate": lambda a: K("몬스터 방어력 +%s") % pct(a[0]),
        "eEquipAllMonster": lambda a: K("모든 몬스터에게 장비"),
        "eGainEquip": lambda a: K("장비 %s개 획득") % n(a),
        "eGainSpecificEquip": lambda a: K("장비 %s 획득") % (L("equip", int(a[0])) if a[0].lstrip("-").isdigit() and int(a[0]) in equip_ids
                                                          else L("name", equip_ko.get(a[0], a[0]))),
        "eGainSpecificRoom": lambda a: K("시설 %s 획득") % room(a[0]),
        "eRemoveSpecificRoom": lambda a: K("시설 %s 잃음") % room(a[0]),
        "eGainRoomRecipe": lambda a: K("시설 %s 레시피 획득") % room(a[0]),
        "eChooseFacility": lambda a: K("시설 선택 획득 (%s)") % n(a),
        "eDestroyRoom": lambda a: K("시설 %s개 파괴 (선택)") % n(a),
        "eDestroyRandRoom": lambda a: K("무작위 시설 %s개 파괴") % n(a),
        "eChangeRoom": lambda a: K("시설 %s개 변환") % n(a),
        "eUpgradeRoom": lambda a: K("시설 %s개 개조") % n(a),
        "ePromoteRoom": lambda a: K("시설 %s개 승급") % n(a),
        "eSealRoom": lambda a: K("시설 %s개 봉인") % n(a),
        "eAllRoomLevelDown": lambda a: K("모든 시설 레벨 −%s") % n(a),
        "eUpgradeTrapAll": lambda a: K("모든 함정 강화"),
        "eTrapDamageRate": lambda a: K("함정 피해 +%s") % pct(a[0]),
        "eAllTrapAdditiveEffectRate": lambda a: K("함정 부가 효과 +%s") % pct(a[0]),
        "eShrine": lambda a: K("%s 시설이 던전 빈칸에 무작위로 설치됨") % room(a[0]),  # 사용자 확인: 버려진 신단 → 타락
        "eRandomShrine": lambda a: K("무작위 성소 효과"),
        "eChoosePrisoner": lambda a: K("포로 선택 획득 (%s)") % n(a),
        "eRemovePrisoner": lambda a: K("포로 %s명 잃음") % n(a),
        "eRemoveSpecificPrisoner": lambda a: K("포로 %s 잃음") % prisoner(a[0]),
        "eRemoveAllPrisoner": lambda a: K("모든 포로 잃음"),
        "eSelectPrisonerToFallenHero": lambda a: K("포로 %s명을 타락용사로") % n(a),
        "eRemoveFallenHero": lambda a: K("타락용사 %s명 잃음") % n(a),
        "eGoddessToFallen": lambda a: K("여신 포로를 타락시킴"),
        "eGainSpecificBook": lambda a: K("책 %s 획득") % (L("book", a[0]) if a[0] in book_keys else L("name", book_ko.get(a[0], a[0]))),
        "eChooseBook": lambda a: K("책 선택 획득 (%s)") % n(a),
        "eAllBookRead": lambda a: K("모든 책 완독"),
        "eMWLevelUp": lambda a: K("마왕 레벨 +%s") % n(a),
        "eMWRest": lambda a: K("마왕 휴식 (%s)") % pct(a[0]),
        "eLoseHPRate": lambda a: K("마왕 생명력 −%s") % pct(a[0]),
        "eLoseMaxHP": lambda a: K("마왕 최대 생명력 −%s") % n(a),
        "eHealHPRate": lambda a: K("마왕 생명력 %s 회복") % pct(a[0]),
        "eHealMaxHP": lambda a: K("마왕 생명력 모두 회복") if float(a[0]) == 1 else K("마왕 생명력 회복 (%s)") % pct(a[0]),
        "eDooverEvent": lambda a: K("이벤트 %s 다시 발생") % L("event", node[a[0]]["StartEvent"]) if a[0] in node else a[0],
        "eApplySingTheWar": lambda a: K("전쟁 군주의 영혼 적용"),
    }

    def effects(spec):
        out, prob = [], None
        for c in spec.split("/"):
            k, *a = c.split(",")
            if k in ("-", "eNone", "eNext", ""):
                continue
            if k == "eRandom":
                prob = float(a[0])
                continue
            out.append(CMDS[k](a) if k in CMDS else k)
        return out, prob

    unknown = set()

    def node_json(e):
        choices = []
        for i, sd in (("01", "SubDIst01"), ("02", "SubDist02"), ("03", "SubDist03")):
            if e["Dist" + i] in ("-", ""):
                continue
            eff, prob = effects(e["Cmd" + i])
            nxt = [x for x in e[sd].split("/") if x not in ("eNone", "-", "")]
            ch = {"label": cmd_ko.get(e["Dist" + i], e["Dist" + i]).rstrip("."), "cond": terms(e["CmdTerms" + i]), "eff": eff, "next": nxt}
            if len(nxt) > 1:
                ch["prob"] = [prob, round(1 - prob, 4)] if prob is not None else None
            choices.append(ch)
            unknown.update(x for x in eff + ch["cond"] if re.fullmatch(r"e[A-Z]\w+", x))
        return {"text": clean(ev_text.get(e["Key"], "")), "choices": choices}

    events, seen = [], set()
    for e in ev_rows:
        st = e["StartEvent"]
        if st in seen:
            continue
        seen.add(st)
        head = node[st]
        flags = [FLAG_KO[f] for f in head["Flag"].split(",") if f in FLAG_KO]
        if "Defalut" not in head["Flag"] and "Rogue" in head["Flag"]:
            flags.append("로그라이크 전용")
        name = ev_name.get(st, st)
        nodes = {x["Key"]: node_json(x) for x in ev_rows if x["StartEvent"] == st}
        events.append({"key": st, "name": name, "series": re.split(r" ~ |～", name)[0].strip(), "ch": (re.split(r" ~ |～", name, 1) + [""])[1].strip("～ "), "flags": flags, "terms": terms(head["Terms"]), "nodes": nodes,
                       "img": ev_img(head["Sprite"])})
        # 서로 막는 이벤트 (조건 "X에서 「…」 선택 안 함"): [그 이벤트, 그 선택지] — 화면 글은 언어마다 달라서 따로 둔다
        excl = []
        for t in head["Terms"].split("/"):
            k, *a = t.split(",")
            if k == "eUnNeedEvent" and a and a[0] in node and parent.get(a[0]):
                excl.append([node[a[0]]["StartEvent"], parent[a[0]][1].rstrip(".")])
        if excl:
            events[-1]["excl"] = excl

    # ---------------- 획득 방법 (이벤트 → 선택지 → 몬스터·시설 / 레시피 / 소환서) ----------------
    books = {b["Key"]: b for b in T("Book")["Sheet1"]}
    by_start = defaultdict(list)
    for e in ev_rows:
        by_start[e["StartEvent"]].append(e)

    def path_to(st, target):
        """시작 노드에서 target 노드까지 거치는 (노드 행, 선택지 번호) 목록 (BFS)"""
        rows = {e["Key"]: e for e in by_start[st]}
        prev, queue = {st: None}, [st]
        while queue:
            k = queue.pop(0)
            if k == target:
                break
            e = rows.get(k)
            if not e:
                continue
            for i, sd in (("01", "SubDIst01"), ("02", "SubDist02"), ("03", "SubDist03")):
                for nxt in e[sd].split("/"):
                    if nxt in rows and nxt not in prev:
                        prev[nxt] = (k, i)
                        queue.append(nxt)
        steps, k = [], target
        while prev.get(k):
            k, i = prev[k]
            steps.append((rows[k], i))
        return steps[::-1]

    def route(e, i, how, extra):
        """경로의 선택지 이름, 그리고 지나는 모든 선택지의 결과·조건을 모은다 (중간에 바치는 대가도 보이게)"""
        steps = path_to(e["StartEvent"], e["Key"]) + [(e, i)]
        r = {"ev": e["StartEvent"], "how": how, **extra, "path": [], "cond": [], "eff": []}
        for row, j in steps:
            r["path"].append(cmd_ko.get(row["Dist" + j], row["Dist" + j]).rstrip("."))
            r["cond"] += [c for c in terms(row["CmdTerms" + j]) if c not in r["cond"]]
            r["eff"] += effects(row["Cmd" + j])[0]
        return r

    mon_get, room_get = defaultdict(list), defaultdict(list)
    for e in ev_rows:
        for i in ("01", "02", "03"):
            if e["Dist" + i] in ("-", ""):
                continue
            for c in e["Cmd" + i].split("/"):
                k, *a = c.split(",")
                target, how, extra = None, None, {}
                if k in ("eGainSpecificMonster", "eGainMonsterRecipe") and int(float(a[0])) in ids:
                    target, how = mon_get[int(float(a[0]))], "recipe" if k == "eGainMonsterRecipe" else "direct"
                elif k in ("eGainSpecificRoom", "eGainRoomRecipe") and a[0] in facility_keys:
                    target, how = room_get[a[0]], "recipe" if k == "eGainRoomRecipe" else "direct"
                elif k == "eShrine" and a and a[0] in facility_keys:
                    target, how = room_get[a[0]], "shrine"
                elif k == "eGainSpecificBook" and a[0] in books and books[a[0]]["DescKey"] == "bookdsc_get_monster" \
                        and int(float(books[a[0]]["V1"])) in ids:
                    target, how = mon_get[int(float(books[a[0]]["V1"]))], "book"
                    extra = {"book": book_ko.get(a[0], a[0])}
                if target is None:
                    continue
                target.append(route(e, i, how, extra))
    # 게임 데이터에 없는 획득 방법 (게임 코드 안의 규칙) — 출처를 밝혀 둔다
    TREE_SRC = K("나무위키 · 디시 던전메이커 갤러리 (게임 데이터에는 없음). 갤러리 글은 '비전투일 포함 100일'이라고 해서 위키와 다릅니다.")
    TREE_TIP = K(" 플로리아로 할 때는 필수 시설이고, 그 밖에는 보통 고대 드루이드를 고릅니다.")
    MANUAL_ROOM = {
        "eWorldTree": (K("{{room:eWorldSeedling}}을(를) 얻은 뒤 누적 전투 100일이 지나면 같은 레벨의 세계수가 됩니다. ")
                       + K("용사가 묘목 방을 밟고 지나간 날은 세지 않습니다(일반·정예·보스 전투만 인정).") + TREE_TIP, TREE_SRC),
        "eWorldSeedling": (K("용사가 이 방을 밟고 지나가지 않은 전투일이 누적 100일이 되면 같은 레벨의 {{room:eWorldTree}}(으)로 자랍니다 ")
                           + K("(일반·정예·보스 전투만 인정).") + TREE_TIP, TREE_SRC),
    }
    for k, (note, src) in MANUAL_ROOM.items():
        if k in facility_keys:
            room_get[k].append({"note": note, "src": src})
    LORD_NOTE = (K("합성이 아니라 이벤트 보상으로 받기 때문에 바친 대정령보다 레벨이 낮아지는 경우가 많습니다. ")
                 + K("정령 군주는 스킬 5개가 모두 고유 스킬이고 절대 죽지 않습니다(침략 전투에는 보낼 수 없음)."))
    for i in range(163, 168):
        if i in ids:
            mon_get[i].append({"note": LORD_NOTE, "src": K("나무위키 (게임 데이터에는 없음)")})
    for m in mons:
        if m["id"] in mon_get:
            m["get"] = mon_get[m["id"]]

    # ---------------- 고문 상성 (TortureEffect: 포로별 도구 6단계) ----------------
    tt_ko, ttd_ko = ko("TORTURETOOL"), ko("TORTURETOOLDSC")
    tools = [{"key": t["Key"], "name": tt_ko.get(t["Key"], t["Key"]), "desc": clean(ttd_ko.get(t["Key"], "")), "basic": t["Basic"]}
             for t in T("TortureTool")["Sheet1"]]
    unit_by_idx = {int(u["Idx"]): u for u in units}
    HERO_KO = {"eHeroGeneral": "일반 용사", "eHeroSpecial": "정예 용사", "eHeroLegend": "전설 용사", "eHeroGoddess": "여신"}
    TIERS = ("Best", "Nice", "Normal", "Bad", "Fail", "Immune")
    prisoners = []
    for r in T("TortureEffect")["Sheet1"]:
        hid = r["HeroID"]
        u = unit_by_idx.get(hid)
        if not u:
            continue
        eff = {}
        for ti, col in enumerate(TIERS):
            for k in r[col].split(","):
                if k not in ("eNone", "-", ""):
                    eff[k] = ti
        prisoners.append({"id": hid, "name": unit_name(hid), "kind": HERO_KO.get(u["UnitType"], u["UnitType"]), "grade": u["ShowGrade"],
                          "mental": u["Mental"], "fallen": hid + 10000 if hid + 10000 in ids else None, "eff": eff})
    torture = {"tiers": ["매우 뛰어남", "뛰어남", "보통", "좋지 않음", "거의 효과 없음", "효과 없음"], "tools": tools, "prisoners": prisoners}

    # ---------------- 용사 도감 (Unit 의 용사 행 + 등장 시점) ----------------
    # 등장 규칙은 게임 코드(GameData.GetHeroByGrade / GetHeroGradeMax / IsCorrectHeroGrade, 1.11.32)에서 읽었다:
    #   등급 상한 = min(보스전 횟수, 100), 정예 전투면 +5, 난이도 21(전설) 이상이면 +5.  용사의 ShowGrade 가 상한 이하이고
    #   MinDifficult 가 현재 난이도 이하일 때 나온다.  일반 전투에는 정예 용사(eHeroSpecial)가 안 나오고,
    #   정예 전투의 일반 용사는 APPEAR_SPECIALBATTLE 플래그가 있어야 한다.  여신·스토리 유닛은 (돌격 모드 말고는) 안 나온다.
    #   보스전 용사는 BossBattle 표(일차별 보스·동행 용사)를 따로 쓴다.
    diff_rows = {d["Level"]: d for d in T("Difficult")["Sheet1"]}
    ui_ko = ko("UI")

    def diff_name(lv):
        d = diff_rows.get(lv)
        if not d:
            return "난이도 %d" % lv
        name = ui_ko.get(d["Name"], d["Name"])
        first = min(l for l, x in diff_rows.items() if x["DiffType"] == d["DiffType"])
        return name if lv == first else "%s %d" % (name, lv - first + 1)

    boss_first, escort_first = {}, {}
    for r in sorted(T("BossBattle")["Sheet1"], key=lambda r: r["Cnt"]):
        if r["Cnt"] < 0:
            continue  # 로그라이크
        for col, dst in (("Boss", boss_first), ("Hero", escort_first)):
            for h in re.split(r"[,/]", r[col]):
                if h.lstrip("-").isdigit() and int(h) > 0:
                    dst.setdefault(int(h), r["Day"])
    bc_ko = ko("BASECAMP")
    camps = defaultdict(list)
    for c in T("Basecamp")["Sheet1"]:
        ids_ = {int(x) for x in c["SpawnUnit"].split(",") if x.lstrip("-").isdigit()}
        if c["BossUnit"] > 0:
            ids_.add(int(c["BossUnit"]))
        for i in ids_:
            camps[i].append({"name": bc_ko.get(c["ID"], c["ID"]), "need": c["NeedInvade"], "boss": int(c["BossUnit"]) == i})
    img_src = os.path.join(WORK, "sprites", "heroes")
    img_dst = os.path.join(SITE, "img", "heroes")
    os.makedirs(img_dst, exist_ok=True)
    tort_ids = {p["id"] for p in prisoners}
    heroes = []
    for u in units:
        if u["UnitType"] not in HERO_KO or u["Flag"] == "rogue" or not (10000 <= u["Idx"] < 20000):
            continue
        idx, sg = int(u["Idx"]), int(u["ShowGrade"]) & 0xFF  # byShowGrade 는 byte
        flags = u["Flag"].split(",")
        goddess = u["UnitType"] == "eHeroGoddess"
        general = None if goddess or u["UnitType"] == "eHeroSpecial" or sg > 110 else sg
        special = None if goddess or (u["UnitType"] == "eHeroGeneral" and "APPEAR_SPECIALBATTLE" not in flags) or sg > 110 else max(0, sg - 5)
        icon = None
        png = os.path.join(img_src, u["Sprite"] + "_icon.png")
        if os.path.exists(png):
            icon = "img/heroes/%s.png" % u["Sprite"]
            shutil.copyfile(png, os.path.join(SITE, icon))
        sk = [render_skill(k) for k in u["StartSkill"].split(",") if k not in ("eNone", "-", "")]
        heroes.append({
            "id": idx, "name": unit_name(idx), "kind": HERO_KO[u["UnitType"]], "grade": u["Grade"], "order": sg,
            # 용사 능력치는 표에 없다(전부 1/1/0): 게임이 일차·보스전 횟수로 계산한다 (GetStatFactor)
            "skills": [s for s in sk if s], "mental": u["Mental"],
            "minDiff": u["MinDifficult"], "minDiffName": diff_name(u["MinDifficult"]) if u["MinDifficult"] else None,
            # 그 종류 전투에 나오기 시작하는 보스전 횟수 (전설 난이도 이상은 5 빼기, 0 미만은 0)
            "general": general, "special": special,
            "boss": boss_first.get(idx), "escort": escort_first.get(idx),
            "camps": camps.get(idx, []), "event": u["Event"], "goddess": goddess,
            "fallen": idx + 10000 if idx + 10000 in ids else None, "prisoner": idx in tort_ids, "icon": icon,
        })

    # ---------------- 마계 상점 (마석으로 카드 팩을 열어 하나씩 해금) ----------------
    # RebirthStorePack(_work/tables2): Category eMaseog = 마석 팩 (Cost = 마석, NeedOpen = 팩이 열리는 조건 값, Detail = 들어 있는
    # RebirthStore 키). eForbidden(금단)·eSkinPack·eDLC 는 유료 묶음이라 뺀다. 테이블 이름은 Rebirth지만 게임 화면 이름은 '마계상점'.
    pack_ko = ko("REBSTOREPACK")
    rs_name, rs_desc = ko("REBSTORE"), ko("REBSTOREDSC")
    pack_rows = json.load(open(os.path.join(WORK, "tables2", "RebirthStorePack.json"), encoding="utf-8"))["Sheet1"]
    store_by_key = {r["Key"]: r for r in store_rows}
    mw_of_unit = {int(m["MonID"]): m["Idx"] for m in T("Mawang")["Sheet1"]}
    mwc_owner = {x["Index"]: next((int(m["MonID"]) for m in T("Mawang")["Sheet1"] if m["Idx"] == x["Mawang"]), None)
                 for x in T("MWRebirthChar")["Sheet1"]}
    skin_unit = {x["Key"]: x["UnitIdx"] for x in T("UnitSkin")["Sheet1"]}
    mw_ids = {m["id"] for m in mawangs}
    ev_keys = {e["key"]: e["name"] for e in events}
    eq_name = {e["id"]: e["name"] for e in equips}
    names = {sh: ko(sh) for sh in ("WORLD", "MAP", "TORTURETOOL", "RUMCOMPONENT", "MWRC", "UNITSKIN")}
    KIND = {"eUnlockRoom": "시설", "eUnlockUnit": "몬스터", "eUnlockRelic": "유물", "eUnlockBook": "서적", "eUnlockEquip": "장비",
            "eUnlockEvent": "이벤트", "eUnlockWorld": "세계", "eUnlockMap": "던전 맵", "eUnlockMW": "마왕", "eWakeMW": "마왕 각성",
            "eUnlockMWC": "환생 특성", "eReduceMWCost": "권능 강화", "eUnlockKeyword": "숨겨진 키워드", "eUnlockSkill": "스킬",
            "eUnlockTorture": "고문 도구", "eUnlockArchitect": "건축가", "eUnlockRoomComponent": "시설 부속품",
            "eUnlockHeroSkin": "스킨", "eUnlockUnitSkin": "스킨", "eUnlockSkin": "스킨"}

    def store_item(r):
        sc, sv, v = r["SubCategory"], r["StrValue"], r["Value"]
        name, link, extra = None, None, None
        if sc in ("eUnlockRoom", "eUnlockArchitect"):
            name = room_ko.get(sv, sv)
            link = ["dex", sv] if sv in facility_keys else None
            if sc == "eUnlockArchitect":
                extra = K("건축가 행동 카드에서 골드로 살 수 있게 됩니다.")
        elif sc == "eUnlockUnit":
            name, link = unit_name(v), ["mon", int(v)] if int(v) in ids else None
        elif sc == "eUnlockRelic":
            name, link = relic_ko.get(sv, sv), ["relic", sv] if sv in relic_keys else None
        elif sc == "eUnlockBook":
            bk = sv if sv in book_keys else re.sub(r"\d+$", "", sv)
            step = sv[len(bk):]
            name = book_full.get(bk, sv) + (w("step", " (%s단계)") % step if step else "")
            link = ["bk", bk] if bk in book_keys else None
        elif sc == "eUnlockEquip":
            name, link = eq_name.get(int(v), w("equip", "장비 %d") % v), ["eq", int(v)] if int(v) in equip_ids else None
        elif sc == "eUnlockEvent":
            name, link = ev_keys.get(sv, ev_name.get(sv, sv)), ["ev", sv] if sv in ev_keys else None
        elif sc == "eUnlockWorld":
            name = names["WORLD"].get(sv, sv)
        elif sc == "eUnlockMap":
            name = names["MAP"].get(sv, sv)
        elif sc == "eUnlockMW":
            name, link = unit_name(v), ["mw", int(v)] if int(v) in mw_ids else None
        elif sc == "eWakeMW":
            u = skin_unit.get(sv)
            name, link = names["UNITSKIN"].get(sv, sv), ["mw", u] if u in mw_ids else None
        elif sc == "eUnlockMWC":
            u = mwc_owner.get(sv)
            name = "%s: %s" % (unit_name(u), names["MWRC"].get(sv, sv)) if u else names["MWRC"].get(sv, sv)
            link = ["mw", u] if u in mw_ids else None
        elif sc == "eReduceMWCost":
            name = pw_names.get(sv, sv) + w("cost", " 비용 감소")
        elif sc == "eUnlockKeyword":
            name = "%s: %s" % (unit_name(v), kw_ko.get(sv, sv))
            link = ["mon", int(v)] if int(v) in ids else None
        elif sc == "eUnlockSkill":
            name = skill_ko.get(sv, sv)
        elif sc == "eUnlockTorture":
            name = names["TORTURETOOL"].get(sv, sv)
        elif sc == "eUnlockRoomComponent":
            name = names["RUMCOMPONENT"].get(sv, sv)
        elif sc in ("eUnlockHeroSkin", "eUnlockUnitSkin", "eUnlockSkin"):
            name = names["UNITSKIN"].get(sv, "") or (unit_name(v) + w("skin", " 스킨"))
        # 능력(eAbility·eFunction 등): 상점 이름·설명 그대로, [V1] = 한 번 살 때 오르는 값
        if name is None:
            name = rs_name.get(r["StrtName"], r["Key"])
        if not name or name == "None":
            name = r["Key"]
        desc = clean(rs_desc.get(r["StrDesc"], ""))
        kind = KIND.get(sc, "능력")
        if kind == "능력":
            has_v = "[V1P]" in desc or "[V1]" in desc
            per = pct(v) if "[V1P]" in desc else fmt(v)
            if r["Max"] > 1:
                desc = desc.replace("[V1P]", "N").replace("[V1]", "N")
                extra = (K("한 번 살 때마다 +%s, 최대 %d번") % (per, r["Max"])) if has_v else K("최대 %d번") % r["Max"]
            else:
                desc = desc.replace("[V1P]", per).replace("[V1]", per)
        else:
            desc = ""  # 해금 문구("…이 해금됩니다")는 이름과 겹친다
        if extra is None and r["Max"] > 1 and kind != "능력":
            extra = K("최대 %d번") % r["Max"]
        if kind == "권능 강화":
            extra = K("권능 마나 비용 −%s, 최대 %d번") % (fmt(v), r["Max"])
        if kind == "마왕 각성":
            extra = K("최대 레벨이 늘고 새 특성을 익힐 수 있습니다.")
        if kind == "숨겨진 키워드":
            extra = K("이 몬스터에게 숨겨진 키워드 '%s'가 생깁니다.") % kw_ko.get(sv, sv)
        out = {"name": re.sub(r"\[[A-Z_]+\]", "", name).strip() or r["Key"], "kind": kind}
        if desc:
            out["desc"] = re.sub(r"\[B_([A-Z]+)\]", lambda m: "〔" + buff_ko.get(m.group(1), m.group(1)) + "〕", desc)
        if extra:
            out["note"] = extra
        if link:
            out["link"] = link
        if sc == "eUnlockKeyword":
            out["kw"] = sv
        pre = r["PreBuy"] if r["PreBuy"] in store_by_key else None
        if pre:
            out["pre"] = pre
        return out

    shop_packs, shop_items = [], {}
    for p in pack_rows:
        if p["Category"] != "eMaseog" or p["Lock"]:
            continue
        keys = [k.strip() for k in p["Detail"].split(",") if k.strip() in store_by_key]
        for k in keys:
            if k not in shop_items:
                shop_items[k] = store_item(store_by_key[k])
                shop_items[k]["pack"] = p["Key"]
        png = os.path.join(WORK, "sprites", "packs", p["Key"] + ".png")  # 카드 팩 그림 (export_sprites.py … largest)
        img = None
        if os.path.exists(png):
            os.makedirs(os.path.join(SITE, "img", "packs"), exist_ok=True)
            shutil.copyfile(png, os.path.join(SITE, "img", "packs", p["Key"] + ".png"))
            img = "img/packs/%s.png" % p["Key"]
        shop_packs.append({"key": p["Key"], "name": pack_ko.get(p["Key"], p["Key"]), "cost": p["Cost"], "need": p["NeedOpen"],
                           "img": img, "items": list(dict.fromkeys(keys))})
    for it in shop_items.values():  # 앞 단계가 다른 팩에만 있으면 버린다
        if it.get("pre") and it["pre"] not in shop_items:
            del it["pre"]
    # 도전모드 보상: 장비(eEquipment,id)와 마계 상점 항목(eRebirthStoreItem,key ×Cnt)
    DIFF_COL = (("RewardEasy", "쉬움"), ("RewardNormal", "보통"), ("RewardHard", "어려움"), ("RewardLegend", "전설"))
    eq_by_id = {e["id"]: e for e in equips}
    for c in T("ChallengeBattle")["Sheet1"]:
        for col, diff in DIFF_COL:
            kind, _, v = c[col].partition(",")
            where = {"name": chal_ko.get(c["Key"], c["Key"]), "diff": diff}
            if kind == "eEquipment" and v.isdigit() and int(v) in eq_by_id:
                eq_by_id[int(v)].setdefault("chal", []).append(where)
            elif kind == "eRebirthStoreItem" and v in shop_items:
                shop_items[v].setdefault("chal", []).append(dict(where, n=c[col + "Cnt"]))
    shop = {"packs": shop_packs, "items": shop_items}

    # 몬스터·시설 ↔ 이벤트 연결(얻는 곳, 필요한 곳)은 app.js가 {{mon:..}} {{room:..}} 표시를 훑어서 만든다.
    data = data or os.path.join(SITE, "data")
    json.dump(torture, open(os.path.join(data, "torture.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(heroes, open(os.path.join(data, "heroes.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(relics, open(os.path.join(data, "relics.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(mawangs, open(os.path.join(data, "mawangs.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(buffs, open(os.path.join(data, "buffs.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump({"monsters": mons, "keywords": keywords, "roomGet": room_get},open(os.path.join(data, "monsters.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(shop, open(os.path.join(data, "shop.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(books_out, open(os.path.join(data, "books.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(equips, open(os.path.join(data, "equips.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(events, open(os.path.join(data, "events.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    sys.stdout.reconfigure(encoding="utf-8")
    if K.missing:
        print("!! 번역 없는 틀 (tools/i18n_build.py 에 추가):", sorted(K.missing))
    left = sorted({t for m in mons + heroes for s in m["skills"] for t in re.findall(r"\{([A-Z0-9_]+)\}", s["desc"])})
    print("relics:", len(relics), "with icon:", sum(1 for r in relics if r["icon"]),
          "unrendered:", sorted({t for r in relics for t in re.findall(r"\{([A-Z0-9_]+)\}", r["desc"])}))
    print("mawangs:", len(mawangs), "unrendered:", sorted({t for m in mawangs for x in m["powers"] + m["traits"] + [b for t in m["beyond"] for b in t]
                                                          for t in re.findall(r"\{([A-Z0-9_]+)\}|\?", x["desc"])}))
    print("buffs:", len(buffs), "with icon:", sum(1 for b in buffs if b["icon"]),
          "unrendered:", sorted({t for b in buffs for t in re.findall(r"\{([A-Z0-9_]+)\}", b["desc"])}),
          "dup names:", sorted({b["name"] for b in buffs if [x["name"] for x in buffs].count(b["name"]) > 1}))
    print("heroes:", len(heroes), "with icon:", sum(1 for h in heroes if h["icon"]))
    print("monsters:", len(mons), "with icon:", sum(1 for m in mons if m["icon"]), "keywords:", len(keywords), "unrendered skill tokens:", left)
    print("shop packs:", [(p["name"], p["cost"], len(p["items"])) for p in shop_packs], "items:", len(shop_items),
          "no-name:", [k for k, v in shop_items.items() if v["name"] == k][:8],
          "kinds:", dict(__import__("collections").Counter(v["kind"] for v in shop_items.values())))
    print("books:", len(books_out), "unrendered:", sorted({t for b in books_out for t in re.findall(r"\{([A-Z0-9_]+)\}", b["desc"])}))
    print("equips:", len(equips), "with icon:", sum(1 for e in equips if e["icon"]), "kinds:", {k: sum(1 for e in equips if e["kind"] == k) for k in ("일반 장비", "보옥", "키워드 보석")})
    print("events:", len(events), "with img:", sum(1 for e in events if e["img"]), "nodes:", sum(len(e["nodes"]) for e in events), "unknown codes:", sorted(unknown))
