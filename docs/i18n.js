/* 화면 언어 (한국어 / English / 日本語)
 * - 게임 글(이름·설명·이벤트)은 docs/data/<언어>/ 에 게임 공식 번역으로 들어 있다 (tools/build_data.py 가 만든다).
 * - 사이트가 쓴 짧은 글(버튼·제목·이름표)은 아래 표로 바꾼다: 화면의 글자 조각이 표의 한국어와 똑같으면 바꾼다.
 *   (긴 설명문은 아직 한국어 — 2단계에서 번역)
 * - 게임 용어는 게임 공식 번역을 따른다 (Dark Lord/魔王, 魔物, 勇士, 霊, HP …).
 */
const LANGS = { ko: "한국어", en: "English", ja: "日本語" };
const LANG = (() => {
  const q = new URLSearchParams(location.search).get("lang");
  if (q && LANGS[q]) { try { localStorage.setItem("dmh-lang", q); } catch (e) {} return q; }
  try { const s = localStorage.getItem("dmh-lang"); if (s && LANGS[s]) return s; } catch (e) {}
  const nav = (navigator.language || "ko").toLowerCase();
  return nav.startsWith("ko") ? "ko" : nav.startsWith("ja") ? "ja" : "en";
})();
document.documentElement.lang = LANG;
const DATA_DIR = LANG === "ko" ? "data/" : `data/${LANG}/`;

