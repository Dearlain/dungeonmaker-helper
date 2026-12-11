"""빌드가 만드는 문장(이벤트 조건·결과, 상점 설명, 획득 방법 메모)의 영어·일본어판.

build_units.py 의 K("한국어 틀") 가 여기서 찾아 바꾼다. %s 의 순서는 한국어와 같아야 한다.
표에 없는 한국어 틀은 그대로 둔다 (빌드 끝에 경고로 알려 준다).
"""

# 한국어 틀: (English, 日本語)
TPL = {
    # 이벤트 앞 장면 참조
    "이벤트 %s %s": ("Event %s %s", "イベント「%s」%s"),
    "진행": ("completed", "進行済み"),
    "미진행": ("not completed", "未進行"),
    "%s에서 「%s」 %s": ("%s: 「%s」 %s", "%sで「%s」%s"),
    "선택": ("chosen", "を選択"),
    "선택 안 함": ("not chosen", "を選択していない"),
    "성공": ("success", "成功"),
    "실패": ("failure", "失敗"),
    "승리": ("victory", "勝利"),
    "패배": ("defeat", "敗北"),
    # 등장 조건 · 선택 조건
    "시설 %s개 이상": ("%s+ facilities", "施設%s個以上"),
    "개조하지 않은 시설 %s개 이상": ("%s+ unupgraded facilities", "改造していない施設%s個以上"),
    "몬스터 %s마리 이상": ("%s+ monsters", "魔物%s体以上"),
    "골드 %s 이상": ("Gold %s+", "ゴールド%s以上"),
    "영혼 %s 이상": ("Soul %s+", "霊%s以上"),
    "감옥 보유": ("Have a Prison", "監獄を所持"),
    "제단 보유": ("Have an Altar", "祭壇を所持"),
    "유물 %s개 이상": ("%s+ relics", "遺物%s個以上"),
    "유물 %s 보유": ("Have relic %s", "遺物 %s を所持"),
    "유물 %s 없음": ("No relic %s", "遺物 %s なし"),
    "시설 %s 보유": ("Have facility %s", "施設 %s を所持"),
    "%s 시설 보유": ("Have a %s facility", "%s施設を所持"),
    "전투": ("Battle", "戦闘"),
    "함정": ("Trap", "罠"),
    "기능": ("Function", "機能"),
    "성소": ("Shrine", "聖所"),
    "몬스터 %s 보유": ("Have monster %s", "魔物 %s を所持"),
    "포로 %s 보유": ("Have prisoner %s", "捕虜 %s を所持"),
    "포로 %s명 이상": ("%s+ prisoners", "捕虜%s人以上"),
    "타락용사 %s명 이상": ("%s+ corrupted heroes", "堕落勇士%s人以上"),
    "난이도 %s 이상": ("Difficulty %s+", "難易度%s以上"),
    "%s일 이상 생존": ("Survive %s+ days", "%s日以上生存"),
    "유물 %s 획득 후 %s일 경과": ("%s: %s days after getting it", "遺物 %s 入手後%s日経過"),
    "얻을 수 있는 책이 남아 있음": ("Books left to get", "入手できる本が残っている"),
    "읽을 수 있는 책이 있음": ("Have a book to read", "読める本がある"),
    "정신력 1 이상인 여신 포로": ("Goddess prisoner with Mental 1+", "精神力1以上の女神の捕虜"),
    "정신력 0인 여신 포로": ("Goddess prisoner with Mental 0", "精神力0の女神の捕虜"),
    "봉인된 분노 석상 조건 충족": ("Sealed Rage Statue condition met", "封印された怒りの石像の条件を満たす"),
    "전쟁 군주의 영혼 사용 가능": ("War Lord's soul available", "戦争君主の魂が使用可能"),
    # 선택 결과
    "골드 +%s": ("Gold +%s", "ゴールド +%s"),
    "골드 −%s": ("Gold −%s", "ゴールド −%s"),
    "영혼 +%s": ("Soul +%s", "霊 +%s"),
    "영혼 −%s": ("Soul −%s", "霊 −%s"),
    "영혼 획득 (×%s)": ("Gain Soul (×%s)", "霊獲得 (×%s)"),
    "참가비 골드 −%s": ("Entry fee Gold −%s", "参加費 ゴールド −%s"),
    "우승 시 큰 배당 (%s)": ("Big payout if it wins (%s)", "優勝時に高配当 (%s)"),
    "우승 시 작은 배당 (%s)": ("Small payout if it wins (%s)", "優勝時に低配当 (%s)"),
    "골드 −%s, 유물 구매": ("Gold −%s, buy a relic", "ゴールド −%s、遺物を購入"),
    "골드 −%s, 포로 5명": ("Gold −%s, 5 prisoners", "ゴールド −%s、捕虜5人"),
    "골드 −%s, 포로 10명": ("Gold −%s, 10 prisoners", "ゴールド −%s、捕虜10人"),
    "유물 %s 획득": ("Gain relic %s", "遺物 %s 獲得"),
    "유물 %s 잃음": ("Lose relic %s", "遺物 %s を失う"),
    "무작위 유물 획득": ("Gain a random relic", "ランダムな遺物を獲得"),
    "유물 %s개 파괴": ("Destroy %s relic(s)", "遺物%s個を破壊"),
    "호박석 획득": ("Acquire Amber Stone", "琥珀石獲得"),
    "몬스터 획득": ("Gain a monster", "魔物獲得"),
    "희귀 몬스터 획득 (%s)": ("Gain a rare monster (%s)", "レア魔物獲得 (%s)"),
    "몬스터 %s 획득": ("Gain monster %s", "魔物 %s 獲得"),
    "몬스터 %s 잃음": ("Lose monster %s", "魔物 %s を失う"),
    "몬스터 %s 레시피 획득": ("Gain recipe: monster %s", "魔物 %s のレシピ獲得"),
    "몬스터 선택 획득 (%s)": ("Choose a monster (%s)", "魔物を選んで獲得 (%s)"),
    "몬스터 %s마리 승급": ("Promote %s monster(s)", "魔物%s体を昇級"),
    "몬스터 %s마리 제물 (선택)": ("Sacrifice %s monster(s) (your choice)", "魔物%s体を生贄（選択）"),
    "무작위 몬스터 %s마리 잃음": ("Lose %s random monster(s)", "ランダムな魔物%s体を失う"),
    "모든 몬스터 강화": ("Upgrade all monsters", "全魔物を強化"),
    "몬스터 레벨 +%s": ("Monster level +%s", "魔物レベル +%s"),
    "몬스터 생명력 +%s": ("Monster LIFE +%s", "魔物HP +%s"),
    "몬스터 공격력 +%s": ("Monster ATK +%s", "魔物攻撃力 +%s"),
    "몬스터 방어력 +%s": ("Monster DEF +%s", "魔物防御力 +%s"),
    "모든 몬스터에게 장비": ("Equipment for all monsters", "全魔物に装備"),
    "장비 %s개 획득": ("Gain %s equipment", "装備%s個獲得"),
    "장비 %s 획득": ("Gain equipment %s", "装備 %s 獲得"),
    "시설 %s 획득": ("Gain facility %s", "施設 %s 獲得"),
    "시설 %s 잃음": ("Lose facility %s", "施設 %s を失う"),
    "시설 %s 레시피 획득": ("Gain recipe: facility %s", "施設 %s のレシピ獲得"),
    "시설 선택 획득 (%s)": ("Choose a facility (%s)", "施設を選んで獲得 (%s)"),
    "시설 %s개 파괴 (선택)": ("Destroy %s facility(-ies) (your choice)", "施設%s個を破壊（選択）"),
    "무작위 시설 %s개 파괴": ("Destroy %s random facility(-ies)", "ランダムな施設%s個を破壊"),
    "시설 %s개 변환": ("Transform %s facility(-ies)", "施設%s個を変換"),
    "시설 %s개 개조": ("Upgrade %s facility(-ies)", "施設%s個を改造"),
    "시설 %s개 승급": ("Promote %s facility(-ies)", "施設%s個を昇級"),
    "시설 %s개 봉인": ("Seal %s facility(-ies)", "施設%s個を封印"),
    "모든 시설 레벨 −%s": ("All facility levels −%s", "全施設レベル −%s"),
    "모든 함정 강화": ("Upgrade all traps", "全罠を強化"),
    "함정 피해 +%s": ("Trap damage +%s", "罠ダメージ +%s"),
    "함정 부가 효과 +%s": ("Trap side effects +%s", "罠の付加効果 +%s"),
    "%s 시설이 던전 빈칸에 무작위로 설치됨": ("%s is placed on a random empty tile of the dungeon", "%s がダンジョンの空きマスにランダムで設置される"),
    "무작위 성소 효과": ("Random shrine effect", "ランダムな聖所効果"),
    "포로 선택 획득 (%s)": ("Choose a prisoner (%s)", "捕虜を選んで獲得 (%s)"),
    "포로 %s명 잃음": ("Lose %s prisoner(s)", "捕虜%s人を失う"),
    "포로 %s 잃음": ("Lose prisoner %s", "捕虜 %s を失う"),
    "모든 포로 잃음": ("Lose all prisoners", "全捕虜を失う"),
    "포로 %s명을 타락용사로": ("Turn %s prisoner(s) into corrupted heroes", "捕虜%s人を堕落勇士に"),
    "타락용사 %s명 잃음": ("Lose %s corrupted hero(es)", "堕落勇士%s人を失う"),
    "여신 포로를 타락시킴": ("Corrupt the goddess prisoner", "女神の捕虜を堕落させる"),
    "책 %s 획득": ("Gain book %s", "本 %s 獲得"),
    "책 선택 획득 (%s)": ("Choose a book (%s)", "本を選んで獲得 (%s)"),
    "모든 책 완독": ("All books read", "全ての本を読破"),
    "마왕 레벨 +%s": ("Dark Lord level +%s", "魔王レベル +%s"),
    "마왕 휴식 (%s)": ("Dark Lord rests (%s)", "魔王休息 (%s)"),
    "마왕 생명력 −%s": ("Dark Lord LIFE −%s", "魔王HP −%s"),
    "마왕 최대 생명력 −%s": ("Dark Lord max LIFE −%s", "魔王最大HP −%s"),
    "마왕 생명력 %s 회복": ("Dark Lord recovers %s LIFE", "魔王HPを%s回復"),
    "마왕 생명력 모두 회복": ("Dark Lord fully recovers LIFE", "魔王HPを全回復"),
    "마왕 생명력 회복 (%s)": ("Dark Lord recovers LIFE (%s)", "魔王HP回復 (%s)"),
    "이벤트 %s 다시 발생": ("Event %s happens again", "イベント %s が再発生"),
    "전쟁 군주의 영혼 적용": ("Apply the War Lord's soul", "戦争君主の魂を適用"),
    # 마계 상점 설명
    "건축가 행동 카드에서 골드로 살 수 있게 됩니다.": ("Can be bought with gold from the Builder action card.", "建築家の行動カードでゴールドで買えるようになります。"),
    "한 번 살 때마다 +%s, 최대 %d번": ("+%s per purchase, up to %d times", "購入ごとに+%s、最大%d回"),
    "최대 %d번": ("Up to %d times", "最大%d回"),
    "권능 마나 비용 −%s, 최대 %d번": ("Boss Skill mana cost −%s, up to %d times", "権能のマナコスト −%s、最大%d回"),
    "최대 레벨이 늘고 새 특성을 익힐 수 있습니다.": ("Raises max level and lets it learn new traits.", "最大レベルが上がり、新しい特性を覚えられます。"),
    "이 몬스터에게 숨겨진 키워드 '%s'가 생깁니다.": ("This monster gains the hidden keyword '%s'.", "この魔物に隠しキーワード「%s」が付きます。"),
    # 게임 데이터에 없는 획득 방법 메모
    "나무위키 · 디시 던전메이커 갤러리 (게임 데이터에는 없음). 갤러리 글은 '비전투일 포함 100일'이라고 해서 위키와 다릅니다.": (
        "Namuwiki · DC Dungeon Maker gallery (not in game data). The gallery post says '100 days including non-battle days', unlike the wiki.",
        "ナムウィキ・DCダンジョンメーカーギャラリー（ゲームデータにはない）。ギャラリーの投稿は「非戦闘日を含む100日」としており、ウィキと異なります。"),
    " 플로리아로 할 때는 필수 시설이고, 그 밖에는 보통 고대 드루이드를 고릅니다.": (
        " Essential when playing Floria; otherwise most players pick the Ancient Druid.",
        "フロリアでは必須の施設で、それ以外では普通は古代ドルイドを選びます。"),
    "{{room:eWorldSeedling}}을(를) 얻은 뒤 누적 전투 100일이 지나면 같은 레벨의 세계수가 됩니다. ": (
        "After you get {{room:eWorldSeedling}}, it becomes a World Tree of the same level after 100 battle days in total. ",
        "{{room:eWorldSeedling}}を入手後、戦闘日が累計100日たつと同じレベルの世界樹になります。"),
    "용사가 묘목 방을 밟고 지나간 날은 세지 않습니다(일반·정예·보스 전투만 인정).": (
        "Days when heroes walk through the seedling's room don't count (only normal, elite and boss battles count).",
        "勇士が苗木の部屋を通った日は数えません（一般・精鋭・ボス戦のみ）。"),
    "용사가 이 방을 밟고 지나가지 않은 전투일이 누적 100일이 되면 같은 레벨의 {{room:eWorldTree}}(으)로 자랍니다 ": (
        "After 100 battle days in total in which no hero walks through this room, it grows into a {{room:eWorldTree}} of the same level ",
        "勇士がこの部屋を通らなかった戦闘日が累計100日になると、同じレベルの{{room:eWorldTree}}に育ちます"),
    "(일반·정예·보스 전투만 인정).": ("(only normal, elite and boss battles count).", "（一般・精鋭・ボス戦のみ）。"),
    "합성이 아니라 이벤트 보상으로 받기 때문에 바친 대정령보다 레벨이 낮아지는 경우가 많습니다. ": (
        "It comes as an event reward, not by fusion, so it often ends up at a lower level than the Grand Elemental you offered. ",
        "合成ではなくイベント報酬なので、捧げた大精霊よりレベルが低くなることが多いです。"),
    "정령 군주는 스킬 5개가 모두 고유 스킬이고 절대 죽지 않습니다(침략 전투에는 보낼 수 없음).": (
        "Elemental Lords have 5 unique skills and never die (they can't be sent to invasion battles).",
        "精霊君主はスキル5つがすべて固有スキルで、絶対に死にません（侵略戦闘には送れません）。"),
    "나무위키 (게임 데이터에는 없음)": ("Namuwiki (not in game data)", "ナムウィキ（ゲームデータにはない）"),
}


def make_K(COL):
    i = {"Eng": 0, "Jpn": 1}.get(COL)
    missing = set()

    def K(ko):
        if i is None:
            return ko
        if ko not in TPL:
            missing.add(ko)
            return ko
        return TPL[ko][i]
    K.missing = missing
    return K
