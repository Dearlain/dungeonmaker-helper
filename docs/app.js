"use strict";
/* 던전메이커 헬퍼 — 시설 도감 + 배치 시뮬레이터 (정적 페이지, 외부 라이브러리 없음) */

const TYPES = ["전체", "전투", "함정", "기능", "성소"];
const TOKEN_LABEL = { DMG: "피해량", HEAL: "회복량", VATK: "공격력 비례", BV: "수치", BV2: "수치2", BV3: "수치3", SOUL: "영혼", MAX_SOUL: "최대 영혼", SOULHARVEST: "영혼 수확" };
const STORE_KEY = "dmh-v1";
const PREFS_KEY = "dmh-prefs-v1";
const RECENT_MAX = 12;

/* 즐겨찾기 · 최근 본 시설 (브라우저에 저장) */
const prefs = { favs: [], recent: [] };
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (_) { /* blocked */ } }
const isFav = (k) => prefs.favs.includes(k);
function toggleFav(k) {
  prefs.favs = isFav(k) ? prefs.favs.filter((x) => x !== k) : [...prefs.favs, k];
  savePrefs();
  toast(isFav(k) ? `★ ${F[k].name} 즐겨찾기에 추가` : `${F[k].name} 즐겨찾기 해제`);
  renderDex();
  updateFavBtn();
  renderPalette();
}
function pushRecent(k) {
  prefs.recent = [k, ...prefs.recent.filter((x) => x !== k)].slice(0, RECENT_MAX);
  savePrefs();
}

/* 스토리 전용 복제 시설은 데이터에서 뺐다: 예전에 저장된 키는 일반 제단으로 바꿔 읽는다 */
const ALIAS = { eSTAltar: "eAltar", eSTAltarUpg1: "eAltarUpg1", eSTAltarUpg2: "eAltarUpg2", eSTAltarUpg3: "eAltarUpg3" };
const canon = (k) => ALIAS[k] || k;

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let FAC = [];          // facilities array
const F = {};          // key -> facility
const USED_IN = {};    // key -> [facility keys whose recipe uses it]
let MAPS = [];
const M = {};          // key -> map

/* ---------------- shared helpers ---------------- */
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function chosung(s) {
  let out = "";
  for (const ch of s) {
    const c = ch.charCodeAt(0) - 0xac00;
    out += c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch;
  }
  return out;
}
function matches(f, q) {
  if (!q) return true;
  const nq = q.replace(/\s+/g, "").toLowerCase();
  const nm = f.name.replace(/\s+/g, "");
  if (nm.toLowerCase().includes(nq)) return true;
  if (/^[ㄱ-ㅎ]+$/.test(nq) && chosung(nm).includes(nq)) return true;
  return false;
}
const leafMemo = {};
function leaves(key) {
  if (leafMemo[key]) return leafMemo[key];
  const f = F[key];
  const out = {};
  if (!f.recipe.length) out[key] = 1;
  else for (const m of f.recipe) for (const [k, n] of Object.entries(leaves(m))) out[k] = (out[k] || 0) + n;
  return (leafMemo[key] = out);
}
function addCounts(into, from, mul = 1) {
  for (const [k, n] of Object.entries(from)) into[k] = (into[k] || 0) + n * mul;
  return into;
}
function sortedCounts(obj) {
  return Object.entries(obj).sort((a, b) => b[1] - a[1] || F[a[0]].grade - F[b[0]].grade || F[a[0]].name.localeCompare(F[b[0]].name, "ko"));
}
function icon(key) { return F[key].icon || ""; }
function chip(key, n) {
  const f = F[key];
  return `<span class="chipf" data-key="${f.key}" title="${esc(f.name)}"><img src="${icon(key)}" alt="">${esc(f.name)}${n != null ? `<span class="n">×${n}</span>` : ""}</span>`;
}
function renderDesc(text) {
  return esc(text)
    .replace(/\{([A-Z0-9_]+)\}/g, (_, t) => `<span class="tok">(${TOKEN_LABEL[t] || t})</span>`)
    .replace(/〔([^〕]+)〕/g, (_, n) => (BN[n] ? `<span class="buff" data-buff="${BN[n]}">${n}</span>` : `<span class="buff">${n}</span>`));
}
function badges(f) {
  const b = [`<span class="badge t-${f.type}">${f.type}</span>`, `<span class="badge">${f.grade}등급</span>`];
  if (f.unique) b.push('<span class="badge warn">고유 (1개만)</span>');
  if (f.event) b.push('<span class="badge">이벤트</span>');
  if (f.story) b.push('<span class="badge">스토리</span>');
  if (!f.showDic) b.push('<span class="badge">도감 비표시</span>');
  return `<div class="badges">${b.join("")}</div>`;
}
function recipeLine(key) {
  const f = F[key];
  return `<div class="recipe">${f.recipe.map((m) => chip(m)).join('<span class="op">+</span>')}</div>`;
}
function treeHtml(key) {
  const f = F[key];
  if (!f.recipe.length) return "";
  return `<ul>${f.recipe.map((m) => `<li>${chip(m)}${treeHtml(m)}</li>`).join("")}</ul>`;
}
function recipeSections(key) {
  const f = F[key];
  let h = "";
  if (f.recipe.length) {
    h += `<h3>레시피 (특수 개조)</h3>${recipeLine(key)}`;
    const deep = f.recipe.some((m) => F[m].recipe.length);
    if (deep) {
      h += `<h3>재료 트리</h3><ul class="tree"><li>${chip(key)}${treeHtml(key)}</li></ul>`;
      const lv = leaves(key);
      const total = Object.values(lv).reduce((a, b) => a + b, 0);
      h += `<h3>기본 시설 합계 (${total}개)</h3><div class="mat-list">${sortedCounts(lv).map(([k, n]) => chip(k, n)).join("")}</div>`;
    }
  } else {
    h += `<h3>레시피</h3><p class="muted">${F[key].event || (ROOM_GET[key] || []).length ? "레시피 없음 (이벤트로 획득 — 위 획득 방법 참고)" : "레시피 없음 (기본 시설)"}</p>`;
  }
  const used = USED_IN[key] || [];
  if (used.length) {
    h += `<h3>이 시설을 재료로 쓰는 시설 (${used.length})</h3>`;
    h += used.map((u) => `<div class="recipe" style="margin-bottom:6px">${chip(u)}<span class="op">=</span>${F[u].recipe.map((m) => chip(m)).join('<span class="op">+</span>')}</div>`).join("");
  }
  return h;
}
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}
function typeChips(el, onChange, types = TYPES) {
  el.innerHTML = types.map((t, i) => `<button type="button" data-type="${t}" aria-pressed="${i === 0}">${t}</button>`).join("");
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    onChange(b.dataset.type);
  });
}
function byGradeName(a, b) { return a.grade - b.grade || a.name.localeCompare(b.name, "ko"); }

/* ---------------- tabs ---------------- */
let curTab = "sim";
/* 주소의 #해시 = 지금 보고 있는 화면 (새로고침하면 그대로 돌아오게). 도감 첫 화면은 검색어와 선택 항목 */
function syncHash() {
  let h = "";
  if (curTab === "book") h = "b=" + encodeURIComponent(book.q) + (book.sel ? `&${book.sel.kind}=${encodeURIComponent(book.sel.id)}` : "");
  else if (curTab !== "sim") {
    const sel = { dex: dex.sel && "f=" + dex.sel, mon: mon.sel && "m=" + mon.sel, hero: hero.sel && "h=" + hero.sel,
      tort: tort.sel && "t=" + tort.sel, ev: evs.sel && "e=" + evs.sel, relic: rel.sel && "r=" + rel.sel, mw: mwv.sel && "w=" + mwv.sel,
      buff: bf.sel && "u=" + bf.sel, kw: kwv.sel && "k=" + kwv.sel, bk: bkv.sel && "o=" + bkv.sel, eq: eqv.sel != null && "q=" + eqv.sel, shop: shv.sel && "p=" + shv.sel };
    h = sel[curTab] || "c=" + curTab;
  }
  history.replaceState(null, "", location.pathname + location.search + (h ? "#" + h : ""));
}
function showTab(name) {
  curTab = name;
  const top = name === "sim" ? "sim" : "book"; // 시설·몬스터·용사·고문·이벤트는 모두 '도감' 안의 화면
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === top));
  document.querySelectorAll("main > .tab").forEach((s) => { s.hidden = s.id !== "tab-" + name; });
  if (name === "sim") renderBoard();
  syncHash();
}

/* ================= 시설 도감 ================= */
const dex = { q: "", type: "전체", recipeOnly: false, hidden: false, favOnly: false, sel: null };

function renderQuick() {
  const row = (title, keys, cls) => keys.length
    ? `<div class="quick-row ${cls}"><span class="quick-title">${title}</span>${keys.map((k) => chip(k)).join("")}</div>` : "";
  const favs = prefs.favs.filter((k) => F[k]).map((k) => F[k]).sort(byGradeName).map((f) => f.key);
  const recent = prefs.recent.filter((k) => F[k]);
  $("#dex-quick").innerHTML =
    (favs.length ? row("★ 즐겨찾기", favs, "fav") : '<div class="quick-row fav"><span class="quick-title">★ 즐겨찾기</span><span class="muted">카드의 ☆를 눌러 자주 보는 시설을 등록하세요.</span></div>') +
    row("최근 본 시설", recent, "recent");
}
function renderDex() {
  renderQuick();
  const list = FAC.filter((f) => (dex.hidden || f.showDic) && (dex.type === "전체" || f.type === dex.type) && (!dex.recipeOnly || f.recipe.length)
    && (!dex.favOnly || isFav(f.key)) && matches(f, dex.q) && unlockPass("dex", f, dex.unlock)).sort(byGradeName);
  $("#dex-count").textContent = `${list.length}개`;
  $("#dex-grid").innerHTML = list.map((f) => `<div class="card${f.key === dex.sel ? " active" : ""}" data-key="${f.key}" title="${esc(f.name)}">
      <span class="gr">${lockMark("dex", f)}${f.grade}등급${f.recipe.length ? ' · <span class="rc">조합</span>' : ""}</span>
      <button type="button" class="star${isFav(f.key) ? " on" : ""}" data-star="${f.key}" aria-label="즐겨찾기" aria-pressed="${isFav(f.key)}">${isFav(f.key) ? "★" : "☆"}</button>
      <img src="${f.icon}" alt="" loading="lazy"><div class="nm">${esc(f.name)}</div></div>`).join("")
    || `<p class="muted">${dex.favOnly && !prefs.favs.length ? "즐겨찾기한 시설이 없습니다." : "검색 결과가 없습니다."}</p>`;
}
function updateFavBtn() {
  const on = isFav(dex.sel);
  document.querySelectorAll(".dex-fav-btn").forEach((b) => {
    b.textContent = on ? "★ 즐겨찾기됨" : "☆ 즐겨찾기";
    b.setAttribute("aria-pressed", on);
  });
}
function showDetail(key, scroll, panel) {
  dex.sel = key;
  pushRecent(key);
  renderQuick();
  const f = F[key];
  const el = panel || $("#dex-detail");
  el.innerHTML = `<div class="head"><img src="${f.icon}" alt=""><div><h2>${esc(f.name)}</h2>${badges(f)}
      <div class="dex-ctl"><button type="button" class="fav-btn dex-fav-btn"></button></div></div></div>
    <div class="desc">${renderDesc(f.desc)}</div>
    ${howToGet(ROOM_GET[key], f.name)}
    ${unlockHtml("dex", f)}
    ${recipeSections(key)}
    ${relatedEvents("room:" + key, "이 시설이 나오는 이벤트")}
    <p style="margin-top:18px"><button type="button" class="dex-to-sim">배치판에 놓기</button></p>`;
  updateFavBtn();
  document.querySelectorAll("#dex-grid .card").forEach((c) => c.classList.toggle("active", c.dataset.key === key));
  syncHash();
  scrollDetail(el, scroll);
}
function dexDetailClick(e) {
  if (e.target.closest(".dex-fav-btn")) return toggleFav(dex.sel);
  if (e.target.closest(".dex-to-sim")) { selectPalette(dex.sel); showTab("sim"); return; }
  if (followRef(e)) return;
  followFacility(e);
}
function initDex() {
  $("#dex-search").addEventListener("input", (e) => { dex.q = e.target.value.trim(); renderDex(); });
  $("#dex-recipe-only").addEventListener("change", (e) => { dex.recipeOnly = e.target.checked; renderDex(); });
  $("#dex-hidden").addEventListener("change", (e) => { dex.hidden = e.target.checked; renderDex(); });
  typeChips($("#dex-types"), (t) => { dex.type = t; renderDex(); });
  $("#dex-fav-only").addEventListener("change", (e) => { dex.favOnly = e.target.checked; renderDex(); });
  $("#dex-grid").addEventListener("click", (e) => {
    const s = e.target.closest("[data-star]");
    if (s) return toggleFav(s.dataset.star);
    const c = e.target.closest(".card");
    if (c) showDetail(c.dataset.key, true);
  });
  $("#dex-quick").addEventListener("click", (e) => { const c = e.target.closest(".chipf"); if (c) showDetail(c.dataset.key, true); });
  $("#dex-detail").addEventListener("click", dexDetailClick);
  renderDex();
}

/* ================= 몬스터 · 이벤트 공통 ================= */
let MONS = [];
const MO = {};         // id -> monster
let KW = {};           // keyword key -> {name, desc, steps}
const MADE_FROM = {};  // id -> [monster ids whose 합성 재료 uses it]
let EVENTS = [];
const EV = {};         // start key -> event
const REFS = {};       // "room:eKey" / "mon:12" -> Set(event keys that mention it)

function monChip(id, n) {
  const m = MO[id];
  if (!m) return "";
  return `<span class="chipf mchip" data-mon="${m.id}" title="${esc(m.name)}"><img src="${m.icon}" alt="">${esc(m.name)}${n != null ? `<span class="n">×${n}</span>` : ""}</span>`;
}
function relicChip(key) {
  const r = RL[key];
  return r ? `<span class="chipf rchip" data-relic="${r.key}" title="${esc(r.name)}"><img src="${r.icon}" alt="">${esc(r.name)}</span>` : "";
}
function evChip(key) {
  const e = EV[key];
  return e ? `<span class="echip" data-ev="${e.key}">${esc(e.name)}</span>` : "";
}
/* 이벤트 문장 속 {{kind:value}} 표시를 칩으로 바꾼다 */
function rich(text) {
  return esc(text).replace(/\{\{(room|mon|event|relic|book|equip|name):([^}]+)\}\}/g, (_, kind, v) => {
    if (kind === "room") return F[v] ? chip(v) : `<b class="ref">${esc(v)}</b>`;
    if (kind === "book") return bookChip(v) || `<b class="ref">${esc(v)}</b>`;
    if (kind === "equip") return equipChip(Number(v)) || `<b class="ref">${esc(v)}</b>`;
    if (kind === "relic") return relicChip(v) || `<b class="ref">${esc(v)}</b>`;
    if (kind === "mon") return monChip(Number(v)) || `<b class="ref">${esc(v)}</b>`;
    if (kind === "event") return evChip(v) || esc(v);
    return `<b class="ref">${v}</b>`;
  });
}
const plain = (text) => text.replace(/\{\{(room|mon|event|relic|book|equip|name):([^}]+)\}\}/g, (_, kind, v) =>
  kind === "book" ? (BK[v] ? BK[v].name : v) : kind === "equip" ? (EQ[v] ? EQ[v].name : v) : kind === "room" ? (F[v] ? F[v].name : v) : kind === "relic" ? (RL[v] ? RL[v].name : v) : kind === "mon" ? (MO[v] ? MO[v].name : v) : kind === "event" ? (EV[v] ? EV[v].name : v) : v);