/* [한국어, English, 日本語] */
const I18N_ROWS = [
  // 머리말·탭
  ["던전메이커 헬퍼 (비공식)", "Dungeon Maker Helper (Unofficial)", "ダンジョンメーカー ヘルパー（非公式）"],
  ["던전메이커 헬퍼", "Dungeon Maker Helper", "ダンジョンメーカー ヘルパー"],
  ["비공식", "Unofficial", "非公式"],
  ["배치 시뮬레이터", "Layout Simulator", "配置シミュレーター"],
  ["도감", "Encyclopedia", "図鑑"],
  ["‹ 도감", "‹ Encyclopedia", "‹ 図鑑"],
  ["비공식 팬 도구입니다. 게임 데이터 버전", "Unofficial fan tool. Game data version", "非公式のファンツールです。ゲームデータのバージョン"],
  // 도감 분류
  ["마왕", "Dark Lord", "魔王"],
  ["시설", "Facility", "施設"],
  ["몬스터", "Monster", "魔物"],
  ["키워드", "Keyword", "キーワード"],
  ["용사", "Hero", "勇士"],
  ["고문 상성", "Torture Affinity", "拷問の相性"],
  ["유물", "Relic", "遺物"],
  ["장비", "Equipment", "装備"],
  ["서적", "Books", "書籍"],
  ["책", "Book", "本"],
  ["마계 상점", "Abyss Shop", "魔界ショップ"],
  ["상태이상", "Status Effects", "状態異常"],
  ["이벤트", "Event", "イベント"],
  ["도구", "Tool", "道具"],
  ["고문 도구", "Torture Tool", "拷問道具"],
  // 안내문
  ["검색 결과를 누르면 자세한 정보가 여기에 나옵니다.", "Tap a search result to see details here.", "検索結果を押すと、ここに詳細が表示されます。"],
  ["마왕을 누르면 권능·환생 특성·초월 특성·전용 유물이 여기에 나옵니다.", "Tap a Dark Lord to see Boss Skills, traits and exclusive relics here.", "魔王を押すと、権能・転生特性・超越特性・専用遺物がここに表示されます。"],
  ["시설을 누르면 레시피와 재료 트리가 여기에 나옵니다.", "Tap a facility to see its recipe and material tree here.", "施設を押すと、レシピと素材ツリーがここに表示されます。"],
  ["몬스터를 누르면 능력치·스킬·키워드와 관련 이벤트가 여기에 나옵니다.", "Tap a monster to see stats, skills, keywords and related events here.", "魔物を押すと、能力値・スキル・キーワードと関連イベントがここに表示されます。"],
  ["용사를 누르면 등장 시점·능력치·스킬이 여기에 나옵니다.", "Tap a hero to see when it appears, stats and skills here.", "勇士を押すと、登場時期・能力値・スキルがここに表示されます。"],
  ["포로를 누르면 고문 도구별 효과가 여기에 나옵니다.", "Tap a prisoner to see how each torture tool works on it.", "捕虜を押すと、拷問道具ごとの効果がここに表示されます。"],
  ["유물을 누르면 효과와 얻는 이벤트가 여기에 나옵니다.", "Tap a relic to see its effect and where to get it.", "遺物を押すと、効果と入手イベントがここに表示されます。"],
  ["장비를 누르면 능력치와 스킬이 여기에 나옵니다.", "Tap equipment to see its stats and skill.", "装備を押すと、能力値とスキルがここに表示されます。"],
  ["책을 누르면 효과와 해금 방법, 나오는 이벤트가 여기에 나옵니다.", "Tap a book to see its effect, how to unlock it and related events.", "本を押すと、効果・解禁方法・登場イベントがここに表示されます。"],
  ["항목을 누르면 설명과 들어 있는 팩, 도감 연결이 여기에 나옵니다.", "Tap an item to see its description, packs and encyclopedia link.", "項目を押すと、説明・入っているパック・図鑑リンクがここに表示されます。"],
  ["이벤트를 누르면 등장 조건과 선택지별 결과가 여기에 나옵니다.", "Tap an event to see its conditions and the result of each choice.", "イベントを押すと、登場条件と選択肢ごとの結果がここに表示されます。"],
  // 검색창
  ["도감 전체 검색 (예: 창기사, 발리스타, 화상)", "Search everything (e.g. Slingshot, Burn)", "図鑑全体を検索（例：バーリスター、火傷）"],
  ["마왕 이름·권능·특성 검색 (예: 채찍, 화상)", "Search Dark Lords, Boss Skills, traits", "魔王・権能・特性を検索"],
  ["시설 이름 검색 (예: 발리스타, 화살)", "Search facilities (e.g. Slingshot, Arrow)", "施設を検索（例：バーリスター、矢）"],
  ["몬스터 이름·스킬 검색 (예: 슬라임, 화상)", "Search monsters, skills (e.g. Orc, Burn)", "魔物・スキルを検索（例：オーク、火傷）"],
  ["용사 이름·스킬 검색 (예: 성기사, 부활)", "Search heroes, skills", "勇士・スキルを検索"],
  ["포로 이름 검색 (예: 마법사, 성기사)", "Search prisoners", "捕虜を検索"],
  ["유물 이름·효과 검색 (예: 호박석, 골드)", "Search relics, effects (e.g. Gold)", "遺物・効果を検索（例：ゴールド）"],
  ["키워드 이름·효과 검색 (예: 화염, 치명타, 공격 속도)", "Search keywords, effects", "キーワード・効果を検索"],
  ["장비 이름·스킬 검색 (예: 단검, 쇠약, 테티스)", "Search equipment, skills", "装備・スキルを検索"],
  ["책 이름·효과 검색 (예: 마왕의 군세, 가속, 골드)", "Search books, effects", "本・効果を検索"],
  ["이름·효과 검색 (예: 보관함, 테티스, 시작 골드)", "Search names, effects", "名前・効果を検索"],
  ["효과 이름·설명 검색 (예: 화상, 쾌락, 행동 속도)", "Search effects, descriptions", "効果・説明を検索"],
  ["이벤트·보상 검색 (예: 계약, 테티스, 유물)", "Search events, rewards", "イベント・報酬を検索"],
  ["시설 검색", "Search facilities", "施設を検索"],
  // 필터
  ["전체", "All", "すべて"],
  ["종류", "Type", "種類"],
  ["정렬", "Sort", "並び替え"],
  ["등장 순", "By appearance", "登場順"],
  ["이름 순", "By name", "名前順"],
  ["내 난이도", "My difficulty", "自分の難易度"],
  ["★ 즐겨찾기만", "★ Favorites only", "★ お気に入りのみ"],
  ["레시피 있는 시설만", "With recipe only", "レシピのある施設のみ"],
  ["도감 비표시 시설 포함", "Include hidden facilities", "図鑑非表示の施設も含む"],
  ["도감 비표시 포함", "Include hidden", "図鑑非表示も含む"],
  ["해금", "Unlock", "解禁"],
  ["처음부터 열림", "Open from start", "最初から解禁"],
  ["마계 상점 (모든 팩)", "Abyss Shop (all packs)", "魔界ショップ（全パック）"],
  ["이벤트로 얻음", "From events", "イベントで入手"],
  ["그 밖의 방법 (고문·도전모드·앞 장 등)", "Other (torture, challenge, earlier chapter…)", "その他（拷問・チャレンジ・前の章など）"],
  ["그 밖의 방법", "Other", "その他"],
  ["처음부터", "From start", "最初から"],
  ["검색 결과가 없습니다.", "No results.", "検索結果がありません。"],
  // 시설 종류
  ["전투", "Battle", "戦闘"],
  ["함정", "Trap", "罠"],
  ["기능", "Function", "機能"],
  ["성소", "Shrine", "聖所"],
  // 시설 상세
  ["등급", "Grade", "等級"],
  ["고유 (1개만)", "Unique (only 1)", "固有（1つだけ）"],
  ["스토리", "Story", "シナリオ"],
  ["도감 비표시", "Hidden in encyclopedia", "図鑑非表示"],
  ["레시피", "Recipe", "レシピ"],
  ["레시피 (특수 개조)", "Recipe (special upgrade)", "レシピ（特殊改造）"],
  ["재료 트리", "Material tree", "素材ツリー"],
  ["레시피 없음 (기본 시설)", "No recipe (basic facility)", "レシピなし（基本施設）"],
  ["레시피 없음 (이벤트로 획득 — 위 획득 방법 참고)", "No recipe (from events — see How to get above)", "レシピなし（イベントで入手 — 上の入手方法を参照）"],
  ["★ 즐겨찾기", "★ Favorites", "★ お気に入り"],
  ["즐겨찾기", "Favorites", "お気に入り"],
  ["즐겨찾기에 추가", "Add to favorites", "お気に入りに追加"],
  ["즐겨찾기 해제", "Remove from favorites", "お気に入り解除"],
  ["★ 즐겨찾기됨", "★ Favorited", "★ お気に入り済み"],
  ["☆ 즐겨찾기", "☆ Favorite", "☆ お気に入り"],
  ["카드의 ☆를 눌러 자주 보는 시설을 등록하세요.", "Tap ☆ on a card to add a facility you use often.", "カードの☆を押して、よく見る施設を登録しましょう。"],
  ["최근 본 시설", "Recently viewed", "最近見た施設"],
  ["즐겨찾기한 시설이 없습니다.", "No favorite facilities.", "お気に入りの施設がありません。"],
  ["조합", "Combine", "組み合わせ"],
  ["이 시설이 나오는 이벤트", "Events with this facility", "この施設が出るイベント"],
  ["배치판에 놓기", "Place on board", "配置盤に置く"],
  ["피해량", "Damage", "ダメージ"],
  ["회복량", "Healing", "回復量"],
  ["공격력 비례", "Scales with ATK", "攻撃力比例"],
  ["수치", "Value", "数値"],
  ["수치2", "Value 2", "数値2"],
  ["수치3", "Value 3", "数値3"],
  ["영혼", "Soul", "霊"],
  ["최대 영혼", "Max Soul", "最大霊"],
  ["영혼 수확", "Harvest soul", "霊収穫"],
  // 획득 방법·해금
  ["획득 방법", "How to get", "入手方法"],
  ["얻는 방법", "How to get", "入手方法"],
  ["해금 방법", "How to unlock", "解禁方法"],
  ["해금 필요", "Needs unlock", "解禁が必要"],
  ["처음부터 열려 있어요.", "Open from the start.", "最初から解禁されています。"],
  ["이벤트에서 얻기", "Get from events", "イベントで入手"],
  ["(획득 방법·관련 이벤트 참고)", "(see How to get / related events)", "（入手方法・関連イベントを参照）"],
  ["마계 상점:", "Abyss Shop:", "魔界ショップ："],
  ["결과:", "Result:", "結果："],
  ["선택 조건:", "Choice condition:", "選択条件："],
  ["이벤트 등장 조건:", "Event condition:", "イベント登場条件："],
  ["→ 레시피를 얻은 뒤 합성해서 획득", "→ Get the recipe, then fuse", "→ レシピを入手してから合成"],
  ["하나만 고를 수 있어요", "You can pick only one", "1つしか選べません"],
  ["포로를 고문해서 타락시키면 얻어요", "Corrupt the prisoner by torture", "捕虜を拷問で堕落させると入手"],
  ["해금한 뒤 합성으로 만들어요", "Unlock, then fuse", "解禁後に合成で作る"],
  ["스토리 진행으로 해금", "Unlocked by story", "ストーリー進行で解禁"],
  ["게임 데이터에서 해금 경로를 찾지 못했어요", "No unlock route found in game data", "ゲームデータに解禁ルートが見つかりません"],
  ["암상인의 의식에서 몬스터를 보옥으로 바꿔서", "Turn a monster into a Gem at the Dark Dealer's Ritual", "闇商人の儀式で魔物を宝玉に変えて"],
  ["전용 유물", "Exclusive relic", "専用遺物"],
  ["관련 이벤트", "Related events", "関連イベント"],
  ["이 유물이 나오는 이벤트", "Events with this relic", "この遺物が出るイベント"],
  ["이 책이 나오는 이벤트", "Events with this book", "この本が出るイベント"],
  ["이 장비가 나오는 이벤트", "Events with this equipment", "この装備が出るイベント"],
  ["잠긴 것 정리", "Unlock summary", "解禁まとめ"],
  ["도감별로 어떻게 해금되는지 (숫자를 누르면 그 목록으로)", "How each category unlocks (tap a number to open that list)", "図鑑ごとの解禁方法（数字を押すとその一覧へ）"],
  // 몬스터
  ["몬스터 소녀", "Monster Girl", "魔物娘"],
  ["일반 몬스터", "Normal Monster", "一般魔物"],
  ["타락용사", "Corrupted Hero", "堕落勇士"],
  ["장비 장착 불가", "Cannot equip", "装備不可"],
  ["능력치", "Stats", "能力値"],
  ["1레벨 기준, 레벨당 증가량", "At level 1, gain per level", "レベル1基準、レベルごとの増加量"],
  ["생명력", "LIFE", "HP"],
  ["공격력", "ATK", "攻撃力"],
  ["방어력", "DEF", "防御力"],
  ["스킬", "Skill", "スキル"],
  ["던전에 같은 키워드가 모일수록 효과", "Stronger as more monsters share the keyword", "同じキーワードが集まるほど効果"],
  ["합성 재료", "Fusion materials", "合成素材"],
  ["이 몬스터의 보옥", "This monster's Gem", "この魔物の宝玉"],
  ["암상인의 의식에서 이 몬스터를 장비로 바꾼 것", "This monster turned into equipment at the Dark Dealer's Ritual", "闇商人の儀式でこの魔物を装備にしたもの"],
  ["보옥", "Gem", "宝玉"],
  ["보옥으로 만들 수 없는 몬스터예요.", "This monster cannot become a Gem.", "宝玉にできない魔物です。"],
  ["소환서", "Summoning book", "召喚書"],
  ["속성", "Element", "属性"],
  ["직업", "Class", "職業"],
  ["보기", "View", "見る"],
  ["단계별 효과", "Effect by count", "段階別効果"],
  ["같은 키워드 몬스터를 이만큼 배치하면", "When this many monsters share the keyword", "同じキーワードの魔物をこれだけ配置すると"],
  ["몬스터 도감에서 이 키워드만 보기", "Show only this keyword in Monsters", "魔物図鑑でこのキーワードだけ見る"],
  ["키워드 보석", "Keyword Gem", "キーワード宝石"],
  ["장착하면 이 키워드가 붙는 장비", "Equipment that adds this keyword", "装備するとこのキーワードが付く装備"],
  ["함께 붙는 키워드", "Keywords that appear together", "一緒に付くキーワード"],
  ["숫자 = 두 키워드를 같이 가진 몬스터 수", "Number = monsters with both keywords", "数字 = 両方のキーワードを持つ魔物の数"],
  ["몬스터만 표시", "Monsters only", "魔物のみ表示"],
  // 용사
  ["일반 용사", "Normal Hero", "一般勇士"],
  ["정예 용사", "Elite Hero", "精鋭勇士"],
  ["전설 용사", "Legendary Hero", "伝説勇士"],
  ["여신", "Goddess", "女神"],
  ["일반~시련", "Normal–Trial", "一般〜試練"],
  ["전설", "Legend", "伝説"],
  ["신화", "Myth", "神話"],
  ["현실 이상", "Reality+", "現実以上"],
  ["보스전", "Boss Battle", "ボス戦"],
  ["침략", "Invade", "侵略"],
  ["이벤트 거점", "Event base", "イベント拠点"],
  ["최소 난이도", "Min. difficulty", "最低難易度"],
  ["제한 없음", "No limit", "制限なし"],
  ["일반 전투", "Battle", "一般戦闘"],
  ["정예 전투", "Elite Battle", "精鋭戦闘"],
  ["보스전 보스", "Boss of boss battle", "ボス戦のボス"],
  ["보스전 동행", "Boss battle escort", "ボス戦の同行"],
  ["침략 거점", "Invasion base", "侵略拠点"],
  ["일반·정예·보스전에는 나오지 않아요 (이벤트 등 특별한 경로로 등장).", "Does not appear in normal, elite or boss battles (special routes such as events).", "一般・精鋭・ボス戦には出ません（イベントなど特別なルートで登場）。"],
  ["등장 시점", "When it appears", "登場時期"],
  ["정신력", "Mental", "精神力"],
  ["포로일 때 고문으로 깎는 값", "Reduced by torture while a prisoner", "捕虜のとき拷問で削る値"],
  ["고문 상성 보기", "See torture affinity", "拷問の相性を見る"],
  ["기본", "Basic", "基本"],
  ["도구별 효과", "Effect by tool", "道具ごとの効果"],
  ["없음", "None", "なし"],
  ["도구를 누르면 그 도구가 잘 듣는 포로 순으로 목록을 정렬해요.", "Tap a tool to sort prisoners by how well it works.", "道具を押すと、その道具がよく効く順に並べ替えます。"],
  ["용사 정보", "Hero info", "勇士情報"],
  ["매우 뛰어남", "Excellent", "非常に優秀"],
  ["뛰어남", "Good", "優秀"],
  ["보통", "Normal", "ふつう"],
  ["좋지 않음", "Poor", "よくない"],
  ["거의 효과 없음", "Almost none", "ほぼ効果なし"],
  ["효과 없음", "No effect", "効果なし"],
  // 이벤트
  ["연작", "Series", "連作"],
  ["반복", "Repeat", "繰り返し"],
  ["로그라이크", "Roguelike", "ローグライク"],
  ["로그라이크 전용", "Roguelike only", "ローグライク専用"],
  ["마계", "Abyss", "魔界"],
  ["조건:", "Condition:", "条件："],
  ["(앞의 장면으로 돌아감)", "(back to an earlier scene)", "（前の場面に戻る）"],
  ["떠난다", "Leave", "離れる"],
  ["무작위", "Random", "ランダム"],
  ["등장 조건", "Conditions", "登場条件"],
  ["특별한 조건 없음", "No special condition", "特別な条件なし"],
  ["진행", "Flow", "進行"],
  // 마왕
  ["처음부터 사용 가능", "Available from start", "最初から使用可能"],
  ["마계 상점에서 해금", "Unlocked in Abyss Shop", "魔界ショップで解禁"],
  ["도전모드에서 해금", "Unlocked in Challenge", "チャレンジで解禁"],
  ["보상:", "Reward:", "報酬："],
  ["마왕 해금", "Dark Lord unlock", "魔王解禁"],
  ["권능", "Boss Skill", "権能"],
  ["마나", "Mana", "マナ"],
  ["환생 특성", "Rebirth trait", "転生特性"],
  ["환생 레벨에 따라 열림", "Opens with rebirth level", "転生レベルに応じて解禁"],
  ["마계 상점 해금", "Abyss Shop unlock", "魔界ショップで解禁"],
  ["초월 특성", "Transcendence Attribute", "超越特性"],
  ["단계마다 하나 선택", "Pick one per tier", "段階ごとに1つ選択"],
  ["레벨", "Level", "レベル"],
  ["마계 상점 (해금·각성·환생 특성·권능 강화)", "Abyss Shop (unlocks, awakening, rebirth traits, Boss Skill upgrades)", "魔界ショップ（解禁・覚醒・転生特性・権能強化）"],
  ["악마", "Demon", "悪魔"],
  ["언데드", "Undead", "アンデッド"],
  ["초월", "Transcend", "超越"],
  ["각성", "Awakening", "覚醒"],
  ["어려움", "Hard", "むずかしい"],
  ["쉬움", "Easy", "かんたん"],
  // 유물
  ["일반", "Normal", "一般"],
  ["마왕 전용", "Dark Lord exclusive", "魔王専用"],
  ["전용 마왕", "Exclusive to", "専用魔王"],
  // 상태이상
  ["이로운 효과", "Buff", "バフ効果"],
  ["해로운 효과", "Debuff", "デバフ効果"],
  ["내성", "Resistance", "耐性"],
  ["효과", "Effect", "効果"],
  ["쓰는 곳", "Used by", "使われる所"],
  ["소모될 때 쌓이는 내성", "Resistance gained when it wears off", "消耗時にたまる耐性"],
  ["이 내성이 줄이는 효과", "Effects this resistance reduces", "この耐性が減らす効果"],
  ["설명에 나오는 효과", "Effects mentioned", "説明に出る効果"],
  ["마왕 (권능·특성)", "Dark Lord (Boss Skills, traits)", "魔王（権能・特性）"],
  ["몬스터 스킬", "Monster skills", "魔物スキル"],
  ["몬스터 키워드", "Monster keyword", "魔物キーワード"],
  ["적 용사 스킬", "Enemy hero skills", "敵勇士スキル"],
  ["장비 스킬", "Equipment skill", "装備スキル"],
  ["설명에 이 효과가 나오는 다른 효과", "Other effects that mention this", "説明にこの効果が出る他の効果"],
  ["일반 모드의 시설·몬스터·유물·권능 설명에는 나오지 않아요.", "Not mentioned by facilities, monsters, relics or Boss Skills in normal mode.", "通常モードの施設・魔物・遺物・権能の説明には出ません。"],
  // 서적·장비
  ["시리즈", "Series", "シリーズ"],
  ["한 권", "Single volume", "単巻"],
  ["효과 책", "Effect book", "効果の本"],
  ["이벤트 전용", "Event only", "イベント専用"],
  ["읽으면 얻는 몬스터", "Monster gained by reading", "読むと得る魔物"],
  ["관련 효과", "Related effects", "関連効果"],
  ["앞 권을 읽어야 다음 권이 나와요", "Read the previous volume to get the next", "前の巻を読むと次の巻が出ます"],
  ["효과 책은 등급마다 따로 해금해요 (앞 단계를 먼저).", "Effect books unlock per grade (earlier grade first).", "効果の本は等級ごとに解禁します（前の段階から）。"],
  ["일반 장비", "Equipment", "一般装備"],
  ["장착한 몬스터에게 더해짐", "Added to the equipped monster", "装備した魔物に加算"],
  ["고유 특성", "Unique trait", "固有特性"],
  ["원래 몬스터", "Original monster", "元の魔物"],
  ["붙는 키워드", "Keyword added", "付くキーワード"],
  ["얻을 때 스킬 하나가 무작위로 붙습니다.", "A random skill is added when obtained.", "入手時にスキルが1つランダムで付きます。"],
  // 마계 상점
  ["모든 팩", "All packs", "全パック"],
  ["마석", "Devil Stone", "魔石"],
  ["능력", "Ability", "能力"],
  ["도감에서 보기", "View in encyclopedia", "図鑑で見る"],
  ["먼저 해금해야 하는 것", "Unlock first", "先に解禁が必要"],
  ["이걸 해금하면 열리는 것", "Unlocking this opens", "これを解禁すると開くもの"],
  ["들어 있는 팩", "In packs", "入っているパック"],
  ["전체 보기", "Show all", "すべて見る"],
  ["마왕 각성", "Dark Lord Awakening", "魔王覚醒"],
  ["세계", "World", "世界"],
  ["던전 맵", "Dungeon map", "ダンジョンマップ"],
  ["스킨", "Costume", "コスチューム"],
  ["권능 강화", "Enhance Boss Skill", "権能強化"],
  ["숨겨진 키워드", "Hidden keyword", "隠しキーワード"],
  ["건축가", "Builder", "建築家"],
  ["시설 부속품", "Component", "施設付属品"],
  ["팩", "Pack", "パック"],
  ["보상", "Reward", "報酬"],
  ["최대 레벨이 늘고 새 특성을 익힐 수 있습니다.", "Raises max level and lets it learn new traits.", "最大レベルが上がり、新しい特性を覚えられます。"],
  ["건축가 행동 카드에서 골드로 살 수 있게 됩니다.", "Can be bought with gold from the Builder action card.", "建築家の行動カードでゴールドで買えるようになります。"],
  // 배치 시뮬레이터
  ["현재 던전", "Current dungeon", "現在のダンジョン"],
  ["목표 던전", "Goal dungeon", "目標のダンジョン"],
  ["현재", "Current", "現在"],
  ["목표", "Goal", "目標"],
  ["맵", "Map", "マップ"],
  ["던전 선택", "Choose dungeon", "ダンジョン選択"],
  ["현재 배치 불러오기", "Copy current layout", "現在の配置を読み込む"],
  ["전체 비우기", "Clear all", "すべて消す"],
  ["링크 복사", "Copy link", "リンクをコピー"],
  ["이미지에 재료 목록 포함", "Include materials in image", "画像に素材一覧を含める"],
  ["이미지 저장", "Save image", "画像を保存"],
  ["필요 재료", "Materials needed", "必要素材"],
  ["현재 → 목표", "Current → Goal", "現在 → 目標"],
  ["단계별 전체", "All steps", "段階別すべて"],
  ["기본 시설만", "Basic facilities only", "基本施設のみ"],
  ["한 단계만", "One step only", "1段階のみ"],
  ["재료 계산 방식", "Material calculation", "素材の計算方法"],
  ["일반 (3×3)", "Normal (3×3)", "通常 (3×3)"],
  ["일반 (6×5)", "Normal (6×5)", "通常 (6×5)"],
  ["보유", "Owned", "所持"],
  ["빼기", "Remove", "外す"],
  ["입구", "Entrance", "入口"],
  ["보관함", "Storage", "保管箱"],
  ["안 씀", "Unused", "未使用"],
  ["칸 수", "Slots", "マス数"],
  ["보관함 칸 수", "Storage slots", "保管箱のマス数"],
  ["시설 목록에서 시설을 고른 뒤 칸을 누르세요.", "Pick a facility from the list, then tap a tile.", "施設一覧から施設を選んでマスを押してください。"],
  ["시설 목록에서 시설을 고른 뒤 칸을 누르거나 끌어다 놓으세요.", "Pick a facility from the list, then tap a tile or drag it there.", "施設一覧から施設を選んでマスを押すか、ドラッグしてください。"],
  ["모서리의 ×로 뺄 수 있어요.", "Remove with the × in the corner.", "角の×で外せます。"],
  ["끌면 이동, 우클릭하면 빠져요.", "Drag to move, right-click to remove.", "ドラッグで移動、右クリックで外します。"],
  ["유리:", "Bonus:", "有利："],
  ["불리:", "Penalty:", "不利："],
  ["현재 던전의 다른 칸", "Another tile of the current dungeon", "現在のダンジョンの別のマス"],
  ["현재 보관함", "Current storage", "現在の保管箱"],
  ["현재 이 칸:", "This tile now:", "現在このマス："],
  ["→ 목표 시설의 재료로 쓸 수 있어요", "→ Can be used as material for the goal facility", "→ 目標施設の素材に使えます"],
  ["이 칸은 이미 목표 시설이 놓여 있어요.", "This tile already has the goal facility.", "このマスにはすでに目標施設があります。"],
  ["시설 설명", "Facility info", "施設の説明"],
  ["판의 칸으로 끌어 옮길 수도 있어요.", "You can also drag it onto a tile.", "盤のマスへドラッグして移すこともできます。"],
  ["이 칸의 목표 시설", "Goal facility of this tile", "このマスの目標施設"],
  ["목표 던전의 이 칸에는 아무 시설도 없어요.", "No facility on this tile in the goal dungeon.", "目標ダンジョンのこのマスには施設がありません。"],
  ["목표 보관함", "Goal storage", "目標の保管箱"],
  ["목표 시설", "Goal facility", "目標施設"],
  ["제거", "Remove", "削除"],
  ["던전 배치", "Dungeon layout", "ダンジョン配置"],
  ["아직 놓인 시설이 없습니다.", "No facilities placed yet.", "まだ施設が置かれていません。"],
  ["현재 던전에서 그대로 유지", "Keep as is from current dungeon", "現在のダンジョンからそのまま維持"],
  ["현재 던전 시설을 재료로 씀", "Uses current dungeon facilities as material", "現在のダンジョンの施設を素材に使う"],
  ["현재 보관함에서 그대로 씀", "Use as is from current storage", "現在の保管箱からそのまま使う"],
  ["현재 보관함 시설을 재료로 씀", "Uses current storage facilities as material", "現在の保管箱の施設を素材に使う"],
  ["더 모아야 할 기본 시설", "Basic facilities still needed", "さらに集める基本施設"],
  ["필요한 기본 시설 (끝까지 전개)", "Basic facilities needed (fully expanded)", "必要な基本施設（最後まで展開）"],
  ["모을 기본 시설", "Basic facilities to collect", "集める基本施設"],
  ["특수 개조 재료 (한 단계)", "Special upgrade materials (one step)", "特殊改造素材（1段階）"],
  ["레시피 없는 시설 (그대로 필요)", "Facilities without recipe (needed as is)", "レシピのない施設（そのまま必要）"],
  ["레시피 없음 (이벤트로 획득 — 도감의 획득 방법 참고)", "No recipe (from events — see How to get in the encyclopedia)", "レシピなし（イベントで入手 — 図鑑の入手方法を参照）"],
  ["레시피 없음 (기본 시설이라 그대로 모으면 돼요)", "No recipe (basic facility, just collect it)", "レシピなし（基本施設なのでそのまま集めればOK）"],
  ["목표 시설 레시피", "Goal facility recipes", "目標施設のレシピ"],
  ["총 필요 재료", "Total materials", "必要素材の合計"],
  ["가진 시설은 빼고", "excluding what you own", "所持施設を除く"],
  ["처음부터 만들 때", "when building from scratch", "最初から作る場合"],
  ["1단계 · 더 모아야 할 기본 시설", "Step 1 · Basic facilities still needed", "1段階 · さらに集める基本施設"],
  ["더 모아야 할 기본 시설은 없어요.", "No more basic facilities needed.", "さらに集める基本施設はありません。"],
  ["현재 던전에 있는 걸 재료로 씀", "Uses what's in the current dungeon", "現在のダンジョンにあるものを素材に使う"],
  ["현재 보관함에 있는 걸 재료로 씀", "Uses what's in current storage", "現在の保管箱にあるものを素材に使う"],
  ["재료 트리 펼치기", "Expand material tree", "素材ツリーを展開"],
  ["목표에서 안 쓰는 현재 시설", "Current facilities not used in the goal", "目標で使わない現在の施設"],
  ["더 모으거나 만들 시설이 없어요.", "Nothing more to collect or build.", "集めたり作ったりする施設はありません。"],
  ["더 모아야 할 기본 시설은 없어요. 아래 순서대로 개조만 하면 돼요.", "No more basic facilities needed. Just upgrade in the order below.", "集める基本施設はありません。下の順に改造するだけです。"],
  ["목표 던전(보관함 포함)을 완성하려면 더 필요한 재료예요.", "Materials still needed to finish the goal dungeon (incl. storage).", "目標ダンジョン（保管箱含む）の完成にさらに必要な素材です。"],
  ["즐겨찾기한 시설이 없습니다. 도감에서 ☆를 눌러 추가하세요.", "No favorites. Tap ☆ in the encyclopedia to add some.", "お気に入りがありません。図鑑で☆を押して追加してください。"],
  ["놓을 시설:", "Placing:", "置く施設："],
  ["선택 해제", "Deselect", "選択解除"],
  ["놓을 시설을 고르세요", "Choose a facility to place", "置く施設を選んでください"],
  ["배치된 시설", "Placed facilities", "配置された施設"],
  ["이미지를 만들지 못했어요.", "Could not create the image.", "画像を作れませんでした。"],
  ["목표 배치를 현재 던전 배치(보관함 포함)로 덮어쓸까요?", "Overwrite the goal layout with the current layout (incl. storage)?", "目標の配置を現在の配置（保管箱含む）で上書きしますか？"],
  ["현재 던전 배치를 불러왔어요. 여기서 고쳐 목표를 만드세요.", "Copied the current layout. Edit it here to make your goal.", "現在の配置を読み込みました。ここで直して目標を作ってください。"],
  ["이 맵에 놓인 시설", "Facilities on this map", "このマップに置かれた施設"],
  ["배치 링크를 복사했어요.", "Layout link copied.", "配置リンクをコピーしました。"],
  ["이 링크를 복사하세요", "Copy this link", "このリンクをコピーしてください"],
  ["기준.", ".", " 基準。"],
  ["기준. 게임 이름·이미지·데이터의 저작권은 GameCoaster에 있습니다.", "— Game name, images and data © GameCoaster.", " 基準。ゲーム名・画像・データの著作権はGameCoasterにあります。"],
  ["잃음", "Lost", "失う"],
  ["시설 목록에서 시설을 고른 뒤 칸을 누르거나 끌어다 놓으세요. 칸을 누르면 아래에 그 자리에 놓을 목표 시설의 레시피와 필요한 재료가 나와요. 끌면 이동, 우클릭하면 빠져요.",
   "Pick a facility from the list, then tap a tile or drag it there. Tapping a tile shows the recipe and materials for the goal facility below. Drag to move, right-click to remove.",
   "施設一覧から施設を選んでマスを押すか、ドラッグしてください。マスを押すと、そこに置く目標施設のレシピと必要素材が下に出ます。ドラッグで移動、右クリックで外します。"],
  ["목표 던전에 원하는 배치를 놓으면, 현재 던전·보관함에 없는 것만 골라 필요한 재료를 보여줘요. 위의",
   "Place the layout you want in the goal dungeon, and it shows only the materials missing from your current dungeon and storage. Go to",
   "目標ダンジョンに配置すると、現在のダンジョン・保管箱にないものだけを選んで必要素材を表示します。上の"],
  ["으로 가서 놓아 보세요.", "above and try placing facilities.", "に置いてみてください。"],
  ["처음부터 만들 때의 재료가 궁금하면 현재 던전을 비워두고 목표 던전에만 놓으면 돼요.",
   "To see materials from scratch, leave the current dungeon empty and place only in the goal dungeon.",
   "最初から作る場合の素材を知りたいときは、現在のダンジョンを空にして目標ダンジョンにだけ置いてください。"],
  ["마석으로 카드 팩을 열면 그 팩에 남은 것 중 하나가 해금돼요. 팩을 고르면 들어 있는 것을 종류별로 볼 수 있어요.",
   "Opening a card pack with Devil Stones unlocks one of the items left in that pack. Pick a pack to see its contents by type.",
   "魔石でカードパックを開けると、そのパックに残っているものから1つが解禁されます。パックを選ぶと中身を種類別に見られます。"],
  ["한 항목이 마계 상점과 이벤트 둘 다로 풀리면 두 칸에 모두 세요. 도감 비표시 항목과 로그라이크 이벤트는 뺐어요.",
   "Items unlocked both in the Abyss Shop and by events are counted in both columns. Hidden items and roguelike events are excluded.",
   "魔界ショップとイベントの両方で解禁される項目は両方に数えます。図鑑非表示の項目とローグライクイベントは除いています。"],
  ["몬스터에게 끼우는 장비예요. 보옥은 암상인(암시장)의 의식에서 몬스터를 골라 바꾸면 나오고, 그 몬스터의 고유 특성이 붙어요. 각성 몬스터·씨앗·타락한 정령 등은 보옥으로 만들 수 없어요. 키워드 보석을 끼우면 그 키워드가 붙어요.",
   "Equipment for monsters. Gems come from turning a monster into one at the Dark Dealer's Ritual and carry that monster's unique trait. Awakened monsters, seeds, corrupted elementals and some others cannot become Gems. A Keyword Gem adds its keyword.",
   "魔物に装備させるものです。宝玉は闇商人の儀式で魔物を選んで変えると手に入り、その魔物の固有特性が付きます。覚醒魔物・種・堕落した精霊などは宝玉にできません。キーワード宝石を付けるとそのキーワードが付きます。"],
  ["이 시설을 재료로 쓰는 시설", "Facilities that use this as material", "この施設を素材に使う施設"],
  ["피해 수치", "Damage value", "ダメージ数値"],
  ["나무위키 (게임 데이터에는 없음)", "Namuwiki (not in game data)", "ナムウィキ（ゲームデータにはない）"],
  ["앞 장", "Previous chapter", "前の章"],
  ["도전모드", "Challenge", "チャレンジ"],
  ["조건", "Condition", "条件"],
  ["시설 목록에서 시설을 고른 뒤 칸을 누르거나 끌어다 놓으세요. 놓인 시설을 누르면 아래에 레시피와 필요한 재료가 나오고, 끌면 이동합니다. 우클릭해도 빠져요.", "Pick a facility from the list, then tap a tile or drag it there. Tap a placed facility to see its recipe and materials below; drag to move. Right-click also removes it.", "施設一覧から施設を選んでマスを押すか、ドラッグしてください。置いた施設を押すと下にレシピと必要素材が出て、ドラッグで移動します。右クリックでも外せます。"],
  ["칸에 놓인 시설을 누르면 그 시설의 레시피와 단계별 필요 재료를 볼 수 있어요.", "Tap a placed facility to see its recipe and the materials for each step.", "マスに置いた施設を押すと、その施設のレシピと段階別の必要素材が見られます。"],
  ["결과", "Result", "結果"],
  ["선택 조건", "Choice condition", "選択条件"],
  ["이벤트 등장 조건", "Event condition", "イベント登場条件"],
  ["유리", "Bonus", "有利"],
  ["불리", "Penalty", "不利"],
  ["시리즈는 앞 권을 읽어야 다음 권이 나와요. 효과 책은 등급이 높을수록 수치가 커요.", "In a series you must read the previous volume to get the next. Effect books have bigger values at higher grades.", "シリーズは前の巻を読むと次の巻が出ます。効果の本は等級が高いほど数値が大きくなります。"],
  ["던전에 같은 키워드를 가진 몬스터가 모일수록 효과가 세져요. 카드의 숫자(예: 2/4/7/10)는 단계가 오르는 몬스터 수예요.", "The more monsters with the same keyword in your dungeon, the stronger the effect. The numbers on a card (e.g. 2/4/7/10) are the monster counts for each tier.", "ダンジョンに同じキーワードの魔物が集まるほど効果が強くなります。カードの数字（例：2/4/7/10）は段階が上がる魔物の数です。"],
  ["시설 목록에서 시설을 고른 뒤 칸을 누르거나, 끌어다 놓으세요. 놓인 시설을 누르면 정보·제거, 끌면 이동합니다.", "Pick a facility from the list, then tap a tile or drag it there. Tap a placed facility for info or removal; drag to move.", "施設一覧から施設を選んでマスを押すか、ドラッグしてください。置いた施設を押すと情報・削除、ドラッグで移動します。"],
  ["시설·스킬·유물 설명에 파란 글씨로 나오는 효과예요. 다른 화면에서도 파란 글씨를 누르면 여기로 와요.", "Effects shown in blue in facility, skill and relic descriptions. Tapping blue text anywhere brings you here.", "施設・スキル・遺物の説明に青い文字で出る効果です。他の画面でも青い文字を押すとここに来ます。"],
  ["카드 아래 숫자는 일반·정예 전투에 처음 나올 수 있는 날이에요. 난이도를 고르면 그 난이도 기준으로 계산하고, 아직 안 나오는 용사는 흐리게 보여요.", "The number under a card is the first day it can appear in normal or elite battles. Pick a difficulty to calculate for it; heroes that can't appear yet are dimmed.", "カードの下の数字は、一般・精鋭戦闘に初めて出られる日です。難易度を選ぶとその難易度で計算し、まだ出ない勇士は薄く表示されます。"],
  ["키워드를 누르면 단계별 효과와 그 키워드를 가진 몬스터가 여기에 나옵니다.", "Tap a keyword to see its tier effects and the monsters that have it.", "キーワードを押すと、段階別効果とそのキーワードを持つ魔物がここに表示されます。"],
  ["포로를 고문하면 정신력이 줄고, 남은 정신력이 낮을수록 타락용사가 되기 쉬워요. 도구를 고르면 그 도구가 잘 듣는 포로부터 보여 줘요.", "Torturing a prisoner lowers its Mental; the lower it is, the easier it becomes a corrupted hero. Pick a tool to list prisoners it works best on first.", "捕虜を拷問すると精神力が下がり、残りが低いほど堕落勇士になりやすくなります。道具を選ぶと、よく効く捕虜から表示します。"],
  ["효과를 누르면 설명과 그 효과를 쓰는 시설·몬스터·유물·권능이 여기에 나옵니다.", "Tap an effect to see its description and the facilities, monsters, relics and Boss Skills that use it.", "効果を押すと、説明とその効果を使う施設・魔物・遺物・権能がここに表示されます。"],
  ["중간 개조", "intermediate upgrades", "中間改造"],
  ["최종 바로 이전", "Right before the final", "最終の直前"],
  ["현재 던전 배치", "Current dungeon layout", "現在のダンジョン配置"],
  ["목표 던전 배치", "Goal dungeon layout", "目標のダンジョン配置"],
  ["이 몬스터로 합성하는 몬스터", "Monsters fused from this", "この魔物から合成する魔物"],
  ["이 키워드를 가진 몬스터", "Monsters with this keyword", "このキーワードを持つ魔物"],
  ["전용 유물", "Exclusive relics", "専用遺物"],
  ["스토리 진행", "Story", "ストーリー進行"],
  ["선택 안 함", "None", "選択しない"],
  ["전투 시설 보유", "Have a Battle facility", "戦闘施設を所持"],
  ["획득", "Gain", "獲得"],
  ["해금", "Unlock", "解禁"],
  ["던전메이커 헬퍼 (비공식 팬 도구) · 게임 데이터", "Dungeon Maker Helper (unofficial fan tool) · game data", "ダンジョンメーカー ヘルパー（非公式ファンツール）· ゲームデータ"],
];

