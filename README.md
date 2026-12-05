# 던전메이커 헬퍼 (비공식)

던전메이커 시설 레시피 도감과 던전 배치 시뮬레이터를 담은 정적 웹페이지입니다. `docs/` 폴더가 그대로 GitHub Pages로 배포됩니다.

- **시설 도감**: 이름 검색(초성 검색 지원, 예: `ㅂㄹㅅㅌ`), 레시피, 재료 트리, 기본 시설 합계, 이 시설을 재료로 쓰는 시설
- **몬스터 도감**: 몬스터 소녀·일반 몬스터·타락용사의 능력치(1레벨, 레벨당 증가), 스킬, 키워드와 단계별 효과, 합성 재료, 관련 이벤트. 키워드로 걸러 보기
- **이벤트**: 등장 조건, 선택지별 조건·결과·확률, 연작 이벤트(~ N장)의 장별 조건. 몬스터·시설과 서로 연결
- **배치 시뮬레이터**: 맵 10종(게임 데이터의 칸·통로 그대로), 일반 맵 칸 확장, 배치 시설의 필요 재료 자동 합산, PNG 이미지 저장, 배치 공유 링크

게임 이름·이미지·데이터의 저작권은 GameCoaster에 있습니다.

## 게임 업데이트 시 데이터 갱신

APK 원본과 추출 결과물은 `_work/`에 두며 저장소에 올리지 않습니다(`.gitignore`).

1. 새 APK(분할 APK `.apk+`/`.xapk` 포함)를 받아 `_work/apk/`에 풀어 `base.apk`, `split_config.arm64_v8a.apk`를 얻고, 그 안의 `assets/`를 `_work/apk/base/assets/`에 풉니다.
2. 준비물: Python 3.10+, `pip install UnityPy` (가상환경 `_work/venv` 권장), [Il2CppDumper](https://github.com/Perfare/Il2CppDumper).
3. 클래스 정의 덤프 (테이블 필드 순서를 얻기 위함):
   ```
   Il2CppDumper.exe libil2cpp.so global-metadata.dat _work/dump
   ```
4. 데이터 테이블 추출 → JSON:
   ```
   python tools/extract/dump_named.py _work/apk/base/assets/bin/Data/data.unity3d _work/raw "RoomKind,Strings,Map,Unit,Skill,Keyword,Event,Relic,Book"
   python tools/extract/parse_tables.py _work/dump/dump.cs _work/raw _work/tables
   ```
5. 시설 아이콘 추출 (`room_sprite_names.json` = RoomKind의 Sprite 값 목록):
   ```
   python tools/extract/export_sprites.py _work/apk/base/assets/bin/Data/data.unity3d _work/room_sprite_names.json _work/sprites/rooms
   ```
   몬스터 아이콘 (`monster_sprite_names.json` = Unit의 Sprite 값 + `_icon`):
   ```
   python tools/extract/export_sprites.py _work/apk/base/assets/bin/Data/data.unity3d _work/monster_sprite_names.json _work/sprites/monsters
   ```
6. 사이트 데이터 생성: `python tools/build_data.py` → `docs/data/*.json`, `docs/img/rooms/`, `docs/img/monsters/` (몬스터·이벤트는 `tools/build_units.py`)
7. `docs/index.html`의 데이터 버전 표기(`data-version`)를 새 버전으로 바꿉니다.

## 배포 전

`docs/app.js`나 `docs/style.css`를 고쳤다면 커밋 전에 실행합니다. 파일 내용에 맞춰 `index.html`의 `?v=` 버전을 바꿔, 브라우저가 예전 파일을 캐시로 쓰지 않게 합니다(GitHub Pages 캐시 10분).

```
python tools/stamp_assets.py
```

## 로컬 미리보기

```
python -m http.server 8000 --directory docs
```
`http://localhost:8000` 에서 확인합니다. 파일을 더블클릭해 `file://`로 열면 데이터 로딩과 이미지 저장이 동작하지 않습니다.