/* 서로 막는 이벤트: 조건 "X에서 「…」 선택 안 함" 끼리 묶는다 (예: 자연·물·불 계약 중 하나만, 빛·어둠 중 하나만) */
let EXCL_MEMO = null;
function exclusiveOf(key) {
  if (!EXCL_MEMO) {
    EXCL_MEMO = {};
    const first = (k) => { const e = EV[k]; return e && isSeries(e) ? EVENTS.find((x) => x.series === e.series).key : k; };
    for (const e of EVENTS) for (const [k, pick] of e.excl || []) {
      const a = first(e.key), b = first(k);
      const g = EXCL_MEMO[a] || EXCL_MEMO[b] || { keys: [], pick };
      for (const x of [a, b]) { if (!g.keys.includes(x)) g.keys.push(x); EXCL_MEMO[x] = g; }
    }
  }
  const e = EV[key];
  if (!e) return null;
  const f = isSeries(e) ? EVENTS.find((x) => x.series === e.series).key : key;
  return EXCL_MEMO[f] || null;
}
function exclusiveHtml(key) {
  const g = exclusiveOf(key);
  if (!g) return "";
  return `<div class="excl">⚠ <b>하나만 고를 수 있어요</b>: ${g.keys.map((k) => `<span class="echip" data-ev="${k}">${esc(EV[k].series)}</span>`).join(" ")}<br><span class="small">${L3(`이 중 하나에서 「${esc(g.pick)}」를 고르면 나머지는 더 이상 나오지 않아요.`, `Choosing 「${esc(g.pick)}」 in one of them stops the others from appearing.`, `どれか1つで「${esc(g.pick)}」を選ぶと、残りは出なくなります。`)}</span></div>`;
}
/* 획득 방법: 이벤트 › 선택지 › … (선택 결과, 선택 조건, 이벤트 등장 조건) */
let ROOM_GET = {};
function howToGet(routes, name) {
  if (!routes || !routes.length) return "";
  const rows = routes.map((r) => {
    if (r.note) return `<div class="how"><div>${rich(r.note)}</div><div class="muted small">${esc(r.src || "")}</div></div>`;
    const e = EV[r.ev];
    const path = [evChip(r.ev) || esc(r.ev), ...r.path.map((p) => `<span class="step">${esc(p)}</span>`)].join('<span class="op">›</span>');
    let h = `<div class="how"><div class="how-path">${path}</div>`;
    if (r.eff.length) h += `<div class="small">결과: ${r.eff.map(rich).join(" · ")}</div>`;
    if (r.how === "book") h += `<div class="small next">${L3(`→ 책 <b class="ref">${esc(r.book)}</b>을(를) 읽으면 ${esc(name)} 획득`, `→ Read the book <b class="ref">${esc(r.book)}</b> to get ${esc(name)}`, `→ 本<b class="ref">${esc(r.book)}</b>を読むと${esc(name)}を獲得`)}</div>`;
    if (r.how === "recipe") h += `<div class="small next">→ 레시피를 얻은 뒤 합성해서 획득</div>`;
    if (r.cond.length) h += `<div class="muted small">선택 조건: ${r.cond.map(rich).join(" · ")}</div>`;
    const appear = e ? [...e.flags.filter((f) => f.includes("전용")), ...e.terms] : [];
    if (appear.length) h += `<div class="muted small">이벤트 등장 조건: ${appear.map(rich).join(" · ")}</div>`;
    h += exclusiveHtml(r.ev);
    return h + "</div>";
  });
  return `<h3>획득 방법</h3>${rows.join("")}`;
}
function relatedEvents(ref, title) {
  const keys = [...(REFS[ref] || [])];
  if (!keys.length) return "";
  return `<h3>${title} (${keys.length})</h3><div class="mat-list">${keys.map(evChip).join("")}</div>`;
}
/* 다른 탭의 몬스터·이벤트·시설로 이동하는 칩 */
function followRef(e) {
  const m = e.target.closest("[data-mon]");
  if (m) { openItem("mon", Number(m.dataset.mon)); return true; }
  const hr = e.target.closest("[data-hero]");
  if (hr) { openItem("hero", Number(hr.dataset.hero)); return true; }
  const v = e.target.closest("[data-ev]");
  if (v) { openItem("ev", v.dataset.ev); return true; }
  const rl = e.target.closest("[data-relic]");
  if (rl) { openItem("relic", rl.dataset.relic); return true; }
  const w = e.target.closest("[data-mw]");
  if (w) { openItem("mw", Number(w.dataset.mw)); return true; }
  const bu = e.target.closest("[data-buff]");
  if (bu) { openItem("buff", bu.dataset.buff); return true; }
  const kw = e.target.closest("[data-kw]");
  if (kw) { openItem("kw", kw.dataset.kw); return true; }
  const bk = e.target.closest("[data-book]");
  if (bk) { openItem("bk", bk.dataset.book); return true; }
  const eq = e.target.closest("[data-equip]");
  if (eq) { openItem("eq", Number(eq.dataset.equip)); return true; }
  const sh = e.target.closest("[data-shop]");
  if (sh) { openItem("shop", sh.dataset.shop); return true; }
  return false;
}
function followFacility(e) {
  const c = e.target.closest(".chipf[data-key]");
  if (c) { openItem("dex", c.dataset.key); return true; }
  return false;
}
function scrollDetail(sel, scroll) {
  const el = typeof sel === "string" ? $(sel) : sel;
  if (scroll && window.innerWidth <= 1000) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
const inBook = () => !$("#tab-book").hidden;
function openItem(kind, id) {
  if (inBook()) return bookShow(kind, id);
  showTab(kind);
  SHOW[kind](id, true);
}

/* ================= 몬스터 도감 ================= */
const MON_KINDS = ["전체", "몬스터 소녀", "일반 몬스터", "타락용사"];
const mon = { q: "", kind: "전체", kw: "", hidden: false, sel: null };

const statStr = ([base, grow]) => `${+base.toFixed(2)}<span class="grow">+${+grow.toFixed(2)}/Lv</span>`;
function monMatches(m, q) {
  if (!q) return true;
  if (matches(m, q)) return true;
  const nq = q.replace(/\s+/g, "").toLowerCase();
  return m.skills.some((s) => (s.name + s.desc).replace(/\s+/g, "").toLowerCase().includes(nq)) || (m.keywords || []).some((k) => KW[k] && KW[k].name.toLowerCase() === nq);
}
function renderMonList() {
  const list = MONS.filter((m) => (mon.hidden || m.showDic) && (mon.kind === "전체" || m.kind === mon.kind)
    && (!mon.kw || m.keywords.includes(mon.kw)) && monMatches(m, mon.q) && unlockPass("mon", m, mon.unlock)).sort(byGradeName);
  $("#mon-count").textContent = `${list.length}마리`;
  $("#mon-grid").innerHTML = list.map((m) => `<div class="card mcard${m.id === mon.sel ? " active" : ""}" data-mon="${m.id}" title="${esc(m.name)}">
      <span class="gr">${lockMark("mon", m)}${m.grade}등급</span>
      <img src="${m.icon}" alt="" loading="lazy"><div class="nm">${esc(m.name)}</div>
      <div class="kws">${m.keywords.map((k) => esc(KW[k] ? KW[k].name : k)).join(" · ")}</div></div>`).join("")
    || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showMon(id, scroll, panel) {
  const m = MO[id];
  if (!m) return;
  mon.sel = id;
  const b = [`<span class="badge">${m.kind}</span>`, `<span class="badge">${m.grade}등급</span>`];
  if (m.event) b.push('<span class="badge warn">이벤트</span>');
  if (!m.showDic) b.push('<span class="badge">도감 비표시</span>');
  if (!m.equip) b.push('<span class="badge">장비 장착 불가</span>');
  let h = `<div class="head"><img class="mon-img" src="${m.icon}" alt=""><div><h2>${esc(m.name)}</h2><div class="badges">${b.join("")}</div></div></div>
    ${unlockHtml("mon", m)}
    ${howToGet(m.get, m.name)}
    <h3>능력치 <span class="muted small">1레벨 기준, 레벨당 증가량</span></h3>
    <table class="stats"><tr><th>생명력</th><td>${statStr(m.hp)}</td></tr><tr><th>공격력</th><td>${statStr(m.atk)}</td></tr><tr><th>방어력</th><td>${statStr(m.def)}</td></tr></table>`;
  if (m.skills.length) {
    h += `<h3>스킬</h3>` + m.skills.map((s) => `<div class="skill"><b>${esc(s.name)}</b><div class="desc">${renderDesc(s.desc)}</div>
      ${s.dmg ? `<div class="muted small">${L3("피해 수치: 기본", "Damage value: base", "ダメージ数値：基本")} ${+s.dmg[0].toFixed(2)} · ${L3("공격력 계수", "ATK", "攻撃力係数")} ×${+s.dmg[1].toFixed(2)}</div>` : ""}</div>`).join("");
  }
  if (m.keywords.length) {
    const lockedKw = Object.fromEntries((SHOP_BY["hkw:" + id] || []).map((sk) => [shopIt(sk).kw, sk]));
    h += `<h3>키워드 <span class="muted small">던전에 같은 키워드가 모일수록 효과</span></h3>` + m.keywords.map((k) => {
      const w = KW[k];
      if (!w) return "";
      return `<div class="kw">${kwBtn(k)}${lockedKw[k] ? ` <span class="badge warn">해금 필요</span> <span class="muted small">${L3(`마계 상점 ${shopChip(lockedKw[k])}에서 해금해야 생겨요`, `Appears after unlocking ${shopChip(lockedKw[k])} in the Abyss Shop`, `魔界ショップの${shopChip(lockedKw[k])}で解禁すると付きます`)}</span>` : ""}
        <div class="desc">${renderDesc(w.desc)}</div>
        ${w.steps.length ? `<ul class="kw-steps">${w.steps.map((s) => `<li><span class="n">${s.n}</span>${esc(s.text)}</li>`).join("")}</ul>` : ""}</div>`;
    }).join("");
  }
  if (m.recipe.length) h += `<h3>합성 재료</h3><div class="recipe">${m.recipe.map((r) => monChip(r)).join('<span class="op">+</span>')}</div>`;
  const used = MADE_FROM[id] || [];
  if (used.length) h += `<h3>이 몬스터로 합성하는 몬스터 (${used.length})</h3><div class="mat-list">${used.map((u) => monChip(u)).join("")}</div>`;
  if (GEM_OF[id]) h += `<h3>이 몬스터의 보옥 <span class="muted small">암상인의 의식에서 이 몬스터를 장비로 바꾼 것</span></h3><div class="mat-list">${equipChip(GEM_OF[id])}</div>`;
  else h += `<h3>보옥</h3><p class="muted small">보옥으로 만들 수 없는 몬스터예요.</p>`;
  const books = BOOKS.filter((x) => x.mon === id);
  if (books.length) h += `<h3>소환서</h3><div class="mat-list">${books.map((x) => bookChip(x.key)).join("")}</div>`;
  h += relatedEvents("mon:" + id, "관련 이벤트");
  const el = panel || $("#mon-detail");
  el.innerHTML = h;
  document.querySelectorAll("#mon-grid .card").forEach((c) => c.classList.toggle("active", Number(c.dataset.mon) === id));
  syncHash();
  scrollDetail(el, scroll);
}
function setMonKw(k) {
  mon.kw = k;
  $("#mon-kw").value = k;
  renderMonList();
}
function monDetailClick(e) {
  if (followRef(e)) return;
  followFacility(e);
}
function initMon() {
  $("#mon-search").addEventListener("input", (e) => { mon.q = e.target.value.trim(); renderMonList(); });
  $("#mon-hidden").addEventListener("change", (e) => { mon.hidden = e.target.checked; renderMonList(); });
  typeChips($("#mon-kinds"), (t) => { mon.kind = t; renderMonList(); }, MON_KINDS);
  const kws = Object.entries(KW).sort((a, b) => a[1].name.localeCompare(b[1].name, "ko"));
  $("#mon-kw").innerHTML = `<option value="">전체</option>` + kws.map(([k, w]) => `<option value="${k}">${esc(w.name)}</option>`).join("");
  $("#mon-kw").addEventListener("change", (e) => setMonKw(e.target.value));
  $("#mon-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showMon(Number(c.dataset.mon), true); });
  $("#mon-detail").addEventListener("click", monDetailClick);
  renderMonList();
}

/* ================= 용사 도감 ================= */
/* 등장 규칙 (게임 코드 1.11.32): 전투에 나오는 용사 등급 상한 = 보스전 횟수, 정예 전투 +5, 전설 난이도 이상 +5.
   h.general / h.special = 그 전투에 나오기 시작하는 보스전 횟수 (전설 이상이 아닐 때 기준). 보스전은 20일마다. */
const HERO_KINDS = ["전체", "일반 용사", "정예 용사", "전설 용사", "여신"];
const HERO_DIFFS = [[0, "일반~시련"], [21, "전설"], [31, "신화"], [41, "현실 이상"]];
const BOSS_EVERY = 20;
const hero = { q: "", kind: "전체", diff: 0, sort: "appear", sel: null };
let HEROES = [];
const HE = {};  // id -> hero

const bossAt = (h, k, diff) => (k == null ? null : Math.max(0, k - (Math.max(diff, h.minDiff) > 20 ? 5 : 0)));
const atText = (k) => (k == null ? null : k === 0 ? t("처음부터") : L3(`보스전 ${k}회 후 (${k * BOSS_EVERY + 1}일~)`, `After ${k} boss battle(s) (day ${k * BOSS_EVERY + 1}+)`, `ボス戦${k}回後（${k * BOSS_EVERY + 1}日目〜）`));
function heroFirst(h, diff) {
  const ks = [bossAt(h, h.general, diff), bossAt(h, h.special, diff)].filter((k) => k != null);
  return ks.length ? Math.min(...ks) : null;
}
function heroCardSub(h) {
  const k = heroFirst(h, hero.diff);
  const lock = h.minDiff > hero.diff ? `${h.minDiffName}~ · ` : "";
  if (k != null) return lock + L3(`${k * BOSS_EVERY + 1}일~`, `Day ${k * BOSS_EVERY + 1}+`, `${k * BOSS_EVERY + 1}日目〜`);
  if (h.boss || h.escort) return lock + L3(`보스전 ${Math.min(...[h.boss, h.escort].filter(Boolean))}일`, `Boss battle day ${Math.min(...[h.boss, h.escort].filter(Boolean))}`, `ボス戦 ${Math.min(...[h.boss, h.escort].filter(Boolean))}日目`);
  return lock + t(h.goddess ? "여신" : "이벤트");
}
function heroChip(id) {
  const h = HE[id];
  if (!h) return "";
  return `<span class="chipf mchip" data-hero="${h.id}" title="${esc(h.name)}"><img src="${h.icon}" alt="">${esc(h.name)}</span>`;
}
function renderHeroList() {
  const order = (h) => { const k = heroFirst(h, hero.diff); return k == null ? 999 : k; };
  const list = HEROES.filter((h) => (hero.kind === "전체" || h.kind === hero.kind) && monMatches(h, hero.q))
    .sort(hero.sort === "name" ? (a, b) => a.name.localeCompare(b.name, "ko")
      : (a, b) => (a.minDiff > hero.diff) - (b.minDiff > hero.diff) || order(a) - order(b) || a.order - b.order || a.id - b.id);
  $("#hero-count").textContent = `${list.length}명`;
  $("#hero-grid").innerHTML = list.map((h) => `<div class="card mcard${h.id === hero.sel ? " active" : ""}${h.minDiff > hero.diff ? " locked" : ""}" data-hero="${h.id}" title="${esc(h.name)}">
      <span class="gr">${h.grade}등급</span>
      <img src="${h.icon}" alt="" loading="lazy"><div class="nm">${esc(h.name)}</div>
      <div class="kws">${esc(heroCardSub(h))}</div></div>`).join("")
    || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showHero(id, scroll, panel) {
  const h = HE[id];
  if (!h) return;
  hero.sel = id;
  const b = [`<span class="badge">${h.kind}</span>`, `<span class="badge">${h.grade}등급</span>`];
  if (h.minDiffName) b.push(`<span class="badge warn">${L3(`${esc(h.minDiffName)} 난이도부터`, `From ${esc(h.minDiffName)} difficulty`, `${esc(h.minDiffName)}難易度から`)}</span>`);
  if (h.event) b.push('<span class="badge">이벤트</span>');
  const row = (th, td) => (td ? `<tr><th>${th}</th><td>${td}</td></tr>` : "");
  const when = (k) => {
    if (k == null) return null;
    const lo = h.minDiff > 20 ? null : atText(k);
    const hi = atText(bossAt(h, k, 21));
    return lo && lo !== hi ? `${lo}<div class="muted small">${L3("전설 이상", "Legend+", "伝説以上")}: ${hi}</div>` : hi;
  };
  const camps = h.camps.map((c) => `${esc(c.name)}${c.boss ? L3(" (보스)", " (Boss)", "（ボス）") : ""}<span class="muted small"> · ${c.need >= 0 ? (c.need ? L3(`침략 ${c.need}회 후 열림`, `Opens after ${c.need} invasion(s)`, `侵略${c.need}回後に解禁`) : t("처음부터")) : t("이벤트 거점")}</span>`);
  let tbl = row("최소 난이도", h.minDiffName ? L3(`${esc(h.minDiffName)} 이상`, `${esc(h.minDiffName)}+`, `${esc(h.minDiffName)}以上`) : "제한 없음")
    + row("일반 전투", when(h.general)) + row("정예 전투", when(h.special))
    + row("보스전 보스", h.boss && L3(`${h.boss}일 보스전`, `Day ${h.boss} boss battle`, `${h.boss}日目のボス戦`)) + row("보스전 동행", h.escort && L3(`${h.escort}일 보스전부터`, `From the day ${h.escort} boss battle`, `${h.escort}日目のボス戦から`))
    + row("침략 거점", camps.join("<br>"));
  let note = "";
  if (h.goddess) note = L3("여신은 일반 게임의 일반·정예 전투에는 나오지 않아요. 이벤트나 다른 모드에서 만납니다.", "Goddesses don't appear in normal or elite battles of a normal game. You meet them in events or other modes.", "女神は通常ゲームの一般・精鋭戦闘には出ません。イベントや他のモードで出会います。");
  else if (h.general == null && h.special == null && !h.boss && !h.escort) note = "일반·정예·보스전에는 나오지 않아요 (이벤트 등 특별한 경로로 등장).";
  let html = `<div class="head"><img class="mon-img" src="${h.icon}" alt=""><div><h2>${esc(h.name)}</h2><div class="badges">${b.join("")}</div></div></div>
    <h3>등장 시점</h3><table class="stats appear">${tbl}</table>
    ${note ? `<p class="muted small">${note}</p>` : ""}
    <p class="muted small">${L3(`보스전은 ${BOSS_EVERY}일마다 있어요. 전투에 나오는 용사 등급의 상한이 보스전 횟수만큼 올라가고, 정예 전투와 전설 이상 난이도는 상한이 5씩 더 높아요 (게임 코드 기준).`, `A boss battle comes every ${BOSS_EVERY} days. The highest hero grade in battles rises by the number of boss battles; elite battles and Legend+ difficulty raise it by 5 more each (from the game code).`, `ボス戦は${BOSS_EVERY}日ごとです。戦闘に出る勇士の等級の上限はボス戦の回数だけ上がり、精鋭戦闘と伝説以上の難易度ではさらに5ずつ高くなります（ゲームコード基準）。`)}</p>
    ${h.mental ? `<h3>정신력 <span class="muted small">포로일 때 고문으로 깎는 값</span></h3><p>${+h.mental.toFixed(1)}</p>` : ""}`;
  if (h.skills.length) {
    html += `<h3>스킬</h3>` + h.skills.map((s) => `<div class="skill"><b>${esc(s.name)}</b><div class="desc">${renderDesc(s.desc)}</div></div>`).join("");
  }
  if (h.prisoner || (h.fallen && MO[h.fallen])) {
    html += `<h3>포로로 잡으면</h3><div class="mat-list">${h.prisoner ? `<button type="button" data-tort="${h.id}">고문 상성 보기</button>` : ""}${h.fallen && MO[h.fallen] ? monChip(h.fallen) : ""}</div>`;
  }
  const el = panel || $("#hero-detail");
  el.innerHTML = html;
  document.querySelectorAll("#hero-grid .card").forEach((c) => c.classList.toggle("active", Number(c.dataset.hero) === id));
  syncHash();
  scrollDetail(el, scroll);
}
function heroDetailClick(e) {
  const t = e.target.closest("[data-tort]");
  if (t) return openItem("tort", Number(t.dataset.tort));
  followRef(e);
}
function initHero(data) {
  HEROES = data;
  for (const h of HEROES) HE[h.id] = h;
  $("#hero-search").addEventListener("input", (e) => { hero.q = e.target.value.trim(); renderHeroList(); });
  typeChips($("#hero-kinds"), (t) => { hero.kind = t; renderHeroList(); }, HERO_KINDS);
  $("#hero-diff").innerHTML = HERO_DIFFS.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
  $("#hero-diff").addEventListener("change", (e) => { hero.diff = Number(e.target.value); renderHeroList(); });
  $("#hero-sort").addEventListener("change", (e) => { hero.sort = e.target.value; renderHeroList(); });
  $("#hero-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showHero(Number(c.dataset.hero), true); });
  $("#hero-detail").addEventListener("click", heroDetailClick);
  renderHeroList();
}

/* ================= 고문 상성 ================= */
const TORT_KINDS = ["전체", "일반 용사", "정예 용사", "전설 용사"];
const tort = { q: "", kind: "전체", tool: "", sel: null };
let TORT = { tiers: [], tools: [], prisoners: [] };
const TP = {};   // prisoner id -> prisoner
const TT = {};   // tool key -> tool

const tierBadge = (t) => t == null ? '<span class="tier tier-x">-</span>' : `<span class="tier tier-${t}">${TORT.tiers[t]}</span>`;
const tortGrade = (p) => (HE[p.id] ? HE[p.id].grade : p.grade); // p.grade 는 정렬용 ShowGrade
const tortIcon = (p) => (HE[p.id] ? HE[p.id].icon : p.fallen && MO[p.fallen] ? MO[p.fallen].icon : "");
function toolChip(k) {
  const t = TT[k];
  return `<button type="button" class="tool-chip${tort.tool === k ? " on" : ""}" data-tool="${k}" title="${esc(t.desc)}">${esc(t.name)}${t.basic ? '<span class="basic">기본</span>' : ""}</button>`;
}
function renderTortList() {
  const nq = tort.q.replace(/\s+/g, "").toLowerCase();
  const tierOf = (p) => (tort.tool ? p.eff[tort.tool] ?? 9 : 0);
  const list = TORT.prisoners.filter((p) => (tort.kind === "전체" || p.kind === tort.kind) && (!nq || p.name.replace(/\s+/g, "").toLowerCase().includes(nq)))
    .sort((a, b) => tierOf(a) - tierOf(b) || a.grade - b.grade || a.name.localeCompare(b.name, "ko"));
  $("#tort-count").textContent = `${list.length}명`;
  $("#tort-grid").innerHTML = list.map((p) => `<div class="card mcard${p.id === tort.sel ? " active" : ""}" data-pr="${p.id}" title="${esc(p.name)}">
      <span class="gr">${tortGrade(p)}등급</span>
      <img src="${tortIcon(p)}" alt="" loading="lazy"><div class="nm">${esc(p.name)}</div>
      <div class="kws">${tort.tool ? tierBadge(p.eff[tort.tool]) : esc(p.kind)}</div></div>`).join("")
    || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showTort(id, scroll, panel) {
  const p = TP[id];
  if (!p) return;
  tort.sel = id;
  const b = [`<span class="badge">${p.kind}</span>`, `<span class="badge">${tortGrade(p)}등급</span>`, `<span class="badge">정신력 ${+p.mental.toFixed(1)}</span>`];
  let h = `<div class="head"><img class="mon-img" src="${tortIcon(p)}" alt=""><div><h2>${esc(p.name)}</h2><div class="badges">${b.join("")}</div></div></div>
    <h3>도구별 효과</h3><table class="tort-table">`;
  TORT.tiers.forEach((label, t) => {
    const ks = TORT.tools.map((x) => x.key).filter((k) => p.eff[k] === t);
    h += `<tr><th>${tierBadge(t)}</th><td>${ks.length ? ks.map(toolChip).join("") : '<span class="muted small">없음</span>'}</td></tr>`;
  });
  h += `</table><p class="muted small">${L3("도구를 누르면 그 도구가 잘 듣는 포로 순으로 목록을 정렬해요. '기본'은 처음부터 쓸 수 있는 도구예요.", "Tap a tool to sort prisoners by how well it works. 'Basic' tools are available from the start.", "道具を押すと、その道具がよく効く順に並べ替えます。「基本」は最初から使える道具です。")}</p>`;
  if (HE[p.id]) h += `<h3>용사 정보</h3><div class="mat-list">${heroChip(p.id)}</div>`;
  if (p.fallen && MO[p.fallen]) h += `<h3>타락하면</h3><div class="mat-list">${monChip(p.fallen)}</div>`;
  const el = panel || $("#tort-detail");
  el.innerHTML = h;
  document.querySelectorAll("#tort-grid .card").forEach((c) => c.classList.toggle("active", Number(c.dataset.pr) === id));
  syncHash();
  scrollDetail(el, scroll);
}
function setTortTool(k) {
  tort.tool = k;
  $("#tort-tool").value = k;
  renderTortList();
  if (tort.sel) showTort(tort.sel);
}
function tortDetailClick(e) {
  const t = e.target.closest("[data-tool]");
  if (t) {
    setTortTool(tort.tool === t.dataset.tool ? "" : t.dataset.tool);
    if (inBook()) showTort(tort.sel, false, $("#book-detail"));
    return;
  }
  followRef(e);
}
function initTort(data) {
  TORT = data;
  for (const p of TORT.prisoners) TP[p.id] = p;
  for (const t of TORT.tools) TT[t.key] = t;
  $("#tort-search").addEventListener("input", (e) => { tort.q = e.target.value.trim(); renderTortList(); });
  typeChips($("#tort-kinds"), (t) => { tort.kind = t; renderTortList(); }, TORT_KINDS);
  $("#tort-tool").innerHTML = `<option value="">선택 안 함</option>` + TORT.tools.map((t) => `<option value="${t.key}">${esc(t.name)}${t.basic ? L3(" (기본)", " (basic)", "（基本）") : ""}</option>`).join("");
  $("#tort-tool").addEventListener("change", (e) => setTortTool(e.target.value));
  $("#tort-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showTort(Number(c.dataset.pr), true); });
  $("#tort-detail").addEventListener("click", tortDetailClick);
  renderTortList();
}

/* ================= 이벤트 ================= */
const EV_FLAGS = ["전체", "연작", "반복", "로그라이크", "마계"];
const evs = { q: "", flag: "전체", sel: null };
const evSearch = {}; // key -> 검색용 문자열 (이름 + 조건 + 보상)
const isSeries = (e) => e.series !== e.name;

function evMatches(e, q) {
  if (!q) return true;
  return evSearch[e.key].includes(q.replace(/\s+/g, "").toLowerCase());
}
function flagBadges(e) {
  return e.flags.map((f) => `<span class="badge${f === "마계" ? " warn" : ""}">${f}</span>`).join("");
}
function renderEvList() {
  const list = EVENTS.filter((e) => (evs.flag === "전체" || (evs.flag === "연작" ? isSeries(e) : e.flags.includes(evs.flag))) && evMatches(e, evs.q) && unlockPass("ev", e, evs.unlock));
  $("#ev-count").textContent = `${list.length}개`;
  // 연작(~ N장)은 한 묶음으로
  const groups = [];
  for (const e of list) {
    const g = groups.find((x) => x.series === e.series && isSeries(e));
    if (g) g.items.push(e); else groups.push({ series: e.series, items: [e] });
  }
  $("#ev-list").innerHTML = groups.map((g) => {
    const one = g.items.length === 1 && !isSeries(g.items[0]);
    const rows = g.items.map((e) => `<div class="ev-row${e.key === evs.sel ? " active" : ""}" data-ev="${e.key}">
        ${e.img ? `<img class="ev-thumb" src="${e.img}" alt="" loading="lazy">` : ""}<span class="ev-nm">${lockMark("ev", e)}${esc(one ? e.name : (e.ch || e.name))}</span><span class="badges">${flagBadges(e)}</span>
        ${e.terms.length ? `<span class="ev-terms">조건: ${esc(e.terms.map(plain).join(", "))}</span>` : ""}</div>`).join("");
    return one ? rows : `<div class="ev-group"><div class="ev-group-title">${esc(g.series)}</div>${rows}</div>`;
  }).join("") || '<p class="muted">검색 결과가 없습니다.</p>';
}
function nodeHtml(ev, key, seen, depth) {
  const nd = ev.nodes[key];
  if (!nd) return "";
  if (seen.has(key)) return `<p class="muted small">(앞의 장면으로 돌아감)</p>`;
  seen = new Set(seen).add(key);
  let h = `<div class="ev-text">${esc(nd.text)}</div>`;
  const real = nd.choices.filter((c) => c.cond.length || c.eff.length || c.next.length);
  if (!real.length) return h; // "떠난다"만 있는 끝 장면
  h += `<ol class="ev-choices">` + nd.choices.map((c) => {
    let s = `<li><span class="ev-choice">${esc(c.label)}</span>`;
    if (c.cond.length) s += `<div class="ev-cond">조건: ${c.cond.map(rich).join(", ")}</div>`;
    if (c.eff.length) s += `<div class="ev-eff">${c.eff.map(rich).join(" · ")}</div>`;
    if (c.next.length === 1) s += `<div class="ev-next">${nodeHtml(ev, c.next[0], seen, depth + 1)}</div>`;
    else if (c.next.length > 1) {
      s += c.next.map((n, i) => {
        const p = c.prob && c.prob[i] != null ? `${Math.round(c.prob[i] * 100)}%` : "무작위";
        return `<div class="ev-next"><span class="ev-prob">${p}</span>${nodeHtml(ev, n, seen, depth + 1)}</div>`;
      }).join("");
    }
    return s + "</li>";
  }).join("") + "</ol>";
  return h;
}
function showEvent(key, scroll, panel) {
  const ev = EV[key];
  if (!ev) return;
  evs.sel = key;
  const chapters = isSeries(ev) ? EVENTS.filter((e) => e.series === ev.series) : [];
  let h = `<div class="head ev-head">${ev.img ? `<img class="ev-img" src="${ev.img}" alt="">` : ""}<div><h2>${esc(ev.name)}</h2><div class="badges">${flagBadges(ev)}</div></div></div>`;
  if (chapters.length > 1) h += `<div class="ev-chapters">${chapters.map((c) => `<button type="button" data-ev="${c.key}" aria-pressed="${c.key === key}">${esc((c.ch || c.name))}</button>`).join("")}</div>`;
  h += unlockHtml("ev", ev);
  h += exclusiveHtml(key);
  h += `<h3>등장 조건</h3>` + (ev.terms.length ? `<ul class="ev-terms-list">${ev.terms.map((t) => `<li>${rich(t)}</li>`).join("")}</ul>` : `<p class="muted">특별한 조건 없음</p>`);
  h += `<h3>진행</h3>${nodeHtml(ev, key, new Set(), 0)}`;
  const el = panel || $("#ev-detail");
  el.innerHTML = h;
  document.querySelectorAll("#ev-list .ev-row").forEach((r) => r.classList.toggle("active", r.dataset.ev === key));
  syncHash();
  scrollDetail(el, scroll);
}
function evDetailClick(e) {
  if (followRef(e)) return; // 장(chapter) 버튼도 data-ev
  followFacility(e);
}
function initEv() {
  $("#ev-search").addEventListener("input", (e) => { evs.q = e.target.value.trim(); renderEvList(); });
  typeChips($("#ev-flags"), (t) => { evs.flag = t; renderEvList(); }, EV_FLAGS);
  $("#ev-list").addEventListener("click", (e) => { const r = e.target.closest(".ev-row"); if (r) showEvent(r.dataset.ev, true); });
  $("#ev-detail").addEventListener("click", evDetailClick);
  renderEvList();
}

function indexUnits(monData, events) {
  MONS = monData.monsters; KW = monData.keywords; EVENTS = events; ROOM_GET = monData.roomGet || {};
  for (const m of MONS) MO[m.id] = m;
  for (const m of MONS) for (const r of new Set(m.recipe)) (MADE_FROM[r] ||= []).push(m.id);
  for (const e of EVENTS) EV[e.key] = e;
  for (const e of EVENTS) {
    const all = [e.name, ...e.terms];
    for (const nd of Object.values(e.nodes)) for (const c of nd.choices) all.push(c.label, ...c.cond, ...c.eff);
    for (const s of all) for (const [, kind, v] of s.matchAll(/\{\{(room|mon|relic|book|equip):([^}]+)\}\}/g)) (REFS[kind + ":" + v] ||= new Set()).add(e.key);
    evSearch[e.key] = all.map(plain).join("|").replace(/\s+/g, "").toLowerCase();
  }
}

/* ================= 마왕 도감 ================= */
const mwv = { q: "", sel: null };
let MAWANGS = [];
const MW = {}; // id -> 마왕
const pwDesc = (t) => renderDesc(t).replace(/「([^」]+)」/g, '<b class="ref">$1</b>');
function mwChip(id) {
  const m = MW[id];
  return m ? `<span class="chipf mchip" data-mw="${m.id}" title="${esc(m.name)}"><img src="${m.icon}" alt="">${esc(m.name)}</span>` : "";
}
function mwMatches(m, q) {
  if (!q) return true;
  if (matches(m, q)) return true;
  const nq = q.replace(/\s+/g, "").toLowerCase();
  return [...m.powers, ...m.traits, ...m.beyond.flat()].some((x) => (x.name + x.desc).replace(/\s+/g, "").toLowerCase().includes(nq));
}
function renderMwList() {
  const list = MAWANGS.filter((m) => mwMatches(m, mwv.q) && unlockPass("mw", m, mwv.unlock));
  $("#mw-count").textContent = `${list.length}명`;
  $("#mw-grid").innerHTML = list.map((m) => `<div class="card mcard${m.id === mwv.sel ? " active" : ""}" data-mw-card="${m.id}" title="${esc(m.name)}">
      <span class="gr">${esc(m.race)}</span><img src="${m.icon}" alt="" loading="lazy"><div class="nm">${esc(m.name)}</div>
      <div class="kws">${esc(m.unlock.replace(/에서 해금|으로 해금/, "").replace("처음부터 사용 가능", "기본"))}</div></div>`).join("")
    || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showMw(id, scroll, panel) {
  const m = MW[id];
  if (!m) return;
  mwv.sel = id;
  const chal = m.challenge.map((c) => `<li>${L3(`도전모드 「${esc(c.name)}」 ${esc(c.diff)} 보상`, `Challenge 「${esc(c.name)}」 ${esc(tt(c.diff))} reward`, `チャレンジ「${esc(c.name)}」${esc(tt(c.diff))}報酬`)}: ${c.what === "마왕" ? tt("마왕 해금") : L3(esc(c.what) + " 해금", esc(tt(c.what)) + " unlock", esc(tt(c.what)) + "解禁")}</li>`).join("");
  let h = `<div class="head"><img class="mon-img" src="${m.icon}" alt=""><div><h2>${esc(m.name)}</h2>
      <div class="badges"><span class="badge">${esc(m.race)}</span><span class="badge warn">${esc(m.unlock)}</span></div></div></div>
    ${chal ? `<ul class="ev-terms-list">${chal}</ul>` : ""}
    <h3>능력치 <span class="muted small">1레벨 기준, 레벨당 증가량</span></h3>
    <table class="stats"><tr><th>생명력</th><td>${statStr(m.hp)}</td></tr><tr><th>공격력</th><td>${statStr(m.atk)}</td></tr><tr><th>방어력</th><td>${statStr(m.def)}</td></tr></table>
    <h3>권능</h3>` + m.powers.map((p) => `<div class="skill pw"><div class="pw-head">${p.icon ? `<img src="${p.icon}" alt="">` : ""}<b>${esc(p.name)}</b><span class="badge">마나 ${p.cost}</span></div>
      <div class="desc">${pwDesc(p.desc)}</div></div>`).join("");
  h += `<h3>환생 특성 <span class="muted small">환생 레벨에 따라 열림</span></h3><table class="mw-traits">` + m.traits.map((t) =>
    `<tr><th>Lv ${t.lv}</th><td><b>${esc(t.name)}</b>${t.store ? ' <span class="badge">마계 상점 해금</span>' : ""}<div class="desc">${pwDesc(t.desc)}</div></td></tr>`).join("") + `</table>`;
  h += `<h3>초월 특성 <span class="muted small">단계마다 하나 선택</span></h3>` + m.beyond.map((tier, i) =>
    `<div class="mw-tier"><div class="mw-tier-n">${i + 1}단계</div>${tier.map((b) => `<div class="skill"><b>${esc(b.name)}</b>
      <div class="desc">${pwDesc(b.desc)}</div><div class="muted small">${L3(`레벨당 +${esc(b.per)} · 최대 ${b.max}레벨`, `+${esc(b.per)} per level · max level ${b.max}`, `レベルごとに+${esc(b.per)} · 最大${b.max}レベル`)}</div></div>`).join("")}</div>`).join("");
  h += shopFor("mw", id, "마계 상점 (해금·각성·환생 특성·권능 강화)");
  const relics = RELICS.filter((r) => r.mawang === m.name).sort(byGradeName);
  if (relics.length) h += `<h3>전용 유물 (${relics.length})</h3><div class="mat-list">${relics.map((r) => relicChip(r.key)).join("")}</div>`;
  if (m.skins.length) h += `<h3>스킨 (${m.skins.length})</h3><p class="small">${m.skins.map(esc).join(" · ")}</p>`;
  const el = panel || $("#mw-detail");
  el.innerHTML = h;
  document.querySelectorAll("#mw-grid .card").forEach((c) => c.classList.toggle("active", Number(c.dataset.mwCard) === id));
  syncHash();
  scrollDetail(el, scroll);
}
function mwDetailClick(e) {
  if (followRef(e)) return;
  followFacility(e);
}
function initMw(data) {
  MAWANGS = data;
  for (const m of MAWANGS) MW[m.id] = m;
  $("#mw-search").addEventListener("input", (e) => { mwv.q = e.target.value.trim(); renderMwList(); });
  $("#mw-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showMw(Number(c.dataset.mwCard), true); });
  $("#mw-detail").addEventListener("click", mwDetailClick);
  renderMwList();
}

/* ================= 유물 도감 ================= */
const RELIC_KINDS = ["전체", "일반", "이벤트", "마왕 전용"];
const rel = { q: "", kind: "전체", hidden: false, sel: null };
let RELICS = [];
const RL = {}; // key -> relic
const relicKind = (r) => (r.mawang ? "마왕 전용" : r.event ? "이벤트" : "일반");
function relicSub(r) {
  return r.mawang ? `${r.mawang} 전용` : r.event ? "이벤트" : r.lock ? "해금 필요" : "";
}
function relicMatches(r, q) {
  if (!q) return true;
  return matches(r, q) || r.desc.replace(/\s+/g, "").toLowerCase().includes(q.replace(/\s+/g, "").toLowerCase());
}
function renderRelicList() {
  const list = RELICS.filter((r) => (rel.hidden || r.showDic) && (rel.kind === "전체" || relicKind(r) === rel.kind) && relicMatches(r, rel.q) && unlockPass("relic", r, rel.unlock))
    .sort((a, b) => !matches(a, rel.q) - !matches(b, rel.q) || byGradeName(a, b));
  $("#relic-count").textContent = `${list.length}개`;
  $("#relic-grid").innerHTML = list.map((r) => `<div class="card${r.key === rel.sel ? " active" : ""}" data-relic-card="${r.key}" title="${esc(r.name)}">
      <span class="gr">${lockMark("relic", r)}${r.grade}등급</span><img src="${r.icon}" alt="" loading="lazy"><div class="nm">${esc(r.name)}</div>
      ${relicSub(r) ? `<div class="kws">${esc(relicSub(r))}</div>` : ""}</div>`).join("") || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showRelic(key, scroll, panel) {
  const r = RL[key];
  if (!r) return;
  rel.sel = key;
  const b = [`<span class="badge">${r.grade}등급</span>`];
  if (r.mawang) b.push(`<span class="badge warn">${esc(r.mawang)} 전용</span>`);
  const owner = MAWANGS.find((m) => m.name === r.mawang);
  if (r.event) b.push('<span class="badge warn">이벤트</span>');
  if (r.lock) b.push('<span class="badge">해금 필요</span>');
  if (!r.showDic) b.push('<span class="badge">도감 비표시</span>');
  const el = panel || $("#relic-detail");
  el.innerHTML = `<div class="head"><img src="${r.icon}" alt=""><div><h2>${esc(r.name)}</h2><div class="badges">${b.join("")}</div></div></div>
    <div class="desc">${renderDesc(r.desc).replace(/「([^」]+)」/g, '<b class="ref">$1</b>')}</div>
    ${owner ? `<h3>전용 마왕</h3><div class="mat-list">${mwChip(owner.id)}</div>` : ""}
    ${unlockHtml("relic", r)}
    ${relatedEvents("relic:" + key, "이 유물이 나오는 이벤트")}`;
  document.querySelectorAll("#relic-grid .card").forEach((c) => c.classList.toggle("active", c.dataset.relicCard === key));
  syncHash();
  scrollDetail(el, scroll);
}
function relicDetailClick(e) {
  if (followRef(e)) return;
  followFacility(e);
}
function initRelic() {
  $("#relic-search").addEventListener("input", (e) => { rel.q = e.target.value.trim(); renderRelicList(); });
  $("#relic-hidden").addEventListener("change", (e) => { rel.hidden = e.target.checked; renderRelicList(); });
  typeChips($("#relic-kinds"), (t) => { rel.kind = t; renderRelicList(); }, RELIC_KINDS);
  $("#relic-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showRelic(c.dataset.relicCard, true); });
  $("#relic-detail").addEventListener("click", relicDetailClick);
  renderRelicList();
}

/* ================= 상태이상 사전 ================= */
/* 쓰는 곳은 시설·스킬·유물·권능 설명 속 〔이름〕 표시를 찾아서 모은다 (로그라이크 전용 변형은 빼 둠) */
const BUFF_KINDS = ["전체", "이로운 효과", "해로운 효과", "내성"];
const bf = { q: "", kind: "전체", sel: null };
let BUFFS = [];
const BF = {}; // key -> 효과
const BN = {}; // 이름 -> key (설명 속 〔이름〕을 눌러서 열 때)
function buffChip(key) {
  const b = BF[key];
  return b ? `<span class="chipf bchip" data-buff="${b.key}" title="${esc(b.name)}"><img src="${b.icon}" alt="">${esc(b.name)}</span>` : "";
}
function buffMatches(b, q) {
  if (!q) return true;
  return matches(b, q) || b.desc.replace(/\s+/g, "").toLowerCase().includes(q.replace(/\s+/g, "").toLowerCase());
}
const usesMemo = {};
function buffUses(b) {
  if (usesMemo[b.key]) return usesMemo[b.key];
  const t = `〔${b.name}〕`;
  const has = (s) => s && s.includes(t);
  const u = {
    dex: FAC.filter((f) => f.showDic && has(f.desc)).sort(byGradeName),
    mw: MAWANGS.filter((m) => [...m.powers, ...m.traits, ...m.beyond.flat()].some((x) => has(x.desc))),
    mon: MONS.filter((m) => m.showDic && m.skills.some((s) => has(s.desc))).sort(byGradeName),
    relic: RELICS.filter((r) => r.showDic && has(r.desc)).sort(byGradeName),
    kw: Object.keys(KW).filter((k) => has(KW[k].desc)).sort((a, c) => KW[a].name.localeCompare(KW[c].name, "ko")),
    hero: HEROES.filter((h) => h.skills.some((s) => has(s.desc))).sort((a, c) => a.order - c.order),
    buff: BUFFS.filter((x) => x !== b && has(x.desc)),
    bk: BOOKS.filter((x) => has(x.desc)),
    eq: EQUIPS.filter((x) => x.kind === "일반 장비" && x.skill && has(x.skill.desc)).sort(byGradeName),
  };
  u.n = u.dex.length + u.mw.length + u.mon.length + u.relic.length + u.kw.length + u.hero.length + u.bk.length + u.eq.length;
  return (usesMemo[b.key] = u);
}
function renderBuffList() {
  const list = BUFFS.filter((b) => (bf.kind === "전체" || b.kind === bf.kind) && buffMatches(b, bf.q))
    .sort((a, b) => !matches(a, bf.q) - !matches(b, bf.q));
  $("#buff-count").textContent = `${list.length}개`;
  $("#buff-grid").innerHTML = list.map((b) => {
    const n = buffUses(b).n;
    return `<div class="card buff-card${b.key === bf.sel ? " active" : ""}" data-buff-card="${b.key}" title="${esc(b.name)}">
      <img src="${b.icon}" alt="" loading="lazy"><div class="nm">${esc(b.name)}</div><div class="kws">${n ? `쓰는 곳 ${n}` : esc(b.kind)}</div></div>`;
  }).join("") || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showBuff(key, scroll, panel) {
  const b = BF[key];
  if (!b) return;
  bf.sel = key;
  const u = buffUses(b);
  const sec = (title, items, html, cls = "mat-list") => (items.length ? `<h3>${title} (${items.length})</h3><div class="${cls}">${items.map(html).join("")}</div>` : "");
  const inDesc = [...new Set([...b.desc.matchAll(/〔([^〕]+)〕/g)].map((m) => BN[m[1]]))].filter((k) => k && k !== key && k !== b.anti);
  let h = `<div class="head"><img class="buff-img" src="${b.icon}" alt=""><div><h2>${esc(b.name)}</h2>
      <div class="badges"><span class="badge b-${b.kind === "이로운 효과" ? "good" : b.kind === "해로운 효과" ? "bad" : "anti"}">${b.kind}</span></div></div></div>
    <div class="desc">${renderDesc(b.desc)}</div>`;
  if (b.anti) h += `<h3>소모될 때 쌓이는 내성</h3><div class="mat-list">${buffChip(b.anti)}</div>`;
  if (b.of) h += `<h3>이 내성이 줄이는 효과</h3><div class="mat-list">${buffChip(b.of)}</div>`;
  if (inDesc.length) h += `<h3>설명에 나오는 효과</h3><div class="mat-list">${inDesc.map(buffChip).join("")}</div>`;
  h += sec("시설", u.dex, (f) => chip(f.key));
  h += sec("마왕 (권능·특성)", u.mw, (m) => mwChip(m.id));
  h += sec("몬스터 스킬", u.mon, (m) => monChip(m.id));
  h += sec("유물", u.relic, (r) => relicChip(r.key));
  h += sec("몬스터 키워드", u.kw, (k) => kwBtn(k), "mat-list kw-list");
  h += sec("적 용사 스킬", u.hero, (x) => heroChip(x.id));
  h += sec("서적", u.bk, (x) => bookChip(x.key));
  h += sec("장비 스킬", u.eq, (x) => equipChip(x.id));
  h += sec("설명에 이 효과가 나오는 다른 효과", u.buff, (x) => buffChip(x.key));
  if (!u.n) h += `<p class="muted small">일반 모드의 시설·몬스터·유물·권능 설명에는 나오지 않아요.</p>`;
  const el = panel || $("#buff-detail");
  el.innerHTML = h;
  document.querySelectorAll("#buff-grid .card").forEach((c) => c.classList.toggle("active", c.dataset.buffCard === key));
  syncHash();
  scrollDetail(el, scroll);
}
function buffDetailClick(e) {
  if (followRef(e)) return;
  followFacility(e);
}
function initBuff() {
  $("#buff-search").addEventListener("input", (e) => { bf.q = e.target.value.trim(); renderBuffList(); });
  typeChips($("#buff-kinds"), (t) => { bf.kind = t; renderBuffList(); }, BUFF_KINDS);
  $("#buff-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showBuff(c.dataset.buffCard, true); });
  $("#buff-detail").addEventListener("click", buffDetailClick);
  renderBuffList();
}

/* ================= 키워드 도감 ================= */
/* 몬스터 키워드(시너지). 던전에 같은 키워드 몬스터가 n마리 모이면 단계 효과. 분류(속성/직업)는 Keyword.Category */
const KW_CATS = ["전체", "속성", "직업"];
const kwv = { q: "", cat: "전체", sel: null };
let KWS = []; // [{key, name, cat, desc, steps}]
const kwMonsMemo = {};
const kwMons = (k) => (kwMonsMemo[k] ||= MONS.filter((m) => m.keywords.includes(k)).sort(byGradeName));
const kwShown = (k) => kwMons(k).filter((m) => m.showDic);
const kwIcon = (k) => { const m = kwShown(k)[0] || kwMons(k)[0]; return m ? m.icon : ""; };
const kwBtn = (k, n) => (KW[k] ? `<button type="button" class="kw-btn" data-kw="${k}" title="키워드 '${esc(KW[k].name)}' 보기">${esc(KW[k].name)}${n != null ? ` <span class="muted small">${n}</span>` : ""}</button>` : "");
function kwMatches(w, q) {
  if (!q) return true;
  const nq = q.replace(/\s+/g, "").toLowerCase();
  return matches(w, q) || (w.desc + w.steps.map((s) => s.text).join("")).replace(/\s+/g, "").toLowerCase().includes(nq);
}
function renderKwList() {
  const list = KWS.filter((w) => (kwv.cat === "전체" || w.cat === kwv.cat) && kwMatches(w, kwv.q))
    .sort((a, b) => !matches(a, kwv.q) - !matches(b, kwv.q) || a.name.localeCompare(b.name, "ko"));
  $("#kw-count").textContent = `${list.length}개`;
  $("#kw-grid").innerHTML = list.map((w) => `<div class="card mcard${w.key === kwv.sel ? " active" : ""}" data-kw-card="${w.key}" title="${esc(w.name)}">
      <span class="gr">${esc(w.cat)}</span><img src="${kwIcon(w.key)}" alt="" loading="lazy"><div class="nm">${esc(w.name)}</div>
      <div class="kws">${kwShown(w.key).length}마리 · ${w.steps.map((s) => s.n).join("/")}</div></div>`).join("")
    || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showKw(key, scroll, panel) {
  const w = KW[key];
  if (!w) return;
  kwv.sel = key;
  const shown = kwShown(key);
  const hidden = kwMons(key).length - shown.length;
  let h = `<div class="head"><img class="mon-img" src="${kwIcon(key)}" alt=""><div><h2>${esc(w.name)}</h2>
      <div class="badges">${w.cat ? `<span class="badge">${L3(`${esc(w.cat)} 키워드`, `${esc(tt(w.cat))} keyword`, `${esc(tt(w.cat))}キーワード`)}</span>` : ""}<span class="badge">${L3(`몬스터 ${shown.length}마리`, `${shown.length} monsters`, `魔物${shown.length}体`)}</span></div></div></div>
    <div class="desc">${renderDesc(w.desc)}</div>`;
  if (w.steps.length) h += `<h3>단계별 효과 <span class="muted small">같은 키워드 몬스터를 이만큼 배치하면</span></h3>
    <ul class="kw-steps">${w.steps.map((s) => `<li><span class="n">${s.n}</span>${esc(s.text)}</li>`).join("")}</ul>`;
  // 등급별로 묶어서: 어떤 몬스터를 모아야 하는지 한눈에
  const byGrade = {};
  for (const m of shown) (byGrade[m.grade] ||= []).push(m);
  const locked = new Set((SHOP_BY["kw:" + key] || []).map((k) => shopIt(k).link[1]));
  const nLocked = shown.filter((m) => locked.has(m.id)).length;
  h += `<h3>${L3("이 키워드를 가진 몬스터", "Monsters with this keyword", "このキーワードを持つ魔物")} (${shown.length})</h3>` + Object.keys(byGrade).sort((a, b) => a - b).map((g) =>
    `<div class="kw-grade"><span class="quick-title">${g}등급</span><div class="mat-list">${byGrade[g].map((m) => (locked.has(m.id) ? monChip(m.id).replace('class="chipf mchip"', 'class="chipf mchip kw-locked"').replace('</span>', ' 🔒</span>') : monChip(m.id))).join("")}</div></div>`).join("");
  if (nLocked) h += `<p class="muted small">${L3(`🔒 ${nLocked}마리는 마계 상점 고대 사전 팩에서 이 키워드를 해금해야 생겨요. 몬스터를 눌러 확인하세요.`, `🔒 ${nLocked} monsters only get this keyword after unlocking it in the Ancient Dictionary pack of the Abyss Shop. Tap a monster to check.`, `🔒 ${nLocked}体は魔界ショップの古代辞書パックでこのキーワードを解禁すると付きます。魔物を押して確認してください。`)}</p>`;
  if (hidden) h += `<p class="muted small">${L3(`도감 비표시 몬스터 ${hidden}마리는 뺐어요.`, `${hidden} hidden monsters are left out.`, `図鑑非表示の魔物${hidden}体は除いています。`)}</p>`;

  h += `<p><button type="button" data-kw-filter="${key}">몬스터 도감에서 이 키워드만 보기</button></p>`;
  const gems = EQUIPS.filter((x) => x.kw === key);
  if (gems.length) h += `<h3>키워드 보석 <span class="muted small">장착하면 이 키워드가 붙는 장비</span></h3><div class="mat-list">${gems.map((x) => equipChip(x.id)).join("")}</div>`;
  // 같이 붙어 있는 다른 키워드: 한 몬스터로 두 시너지를 같이 채울 때
  const co = {};
  for (const m of shown) for (const k of m.keywords) if (k !== key) co[k] = (co[k] || 0) + 1;
  const coList = Object.entries(co).sort((a, b) => b[1] - a[1] || KW[a[0]].name.localeCompare(KW[b[0]].name, "ko"));
  if (coList.length) h += `<h3>함께 붙는 키워드 <span class="muted small">숫자 = 두 키워드를 같이 가진 몬스터 수</span></h3>
    <div class="mat-list kw-list">${coList.map(([k, n]) => kwBtn(k, n)).join("")}</div>`;
  const el = panel || $("#kw-detail");
  el.innerHTML = h;
  document.querySelectorAll("#kw-grid .card").forEach((c) => c.classList.toggle("active", c.dataset.kwCard === key));
  syncHash();
  scrollDetail(el, scroll);
}
function kwDetailClick(e) {
  const f = e.target.closest("[data-kw-filter]");
  if (f) {
    showTab("mon");
    window.scrollTo(0, 0);
    setMonKw(f.dataset.kwFilter);
    toast(`키워드 '${KW[f.dataset.kwFilter].name}' 몬스터만 표시`);
    return;
  }
  if (followRef(e)) return;
  followFacility(e);
}
function initKw() {
  KWS = Object.entries(KW).map(([k, w]) => Object.assign(w, { key: k }));
  $("#kw-search").addEventListener("input", (e) => { kwv.q = e.target.value.trim(); renderKwList(); });
  typeChips($("#kw-cats"), (t) => { kwv.cat = t; renderKwList(); }, KW_CATS);
  $("#kw-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showKw(c.dataset.kwCard, true); });
  $("#kw-detail").addEventListener("click", kwDetailClick);
  renderKwList();
}

/* ================= 서적 도감 ================= */
/* 시리즈(1권→2권…, 앞 권을 읽어야 다음 권), 한 권짜리, 효과 책(등급마다 수치가 다름), 소환서(읽으면 몬스터) */
const BOOK_KINDS = ["전체", "시리즈", "한 권", "효과 책", "소환서"];
const bkv = { q: "", kind: "전체", sel: null };
let BOOKS = [];
const BK = {}; // key -> 책
function bookChip(key) {
  const b = BK[key];
  return b ? `<span class="chipf" data-book="${b.key}" title="${esc(b.name)}"><img src="${b.icon}" alt="">${esc(b.name)}</span>` : "";
}
function bookMatches(b, q) {
  if (!q) return true;
  return matches(b, q) || plainDesc(b.desc).replace(/\s+/g, "").toLowerCase().includes(q.replace(/\s+/g, "").toLowerCase());
}
const plainDesc = (t) => t.replace(/[〔〕]/g, "");
const gradeText = (b) => (b.grades.length > 1 ? tt(`${b.grades[0]}~${b.grades[b.grades.length - 1]}등급`) : tt(`${b.grades[0]}등급`));
function renderBookList() {
  const order = { 시리즈: 0, "한 권": 1, 소환서: 2, "효과 책": 3 };
  const list = BOOKS.filter((b) => (bkv.kind === "전체" || b.kind === bkv.kind) && bookMatches(b, bkv.q) && unlockPass("bk", b, bkv.unlock))
    .sort((a, b) => !matches(a, bkv.q) - !matches(b, bkv.q) || order[a.kind] - order[b.kind] || a.series.localeCompare(b.series, "ko") || a.vol - b.vol || a.name.localeCompare(b.name, "ko"));
  $("#bk-count").textContent = `${list.length}권`;
  $("#bk-grid").innerHTML = list.map((b) => `<div class="card${b.key === bkv.sel ? " active" : ""}" data-book-card="${b.key}" title="${esc(b.name)}">
      <span class="gr">${lockMark("bk", b)}${gradeText(b)}</span><img src="${b.icon}" alt="" loading="lazy"><div class="nm">${esc(b.name)}</div>
      <div class="kws">${esc(b.kind)}${b.lock ? " · " + tt("해금") : ""}</div></div>`).join("") || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showBook(key, scroll, panel) {
  const b = BK[key];
  if (!b) return;
  bkv.sel = key;
  const badges = [`<span class="badge">${esc(b.kind)}</span>`, `<span class="badge">${gradeText(b)}</span>`];
  if (b.lock) badges.push(`<span class="badge warn">${b.store ? "마계 상점 해금" : "이벤트 전용"}</span>`);
  let h = `<div class="head"><img src="${b.icon}" alt=""><div><h2>${esc(b.name)}</h2><div class="badges">${badges.join("")}</div></div></div>
    <div class="desc">${renderDesc(b.desc)}</div>`;
  if (b.grades.length > 1 && b.desc.includes(" / ")) h += `<p class="muted small">${L3(`수치는 왼쪽부터 ${b.grades.map((g) => g + "등급").join(" · ")} 책일 때예요.`, `Values from left: grade ${b.grades.join(" · ")} book.`, `数値は左から${b.grades.map((g) => g + "等級").join(" · ")}の本のときです。`)}</p>`;
  if (b.mon && MO[b.mon]) h += `<h3>읽으면 얻는 몬스터</h3><div class="mat-list">${monChip(b.mon)}</div>`;
  if (b.buff && BF[b.buff]) h += `<h3>관련 효과</h3><div class="mat-list">${buffChip(b.buff)}</div>`;
  if (b.kind === "시리즈") {
    const vols = BOOKS.filter((x) => x.kind === "시리즈" && x.series === b.series).sort((x, y) => x.vol - y.vol);
    h += `<h3>${L3(`시리즈 (${vols.length}권)`, `Series (${vols.length} vols.)`, `シリーズ（${vols.length}巻）`)} <span class="muted small">앞 권을 읽어야 다음 권이 나와요</span></h3>
      <div class="mat-list">${vols.map((x) => (x.key === key ? bookChip(x.key).replace('class="chipf"', 'class="chipf on"') : bookChip(x.key))).join('<span class="op">›</span>')}</div>`;
  }
  h += unlockHtml("bk", b);
  if (b.lock && b.grades.length > 1 && b.store) h += `<p class="muted small">효과 책은 등급마다 따로 해금해요 (앞 단계를 먼저).</p>`;
  h += relatedEvents("book:" + key, "이 책이 나오는 이벤트");
  const el = panel || $("#bk-detail");
  el.innerHTML = h;
  document.querySelectorAll("#bk-grid .card").forEach((c) => c.classList.toggle("active", c.dataset.bookCard === key));
  syncHash();
  scrollDetail(el, scroll);
}
function bookDetailClick(e) {
  if (followRef(e)) return;
  followFacility(e);
}
function initBooks() {
  $("#bk-search").addEventListener("input", (e) => { bkv.q = e.target.value.trim(); renderBookList(); });
  typeChips($("#bk-kinds"), (t) => { bkv.kind = t; renderBookList(); }, BOOK_KINDS);
  $("#bk-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showBook(c.dataset.bookCard, true); });
  $("#bk-detail").addEventListener("click", bookDetailClick);
  renderBookList();
}

/* ================= 장비 도감 ================= */
/* 일반 장비, 보옥(몬스터·타락용사의 보옥: 그 몬스터의 스킬이 붙음), 키워드 보석(장착하면 키워드가 붙음) */
const EQ_KINDS = ["전체", "일반 장비", "보옥", "키워드 보석"];
const eqv = { q: "", kind: "일반 장비", sel: null };
let EQUIPS = [];
const EQ = {}; // id -> 장비
const GEM_OF = {}; // 몬스터 id -> 보옥 id
const eqIcon = (x) => x.icon || (x.kw ? kwIcon(x.kw) : "");
function equipChip(id) {
  const x = EQ[id];
  return x ? `<span class="chipf${x.kind === "일반 장비" ? "" : " mchip"}" data-equip="${x.id}" title="${esc(x.name)}"><img src="${eqIcon(x)}" alt="">${esc(x.name)}</span>` : "";
}
const statLine = (x) => [["생명력", x.hp], ["공격력", x.atk], ["방어력", x.def]].filter(([, v]) => v).map(([n, v]) => `${n} +${+v.toFixed(2)}`).join(" · ");
function equipMatches(x, q) {
  if (!q) return true;
  return matches(x, q) || (x.skill && plainDesc(x.skill.name + x.skill.desc).replace(/\s+/g, "").toLowerCase().includes(q.replace(/\s+/g, "").toLowerCase()));
}
function renderEquipList() {
  const order = { "일반 장비": 0, 키워드: 1, "키워드 보석": 1, 보옥: 2 };
  const list = EQUIPS.filter((x) => (eqv.kind === "전체" || x.kind === eqv.kind) && equipMatches(x, eqv.q) && unlockPass("eq", x, eqv.unlock))
    .sort((a, b) => !matches(a, eqv.q) - !matches(b, eqv.q) || order[a.kind] - order[b.kind] || byGradeName(a, b));
  $("#eq-count").textContent = `${list.length}개`;
  $("#eq-grid").innerHTML = list.map((x) => `<div class="card${x.kind === "일반 장비" ? "" : " mcard"}${x.id === eqv.sel ? " active" : ""}" data-equip-card="${x.id}" title="${esc(x.name)}">
      <span class="gr">${lockMark("eq", x)}${x.grade}등급</span><img src="${eqIcon(x)}" alt="" loading="lazy"><div class="nm">${esc(x.name)}</div>
      <div class="kws">${esc(x.kind === "키워드 보석" ? "키워드 보석" : statLine(x).replace(/생명력/, "생").replace(/공격력/, "공").replace(/방어력/, "방"))}</div></div>`).join("")
    || '<p class="muted">검색 결과가 없습니다.</p>';
}
function showEquip(id, scroll, panel) {
  const x = EQ[id];
  if (!x) return;
  eqv.sel = id;
  const badges = [`<span class="badge">${esc(x.kind)}</span>`, `<span class="badge">${x.grade}등급</span>`];
  if (x.lock) badges.push(`<span class="badge warn">${x.store ? "마계 상점 해금" : "해금 필요"}</span>`);
  if (x.event) badges.push('<span class="badge warn">이벤트</span>');
  const rows = [["생명력", x.hp], ["공격력", x.atk], ["방어력", x.def]].filter(([, v]) => v);
  let h = `<div class="head"><img class="${x.kind === "일반 장비" ? "" : "mon-img"}" src="${eqIcon(x)}" alt=""><div><h2>${esc(x.name)}</h2><div class="badges">${badges.join("")}</div></div></div>`;
  if (rows.length) h += `<h3>능력치 <span class="muted small">장착한 몬스터에게 더해짐</span></h3><table class="stats">${rows.map(([n, v]) => `<tr><th>${n}</th><td>+${+v.toFixed(2)}</td></tr>`).join("")}</table>`;
  if (x.kind === "보옥") { const mn = x.mon && MO[x.mon] ? esc(MO[x.mon].name) : L3("이 몬스터", "this monster", "この魔物"); h += `<h3>얻는 방법</h3><p>${L3(`암상인(암시장)의 <b class="ref">의식</b>에서 ${mn}를 골라 보옥으로 바꾸면 얻어요.`, `Pick ${mn} at the Dark Dealer's <b class="ref">Ritual</b> and turn it into a Gem.`, `闇商人の<b class="ref">儀式</b>で${mn}を選んで宝玉に変えると手に入ります。`)}</p>`; }
  if (x.skill) h += `<h3>${x.kind === "보옥" ? "고유 특성" : "장비 스킬"}</h3><div class="skill"><b>${esc(x.skill.name)}</b><div class="desc">${renderDesc(x.skill.desc)}</div>
    ${x.skill.dmg ? `<div class="muted small">${L3("피해 수치: 기본", "Damage value: base", "ダメージ数値：基本")} ${+x.skill.dmg[0].toFixed(2)} · ${L3("공격력 계수", "ATK", "攻撃力係数")} ×${+x.skill.dmg[1].toFixed(2)}</div>` : ""}</div>`;
  if (x.mon && MO[x.mon]) h += `<h3>원래 몬스터</h3><div class="mat-list">${monChip(x.mon)}</div>`;
  if (x.kw && KW[x.kw]) h += `<h3>붙는 키워드</h3><div class="mat-list kw-list">${kwBtn(x.kw)}</div>`;
  h += unlockHtml("eq", x);
  h += relatedEvents("equip:" + id, "이 장비가 나오는 이벤트");
  const el = panel || $("#eq-detail");
  el.innerHTML = h;
  document.querySelectorAll("#eq-grid .card").forEach((c) => c.classList.toggle("active", Number(c.dataset.equipCard) === id));
  syncHash();
  scrollDetail(el, scroll);
}
function equipDetailClick(e) {
  if (followRef(e)) return;
  followFacility(e);
}
function initEquips() {
  $("#eq-search").addEventListener("input", (e) => { eqv.q = e.target.value.trim(); renderEquipList(); });
  typeChips($("#eq-kinds"), (t) => { eqv.kind = t; renderEquipList(); }, EQ_KINDS);
  // 기본은 일반 장비 (보옥이 177개라 전체로 열면 일반 장비가 묻힌다)
  $("#eq-kinds").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.type === eqv.kind));
  $("#eq-grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showEquip(Number(c.dataset.equipCard), true); });
  $("#eq-detail").addEventListener("click", equipDetailClick);
  renderEquipList();
}

/* ================= 마계 상점 ================= */
/* 마석으로 카드 팩을 열어 들어 있는 것을 하나씩 해금. 데이터: RebirthStorePack(마석 팩) + RebirthStore(항목) */
let SHOP = { packs: [], items: {} };
const PK = {}; // pack key -> pack
const SHOP_BY = {}; // "dex:eKey" / "mon:26" / "kw:26" … -> [상점 항목 키]
const shv = { q: "", pack: "", kind: "", sel: null };
const shopIt = (k) => SHOP.items[k];
function shopChip(k) {
  const it = shopIt(k);
  if (!it) return "";
  return `<span class="echip" data-shop="${k}" title="마계 상점">${esc(PK[it.pack].name)} › ${esc(it.name)}</span>`;
}
/* 다른 도감 항목의 상세에 붙이는 '마계 상점' 줄 */
function shopFor(kind, id, title = "마계 상점에서 해금") {
  const ks = SHOP_BY[kind + ":" + id] || [];
  return ks.length ? `<h3>${title}</h3><div class="mat-list">${ks.map(shopChip).join("")}</div>` : "";
}
function linkChip(link) {
  if (!link) return "";
  const [kind, id] = link;
  return kind === "dex" ? (F[id] ? chip(id) : "") : kind === "mon" ? monChip(id) : kind === "relic" ? relicChip(id)
    : kind === "bk" ? bookChip(id) : kind === "eq" ? equipChip(id) : kind === "ev" ? evChip(id) : kind === "mw" ? mwChip(id) : "";
}
function shopMatches(k, q) {
  if (!q) return true;
  const it = shopIt(k);
  const nq = q.replace(/\s+/g, "").toLowerCase();
  return matches(it, q) || ((it.desc || "") + (it.note || "") + it.kind).replace(/\s+/g, "").toLowerCase().includes(nq);
}
function renderShopPacks() {
  $("#shop-packs").innerHTML = `<button type="button" class="pack${shv.pack ? "" : " on"}" data-pack="">
      <span class="pack-all">전체</span><b>모든 팩</b><span class="muted small">${Object.keys(SHOP.items).length}개</span></button>`
    + SHOP.packs.map((p) => `<button type="button" class="pack${shv.pack === p.key ? " on" : ""}" data-pack="${p.key}">
      ${p.img ? `<img src="${p.img}" alt="" loading="lazy">` : ""}<b>${esc(p.name)}</b><span class="small">마석 ${p.cost}</span></button>`).join("");
}
function renderShopList() {
  renderShopPacks();
  const keys = (shv.pack ? PK[shv.pack].items : Object.keys(SHOP.items)).filter((k) => (!shv.kind || shopIt(k).kind === shv.kind) && shopMatches(k, shv.q));
  $("#shop-count").textContent = `${keys.length}개`;
  const p = PK[shv.pack];
  let head = "";
  if (p) {
    const kinds = {};
    for (const k of p.items) kinds[shopIt(k).kind] = (kinds[shopIt(k).kind] || 0) + 1;
    head = `<div class="pack-sum"><b>${esc(p.name)}</b> · ${L3(`마석 ${p.cost}개 · ${p.items.length}장`, `${p.cost} Devil Stones · ${p.items.length} cards`, `魔石${p.cost}個 · ${p.items.length}枚`)}${p.need ? " · " + L3(`열리는 조건 ${p.need}`, `opens at ${p.need}`, `解放条件 ${p.need}`) : " · " + tt("처음부터 열림")}
      <div class="muted small">${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(tt(k))} ${n}`).join(" · ")}</div></div>`;
  }
  // 종류별로 묶어서
  const groups = {};
  for (const k of keys) (groups[shopIt(k).kind] ||= []).push(k);
  $("#shop-list").innerHTML = head + (Object.entries(groups).map(([kind, ks]) => `<div class="ev-group"><div class="ev-group-title">${esc(kind)} <span class="muted small">${ks.length}</span></div>
      ${ks.map((k) => { const it = shopIt(k); return `<div class="ev-row${k === shv.sel ? " active" : ""}" data-shop-row="${k}"><span class="ev-nm">${esc(it.name)}</span>
        ${shv.pack ? "" : `<span class="badge">${esc(PK[it.pack].name)}</span>`}${it.note && it.kind === "능력" ? `<span class="ev-terms">${esc(it.note)}</span>` : ""}</div>`; }).join("")}</div>`).join("")
    || '<p class="muted">검색 결과가 없습니다.</p>');
}
function showShop(k, scroll, panel) {
  const it = shopIt(k);
  if (!it) return;
  shv.sel = k;
  const p = PK[it.pack];
  let h = `<div class="head">${p.img ? `<img class="pack-img" src="${p.img}" alt="">` : ""}<div><h2>${esc(it.name)}</h2>
      <div class="badges"><span class="badge">${esc(it.kind)}</span><span class="badge warn">${esc(p.name)} · ${tt("마석 " + p.cost)}</span></div></div></div>`;
  if (it.desc) h += `<div class="desc">${renderDesc(it.desc)}</div>`;
  if (it.note) h += `<p class="small">${esc(it.note)}</p>`;
  if (it.link) h += `<h3>도감에서 보기</h3><div class="mat-list">${linkChip(it.link)}</div>`;
  if (it.kw && KW[it.kw]) h += `<h3>키워드</h3><div class="mat-list kw-list">${kwBtn(it.kw)}</div>`;
  if (it.pre) h += `<h3>먼저 해금해야 하는 것</h3><div class="mat-list">${shopChip(it.pre)}</div>`;
  const next = Object.keys(SHOP.items).filter((x) => shopIt(x).pre === k);
  if (next.length) h += `<h3>이걸 해금하면 열리는 것</h3><div class="mat-list">${next.map(shopChip).join("")}</div>`;
  h += `<h3>들어 있는 팩</h3><p><button type="button" data-shop-pack="${p.key}">${L3(`${esc(p.name)} 전체 보기`, `Show all of ${esc(p.name)}`, `${esc(p.name)}をすべて見る`)}</button>
    <span class="muted small">${L3(`마석 ${p.cost}개로 팩을 열 때마다 이 팩에 남은 것 중 하나가 해금돼요.`, `Each time you open this pack for ${p.cost} Devil Stones, one of its remaining items is unlocked.`, `魔石${p.cost}個でパックを開けるたびに、このパックに残っているものから1つが解禁されます。`)}</span></p>`;
  const el = panel || $("#shop-detail");
  el.innerHTML = h;
  document.querySelectorAll("#shop-list .ev-row").forEach((r) => r.classList.toggle("active", r.dataset.shopRow === k));
  syncHash();
  scrollDetail(el, scroll);
}
function setShopPack(key) {
  shv.pack = key;
  renderShopList();
}
function shopDetailClick(e) {
  const pb = e.target.closest("[data-shop-pack]");
  if (pb) { showTab("shop"); window.scrollTo(0, 0); setShopPack(pb.dataset.shopPack); return; }
  if (followRef(e)) return;
  followFacility(e);
}
function initShop(data) {
  SHOP = data;
  for (const p of SHOP.packs) PK[p.key] = p;
  for (const [k, it] of Object.entries(SHOP.items)) {
    if (it.kw) { // 숨겨진 키워드: 몬스터 쪽은 따로 ("hkw:몬스터 id"), 키워드 쪽은 "kw:키"
      (SHOP_BY["hkw:" + it.link[1]] ||= []).push(k);
      (SHOP_BY["kw:" + it.kw] ||= []).push(k);
    } else if (it.link) (SHOP_BY[it.link[0] + ":" + it.link[1]] ||= []).push(k);
  }
  const kinds = [...new Set(Object.values(SHOP.items).map((it) => it.kind))];
  $("#shop-kind").innerHTML = `<option value="">전체</option>` + kinds.map((k) => `<option>${esc(k)}</option>`).join("");
  $("#shop-kind").addEventListener("change", (e) => { shv.kind = e.target.value; renderShopList(); });
  $("#shop-search").addEventListener("input", (e) => { shv.q = e.target.value.trim(); renderShopList(); });
  $("#shop-packs").addEventListener("click", (e) => { const b = e.target.closest("[data-pack]"); if (b) setShopPack(b.dataset.pack); });
  $("#shop-list").addEventListener("click", (e) => { const r = e.target.closest("[data-shop-row]"); if (r) showShop(r.dataset.shopRow, true); });
  $("#shop-detail").addEventListener("click", shopDetailClick);
  renderShopList();
}

/* ================= 해금 정리 (잠긴 것이 어디서 풀리는지) ================= */
/* 마계 상점 팩 + 그 밖의 길(이벤트, 포로 고문, 도전모드, 앞 장, 합성…)을 한 곳에서 계산 */
const UL = {
  mon: { name: "몬스터", list: () => MONS.filter((m) => m.showDic), st: () => mon, render: () => renderMonList() },
  dex: { name: "시설", list: () => FAC.filter((f) => f.showDic), st: () => dex, render: () => renderDex() },
  relic: { name: "유물", list: () => RELICS.filter((r) => r.showDic), st: () => rel, render: () => renderRelicList() },
  eq: { name: "장비", list: () => EQUIPS, st: () => eqv, render: () => renderEquipList() },
  bk: { name: "서적", list: () => BOOKS, st: () => bkv, render: () => renderBookList() },
  ev: { name: "이벤트", list: () => EVENTS.filter((e) => !e.flags.includes("로그라이크")), st: () => evs, render: () => renderEvList() },
  mw: { name: "마왕", list: () => MAWANGS, st: () => mwv, render: () => renderMwList() },
};
const ulId = (kind, x) => (["mon", "mw", "eq"].includes(kind) ? x.id : x.key);
function prevChapter(e) {
  if (!isSeries(e)) return null;
  const ch = EVENTS.filter((x) => x.series === e.series && isSeries(x));
  const i = ch.indexOf(e);
  return i > 0 ? ch[i - 1] : null;
}
const ulMemo = {};
/* 다른 유물이 자라서 바뀌는 유물: 게임 표에 없고 코드(pageDefence.OnKillUnit/SetNight, GC 상수)에서 처리돼서 직접 적어 둔다 */
const RELIC_GROW = {
  eAsceticToken1: () => L3(`${evChip("eAncientMonk")}에서 ${relicChip("eAsceticMark")}을 받은 뒤, <b>마왕이 직접</b> 용사를 처치(막타)할 때마다 1씩 쌓여요. <b>100명</b>을 채우면 첫번째 증표를 얻어요. 낙인은 그대로 남아요.`,
    `After getting ${relicChip("eAsceticMark")} from ${evChip("eAncientMonk")}, the count goes up by 1 each time <b>the Dark Lord itself</b> lands the killing blow on a hero. At <b>100</b> you get the first token. The mark stays.`,
    `${evChip("eAncientMonk")}で${relicChip("eAsceticMark")}を受けた後、<b>魔王自身</b>が勇士にとどめを刺すたびに1ずつたまります。<b>100人</b>で最初の証を得ます。烙印はそのまま残ります。`),
  eAsceticToken2: () => L3(`${relicChip("eAsceticToken1")}을 얻은 뒤, 마왕이 용사를 <b>250명 더</b> 처치하면 얻어요.`,
    `After ${relicChip("eAsceticToken1")}, the Dark Lord must kill <b>250 more</b> heroes.`,
    `${relicChip("eAsceticToken1")}を得た後、魔王が勇士を<b>さらに250人</b>倒すと得られます。`),
  eAsceticToken3: () => L3(`${relicChip("eAsceticToken2")}을 얻은 뒤, 마왕이 용사를 <b>500명 더</b> 처치하면 얻어요.`,
    `After ${relicChip("eAsceticToken2")}, the Dark Lord must kill <b>500 more</b> heroes.`,
    `${relicChip("eAsceticToken2")}を得た後、魔王が勇士を<b>さらに500人</b>倒すと得られます。`),
  eAsceticToken4: () => L3(`${relicChip("eAsceticToken3")}을 얻은 뒤, 마왕이 용사를 <b>1000명 더</b> 처치하면 얻어요. (낙인부터 모두 합쳐 1850명)`,
    `After ${relicChip("eAsceticToken3")}, the Dark Lord must kill <b>1000 more</b> heroes (1850 in total from the mark).`,
    `${relicChip("eAsceticToken3")}を得た後、魔王が勇士を<b>さらに1000人</b>倒すと得られます（烙印から合計1850人）。`),
  eUpgradeGene: () => L3(`${evChip("eGeneResearch")}에서 ${relicChip("eIncompleteGene")}와 ${equipChip(56)}를 받아요. 분석기를 낀 몬스터나 마왕이 용사를 <b>1000명</b> 처치(막타)하면 개량된 유전자로 바뀌어요.`,
    `${evChip("eGeneResearch")} gives ${relicChip("eIncompleteGene")} and ${equipChip(56)}. When a monster or the Dark Lord wearing the analyzer lands the killing blow on <b>1000</b> heroes, it becomes the improved DNA.`,
    `${evChip("eGeneResearch")}で${relicChip("eIncompleteGene")}と${equipChip(56)}をもらいます。分析器を付けた魔物か魔王が勇士を<b>1000人</b>倒す（とどめ）と、改良された遺伝子に変わります。`),
  eCompleteGene: () => L3(`${relicChip("eUpgradeGene")}가 된 뒤, 분석기를 낀 몬스터나 마왕이 용사를 <b>3000명 더</b> 처치하면 완성된 유전자로 바뀌어요. 그러면 ${evChip("eGeneResearch2")}이 열려 지배자·수호자의 유전자 중 하나를 골라요.`,
    `After it becomes ${relicChip("eUpgradeGene")}, a unit wearing the analyzer must kill <b>3000 more</b> heroes to complete it. Then ${evChip("eGeneResearch2")} opens and you pick the Ruler's or the Guardian's DNA.`,
    `${relicChip("eUpgradeGene")}になった後、分析器を付けた魔物か魔王が勇士を<b>さらに3000人</b>倒すと完成した遺伝子に変わります。すると${evChip("eGeneResearch2")}が開き、支配者か守護者の遺伝子を選びます。`),
  eElderDragon: () => L3(`${evChip("eMysteryEgg")}에서 알을 가져가 ${relicChip("eDragonEgg")}을 얻은 날부터 <b>100일</b>이 지나면, 그날 아침 둥지를 지키는 드래곤으로 부화해요.`,
    `Take the egg in ${evChip("eMysteryEgg")} to get ${relicChip("eDragonEgg")}. <b>100 days</b> later it hatches into this dragon that morning.`,
    `${evChip("eMysteryEgg")}で卵を持ち帰り${relicChip("eDragonEgg")}を得た日から<b>100日</b>たつと、その朝に孵化します。`),
  eBrokenEgg: () => L3(`${relicChip("eDragonEgg")}을 가진 채로 <b>한 번의 전투에서 마왕이 101번 이상 맞으면</b>, 전투가 끝날 때 알이 깨져서 이 유물로 바뀌어요. (타락한 고대의 알은 깨지지 않아요)`,
    `If <b>the Dark Lord is hit 101+ times in one battle</b> while you hold ${relicChip("eDragonEgg")}, the egg breaks into this relic when the battle ends. (The corrupted egg never breaks.)`,
    `${relicChip("eDragonEgg")}を持ったまま<b>1回の戦闘で魔王が101回以上攻撃を受けると</b>、戦闘終了時に卵が割れてこの遺物になります。（堕落した卵は割れません）`),
  eFallenDragon: () => L3(`${evChip("eMysteryEgg")}에서 ${relicChip("eDragonEgg")}을 얻고, 부화하기 전(100일이 지나기 전)에 ${evChip("eFallenBlood")}에서 「알」을 골라 ${relicChip("eFallenDragonEgg")}로 바꿔요. 그 뒤 밤마다 얻는 <b>영혼이 모두 합쳐 10000</b>이 되면 타락한 드래곤으로 부화해요. (날짜가 아니라 영혼 양으로 정해져요)`,
    `Get ${relicChip("eDragonEgg")} from ${evChip("eMysteryEgg")}, then before it hatches (within 100 days) pick the egg in ${evChip("eFallenBlood")} to turn it into ${relicChip("eFallenDragonEgg")}. It hatches when the <b>Soul you harvest each night adds up to 10000</b> (soul amount, not days).`,
    `${evChip("eMysteryEgg")}で${relicChip("eDragonEgg")}を得て、孵化する前（100日以内）に${evChip("eFallenBlood")}で卵を選び${relicChip("eFallenDragonEgg")}に変えます。その後、毎晩得る<b>霊の合計が10000</b>になると孵化します（日数ではなく霊の量で決まります）。`),
};
function unlockOf(kind, x) {
  const id = ulId(kind, x);
  const mk = kind + ":" + id;
  if (ulMemo[mk]) return ulMemo[mk];
  // 상점 항목: 건축가 카드(시설을 골드로 사게 해 줌)·각성·환생 특성 등은 '해금'이 아니라서 뺀다
  const UNLOCK_KIND = { mon: ["몬스터"], dex: ["시설"], relic: ["유물"], eq: ["장비"], bk: ["서적"], ev: ["이벤트"], mw: ["마왕"] }[kind];
  const items = (SHOP_BY[mk] || []).filter((k) => UNLOCK_KIND.includes(shopIt(k).kind));
  const u = { items, packs: [...new Set(items.map((k) => shopIt(k).pack))], event: false, other: [] };
  if (kind === "mon") {
    u.lock = x.lock;
    u.event = !!(x.get && x.get.length);
    if (HEROES.some((h) => h.fallen === x.id)) u.other.push("포로를 고문해서 타락시키면 얻어요");
    if (x.lock && x.recipe.length) u.other.push("해금한 뒤 합성으로 만들어요");
  } else if (kind === "dex") {
    u.lock = x.lock;
    u.event = !!(ROOM_GET[x.key] && ROOM_GET[x.key].length);
  } else if (kind === "relic") {
    u.lock = x.lock;
    // 자라서 바뀌는 유물은 이벤트가 이름만 언급(필요·잃음)할 뿐 주지 않는다
    u.event = !RELIC_GROW[x.key] && !!REFS["relic:" + x.key];
    if (x.mawang) u.other.push(L3(`${x.mawang} 전용 유물`, `Exclusive relic of ${x.mawang}`, `${x.mawang}の専用遺物`));
    if (RELIC_GROW[x.key]) u.other.push(RELIC_GROW[x.key]());
  } else if (kind === "eq") {
    u.lock = x.lock || !!x.chal;
    u.event = !!REFS["equip:" + x.id];
    for (const c of x.chal || []) u.other.push(L3(`도전모드 「${c.name}」 ${c.diff} 보상`, `Challenge 「${c.name}」 ${tt(c.diff)} reward`, `チャレンジ「${c.name}」${tt(c.diff)}報酬`));
    if (x.kind === "보옥") u.other.push("암상인의 의식에서 몬스터를 보옥으로 바꿔서");
  } else if (kind === "bk") {
    u.lock = x.lock;
    u.event = !!REFS["book:" + x.key];
  } else if (kind === "ev") {
    const prev = prevChapter(x);
    u.lock = items.length > 0 || !!prev;
    if (prev) u.other.push(L3(`앞 장 ${evChip(prev.key)}을(를) 마치면 열려요`, `Opens after finishing the previous chapter ${evChip(prev.key)}`, `前の章${evChip(prev.key)}を終えると開きます`));
  } else if (kind === "mw") {
    u.lock = !x.unlock.startsWith("처음부터");
    for (const c of x.challenge.filter((c) => c.what === "마왕")) u.other.push(L3(`도전모드 「${esc(c.name)}」 ${esc(c.diff)} 보상`, `Challenge 「${esc(c.name)}」 ${esc(tt(c.diff))} reward`, `チャレンジ「${esc(c.name)}」${esc(tt(c.diff))}報酬`));
    if (x.unlock.startsWith("스토리")) u.other.push("스토리 진행으로 해금");
  }
  if (u.lock && !u.packs.length && !u.event && !u.other.length) u.other.push("게임 데이터에서 해금 경로를 찾지 못했어요");
  return (ulMemo[mk] = u);
}
/* 상세 화면의 '해금 방법' */
function unlockHtml(kind, x) {
  const u = unlockOf(kind, x);
  if (!u.lock && !u.other.length) return `<h3>해금</h3><p class="muted small">처음부터 열려 있어요.</p>`;
  const rows = [];
  if (u.items.length) rows.push(`마계 상점: <span class="mat-list">${u.items.map(shopChip).join("")}</span>`);
  if (u.event) rows.push(`이벤트에서 얻기 <span class="muted small">(획득 방법·관련 이벤트 참고)</span>`);
  rows.push(...u.other);
  return `<h3>해금 방법</h3><ul class="unlock-list">${rows.map((r) => `<li>${r}</li>`).join("")}</ul>`;
}
/* 목록의 '해금' 필터: "" 전체, open 처음부터, shop 마계 상점, pack:키 그 팩, event 이벤트, other 그 밖의 잠김 */
function unlockPass(kind, x, v) {
  if (!v) return true;
  const u = unlockOf(kind, x);
  if (v === "open") return !u.lock;
  if (v === "shop") return u.packs.length > 0;
  if (v.startsWith("pack:")) return u.packs.includes(v.slice(5));
  if (v === "event") return u.event;
  if (v === "other") return u.lock && !u.packs.length && !u.event;
  return true;
}
const lockMark = (kind, x) => (unlockOf(kind, x).lock ? "🔒 " : "");
function initUnlockFilters() {
  // 목록은 마계 상점 데이터보다 먼저 그려지므로, 여기서 계산을 비우고 다시 그린다
  for (const k in ulMemo) delete ulMemo[k];
  const opts = `<option value="">전체</option><option value="open">처음부터 열림</option><option value="shop">마계 상점 (모든 팩)</option>`
    + SHOP.packs.map((p) => `<option value="pack:${p.key}">└ ${esc(p.name)}</option>`).join("")
    + `<option value="event">이벤트로 얻음</option><option value="other">그 밖의 방법 (고문·도전모드·앞 장 등)</option>`;
  for (const kind of Object.keys(UL)) {
    const tab = $("#tab-" + kind);
    const count = tab && tab.querySelector(".filters .count");
    if (!count) continue;
    count.insertAdjacentHTML("beforebegin", `<label>해금 <select class="unlock-sel" data-k="${kind}">${opts}</select></label>`);
    tab.querySelector(".unlock-sel").addEventListener("change", (e) => { UL[kind].st().unlock = e.target.value; UL[kind].render(); });
  }
  for (const c of Object.values(UL)) c.render();
}
/* 마계 상점 화면 위의 정리표: 도감 종류 × 해금 방법 개수 (누르면 그 목록으로) */
function renderUnlockSummary() {
  const cols = [["", "전체"], ["open", "처음부터"], ["shop", "마계 상점"], ["event", "이벤트"], ["other", "그 밖의 방법"]];
  const rows = Object.entries(UL).map(([kind, c]) => {
    const list = c.list();
    return `<tr><th>${c.name}</th>${cols.map(([v]) => { const n = list.filter((x) => unlockPass(kind, x, v)).length;
      return `<td>${n ? `<button type="button" class="ul-go" data-k="${kind}" data-v="${v}">${n}</button>` : '<span class="muted">0</span>'}</td>`; }).join("")}</tr>`;
  }).join("");
  $("#unlock-sum").innerHTML = `<summary><b>잠긴 것 정리</b> <span class="muted small">도감별로 어떻게 해금되는지 (숫자를 누르면 그 목록으로)</span></summary>
    <table class="ul-table"><tr><th></th>${cols.map(([, n]) => `<th>${n}</th>`).join("")}</tr>${rows}</table>
    <p class="muted small">한 항목이 마계 상점과 이벤트 둘 다로 풀리면 두 칸에 모두 세요. 도감 비표시 항목과 로그라이크 이벤트는 뺐어요.</p>`;
}
function goUnlock(kind, v) {
  const st = UL[kind].st();
  st.unlock = v;
  const sel = document.querySelector(`.unlock-sel[data-k="${kind}"]`);
  if (sel) sel.value = v;
  if (kind === "eq") { eqv.kind = "전체"; $("#eq-kinds").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.type === "전체")); }
  UL[kind].render();
  showTab(kind);
  window.scrollTo(0, 0);
}

/* ================= 도감 (첫 화면: 분류 + 통합 검색) ================= */
const SHOW = { mw: showMw, dex: showDetail, mon: showMon, hero: showHero, tort: showTort, ev: showEvent, relic: showRelic, buff: showBuff, kw: showKw, bk: showBook, eq: showEquip, shop: showShop };
const CLICK = { mw: mwDetailClick, dex: dexDetailClick, mon: monDetailClick, hero: heroDetailClick, tort: tortDetailClick, ev: evDetailClick, relic: relicDetailClick, buff: buffDetailClick, kw: kwDetailClick, bk: bookDetailClick, eq: equipDetailClick, shop: shopDetailClick };
const book = { q: "", sel: null }; // sel = {kind, id}
const BOOK_CAP = 24;
const BOOK_CATS = [
  { kind: "mw", name: "마왕", icon: () => MAWANGS[0].icon, n: () => `${MAWANGS.length}명`,
    search: (q) => MAWANGS.filter((m) => mwMatches(m, q)).sort((a, b) => !matches(a, q) - !matches(b, q)),
    input: "#mw-search", set: (q) => { mwv.q = q; renderMwList(); } },
  { kind: "dex", name: "시설", icon: () => "img/rooms/eBallista.png", n: () => `${FAC.filter((f) => f.showDic).length}개`,
    search: (q) => FAC.filter((f) => matches(f, q)).sort((a, b) => b.showDic - a.showDic || byGradeName(a, b)),
    input: "#dex-search", set: (q) => { dex.q = q; renderDex(); } },
  { kind: "mon", name: "몬스터", icon: () => (MO[1] || MONS[0]).icon, n: () => `${MONS.filter((m) => m.showDic).length}마리`,
    search: (q) => MONS.filter((m) => monMatches(m, q)).sort((a, b) => !matches(a, q) - !matches(b, q) || b.showDic - a.showDic || byGradeName(a, b)),
    input: "#mon-search", set: (q) => { mon.q = q; renderMonList(); } },
  { kind: "kw", name: "키워드", icon: () => kwIcon("eFlame"), n: () => `${KWS.length}개`,
    search: (q) => KWS.filter((w) => kwMatches(w, q)).sort((a, b) => !matches(a, q) - !matches(b, q) || a.name.localeCompare(b.name, "ko")),
    input: "#kw-search", set: (q) => { kwv.q = q; renderKwList(); } },
  { kind: "hero", name: "용사", icon: () => (HE[10204] || HEROES[0]).icon, n: () => `${HEROES.length}명`,
    search: (q) => HEROES.filter((h) => monMatches(h, q)).sort((a, b) => !matches(a, q) - !matches(b, q) || a.order - b.order),
    input: "#hero-search", set: (q) => { hero.q = q; renderHeroList(); } },
  { kind: "tort", name: "고문 상성", icon: () => "img/rooms/ePrison.png", n: () => `${TORT.prisoners.length}명`,
    search: (q) => TORT.prisoners.filter((p) => matches(p, q)),
    input: "#tort-search", set: (q) => { tort.q = q; renderTortList(); } },
  { kind: "relic", name: "유물", icon: () => (RL.eWetPurse || RELICS[0]).icon, n: () => `${RELICS.filter((r) => r.showDic).length}개`,
    search: (q) => RELICS.filter((r) => relicMatches(r, q)).sort((a, b) => !matches(a, q) - !matches(b, q) || b.showDic - a.showDic || byGradeName(a, b)),
    input: "#relic-search", set: (q) => { rel.q = q; renderRelicList(); } },
  { kind: "eq", name: "장비", icon: () => (EQ[10] || EQUIPS[0]).icon, n: () => `${EQUIPS.filter((x) => x.kind === "일반 장비").length}개`,
    search: (q) => EQUIPS.filter((x) => equipMatches(x, q)).sort((a, b) => !matches(a, q) - !matches(b, q) || (a.kind !== "일반 장비") - (b.kind !== "일반 장비") || byGradeName(a, b)),
    input: "#eq-search", set: (q) => { eqv.q = q; renderEquipList(); } },
  { kind: "bk", name: "서적", icon: () => "img/books/Book3.png", n: () => `${BOOKS.length}권`,
    search: (q) => BOOKS.filter((b) => bookMatches(b, q)).sort((a, b) => !matches(a, q) - !matches(b, q) || a.name.localeCompare(b.name, "ko")),
    input: "#bk-search", set: (q) => { bkv.q = q; renderBookList(); } },
  { kind: "buff", name: "상태이상", icon: () => (BF.eBurn || BUFFS[0]).icon, n: () => `${BUFFS.length}개`,
    search: (q) => BUFFS.filter((b) => buffMatches(b, q)).sort((a, b) => !matches(a, q) - !matches(b, q)),
    input: "#buff-search", set: (q) => { bf.q = q; renderBuffList(); } },
  { kind: "shop", name: "마계 상점", icon: () => (PK.eRebirthPack1 && PK.eRebirthPack1.img) || "img/books/Book4.png", n: () => `팩 ${SHOP.packs.length}개`,
    search: (q) => Object.keys(SHOP.items).filter((k) => shopMatches(k, q)).map((k) => ({ key: k, ...shopIt(k) })).sort((a, b) => !matches(a, q) - !matches(b, q)),
    input: "#shop-search", set: (q) => { shv.q = q; renderShopList(); } },
  { kind: "ev", name: "이벤트", icon: () => (EV.eAmber && EV.eAmber.img) || "img/rooms/eLibrary.png", n: () => `${EVENTS.length}개`,
    search: (q) => EVENTS.filter((e) => evMatches(e, q)).sort((a, b) => !matches(a, q) - !matches(b, q)),
    input: "#ev-search", set: (q) => { evs.q = q; renderEvList(); } },
];
const BOOK_CAT = Object.fromEntries(BOOK_CATS.map((c) => [c.kind, c]));

function bookCard(kind, x) {
  const on = book.sel && book.sel.kind === kind && String(book.sel.id) === String(x.key ?? x.id) ? " active" : "";
  if (kind === "shop") {
    return `<div class="ev-row${on}" data-kind="shop" data-id="${x.key}"><span class="ev-nm">${esc(x.name)}</span><span class="badges"><span class="badge">${esc(x.kind)}</span><span class="badge">${esc(PK[x.pack].name)}</span></span></div>`;
  }
  if (kind === "ev") {
    return `<div class="ev-row${on}" data-kind="ev" data-id="${x.key}">${x.img ? `<img class="ev-thumb" src="${x.img}" alt="" loading="lazy">` : ""}<span class="ev-nm">${esc(x.name)}</span><span class="badges">${flagBadges(x)}</span></div>`;
  }
  const card = (id, icon, name, gr, sub, cls = "") => `<div class="card${cls}${on}" data-kind="${kind}" data-id="${id}" title="${esc(name)}">
      <span class="gr">${gr}</span><img src="${icon}" alt="" loading="lazy"><div class="nm">${esc(name)}</div>${sub ? `<div class="kws">${esc(sub)}</div>` : ""}</div>`;
  if (kind === "dex") return card(x.key, x.icon, x.name, `${x.grade}등급`, x.type);
  if (kind === "mw") return card(x.id, x.icon, x.name, x.race, "마왕", " mcard");
  if (kind === "relic") return card(x.key, x.icon, x.name, `${x.grade}등급`, relicSub(x) || "유물");
  if (kind === "buff") return card(x.key, x.icon, x.name, "", x.kind, " buff-card");
  if (kind === "bk") return card(x.key, x.icon, x.name, gradeText(x), x.kind);
  if (kind === "eq") return card(x.id, eqIcon(x), x.name, `${x.grade}등급`, x.kind, x.kind === "일반 장비" ? "" : " mcard");
  if (kind === "kw") return card(x.key, kwIcon(x.key), x.name, x.cat, `${kwShown(x.key).length}마리 · ${x.steps.map((s) => s.n).join("/")}`, " mcard");
  if (kind === "mon") return card(x.id, x.icon, x.name, `${x.grade}등급`, x.kind, " mcard");
  if (kind === "hero") return card(x.id, x.icon, x.name, `${x.grade}등급`, `${x.kind} · ${heroCardSub(x)}`, " mcard");
  return card(x.id, tortIcon(x), x.name, `${tortGrade(x)}등급`, "고문 상성", " mcard");
}
function renderBook() {
  $("#book-cats").innerHTML = BOOK_CATS.map((c) => `<button type="button" class="book-cat" data-go="${c.kind}">
      <img src="${c.icon()}" alt=""><b>${c.name}</b><span>${c.n()}</span></button>`).join("");
  const q = book.q;
  $("#book-main").hidden = !q;
  if (!q) return;
  let total = 0;
  $("#book-results").innerHTML = BOOK_CATS.map((c) => {
    const hits = c.search(q);
    total += hits.length;
    if (!hits.length) return "";
    const grid = c.kind === "ev" || c.kind === "shop" ? "ev-list" : c.kind === "dex" ? "grid" : "grid mon-grid";
    const more = hits.length > BOOK_CAP ? `<button type="button" class="book-more" data-go="${c.kind}" data-q="${esc(q)}">${L3(`${c.name}에서 ${hits.length}개 모두 보기 ›`, `See all ${hits.length} in ${tt(c.name)} ›`, `${tt(c.name)}で${hits.length}件すべて見る ›`)}</button>` : "";
    return `<div class="book-group"><h3>${c.name} <span class="muted small">${hits.length}</span></h3>
      <div class="${grid}">${hits.slice(0, BOOK_CAP).map((x) => bookCard(c.kind, x)).join("")}</div>${more}</div>`;
  }).join("") || '<p class="muted">검색 결과가 없습니다.</p>';
  $("#book-count").textContent = total ? `${total}건` : "";
}
const bookId = (kind, id) => (["mon", "hero", "tort", "mw", "eq"].includes(kind) ? Number(id) : id);
function bookShow(kind, id) {
  book.sel = { kind, id };
  SHOW[kind](id, true, $("#book-detail"));
  document.querySelectorAll("#book-results [data-kind]").forEach((c) =>
    c.classList.toggle("active", c.dataset.kind === kind && c.dataset.id === String(id)));
}
/* 분류 화면으로: q 가 있으면 그 분류의 검색창에 넣어서 */
function goCat(kind, q) {
  const c = BOOK_CAT[kind];
  if (q != null) { $(c.input).value = q; c.set(q); }
  showTab(kind);
  window.scrollTo(0, 0);
}
function initBook() {
  $("#book-search").addEventListener("input", (e) => { book.q = e.target.value.trim(); renderBook(); syncHash(); });
  $("#book-results").addEventListener("click", (e) => {
    const c = e.target.closest("[data-kind]");
    if (!c) return;
    const kind = c.dataset.kind;
    bookShow(kind, bookId(kind, c.dataset.id));
  });
  $("#book-detail").addEventListener("click", (e) => { if (book.sel) CLICK[book.sel.kind](e); });
  // 분류 그리드, "모두 보기", 각 분류 화면의 "‹ 도감"
  document.addEventListener("click", (e) => {
    const g = e.target.closest("[data-go]");
    if (!g) return;
    if (g.dataset.go === "book") { showTab("book"); window.scrollTo(0, 0); return; }
    goCat(g.dataset.go, g.dataset.q);
  });
  renderBook();
}

/* ================= 배치 시뮬레이터 ================= */
/* 두 개의 보드: cur = 내 현재 던전, goal = 목표 던전. 각자 맵과 (맵별) 배치를 가진다.
   목표 보드의 필요 재료는 현재 던전에 이미 있는 시설을 먼저 쓰고 계산한다. */
const SLOTS = { cur: "현재", goal: "목표" };
const sim = {
  slot: "cur",
  boards: { cur: { map: "eNone", layouts: {}, inv: [] }, goal: { map: "eNone", layouts: {}, inv: [] } },
  matMode: "steps", selKey: null, selCell: null, palQ: "", palType: "전체",
  invSize: 4, // 보관함 칸 수 (모든 맵 공통)
};
/* 보관함 = 게임 속 "시설 인벤토리". 환생 상점 eRoomInventory 최대 4칸 + DLC 패키지 eRoomInventory2 3칸 = 최대 7칸.
   칸 키는 "i0".."i6" (판의 칸 키 "x,y"와 겹치지 않게). 맵과 상관없이 던전(현재·목표)마다 하나. */
const INV_MAX = 7;
const isInvK = (k) => typeof k === "string" && k[0] === "i";
const invIdx = (k) => Number(k.slice(1));
function boardInv(slot) {
  const b = sim.boards[slot];
  if (!Array.isArray(b.inv)) b.inv = [];
  return b.inv;
}
function invItems(slot) {
  const out = {};
  boardInv(slot).slice(0, sim.invSize).forEach((v, i) => { if (v && F[v]) out["i" + i] = v; });
  return out;
}
const itemsOf = (slot) => ({ ...boardLayout(slot).p, ...invItems(slot) }); // 판 + 보관함
const itemAt = (k) => (isInvK(k) ? invItems(sim.slot)[k] : layout().p[k]);
function setItem(k, v) {
  if (isInvK(k)) boardInv(sim.slot)[invIdx(k)] = v || null;
  else if (v) layout().p[k] = v;
  else delete layout().p[k];
}
// sim.map / sim.layouts = the board being viewed
Object.defineProperty(sim, "map", { get: () => sim.boards[sim.slot].map, set: (v) => { sim.boards[sim.slot].map = v; } });
Object.defineProperty(sim, "layouts", { get: () => sim.boards[sim.slot].layouts, set: (v) => { sim.boards[sim.slot].layouts = v; } });

const ck = (x, y) => `${x},${y}`;
const parseCk = (s) => s.split(",").map(Number);
function boardLayout(slot) {
  const b = sim.boards[slot];
  const L = (b.layouts[b.map] ||= { p: {} });
  // drop placements on cells this map doesn't have (e.g. saved by an older version)
  const valid = new Set(M[b.map].cells.map((c) => ck(c.x, c.y)));
  for (const k of Object.keys(L.p)) {
    L.p[k] = canon(L.p[k]);
    if (!valid.has(k) || !F[L.p[k]]) delete L.p[k];
  }
  delete L.own; // per-cell "보유" flag from an older version, replaced by the 현재 board
  return L;
}
const layout = () => boardLayout(sim.slot);
function mapCells() {
  const cells = {};
  for (const c of M[sim.map].cells) cells[ck(c.x, c.y)] = c;
  return cells;
}
function isShrine(x, y) { return M[sim.map].shrines.some(([sx, sy]) => sx === x && sy === y); }
function roadOn(cells, a, b) {
  const A = cells[a], B = cells[b];
  if (!A || !B) return false;
  const dx = B.x - A.x, dy = B.y - A.y;
  const dir = dx === 1 ? "L" : dx === -1 ? "R" : dy === 1 ? "T" : "B";
  return A.road.includes(dir);
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ v: 3, slot: sim.slot, boards: sim.boards, matMode: sim.matMode, invSize: sim.invSize })); } catch (_) { /* storage full or blocked */ }
}

/* geometry: column 0 = 마왕, 1..cols = x (cols-1)..0, cols+1 = 입구 ; row 0..4 = y 2..-2
   cols = 판의 가로 칸 수 (대부분 5, 일반 확장 맵은 6) */
const gridCols = () => Math.max(5, ...M[sim.map].cells.map((c) => c.x + 1));
const widthFactor = (cols) => (cols + 1) * 1.25 + 0.6; // board width / C, with G = C/4
function geom(C, G, cols = gridCols()) {
  const colLeft = (col) => col * (C + G);
  return {
    C, G, cols,
    cellPos: (x, y) => ({ left: colLeft(cols - x), top: (2 - y) * (C + G) }),
    mawang: { left: 0, top: 2 * (C + G) },
    gate: (y) => ({ left: colLeft(cols + 1), top: (2 - y) * (C + G) }),
    width: colLeft(cols + 1) + C * 0.6,
    height: 5 * C + 4 * G,
  };
}
function boardSegments(cells, g) {
  // returns list of {rect:{left,top,w,h}}
  const segs = [];
  const th = Math.max(3, Math.round(g.C * 0.05));
  for (const k of Object.keys(cells)) {
    const A = cells[k];
    for (const [dx, dy] of [[1, 0], [0, 1]]) { // neighbour toward 마왕 (left on screen) and up
      const kb = ck(A.x + dx, A.y + dy);
      if (!roadOn(cells, k, kb)) continue;
      const pa = g.cellPos(A.x, A.y);
      const rect = dx === 1
        ? { left: pa.left - g.G, top: pa.top + g.C / 2 - th / 2, w: g.G, h: th }
        : { left: pa.left + g.C / 2 - th / 2, top: pa.top - g.G, w: th, h: g.G };
      segs.push({ rect });
    }
  }
  // 마왕 link: leftmost active cell on row y=0
  const row0 = Object.values(cells).filter((c) => c.y === 0);
  if (row0.length) {
    const far = row0.reduce((a, b) => (b.x > a.x ? b : a));
    const p = g.cellPos(far.x, 0);
    const left = g.mawang.left + g.C;
    segs.push({ rect: { left, top: p.top + g.C / 2 - th / 2, w: p.left - left, h: th } });
  }
  for (const y of M[sim.map].enter) {
    const row = Object.values(cells).filter((c) => c.y === y);
    if (!row.length) continue;
    const near = row.reduce((a, b) => (b.x < a.x ? b : a));
    const p = g.cellPos(near.x, y);
    const left = p.left + g.C;
    segs.push({ rect: { left, top: p.top + g.C / 2 - th / 2, w: g.gate(y).left - left, h: th } });
  }
  return segs;
}

function renderBoard() {
  if ($("#tab-sim").hidden) return;
  const wrap = $("#board-wrap");
  const cs = getComputedStyle(wrap);
  const avail = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const C = Math.max(24, Math.min(96, Math.floor(avail / widthFactor(gridCols()))));
  const G = Math.round(C * 0.25);
  const g = geom(C, G);
  const board = $("#board");
  board.style.width = g.width + "px";
  board.style.height = g.height + "px";
  board.style.setProperty("--cell", C + "px");
  const cells = mapCells();
  const L = layout();
  const m = M[sim.map];
  let h = "";
  for (const s of boardSegments(cells, g)) {
    const r = s.rect;
    h += `<div class="road" style="left:${r.left}px;top:${r.top}px;width:${r.w}px;height:${r.h}px"></div>`;
  }
  for (let y = 2; y >= -2; y--) for (let x = g.cols - 1; x >= 0; x--) {
    const k = ck(x, y);
    const p = g.cellPos(x, y);
    const c = cells[k];
    const style = `left:${p.left}px;top:${p.top}px`;
    if (!c) {
      h += `<div class="cell locked" data-cell="${k}" style="${style}"></div>`;
      continue;
    }
    const key = L.p[k];
    const cls = ["cell", isShrine(x, y) ? "shrine" : "", key ? "filled" : "", sim.selCell === k ? "sel" : ""].filter(Boolean).join(" ");
    const inner = key ? `<img src="${icon(key)}" alt=""><div class="nm">${esc(F[key].name)}</div>`
      + (sim.selCell === k ? `<button type="button" class="cell-x" data-remove="${k}" aria-label="${esc(F[key].name)} 빼기">×</button>` : "")
      : '<span class="empty">+</span>';
    h += `<div class="${cls}" data-cell="${k}" style="${style}" ${key ? `draggable="true" title="${esc(F[key].name)}"` : ""}>${inner}</div>`;
  }
  h += `<div class="mawang" style="left:${g.mawang.left}px;top:${g.mawang.top}px;width:${C}px;height:${C}px">마왕</div>`;
  for (const y of m.enter) { const p = g.gate(y); h += `<div class="gate" style="left:${p.left}px;top:${p.top}px;width:${C * 0.6}px;height:${C}px" title="입구">《</div>`; }
  board.innerHTML = h;
  renderInvSlots(C, Math.min(avail, Math.max(g.width, 6 * C)));
  renderCellPanel();
  renderMaterials();
}

/* 판 아래 보관함 줄. 칸은 판의 칸과 같은 .cell 이라 누르기·끌기·× 가 똑같이 동작한다 */
function renderInvSlots(C, avail) {
  const el = $("#inv-slots");
  const n = sim.invSize;
  const items = invItems(sim.slot);
  const used = Object.keys(items).length;
  const S = Math.max(24, Math.min(C, Math.floor(avail / (n * 1.2 || 1))));
  let cells = "";
  for (let i = 0; i < n; i++) {
    const k = "i" + i, key = items[k];
    const cls = ["cell", key ? "filled" : "", sim.selCell === k ? "sel" : ""].filter(Boolean).join(" ");
    const inner = key ? `<img src="${icon(key)}" alt=""><div class="nm">${esc(F[key].name)}</div>`
      + (sim.selCell === k ? `<button type="button" class="cell-x" data-remove="${k}" aria-label="${esc(F[key].name)} 빼기">×</button>` : "")
      : '<span class="empty">+</span>';
    cells += `<div class="${cls}" data-cell="${k}" ${key ? `draggable="true" title="${esc(F[key].name)}"` : `title="보관함 ${i + 1}번 칸"`}>${inner}</div>`;
  }
  const opts = Array.from({ length: INV_MAX + 1 }, (_, i) => `<option value="${i}"${i === n ? " selected" : ""}>${i ? i + "칸" : "안 씀"}</option>`).join("");
  el.style.setProperty("--cell", S + "px");
  el.style.width = avail + "px";
  el.innerHTML = `<div class="inv-slots-head"><b>보관함</b><span class="muted">${n ? `${used} / ${n}` : ""}</span>
    <label class="inv-size">칸 수 <select id="inv-size" aria-label="보관함 칸 수">${opts}</select></label></div>`
    + (n ? `<div class="inv-slots-row">${cells}</div>` : "");
}
function setInvSize(n) {
  n = Math.max(0, Math.min(INV_MAX, n | 0));
  const lost = Object.keys(SLOTS).reduce((a, s) => a + boardInv(s).slice(n).filter(Boolean).length, 0);
  if (lost && !confirm(LANG === "ko" ? `줄어드는 칸에 든 시설 ${lost}개가 빠져요. 줄일까요?` : LANG === "ja" ? `減るマスにある施設${lost}件が外れます。減らしますか？` : `${lost} facilities in the removed slots will be taken out. Continue?`)) return renderBoard();
  for (const s of Object.keys(SLOTS)) boardInv(s).length = Math.min(boardInv(s).length, n);
  sim.invSize = n;
  if (isInvK(sim.selCell) && invIdx(sim.selCell) >= n) sim.selCell = null;
  save(); renderBoard();
}

function setSlot(slot) {
  if (!SLOTS[slot] || slot === sim.slot) return;
  sim.slot = slot;
  if (!sameMap() || isInvK(sim.selCell)) sim.selCell = null; // 같은 맵이면 고른 칸을 그대로 두고 탭만 바꾼다
  save();
  renderSlot();
}
function renderSlot() {
  document.querySelectorAll("#slot-tabs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.slot === sim.slot));
  $("#map-select").value = sim.map;
  $("#btn-copy-cur").hidden = sim.slot !== "goal";
  $("#tab-sim").dataset.slot = sim.slot;
  renderSimHint();
  renderMapInfo();
  renderBoard();
}
function renderSimHint() {
  const touch = matchMedia("(pointer: coarse)").matches;
  const put = touch ? "시설 목록에서 시설을 고른 뒤 칸을 누르세요." : "시설 목록에서 시설을 고른 뒤 칸을 누르거나 끌어다 놓으세요.";
  const after = sim.slot === "cur"
    ? " 칸을 누르면 아래에 그 자리에 놓을 목표 시설의 레시피와 필요한 재료가 나와요." + (touch ? " 모서리의 ×로 뺄 수 있어요." : " 끌면 이동, 우클릭하면 빠져요.")
    : (touch ? " 놓인 시설을 누르면 아래에 레시피와 필요한 재료가 나오고, 모서리의 ×로 뺄 수 있어요."
             : " 놓인 시설을 누르면 아래에 레시피와 필요한 재료가 나오고, 끌면 이동합니다. 우클릭해도 빠져요.");
  $("#sim-hint").textContent = put + after;
}
function renderMapInfo() {
  const m = M[sim.map];
  let h = m.desc ? `<div class="muted">${esc(m.desc)}</div>` : "";
  if (m.buff.length) h += `<div class="good">유리: ${m.buff.map(esc).join(" · ")}</div>`;
  if (m.debuff.length) h += `<div class="bad">불리: ${m.debuff.map(esc).join(" · ")}</div>`;
  $("#map-info").innerHTML = h;
}

function canPlace(key, cellK, ignoreCell) {
  const f = F[key];
  if (f.unique) {
    for (const [k, v] of Object.entries(itemsOf(sim.slot))) if (v === key && k !== cellK && k !== ignoreCell) return L3(`${f.name}은(는) 고유 시설이라 하나만 놓을 수 있어요.`, `${f.name} is unique, so you can place only one.`, `${f.name}は固有施設なので1つしか置けません。`);
  }
  return null;
}
function place(key, cellK) {
  const err = canPlace(key, cellK);
  if (err) return toast(err);
  setItem(cellK, key);
  save(); renderBoard();
}
function moveCell(from, to) {
  const a = itemAt(from), b = itemAt(to);
  if (from === to || !a) return;
  const e1 = canPlace(a, to, from) || (b ? canPlace(b, from, to) : null);
  if (e1) return toast(e1);
  setItem(from, b);
  setItem(to, a);
  if (sim.selCell === from) sim.selCell = to;
  save(); renderBoard();
}
function removeCell(k) {
  setItem(k, null);
  if (sim.selCell === k) sim.selCell = null;
  save(); renderBoard();
}

function onCellClick(k) {
  const cells = mapCells();
  if (isInvK(k) ? invIdx(k) >= sim.invSize : !cells[k]) return;
  if (sim.selKey) return place(sim.selKey, k);
  // 현재 던전에서는 빈 칸이라도 같은 자리에 목표 시설이 있으면 고를 수 있다
  const pickable = itemAt(k) || (sim.slot === "cur" && !isInvK(k) && sameMap() && boardLayout("goal").p[k]);
  sim.selCell = pickable && sim.selCell !== k ? k : null;
  renderBoard();
}

/* 현재·목표 던전이 같은 맵이면 같은 칸끼리 짝지어 볼 수 있다 */
const sameMap = () => sim.boards.cur.map === sim.boards.goal.map;
function goalCellHtml(gk, curKey, cellK) {
  const f = F[gk];
  const st = ownedStock(cellK);
  const movable = curKey !== gk && (st.cur[gk] > 0 ? "현재 던전의 다른 칸" : st.box[gk] > 0 ? "현재 보관함" : "");
  const cur = curKey && curKey !== gk
    ? `<p class="cell-now">현재 이 칸: ${chip(curKey)}${inTree(gk, curKey) ? ' <span class="good">→ 목표 시설의 재료로 쓸 수 있어요</span>' : ""}</p>` : "";
  const head = `<div class="head" style="display:flex;gap:10px;align-items:center"><img src="${f.icon}" alt="" style="width:56px;height:56px"><div><strong>${esc(f.name)}</strong>${badges(f)}</div></div>`;
  if (curKey === gk) return head + '<p class="good-msg">이 칸은 이미 목표 시설이 놓여 있어요.</p>';
  if (movable) return head + cur + `<p class="good-msg">${L3(`${movable}에 이미 있어요. 만들 필요 없이 옮기기만 하면 돼요.`, `Already in ${tt(movable).toLowerCase()}. No need to build it; just move it.`, `${tt(movable)}にすでにあります。作らずに移すだけでOKです。`)}</p>`;
  return head + cur + targetSections(gk, cellK)
    + `<details class="cell-desc"><summary>시설 설명</summary><div class="desc">${renderDesc(f.desc)}</div></details>`;
}
function inTree(top, k) { return F[top].recipe.some((m) => m === k || inTree(m, k)); }

function renderCellPanel() {
  const el = $("#cell-panel");
  const k = sim.selCell;
  const dexBtn = (key) => `<button type="button" id="cell-dex" data-key="${key}">도감에서 보기</button>`;
  if (sim.slot === "cur") {
    // 현재 던전: 누른 칸에 놓일 "목표 시설"의 레시피를 보여준다 (현재 시설의 재료는 볼 필요 없음)
    const gk = k && !isInvK(k) && sameMap() ? boardLayout("goal").p[k] : null;
    el.hidden = !k;
    el.parentElement.classList.toggle("solo", !k);
    if (!k) { el.innerHTML = ""; return; }
    if (isInvK(k)) {
      const key = itemAt(k), f = F[key];
      el.innerHTML = `<div class="panel-head"><h2>보관함 ${invIdx(k) + 1}번 칸</h2><div><button type="button" id="cell-remove">빼기</button> ${dexBtn(key)}</div></div>`
        + `<div class="head" style="display:flex;gap:10px;align-items:center"><img src="${f.icon}" alt="" style="width:56px;height:56px"><div><strong>${esc(f.name)}</strong>${badges(f)}</div></div>`
        + `<p class="hint">보관함에 든 시설도 가진 시설이라, 목표 던전의 필요 재료를 셀 때 현재 던전의 시설 다음으로 먼저 써요.${matchMedia("(pointer: coarse)").matches ? "" : " 판의 칸으로 끌어 옮길 수도 있어요."}</p>`;
      return;
    }
    const curKey = layout().p[k];
    el.innerHTML = `<div class="panel-head"><h2>이 칸의 목표 시설</h2><div>${gk ? dexBtn(gk) : ""}</div></div>` + (
      !sameMap() ? '<p class="muted">목표 던전이 다른 맵이라 칸을 맞춰 볼 수 없어요. 목표 던전의 맵을 현재 던전과 같게 하면 칸별로 볼 수 있어요.</p>'
      : gk ? goalCellHtml(gk, curKey, k)
      : '<p class="muted">목표 던전의 이 칸에는 아무 시설도 없어요.</p>');
    return;
  }
  el.hidden = false;
  el.parentElement.classList.remove("solo");
  const L = layout();
  if (k && itemAt(k)) {
    const key = itemAt(k);
    const curKey = !isInvK(k) && sameMap() ? boardLayout("cur").p[k] : null;
    const title = isInvK(k) ? `목표 보관함 ${invIdx(k) + 1}번 칸` : "목표 시설";
    el.innerHTML = `<div class="panel-head"><h2>${title}</h2><div><button type="button" id="cell-remove">제거</button> ${dexBtn(key)}</div></div>` + goalCellHtml(key, curKey, k);
    return;
  }
  const counts = {};
  for (const v of Object.values(itemsOf(sim.slot))) counts[v] = (counts[v] || 0) + 1;
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  const nBox = Object.keys(invItems(sim.slot)).length;
  const open = Object.keys(mapCells()).length;
  el.innerHTML = `<div class="panel-head"><h2>${SLOTS[sim.slot]} 던전 배치</h2><span class="total">${n - nBox} / ${open}칸${sim.invSize ? ` · 보관함 ${nBox} / ${sim.invSize}` : ""}</span></div>` +
    (n ? `<div class="mat-list">${sortedCounts(counts).map(([kk, c]) => chip(kk, c)).join("")}</div><p class="hint">칸에 놓인 시설을 누르면 그 시설의 레시피와 단계별 필요 재료를 볼 수 있어요.</p>`
       : '<p class="muted">아직 놓인 시설이 없습니다.</p>');
}

/* 필요 재료 계산. 이미 가진 시설을 먼저 쓰고, 없을 때만 레시피로 내려간다.
   그래서 중간 단계 시설을 갖고 있으면 그 아래 재료는 필요 없어진다.
   어느 탭에서 보든 "목표 던전(판 + 보관함) − (현재 던전 판 + 현재 보관함)"을 계산한다.
   현재 던전 = 이미 가진 것이라, 현재 던전만 놓고 재료를 묻는 일은 없다. */
const KEEP_CUR = "현재 던전에서 그대로 유지";
const USED_CUR = "현재 던전 시설을 재료로 씀";
const KEEP_BOX = "현재 보관함에서 그대로 씀";
const USED_BOX = "현재 보관함 시설을 재료로 씀";
function countPlaced(slot) {
  const c = {};
  for (const v of Object.values(boardLayout(slot).p)) c[v] = (c[v] || 0) + 1;
  return c;
}
function countBox(slot) {
  const c = {};
  for (const v of Object.values(invItems(slot))) c[v] = (c[v] || 0) + 1;
  return c;
}
function materialTotals() {
  const placed = Object.values(itemsOf("goal")).sort((a, b) => F[b].grade - F[a].grade); // 상위 시설부터 가진 것을 쓴다
  const fromCur = countPlaced("cur"), fromBox = countBox("cur");
  const curStock = { ...fromCur }, boxStock = { ...fromBox };
  const keepCur = {}, usedCur = {}, keepBox = {}, usedBox = {};
  const take = (k, keep) => {
    for (const [stock, kp, us] of [[curStock, keepCur, usedCur], [boxStock, keepBox, usedBox]]) {
      if (stock[k] > 0) { stock[k]--; const o = keep ? kp : us; o[k] = (o[k] || 0) + 1; return true; }
    }
    return false;
  };
  const hasStock = Object.keys(fromCur).length + Object.keys(fromBox).length > 0;
  // 1) 목표에도 그대로 있는 시설은 먼저 그 시설로 채운다 (다른 시설의 재료로 뜯기지 않게)
  const todo = placed.filter((k) => !take(k, true));
  const tail = () => {
    const leftover = {};
    for (const s of [curStock, boxStock]) for (const [k, n] of Object.entries(s)) if (n > 0) leftover[k] = (leftover[k] || 0) + n;
    return [[KEEP_CUR, keepCur], [USED_CUR, usedCur], [KEEP_BOX, keepBox], [USED_BOX, usedBox], [LEFT_CUR, leftover]];
  };
  if (sim.matMode === "base" || sim.matMode === "steps") {
    const t = {}, made = {};
    const build = (k) => { // k를 새로 만든다 (보유분 없음)
      if (F[k].recipe.length) { made[k] = (made[k] || 0) + 1; for (const m of F[k].recipe) need(m); }
      else t[k] = (t[k] || 0) + 1;
    };
    const need = (k) => { if (!take(k)) build(k); };
    for (const k of todo) build(k);
    const leafTitle = hasStock ? "더 모아야 할 기본 시설" : "필요한 기본 시설 (끝까지 전개)";
    if (sim.matMode === "base") return { groups: [[leafTitle, t, { kind: "leaf" }], ...tail()] };
    // 단계별: 기본 시설 → 낮은 단계 개조부터 순서대로
    const byStep = {};
    for (const [k, n] of Object.entries(made)) (byStep[stepOf(k)] ||= {})[k] = n;
    const steps = Object.keys(byStep).map(Number).sort((a, b) => a - b);
    return {
      groups: [
        [`1단계 · ${hasStock ? "더 모아야 할 기본 시설" : "모을 기본 시설"}`, t, { kind: "leaf" }],
        ...steps.map((s) => [`${s}단계 개조`, byStep[s], { kind: "craft" }]),
        ...tail(),
      ],
    };
  }
  const direct = {}, plain = {};
  for (const k of todo) {
    if (F[k].recipe.length) { for (const m of F[k].recipe) if (!take(m)) direct[m] = (direct[m] || 0) + 1; }
    else plain[k] = (plain[k] || 0) + 1;
  }
  return { groups: [["특수 개조 재료 (한 단계)", direct, { kind: "leaf" }], ["레시피 없는 시설 (그대로 필요)", plain, { kind: "leaf" }], ...tail()] };
}
// 단계: 기본 시설 = 1, 개조 시설 = 1 + 재료 중 가장 높은 단계
const stepMemo = {};
function stepOf(k) {
  if (stepMemo[k]) return stepMemo[k];
  return (stepMemo[k] = F[k].recipe.length ? 1 + Math.max(...F[k].recipe.map(stepOf)) : 1);
}
/* 배치도에서 고른 시설 하나: 레시피 → 재료 트리 → 처음부터 만들 때 총 재료 (1단계 / 중간 단계 / 최종 바로 이전) */
/* 이 칸(cellK)의 목표 시설을 만들 때 쓸 수 있는 보유 시설.
   현재 던전 + 현재 보관함에서, 목표 던전의 다른 칸(보관함 포함)에 그대로 놓일 시설은 미리 빼 둔다. */
function ownedStock(cellK) {
  const stock = { cur: countPlaced("cur"), box: countBox("cur") };
  for (const [k, v] of Object.entries(itemsOf("goal"))) {
    if (k === cellK) continue;
    if (stock.cur[v] > 0) stock.cur[v]--; else if (stock.box[v] > 0) stock.box[v]--;
  }
  return stock;
}
function targetSections(key, cellK) {
  const f = F[key];
  if (!f.recipe.length) {
    return `<h3>레시피</h3><p class="muted">${f.event ? "레시피 없음 (이벤트로 획득 — 도감의 획득 방법 참고)" : "레시피 없음 (기본 시설이라 그대로 모으면 돼요)"}</p>`;
  }
  let h = `<h3>목표 시설 레시피</h3>${recipeLine(key)}`;
  const deep = f.recipe.some((m) => F[m].recipe.length);
  // 총 필요 재료: 기본 시설(1단계), 중간 개조(단계별), 마지막 합성 직전 재료.
  // 가진 시설(현재 던전 + 보관)은 먼저 쓰고, 없는 것만 만든다. 단, 목표 던전의 다른 칸에
  // 그대로 남길 시설은 재료로 쓰지 않는다 (필요 재료 패널과 같은 규칙).
  const stock = ownedStock(cellK);
  const made = {}, lv = {}, usedCur = {}, usedBox = {};
  const into = { cur: usedCur, box: usedBox };
  const take = (k) => { for (const s of ["cur", "box"]) if (stock[s][k] > 0) { stock[s][k]--; into[s][k] = (into[s][k] || 0) + 1; return true; } return false; };
  const build = (k) => {
    if (!F[k].recipe.length) { lv[k] = (lv[k] || 0) + 1; return; }
    if (k !== key) made[k] = (made[k] || 0) + 1;
    for (const m of F[k].recipe) if (!take(m)) build(m);
  };
  build(key);
  const direct = {};
  for (const m of f.recipe) direct[m] = (direct[m] || 0) + 1;
  const ownedAny = Object.keys(usedCur).length + Object.keys(usedBox).length > 0;
  const byStep = {};
  for (const [k, n] of Object.entries(made)) (byStep[stepOf(k)] ||= {})[k] = n;
  const group = (title, obj, craft, cls = "") => {
    const entries = sortedCounts(obj);
    const total = entries.reduce((a, [, n]) => a + n, 0);
    const body = craft
      ? entries.map(([k, n]) => `<div class="recipe craft-row">${chip(k, n)}<span class="op">=</span>${F[k].recipe.map((m) => chip(m)).join('<span class="op">+</span>')}</div>`).join("")
      : `<div class="mat-list">${entries.map(([k, n]) => chip(k, n)).join("")}</div>`;
    return `<div class="mat-group${craft ? " craft" : ""}${cls ? " " + cls : ""}"><h4>${title} · 총 ${total}개</h4>${body}</div>`;
  };
  h += `<h3>총 필요 재료 <span class="total">${ownedAny ? "가진 시설은 빼고" : "처음부터 만들 때"}</span></h3>`;
  h += Object.keys(lv).length ? group("1단계 · 더 모아야 할 기본 시설", lv, false) : '<p class="good-msg">더 모아야 할 기본 시설은 없어요.</p>';
  for (const s of Object.keys(byStep).map(Number).sort((a, b) => a - b)) h += group(`${s}단계 · 중간 개조`, byStep[s], true);
  if (Object.keys(usedCur).length) h += group("현재 던전에 있는 걸 재료로 씀", usedCur, false, "used");
  if (Object.keys(usedBox).length) h += group("현재 보관함에 있는 걸 재료로 씀", usedBox, false, "used");
  if (deep) h += group(`최종 바로 이전 · 이것들을 합치면 ${esc(f.name)}`, direct, false, "final");
  if (deep) h += `<details class="cell-desc"><summary>재료 트리 펼치기</summary><ul class="tree"><li>${chip(key)}${treeHtml(key)}</li></ul></details>`;
  return h;
}
const LEFT_CUR = "목표에서 안 쓰는 현재 시설";
const INFO_GROUPS = new Set([KEEP_CUR, USED_CUR, KEEP_BOX, USED_BOX, LEFT_CUR]);

function renderMaterials() {
  const { groups } = materialTotals();
  const placedN = Object.keys(itemsOf("goal")).length;
  let leafH = "", craftH = "", usedH = "";
  for (const [title, obj, opt = {}] of groups) {
    const entries = sortedCounts(obj);
    if (!entries.length) continue;
    const total = entries.reduce((a, [, n]) => a + n, 0);
    const isUsed = INFO_GROUPS.has(title);
    const body = opt.kind === "craft"
      ? entries.map(([k, n]) => `<div class="recipe craft-row">${chip(k, n)}<span class="op">=</span>${F[k].recipe.map((m) => chip(m)).join('<span class="op">+</span>')}</div>`).join("")
      : `<div class="mat-list">${entries.map(([k, n]) => chip(k, n)).join("")}</div>`;
    const html = `<div class="mat-group${isUsed ? " used" : ""}${opt.kind === "craft" ? " craft" : ""}"><h4>${title} · 총 ${total}개</h4>${body}</div>`;
    if (isUsed) usedH += html; else if (opt.kind === "craft") craftH += html; else leafH += html;
  }
  let h;
  if (!placedN) {
    h = `<p class="muted">목표 던전에 원하는 배치를 놓으면, 현재 던전·보관함에 없는 것만 골라 필요한 재료를 보여줘요.${
      sim.slot === "cur" ? ' 위의 <button type="button" class="linklike" data-goto-goal>목표 던전</button>으로 가서 놓아 보세요.' : ""}</p>
      <p class="hint">처음부터 만들 때의 재료가 궁금하면 현재 던전을 비워두고 목표 던전에만 놓으면 돼요.</p>`;
  } else if (!leafH && !craftH) h = '<p class="good-msg">더 모으거나 만들 시설이 없어요.</p>' + usedH;
  else h = (leafH || '<p class="good-msg">더 모아야 할 기본 시설은 없어요. 아래 순서대로 개조만 하면 돼요.</p>') + craftH + usedH;
  const owned = ["현재 던전", Object.keys(invItems("cur")).length && "보관함"].filter(Boolean).join("·");
  const intro = placedN ? `<p class="hint">${L3(`목표 던전(보관함 포함)을 완성하려면 더 필요한 재료예요. ${owned}에 이미 있는 건 뺐어요.`, `Materials still needed to finish the goal dungeon (incl. storage). Things already in ${owned.split("·").map((x) => tt(x).toLowerCase()).join(" / ")} are left out.`, `目標ダンジョン（保管箱含む）の完成にさらに必要な素材です。${owned.split("·").map(tt).join("・")}にすでにあるものは除いています。`)}</p>` : "";
  $("#materials").innerHTML = intro + h;
}

/* palette */
function renderPalette() {
  const fav = sim.palType === "★";
  const list = FAC.filter((f) => (f.showDic || isFav(f.key)) && (fav ? isFav(f.key) : sim.palType === "전체" || f.type === sim.palType) && matches(f, sim.palQ))
    .sort((a, b) => isFav(b.key) - isFav(a.key) || byGradeName(a, b));
  $("#pal-list").innerHTML = list.map((f) => `<div class="pal-item${sim.selKey === f.key ? " sel" : ""}${isFav(f.key) ? " fav" : ""}" draggable="true" data-key="${f.key}" title="${esc(f.name)} (${tt(f.type)} ${tt(f.grade + "등급")})"><img src="${f.icon}" alt="" loading="lazy">${esc(f.name)}</div>`).join("")
    || `<p class="muted">${fav ? "즐겨찾기한 시설이 없습니다. 도감에서 ☆를 눌러 추가하세요." : "없음"}</p>`;
  const s = sim.selKey && F[sim.selKey];
  $("#pal-selected").innerHTML = s ? `<img src="${s.icon}" alt=""><span>놓을 시설: <strong>${esc(s.name)}</strong></span><button type="button" id="pal-clear">선택 해제</button>`
                                   : '<span class="muted">놓을 시설을 고르세요</span>';
}
function selectPalette(key) {
  sim.selKey = sim.selKey === key ? null : key;
  if (sim.selKey) sim.selCell = null;
  renderPalette();
  renderBoard();
}

/* share / restore */
// link carries both boards: { s: viewed slot, n: 보관함 칸 수, c: {m,p,i}, g: {m,p,i} }  (old links: {m,p})
const cleanInv = (a) => (Array.isArray(a) ? a.slice(0, INV_MAX).map((v) => (v && F[canon(v)] ? canon(v) : null)) : []);
function encodeState() {
  const pack = (slot) => {
    const o = { m: sim.boards[slot].map, p: boardLayout(slot).p };
    const i = boardInv(slot).slice(0, sim.invSize);
    if (i.some(Boolean)) o.i = i;
    return o;
  };
  const data = { s: sim.slot, n: sim.invSize, c: pack("cur"), g: pack("goal") };
  return btoa(unescape(encodeURIComponent(JSON.stringify(data)))).replace(/=+$/, "");
}
function decodeState(s) {
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(s))));
    const load = (slot, b) => {
      if (!b || !M[b.m]) return false;
      const p = {};
      for (const [k, v] of Object.entries(b.p || {})) if (F[canon(v)] && /^-?\d+,-?\d+$/.test(k)) p[k] = canon(v);
      sim.boards[slot].map = b.m;
      sim.boards[slot].layouts[b.m] = { p };
      sim.boards[slot].inv = cleanInv(b.i);
      return true;
    };
    if (Number.isInteger(d.n) && d.n >= 0 && d.n <= INV_MAX) sim.invSize = d.n;
    if (d.c || d.g) {
      const ok = [load("cur", d.c), load("goal", d.g)].some(Boolean);
      if (ok) sim.slot = SLOTS[d.s] ? d.s : "cur";
      return ok;
    }
    sim.slot = "cur";
    return load("cur", d);
  } catch (_) { return false; }
}

/* ---------- image export ---------- */
function loadImg(src) {
  return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
async function exportImage() {
  const withList = $("#img-with-list").checked;
  const L = layout();
  const cells = mapCells();
  const g = geom(96, 24);
  const pad = 32, titleH = 56, footH = 30;
  const listW = withList ? 360 : 0;
  const { groups } = sim.slot === "goal" ? materialTotals() : { groups: [] }; // 현재 던전 이미지는 배치만
  const box = invItems(sim.slot);
  const keys = new Set([...Object.values(L.p), ...Object.values(box)]);
  if (withList) for (const [, o] of groups) Object.keys(o).forEach((k) => keys.add(k));
  const imgs = {};
  await Promise.all([...keys].map(async (k) => { imgs[k] = await loadImg(icon(k)); }));

  // list layout (pre-measure)
  const lineH = 34;
  let listLines = [];
  if (withList) {
    const counts = {};
    for (const v of Object.values(L.p)) counts[v] = (counts[v] || 0) + 1;
    for (const v of Object.values(box)) counts[v] = (counts[v] || 0) + 1;
    listLines.push({ head: `배치된 시설 ${Object.values(L.p).length}개${Object.keys(box).length ? ` · 보관함 ${Object.keys(box).length}개` : ""}` });
    for (const [k, n] of sortedCounts(counts)) listLines.push({ k, n });
    for (const [title, o] of groups) {
      const e = sortedCounts(o);
      if (!e.length) continue;
      listLines.push({ head: `${title} · 총 ${e.reduce((a, [, n]) => a + n, 0)}개` });
      for (const [k, n] of e) listLines.push({ k, n });
    }
  }
  const boxN = Object.keys(box).length ? sim.invSize : 0;
  const boxH = boxN ? 40 + g.C : 0; // 판 아래 보관함 줄
  const boardH = g.height + boxH;
  const listH = listLines.length * lineH;
  const W = pad * 2 + g.width + (withList ? 32 + listW : 0);
  const H = pad + titleH + Math.max(boardH, listH) + footH + pad;
  const scale = 2;
  const cv = document.createElement("canvas");
  cv.width = W * scale; cv.height = H * scale;
  const ctx = cv.getContext("2d");
  ctx.scale(scale, scale);
  const font = (px, w = 700) => `${w} ${px}px "Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;

  ctx.fillStyle = "#e7d7b5"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#3a2a1d"; ctx.font = font(24); ctx.textBaseline = "middle";
  ctx.fillText(`${t(SLOTS[sim.slot] + " 던전")} — ${t(M[sim.map].name)}`, pad, pad + 20);

  const ox = pad, oy = pad + titleH;
  ctx.fillStyle = "#c0392b";
  for (const s of boardSegments(cells, g)) ctx.fillRect(ox + s.rect.left, oy + s.rect.top, s.rect.w, s.rect.h);
  for (let y = 2; y >= -2; y--) for (let x = g.cols - 1; x >= 0; x--) {
    const k = ck(x, y), p = g.cellPos(x, y), X = ox + p.left, Y = oy + p.top, C = g.C;
    roundRect(ctx, X, Y, C, C, 10);
    if (!cells[k]) {
      ctx.fillStyle = "#8b7a62"; ctx.fill();
      ctx.strokeStyle = "rgba(231,215,181,.35)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X + 28, Y + 28); ctx.lineTo(X + C - 28, Y + C - 28); ctx.moveTo(X + C - 28, Y + 28); ctx.lineTo(X + 28, Y + C - 28); ctx.stroke();
      continue;
    }
    const shrine = isShrine(x, y);
    ctx.fillStyle = shrine ? "rgba(63,127,196,.25)" : L.p[k] ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.35)"; ctx.fill();
    ctx.strokeStyle = shrine ? "#3f7fc4" : "#b49c70"; ctx.lineWidth = 2; ctx.stroke();
    const key = L.p[k];
    if (key) {
      if (imgs[key]) ctx.drawImage(imgs[key], X + 14, Y + 6, C - 28, C - 28);
      ctx.fillStyle = "#3a2a1d"; ctx.font = font(13); ctx.textAlign = "center";
      let name = F[key].name;
      while (ctx.measureText(name).width > C - 6 && name.length > 1) name = name.slice(0, -1);
      if (name !== F[key].name) name = name.slice(0, -1) + "…";
      ctx.fillText(name, X + C / 2, Y + C - 11);
      ctx.textAlign = "left";
    } else if (shrine) {
      ctx.fillStyle = "#3f7fc4"; ctx.font = font(26); ctx.textAlign = "center"; ctx.fillText("◇", X + C / 2, Y + C / 2); ctx.textAlign = "left";
    }
  }
  roundRect(ctx, ox + g.mawang.left, oy + g.mawang.top, g.C, g.C, 10);
  ctx.fillStyle = "#8e1d16"; ctx.fill();
  ctx.fillStyle = "#f6d6c8"; ctx.font = font(20); ctx.textAlign = "center"; ctx.fillText(t("마왕"), ox + g.mawang.left + g.C / 2, oy + g.mawang.top + g.C / 2);
  ctx.fillStyle = "#c0392b"; ctx.font = font(40);
  for (const y of M[sim.map].enter) { const p = g.gate(y); ctx.fillText("《", ox + p.left + g.C * 0.3, oy + p.top + g.C / 2); }
  ctx.textAlign = "left";
  if (boxN) {
    const by = oy + g.height + 40;
    ctx.fillStyle = "#6b5440"; ctx.font = font(16); ctx.fillText(t("보관함"), ox, by - 18);
    for (let i = 0; i < boxN; i++) {
      const X = ox + i * (g.C + g.G / 2), C = g.C, key = box["i" + i];
      roundRect(ctx, X, by, C, C, 10);
      ctx.fillStyle = key ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.3)"; ctx.fill();
      ctx.strokeStyle = "#b49c70"; ctx.lineWidth = 2; ctx.stroke();
      if (!key) continue;
      if (imgs[key]) ctx.drawImage(imgs[key], X + 14, by + 6, C - 28, C - 28);
      ctx.fillStyle = "#3a2a1d"; ctx.font = font(13); ctx.textAlign = "center";
      let name = F[key].name;
      while (ctx.measureText(name).width > C - 6 && name.length > 1) name = name.slice(0, -1);
      if (name !== F[key].name) name = name.slice(0, -1) + "…";
      ctx.fillText(name, X + C / 2, by + C - 11);
      ctx.textAlign = "left";
    }
  }

  if (withList) {
    let lx = ox + g.width + 32, ly = oy;
    for (const ln of listLines) {
      if (ln.head) { ctx.fillStyle = "#6b5440"; ctx.font = font(15); ctx.fillText(ln.head, lx, ly + lineH / 2 + 4); }
      else {
        if (imgs[ln.k]) ctx.drawImage(imgs[ln.k], lx + 4, ly + 3, 28, 28);
        ctx.fillStyle = "#3a2a1d"; ctx.font = font(15, 500); ctx.fillText(F[ln.k].name, lx + 40, ly + lineH / 2);
        ctx.font = font(15); ctx.textAlign = "right"; ctx.fillText(`×${ln.n}`, lx + listW, ly + lineH / 2); ctx.textAlign = "left";
      }
      ly += lineH;
    }
  }
  ctx.fillStyle = "#8a7558"; ctx.font = font(12, 400);
  ctx.fillText(t("던전메이커 헬퍼 (비공식 팬 도구) · 게임 데이터") + " " + $("#data-version").textContent, pad, H - pad + 4);

  cv.toBlob((blob) => {
    if (!blob) return toast("이미지를 만들지 못했어요.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dungeon-${SLOTS[sim.slot]}-${M[sim.map].name}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, "image/png");
}

function initSim() {
  const sel = $("#map-select");
  sel.innerHTML = MAPS.map((m) => `<option value="${m.key}">${esc(m.name)}</option>`).join("");
  sel.value = sim.map;
  sel.addEventListener("change", () => { sim.map = sel.value; sim.selCell = null; save(); renderMapInfo(); renderBoard(); });
  $("#slot-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-slot]");
    if (b) setSlot(b.dataset.slot);
  });
  $("#btn-copy-cur").addEventListener("click", () => {
    const cur = sim.boards.cur;
    const hasGoal = Object.keys(itemsOf("goal")).length;
    if (hasGoal && !confirm(t("목표 배치를 현재 던전 배치(보관함 포함)로 덮어쓸까요?"))) return;
    sim.boards.goal.map = cur.map;
    sim.boards.goal.layouts[cur.map] = { p: { ...boardLayout("cur").p } };
    sim.boards.goal.inv = [...boardInv("cur")];
    sim.selCell = null; save(); renderSlot();
    toast("현재 던전 배치를 불러왔어요. 여기서 고쳐 목표를 만드세요.");
  });
  $("#btn-clear").addEventListener("click", () => {
    const box = Object.keys(invItems(sim.slot)).length;
    if (!Object.keys(layout().p).length && !box) return;
    if (!confirm(LANG === "ko" ? `이 맵에 놓인 시설${box ? "과 보관함" : ""}을 모두 지울까요?` : LANG === "ja" ? `このマップの施設${box ? "と保管箱" : ""}をすべて消しますか？` : `Clear all facilities on this map${box ? " and storage" : ""}?`)) return;
    layout().p = {}; boardInv(sim.slot).length = 0; sim.selCell = null; save(); renderBoard();
  });
  $("#btn-share").addEventListener("click", async () => {
    const url = location.href.split("#")[0] + "#s=" + encodeState();
    history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url); toast("배치 링크를 복사했어요."); }
    catch (_) { prompt(t("이 링크를 복사하세요"), url); }
  });
  $("#btn-image").addEventListener("click", exportImage);

  const board = $("#board-wrap"); // 판 + 보관함 줄
  board.addEventListener("change", (e) => { if (e.target.id === "inv-size") setInvSize(Number(e.target.value)); });
  board.addEventListener("click", (e) => {
    const x = e.target.closest("[data-remove]");
    if (x) return removeCell(x.dataset.remove);
    const c = e.target.closest(".cell");
    if (c) onCellClick(c.dataset.cell);
  });
  board.addEventListener("contextmenu", (e) => {
    const c = e.target.closest(".cell.filled");
    if (!c) return;
    e.preventDefault();
    removeCell(c.dataset.cell);
  });
  board.addEventListener("dragstart", (e) => {
    const c = e.target.closest(".cell.filled");
    if (c) e.dataTransfer.setData("text/plain", "cell:" + c.dataset.cell);
  });
  board.addEventListener("dragover", (e) => {
    const c = e.target.closest(".cell:not(.locked)");
    if (!c) return;
    e.preventDefault();
    board.querySelectorAll(".drop").forEach((d) => d !== c && d.classList.remove("drop"));
    c.classList.add("drop");
  });
  board.addEventListener("dragleave", (e) => { const c = e.target.closest(".cell"); if (c && !c.contains(e.relatedTarget)) c.classList.remove("drop"); });
  board.addEventListener("drop", (e) => {
    const c = e.target.closest(".cell:not(.locked)");
    if (!c) return;
    e.preventDefault();
    const d = e.dataTransfer.getData("text/plain");
    if (d.startsWith("pal:")) place(d.slice(4), c.dataset.cell);
    else if (d.startsWith("cell:")) moveCell(d.slice(5), c.dataset.cell);
    else renderBoard();
  });
  // dragging a placed facility off the board removes it
  document.addEventListener("drop", (e) => {
    if (e.defaultPrevented) return;
    const d = e.dataTransfer && e.dataTransfer.getData("text/plain");
    if (d && d.startsWith("cell:") && !e.target.closest("#board-wrap")) { e.preventDefault(); removeCell(d.slice(5)); }
  });
  document.addEventListener("dragover", (e) => { if (!$("#tab-sim").hidden) e.preventDefault(); });

  $("#pal-search").addEventListener("input", (e) => { sim.palQ = e.target.value.trim(); renderPalette(); });
  typeChips($("#pal-types"), (t) => { sim.palType = t; renderPalette(); }, [...TYPES, "★"]);
  $("#pal-list").addEventListener("click", (e) => { const it = e.target.closest(".pal-item"); if (it) selectPalette(it.dataset.key); });
  $("#pal-list").addEventListener("dragstart", (e) => { const it = e.target.closest(".pal-item"); if (it) e.dataTransfer.setData("text/plain", "pal:" + it.dataset.key); });
  $("#pal-selected").addEventListener("click", (e) => { if (e.target.id === "pal-clear") selectPalette(sim.selKey); });

  $("#cell-panel").addEventListener("click", (e) => {
    if (e.target.id === "cell-remove") return removeCell(sim.selCell);
    if (e.target.id === "cell-dex") { showTab("dex"); return showDetail(e.target.dataset.key); }
    const c = e.target.closest(".chipf");
    if (c) { showTab("dex"); showDetail(c.dataset.key); }
  });
  $("#materials").addEventListener("click", (e) => {
    if (e.target.closest("[data-goto-goal]")) return setSlot("goal");
    const c = e.target.closest(".chipf"); if (c) { showTab("dex"); showDetail(c.dataset.key); }
  });
  document.querySelectorAll(".seg button[data-mode]").forEach((b) => b.addEventListener("click", () => {
    sim.matMode = b.dataset.mode;
    document.querySelectorAll(".seg button[data-mode]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    save(); renderMaterials();
  }));
  document.querySelectorAll(".seg button[data-mode]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.mode === sim.matMode));

  document.addEventListener("keydown", (e) => {
    if ($("#tab-sim").hidden || e.target.matches("input, select, textarea")) return;
    if (e.key === "Escape") { if (sim.selKey) selectPalette(sim.selKey); else if (sim.selCell) { sim.selCell = null; renderBoard(); } }
    if ((e.key === "Delete" || e.key === "Backspace") && sim.selCell) { e.preventDefault(); removeCell(sim.selCell); }
  });
  new ResizeObserver(() => renderBoard()).observe($("#board-wrap"));

  const matDet = $("#mat-details");
  try { if (localStorage.getItem(STORE_KEY + ":matClosed") === "1") matDet.open = false; } catch (_) { /* blocked */ }
  matDet.addEventListener("toggle", () => { try { localStorage.setItem(STORE_KEY + ":matClosed", matDet.open ? "0" : "1"); } catch (_) { /* blocked */ } });
  renderPalette();
  renderSlot();
}

/* ---------------- boot ---------------- */
(async function main() {
  i18nStart();
  // no-cache = revalidate with the server each load, so a data update is never paired with stale JSON
  const getJson = (u) => fetch(u, { cache: "no-cache" }).then((r) => r.json());
  const [fac, maps, monData, events, torture, heroes, relics, mawangs, buffs, books, equips, shop] = await Promise.all(["facilities", "maps", "monsters", "events", "torture", "heroes", "relics", "mawangs", "buffs", "books", "equips", "shop"].map((n) => getJson(`${DATA_DIR}${n}.json`)));
  FAC = fac; MAPS = maps;
  for (const f of FAC) F[f.key] = f;
  RELICS = relics;
  for (const r of RELICS) RL[r.key] = r;
  BUFFS = buffs;
  for (const b of BUFFS) { BF[b.key] = b; BN[b.name] = b.key; }
  BOOKS = books;
  for (const b of BOOKS) BK[b.key] = b;
  EQUIPS = equips;
  for (const x of EQUIPS) { EQ[x.id] = x; if (x.kind === "보옥" && x.mon) GEM_OF[x.mon] = x.id; }
  indexUnits(monData, events); // after F and RL: event search text uses facility names
  for (const m of MAPS) M[m.key] = m;
  for (const f of FAC) for (const m of new Set(f.recipe)) (USED_IN[m] ||= []).push(f.key);
  for (const k in USED_IN) USED_IN[k].sort((a, b) => byGradeName(F[a], F[b]));

  try {
    const st = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (st) {
      sim.matMode = ["steps", "base", "direct"].includes(st.matMode) && st.v === 3 ? st.matMode : "steps";
      if (Number.isInteger(st.invSize) && st.invSize >= 0 && st.invSize <= INV_MAX) sim.invSize = st.invSize;
      if (st.v >= 2 && st.boards) {
        for (const s of Object.keys(SLOTS)) {
          const b = st.boards[s];
          if (b && M[b.map]) sim.boards[s] = { map: b.map, layouts: b.layouts || {}, inv: cleanInv(b.inv) };
        }
        if (SLOTS[st.slot]) sim.slot = st.slot;
      } else if (M[st.map]) {
        // v1: a single board -> becomes 현재 던전
        sim.boards.cur = { map: st.map, layouts: st.layouts || {} };
      }
    }
  } catch (_) { /* ignore corrupt storage */ }

  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (p) {
      prefs.favs = [...new Set((p.favs || []).map(canon))].filter((k) => F[k]);
      prefs.recent = [...new Set((p.recent || []).map(canon))].filter((k) => F[k]).slice(0, RECENT_MAX);
      savePrefs(); // write back renamed (alias) keys
    }
  } catch (_) { /* ignore corrupt storage */ }

  let tab = "sim"; // 처음 열면 배치 시뮬레이터 (사용자 요청)
  const hash = location.hash.slice(1);
  if (hash.startsWith("s=") && decodeState(hash.slice(2))) { tab = "sim"; save(); }

  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  initDex();
  initSim();
  initMon();
  initHero(heroes);
  initTort(torture);
  initEv();
  initRelic();
  initMw(mawangs);
  initBuff();
  initKw();
  initBooks();
  initEquips();
  initShop(shop);
  initUnlockFilters();
  initBook();
  renderUnlockSummary();
  $("#unlock-sum").addEventListener("click", (e) => { const b = e.target.closest(".ul-go"); if (b) goUnlock(b.dataset.k, b.dataset.v); });
  if (hash.startsWith("f=") && F[canon(hash.slice(2))]) { tab = "dex"; showDetail(canon(hash.slice(2))); }
  if (hash.startsWith("m=") && MO[hash.slice(2)]) { tab = "mon"; showMon(Number(hash.slice(2))); }
  if (hash.startsWith("e=") && EV[hash.slice(2)]) { tab = "ev"; showEvent(hash.slice(2)); }
  if (hash.startsWith("t=") && TP[hash.slice(2)]) { tab = "tort"; showTort(Number(hash.slice(2))); }
  if (hash.startsWith("h=") && HE[hash.slice(2)]) { tab = "hero"; showHero(Number(hash.slice(2))); }
  if (hash.startsWith("r=") && RL[hash.slice(2)]) { tab = "relic"; showRelic(hash.slice(2)); }
  if (hash.startsWith("w=") && MW[hash.slice(2)]) { tab = "mw"; showMw(Number(hash.slice(2))); }
  if (hash.startsWith("u=") && BF[hash.slice(2)]) { tab = "buff"; showBuff(hash.slice(2)); }
  if (hash.startsWith("k=") && KW[hash.slice(2)]) { tab = "kw"; showKw(hash.slice(2)); }
  if (hash.startsWith("p=") && SHOP.items[hash.slice(2)]) { tab = "shop"; showShop(hash.slice(2)); }
  if (hash.startsWith("o=") && BK[hash.slice(2)]) { tab = "bk"; showBook(hash.slice(2)); }
  if (hash.startsWith("q=") && EQ[hash.slice(2)]) { tab = "eq"; showEquip(Number(hash.slice(2))); }
  if (hash.startsWith("c=") && BOOK_CAT[hash.slice(2)]) tab = hash.slice(2);
  let bookSel = null;
  if (hash.startsWith("b=")) {
    const [q, sel] = hash.slice(2).split("&");
    book.q = decodeURIComponent(q || "");
    $("#book-search").value = book.q;
    renderBook();
    tab = "book";
    if (sel) { const [k, v] = sel.split("="); if (SHOW[k] && v) bookSel = [k, bookId(k, decodeURIComponent(v))]; }
  }
  showTab(tab);
  if (bookSel) bookShow(...bookSel);
})();