/* 숫자가 붙는 글: [정규식, English, 日本語] ($1 = 숫자) */
const I18N_RE = [
  [/^(\d+)개$/, "$1", "$1件"],
  [/^(\d+)마리$/, "$1", "$1体"],
  [/^(\d+)명$/, "$1", "$1人"],
  [/^(\d+)건$/, "$1", "$1件"],
  [/^(\d+)종$/, "$1", "$1種"],
  [/^팩 (\d+)개$/, "$1 packs", "$1パック"],
  [/^(\d+)등급$/, "Grade $1", "$1等級"],
  [/^(\d+)권$/, "Vol. $1", "$1巻"],
  [/^(\d+)단계$/, "Step $1", "$1段階"],
  [/^(\d+)일~$/, "Day $1+", "$1日目〜"],
  [/^(\d+)장$/, "$1 cards", "$1枚"],
  [/^(\d+)개 모두 보기 ›$/, "See all $1 ›", "$1件すべて見る ›"],
  [/^(\d+)번 칸$/, "Slot $1", "$1番マス"],
  [/^난이도 (\d+)$/, "Difficulty $1", "難易度$1"],
  [/^레벨 (\d+)$/, "Level $1", "レベル$1"],
  [/^총 (\d+)개$/, "total $1", "計$1個"],
  [/^(\d+)칸$/, "$1 slots", "$1マス"],
  [/^쓰는 곳 (\d+)$/, "Used by $1", "使用箇所 $1"],
  [/^(\d+)단계 개조$/, "Step $1 upgrades", "$1段階の改造"],
  [/^이것들을 합치면 (.+)$/, "combine these into $1", "これらを合わせると$1"],
  [/^보관함 (\d+)번 칸$/, "Storage slot $1", "保管箱 $1番マス"],
  [/^목표 보관함 (\d+)번 칸$/, "Goal storage slot $1", "目標の保管箱 $1番マス"],
  [/^(\d+) \/ (\d+)칸$/, "$1 / $2 tiles", "$1 / $2マス"],
  [/^보관함 (\d+) \/ (\d+)$/, "Storage $1 / $2", "保管箱 $1 / $2"],
  [/^배치된 시설 (\d+)개$/, "$1 placed facilities", "配置された施設 $1個"],
  [/^보관함 (\d+)개$/, "$1 in storage", "保管箱 $1個"],
  [/^기본 시설 합계 \((\d+)개\)$/, "Total basic facilities ($1)", "基本施設の合計（$1個）"],
  [/^정신력 ([\d.]+)$/, "Mental $1", "精神力 $1"],
  [/^마나 (\d+)$/, "Mana $1", "マナ $1"],
  [/^스킨 \((\d+)\)$/, "Costumes ($1)", "コスチューム ($1)"],
  [/^(\d+)~(\d+)등급$/, "Grade $1–$2", "$1〜$2等級"],
  [/^마석 (\d+)$/, "$1 Devil Stones", "魔石 $1"],
  [/^한 번 살 때마다 \+([\d.]+%?), 최대 (\d+)번$/, "+$1 per purchase, up to $2 times", "購入ごとに+$1、最大$2回"],
  [/^권능 마나 비용 −(\d+), 최대 (\d+)번$/, "Boss Skill mana cost −$1, up to $2 times", "権能のマナコスト−$1、最大$2回"],
  [/^최대 (\d+)번$/, "Up to $1 times", "最大$1回"],
  [/^이 중 하나에서 「(.+)」를 고르면 나머지는 더 이상 나오지 않아요\.$/, "Choosing 「$1」 in one of them stops the others from appearing.", "どれか1つで「$1」を選ぶと、残りは出なくなります。"],
  [/^생 \+([\d.]+)$/, "LIFE +$1", "HP +$1"],
  [/^공 \+([\d.]+)$/, "ATK +$1", "攻撃力 +$1"],
  [/^방 \+([\d.]+)$/, "DEF +$1", "防御力 +$1"],
  [/^기본 ([\d.]+)$/, "base $1", "基本 $1"],
  [/^공격력 계수 ×([\d.]+)$/, "ATK ×$1", "攻撃力係数 ×$1"],
  [/^(.+) 전용$/, "$1 only", "$1専用"],
];

const I18N = new Map();
const I18N_REV = new Map(); // 번역 → 한국어 (스크립트가 화면 글을 다시 읽을 때를 대비)
if (LANG !== "ko") {
  const col = LANG === "en" ? 1 : 2;
  for (const r of I18N_ROWS) { I18N.set(r[0], r[col]); I18N_REV.set(r[col], r[0]); }
}
/* 한국어 글 하나를 고른 언어로 (없으면 그대로) */
function t(ko) {
  if (LANG === "ko" || !ko) return ko;
  const s = ko.trim().replace(/\s+/g, " ");
  if (!/[가-힣]/.test(s)) return ko;
  const out = tPart(s);
  return out === undefined ? ko : ko.replace(ko.trim(), out);
}
function tPart(s) {
  if (!/[가-힣]/.test(s)) return s;
  let out = tOne(s);
  if (out !== undefined) return out;
  // 앞의 기호(🔒 ★ ▸ …)·뒤의 " ·" 떼기, 괄호 벗기기, " · " / ": " 로 나눠서 조각마다
  let m = /^([^\w가-힣「(（]+)(.+)$/u.exec(s);
  if (m) { const x = tPart(m[2]); return x === undefined ? undefined : m[1] + x; }
  m = /^(.+?)(\s*[·:：,]\s*)$/.exec(s);
  if (m) { const x = tPart(m[1]); return x === undefined ? undefined : x + m[2]; }
  m = /^\((.+)\)$/.exec(s);
  if (m) { const x = tPart(m[1]); return x === undefined ? undefined : "(" + x + ")"; }
  for (const sep of [" · ", ": ", " / "]) {
    if (s.includes(sep)) {
      const parts = s.split(sep).map((p) => tPart(p));
      if (parts.some((p) => p === undefined)) return undefined;
      return parts.join(LANG === "ja" && sep === ": " ? "：" : sep);
    }
  }
  return undefined;
}
function tOne(s) {
  let out = I18N.get(s);
  if (out === undefined) {
    const col = LANG === "en" ? 1 : 2;
    for (const r of I18N_RE) if (r[0].test(s)) { out = s.replace(r[0], r[col]); break; }
  }
  if (out === undefined) {
    // 끝에 붙은 개수 "(12)" 나 쌍점 ":" 은 떼고 다시
    const m = /^(.*?)(\s*\(\d+\)|:)$/.exec(s);
    if (m && I18N.has(m[1])) out = I18N.get(m[1]) + m[2];
  }
  return out;
}
/* 화면 글 바꾸기: 글자 조각·placeholder·title·aria-label */
function i18nNode(root) {
  if (LANG === "ko") return;
  if (root.nodeType === 3) { const v = t(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; return; }
  if (root.nodeType !== 1 || root.tagName === "SCRIPT" || root.tagName === "STYLE") return;
  for (const a of ["placeholder", "title", "aria-label"]) {
    const v = root.getAttribute && root.getAttribute(a);
    if (v) { const n = t(v); if (n !== v) root.setAttribute(a, n); }
  }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) { const v = t(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
    else for (const a of ["placeholder", "title", "aria-label"]) {
      const v = n.getAttribute(a);
      if (v) { const x = t(v); if (x !== v) n.setAttribute(a, x); }
    }
  }
}
function i18nStart() {
  if (LANG !== "ko") {
    document.title = t(document.title);
    i18nNode(document.body);
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === "characterData") i18nNode(m.target);
        else for (const n of m.addedNodes) i18nNode(n);
        if (m.type === "attributes") i18nNode(m.target);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
  }
  // 언어 고르기 (머리말)
  const sel = document.getElementById("lang");
  if (sel) {
    sel.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${k === LANG ? " selected" : ""}>${v}</option>`).join("");
    sel.addEventListener("change", () => {
      try { localStorage.setItem("dmh-lang", sel.value); } catch (e) {}
      const u = new URL(location.href);
      u.searchParams.delete("lang");
      location.replace(u.toString());
    });
  }
}
/* 문장째 세 언어로 (칩·숫자가 섞인 문장은 이걸로) */
const L3 = (ko, en, ja) => (LANG === "en" ? en : LANG === "ja" ? ja : ko);
const tt = t; // app.js 안에 지역 변수 t 가 많아서 쓰는 다른 이름
