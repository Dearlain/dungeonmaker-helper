"use strict";
/* 던전메이커 헬퍼 — 시설 도감 + 배치 시뮬레이터 (정적 페이지, 외부 라이브러리 없음) */

const TYPES = ["전체", "전투", "함정", "기능", "성소"];
const TOKEN_LABEL = { DMG: "피해량", BV: "수치", BV2: "수치2", BV3: "수치3", SOUL: "영혼", MAX_SOUL: "최대 영혼", SOULHARVEST: "영혼 수확" };
const STORE_KEY = "dmh-v1";
const PREFS_KEY = "dmh-prefs-v1";
const RECENT_MAX = 12;

/* 즐겨찾기 · 최근 본 시설 · 보유 시설 (브라우저에 저장) */
const prefs = { favs: [], recent: [], inv: {} };
const invCount = (k) => prefs.inv[k] || 0;
function setInv(k, n) {
  n = Math.max(0, Math.min(999, n | 0));
  if (n) prefs.inv[k] = n; else delete prefs.inv[k];
  savePrefs();
  renderInventory();
  renderMaterials();
  renderPalette();
  renderDex();
  if (dex.sel === k) updateInvCtl();
}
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
    .replace(/〔([^〕]+)〕/g, '<span class="buff">$1</span>');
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
    h += `<h3>레시피</h3><p class="muted">레시피 없음 (기본 시설)</p>`;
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
function showTab(name) {
  document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
  $("#tab-dex").hidden = name !== "dex";
  $("#tab-sim").hidden = name !== "sim";
  if (name === "sim") renderBoard();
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
    && (!dex.favOnly || isFav(f.key)) && matches(f, dex.q)).sort(byGradeName);
  $("#dex-count").textContent = `${list.length}개`;
  $("#dex-grid").innerHTML = list.map((f) => `<div class="card${f.key === dex.sel ? " active" : ""}" data-key="${f.key}" title="${esc(f.name)}">
      <span class="gr">${f.grade}등급${f.recipe.length ? ' · <span class="rc">조합</span>' : ""}</span>
      <button type="button" class="star${isFav(f.key) ? " on" : ""}" data-star="${f.key}" aria-label="즐겨찾기" aria-pressed="${isFav(f.key)}">${isFav(f.key) ? "★" : "☆"}</button>
      <img src="${f.icon}" alt="" loading="lazy"><div class="nm">${esc(f.name)}</div>${invCount(f.key) ? `<span class="inv-n">보유 ${invCount(f.key)}</span>` : ""}</div>`).join("")
    || `<p class="muted">${dex.favOnly && !prefs.favs.length ? "즐겨찾기한 시설이 없습니다." : "검색 결과가 없습니다."}</p>`;
}
function updateFavBtn() {
  const b = $("#dex-fav-btn");
  if (!b) return;
  const on = isFav(dex.sel);
  b.textContent = on ? "★ 즐겨찾기됨" : "☆ 즐겨찾기";
  b.setAttribute("aria-pressed", on);
}
function showDetail(key, scroll) {
  dex.sel = key;
  pushRecent(key);
  renderQuick();
  const f = F[key];
  $("#dex-detail").innerHTML = `<div class="head"><img src="${f.icon}" alt=""><div><h2>${esc(f.name)}</h2>${badges(f)}
      <div class="dex-ctl"><button type="button" id="dex-fav-btn" class="fav-btn"></button><span id="dex-inv" class="dex-inv"></span></div></div></div>
    <div class="desc">${renderDesc(f.desc)}</div>
    ${recipeSections(key)}
    <p style="margin-top:18px"><button type="button" id="dex-to-sim">배치판에 놓기</button></p>`;
  updateFavBtn();
  updateInvCtl();
  document.querySelectorAll("#dex-grid .card").forEach((c) => c.classList.toggle("active", c.dataset.key === key));
  history.replaceState(null, "", "#f=" + key);
  if (scroll && window.innerWidth <= 1000) $("#dex-detail").scrollIntoView({ behavior: "smooth", block: "start" });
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
  $("#dex-detail").addEventListener("click", (e) => {
    if (e.target.id === "dex-fav-btn") return toggleFav(dex.sel);
    const s = e.target.closest("[data-inv]");
    if (s) return setInv(s.dataset.inv, invCount(s.dataset.inv) + Number(s.dataset.d));
    const c = e.target.closest(".chipf");
    if (c) return showDetail(c.dataset.key);
    if (e.target.id === "dex-to-sim") { selectPalette(dex.sel); showTab("sim"); }
  });
  renderDex();
}

/* ================= 배치 시뮬레이터 ================= */
const sim = { map: "eNone", layouts: {}, matMode: "base", selKey: null, selCell: null, palQ: "", palType: "전체" };

const ck = (x, y) => `${x},${y}`;
const parseCk = (s) => s.split(",").map(Number);
function layout() {
  const L = (sim.layouts[sim.map] ||= { p: {} });
  // drop placements on cells this map doesn't have (e.g. saved by an older version)
  const valid = new Set(M[sim.map].cells.map((c) => ck(c.x, c.y)));
  for (const k of Object.keys(L.p)) if (!valid.has(k) || !F[L.p[k]]) delete L.p[k];
  // own: cells whose facility is already built (excluded from material totals)
  L.own = (L.own || []).filter((k) => L.p[k]);
  return L;
}
const isOwned = (k) => layout().own.includes(k);
function toggleOwned(k) {
  const L = layout();
  if (!L.p[k]) return;
  L.own = L.own.includes(k) ? L.own.filter((x) => x !== k) : [...L.own, k];
  save(); renderBoard();
}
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
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ map: sim.map, layouts: sim.layouts, matMode: sim.matMode })); } catch (_) { /* storage full or blocked */ }
}

/* geometry: column 0 = 마왕, 1..5 = x 4..0, 6 = 입구 ; row 0..4 = y 2..-2 */
function geom(C, G) {
  const colLeft = (col) => col * (C + G);
  return {
    C, G,
    cellPos: (x, y) => ({ left: colLeft(5 - x), top: (2 - y) * (C + G) }),
    mawang: { left: 0, top: 2 * (C + G) },
    gate: (y) => ({ left: colLeft(6), top: (2 - y) * (C + G) }),
    width: colLeft(6) + C * 0.6,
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
  // board width = 6*(C+G) + 0.6C with G = C/4  ->  8.1C
  const C = Math.max(26, Math.min(96, Math.floor(avail / 8.1)));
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
  for (let y = 2; y >= -2; y--) for (let x = 4; x >= 0; x--) {
    const k = ck(x, y);
    const p = g.cellPos(x, y);
    const c = cells[k];
    const style = `left:${p.left}px;top:${p.top}px`;
    if (!c) {
      h += `<div class="cell locked" data-cell="${k}" style="${style}"></div>`;
      continue;
    }
    const key = L.p[k];
    const cls = ["cell", isShrine(x, y) ? "shrine" : "", key ? "filled" : "", key && L.own.includes(k) ? "owned" : "", sim.selCell === k ? "sel" : ""].filter(Boolean).join(" ");
    const own = key && L.own.includes(k);
    const inner = key ? `<img src="${icon(key)}" alt=""><div class="nm">${esc(F[key].name)}</div>`
      + (own ? '<span class="own-badge" title="보유 중 (재료 계산 제외)">✓</span>' : "")
      + (sim.selCell === k
        ? `<button type="button" class="cell-x" data-remove="${k}" aria-label="${esc(F[key].name)} 빼기">×</button>`
          + `<button type="button" class="cell-own${own ? " on" : ""}" data-own="${k}" aria-pressed="${own}" aria-label="보유 표시">${own ? "✓ 보유" : "보유?"}</button>`
        : "")
      : '<span class="empty">+</span>';
    h += `<div class="${cls}" data-cell="${k}" style="${style}" ${key ? `draggable="true" title="${esc(F[key].name)}"` : ""}>${inner}</div>`;
  }
  h += `<div class="mawang" style="left:${g.mawang.left}px;top:${g.mawang.top}px;width:${C}px;height:${C}px">마왕</div>`;
  for (const y of m.enter) { const p = g.gate(y); h += `<div class="gate" style="left:${p.left}px;top:${p.top}px;width:${C * 0.6}px;height:${C}px" title="입구">《</div>`; }
  board.innerHTML = h;
  renderCellPanel();
  renderMaterials();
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
  const [x, y] = parseCk(cellK);
  if (isShrine(x, y) && (f.type === "전투" || f.type === "함정")) return "신단 칸에는 전투·함정 시설을 놓을 수 없어요.";
  if (f.unique) {
    const L = layout();
    for (const [k, v] of Object.entries(L.p)) if (v === key && k !== cellK && k !== ignoreCell) return `${f.name}은(는) 고유 시설이라 하나만 놓을 수 있어요.`;
  }
  return null;
}
function place(key, cellK) {
  const err = canPlace(key, cellK);
  if (err) return toast(err);
  const L = layout();
  if (L.p[cellK] !== key) L.own = L.own.filter((x) => x !== cellK); // new facility: not built yet
  L.p[cellK] = key;
  save(); renderBoard();
}
function moveCell(from, to) {
  const L = layout();
  const a = L.p[from], b = L.p[to];
  if (from === to || !a) return;
  const e1 = canPlace(a, to, from) || (b ? canPlace(b, from, to) : null);
  if (e1) return toast(e1);
  if (b) L.p[from] = b; else delete L.p[from];
  L.p[to] = a;
  // owned flags travel with their facility
  const oa = L.own.includes(from), ob = L.own.includes(to);
  L.own = L.own.filter((x) => x !== from && x !== to);
  if (oa) L.own.push(to);
  if (ob && b) L.own.push(from);
  if (sim.selCell === from) sim.selCell = to;
  save(); renderBoard();
}
function removeCell(k) {
  const L = layout();
  delete L.p[k];
  L.own = L.own.filter((x) => x !== k);
  if (sim.selCell === k) sim.selCell = null;
  save(); renderBoard();
}

function onCellClick(k) {
  const cells = mapCells();
  const L = layout();
  if (!cells[k]) return;
  if (sim.selKey) return place(sim.selKey, k);
  sim.selCell = L.p[k] && sim.selCell !== k ? k : null;
  renderBoard();
}

function renderCellPanel() {
  const el = $("#cell-panel");
  const L = layout();
  const k = sim.selCell;
  if (k && L.p[k]) {
    const f = F[L.p[k]];
    const own = isOwned(k);
    el.innerHTML = `<div class="panel-head"><h2>선택한 칸</h2><div><button type="button" id="cell-own" aria-pressed="${own}">${own ? "✓ 보유 중" : "보유 표시"}</button> <button type="button" id="cell-remove">제거</button> <button type="button" id="cell-dex">도감에서 보기</button></div></div>
      <p class="hint">${own ? "이미 만든 시설로 표시되어 필요 재료 합산에서 빠져 있어요." : "이미 만든 시설이면 \"보유 표시\"를 눌러 필요 재료 합산에서 빼세요."}</p>
      <div class="head" style="display:flex;gap:10px;align-items:center"><img src="${f.icon}" alt="" style="width:56px;height:56px"><div><strong>${esc(f.name)}</strong>${badges(f)}</div></div>
      <div class="desc">${renderDesc(f.desc)}</div>${recipeSections(f.key)}`;
    return;
  }
  const counts = {};
  for (const v of Object.values(L.p)) counts[v] = (counts[v] || 0) + 1;
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  const open = Object.keys(mapCells()).length;
  const owned = L.own.length;
  el.innerHTML = `<div class="panel-head"><h2>배치된 시설</h2><span class="total">${n} / ${open}칸${owned ? ` · 보유 ${owned}` : ""}</span></div>` +
    (n ? `<div class="mat-list">${sortedCounts(counts).map(([kk, c]) => chip(kk, c)).join("")}</div><p class="hint">칸에 놓인 시설을 누르면 레시피와 재료 트리를 볼 수 있어요.</p>`
       : '<p class="muted">아직 놓인 시설이 없습니다.</p>');
}

/* 필요 재료 계산. 보유 시설(prefs.inv)이 있으면 그 시설을 먼저 쓰고, 없을 때만 레시피로 내려간다.
   그래서 중간 단계 시설을 갖고 있으면 그 아래 재료는 필요 없어진다. */
function materialTotals() {
  const L = layout();
  const placed = Object.entries(L.p).filter(([k]) => !L.own.includes(k)).map(([, v]) => v)
    .sort((a, b) => F[b].grade - F[a].grade); // 상위 시설부터 보유분을 쓴다
  const stock = { ...prefs.inv };
  const used = {};
  const take = (k) => {
    if (stock[k] > 0) { stock[k]--; used[k] = (used[k] || 0) + 1; return true; }
    return false;
  };
  const hasInv = Object.keys(prefs.inv).length > 0;
  const usedGroup = ["보유분에서 사용", used];
  if (sim.matMode === "base") {
    const t = {};
    const need = (k) => {
      if (take(k)) return;
      if (F[k].recipe.length) for (const m of F[k].recipe) need(m);
      else t[k] = (t[k] || 0) + 1;
    };
    for (const k of placed) need(k);
    return { groups: [[hasInv ? "더 모아야 할 기본 시설 (보유분 제외)" : "필요한 기본 시설 (끝까지 전개)", t], usedGroup] };
  }
  const direct = {}, plain = {};
  for (const k of placed) {
    if (take(k)) continue;
    if (F[k].recipe.length) { for (const m of F[k].recipe) if (!take(m)) direct[m] = (direct[m] || 0) + 1; }
    else plain[k] = (plain[k] || 0) + 1;
  }
  return { groups: [["특수 개조 재료 (한 단계)", direct], ["레시피 없는 시설 (그대로 필요)", plain], usedGroup] };
}

/* 보유 시설 패널 */
const invUi = { q: "" };
function stepper(k) {
  const n = invCount(k);
  return `<span class="stepper"><button type="button" data-inv="${k}" data-d="-1" aria-label="${esc(F[k].name)} 하나 빼기" ${n ? "" : "disabled"}>−</button><span class="n">${n}</span><button type="button" data-inv="${k}" data-d="1" aria-label="${esc(F[k].name)} 하나 더하기">+</button></span>`;
}
function invRow(k) {
  const f = F[k];
  return `<div class="inv-row${invCount(k) ? " has" : ""}"><span class="chipf" data-key="${k}"><img src="${f.icon}" alt="">${esc(f.name)}</span>${stepper(k)}</div>`;
}
function renderInventory() {
  const el = $("#inventory");
  if (!el) return;
  const owned = Object.keys(prefs.inv).map((k) => F[k]).sort(byGradeName).map((f) => f.key);
  const total = owned.reduce((a, k) => a + invCount(k), 0);
  $("#inv-total").textContent = owned.length ? `${owned.length}종 ${total}개` : "";
  $("#inv-reset").hidden = !owned.length;
  let h = owned.length ? `<div class="inv-list">${owned.map(invRow).join("")}</div>` : '<p class="muted">아직 입력한 보유 시설이 없어요. 아래에서 검색해 추가하세요.</p>';
  if (invUi.q) {
    const res = FAC.filter((f) => (f.showDic || invCount(f.key)) && matches(f, invUi.q) && !invCount(f.key)).sort(byGradeName).slice(0, 24);
    h += `<h4 class="inv-sub">검색 결과</h4>` + (res.length ? `<div class="inv-list">${res.map((f) => invRow(f.key)).join("")}</div>` : '<p class="muted">없음</p>');
  }
  el.innerHTML = h;
}
function updateInvCtl() {
  const el = $("#dex-inv");
  if (el && dex.sel) el.innerHTML = `보유 ${stepper(dex.sel)}`;
}
function renderMaterials() {
  const { groups } = materialTotals();
  const L = layout();
  const placedN = Object.keys(L.p).length;
  let need = "", usedH = "";
  for (const [title, obj] of groups) {
    const entries = sortedCounts(obj);
    if (!entries.length) continue;
    const total = entries.reduce((a, [, n]) => a + n, 0);
    const html = `<div class="mat-group${title === "보유분에서 사용" ? " used" : ""}"><h4>${title} · 총 ${total}개</h4><div class="mat-list">${entries.map(([k, n]) => chip(k, n)).join("")}</div></div>`;
    if (title === "보유분에서 사용") usedH = html; else need += html;
  }
  let h;
  if (!placedN) h = '<p class="muted">시설을 놓으면 필요한 재료가 자동으로 합산됩니다.</p>';
  else h = (need || '<p class="good-msg">더 모아야 할 재료가 없어요. 바로 만들 수 있어요!</p>') + usedH;
  const owned = L.own.length;
  if (owned) h = `<p class="hint">✓ 보유 표시한 칸 ${owned}개는 계산에서 뺐어요.</p>` + h;
  $("#materials").innerHTML = h;
}

/* palette */
function renderPalette() {
  const fav = sim.palType === "★";
  const list = FAC.filter((f) => (f.showDic || isFav(f.key)) && (fav ? isFav(f.key) : sim.palType === "전체" || f.type === sim.palType) && matches(f, sim.palQ))
    .sort((a, b) => isFav(b.key) - isFav(a.key) || byGradeName(a, b));
  $("#pal-list").innerHTML = list.map((f) => `<div class="pal-item${sim.selKey === f.key ? " sel" : ""}${isFav(f.key) ? " fav" : ""}" draggable="true" data-key="${f.key}" title="${esc(f.name)} (${f.type} ${f.grade}등급)"><img src="${f.icon}" alt="" loading="lazy">${esc(f.name)}${invCount(f.key) ? `<span class="inv-n">보유 ${invCount(f.key)}</span>` : ""}</div>`).join("")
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
function encodeState() {
  const L = layout();
  const data = { m: sim.map, p: L.p, o: L.own };
  return btoa(unescape(encodeURIComponent(JSON.stringify(data)))).replace(/=+$/, "");
}
function decodeState(s) {
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(s))));
    if (!M[d.m]) return false;
    const p = {};
    for (const [k, v] of Object.entries(d.p || {})) if (F[v] && /^-?\d+,-?\d+$/.test(k)) p[k] = v;
    sim.map = d.m;
    sim.layouts[d.m] = { p, own: Array.isArray(d.o) ? d.o.filter((k) => p[k]) : [] };
    return true;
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
  const { groups } = materialTotals();
  const keys = new Set(Object.values(L.p));
  if (withList) for (const [, o] of groups) Object.keys(o).forEach((k) => keys.add(k));
  const imgs = {};
  await Promise.all([...keys].map(async (k) => { imgs[k] = await loadImg(icon(k)); }));

  // list layout (pre-measure)
  const lineH = 34;
  let listLines = [];
  if (withList) {
    const counts = {};
    for (const v of Object.values(L.p)) counts[v] = (counts[v] || 0) + 1;
    listLines.push({ head: `배치된 시설 ${Object.values(L.p).length}개${L.own.length ? ` (✓ 보유 ${L.own.length}개는 재료에서 제외)` : ""}` });
    for (const [k, n] of sortedCounts(counts)) listLines.push({ k, n });
    for (const [title, o] of groups) {
      const e = sortedCounts(o);
      if (!e.length) continue;
      listLines.push({ head: `${title} · 총 ${e.reduce((a, [, n]) => a + n, 0)}개` });
      for (const [k, n] of e) listLines.push({ k, n });
    }
  }
  const boardH = g.height;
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
  ctx.fillText(`던전 배치 — ${M[sim.map].name}`, pad, pad + 20);

  const ox = pad, oy = pad + titleH;
  ctx.fillStyle = "#c0392b";
  for (const s of boardSegments(cells, g)) ctx.fillRect(ox + s.rect.left, oy + s.rect.top, s.rect.w, s.rect.h);
  for (let y = 2; y >= -2; y--) for (let x = 4; x >= 0; x--) {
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
      if (L.own.includes(k)) {
        ctx.beginPath(); ctx.arc(X + C - 14, Y + 14, 12, 0, Math.PI * 2);
        ctx.fillStyle = "#2e8b57"; ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = font(15); ctx.fillText("✓", X + C - 14, Y + 15);
      }
      ctx.textAlign = "left";
    } else if (shrine) {
      ctx.fillStyle = "#3f7fc4"; ctx.font = font(26); ctx.textAlign = "center"; ctx.fillText("◇", X + C / 2, Y + C / 2); ctx.textAlign = "left";
    }
  }
  roundRect(ctx, ox + g.mawang.left, oy + g.mawang.top, g.C, g.C, 10);
  ctx.fillStyle = "#8e1d16"; ctx.fill();
  ctx.fillStyle = "#f6d6c8"; ctx.font = font(20); ctx.textAlign = "center"; ctx.fillText("마왕", ox + g.mawang.left + g.C / 2, oy + g.mawang.top + g.C / 2);
  ctx.fillStyle = "#c0392b"; ctx.font = font(40);
  for (const y of M[sim.map].enter) { const p = g.gate(y); ctx.fillText("《", ox + p.left + g.C * 0.3, oy + p.top + g.C / 2); }
  ctx.textAlign = "left";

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
  ctx.fillText("던전메이커 헬퍼 (비공식 팬 도구) · 게임 데이터 " + $("#data-version").textContent, pad, H - pad + 4);

  cv.toBlob((blob) => {
    if (!blob) return toast("이미지를 만들지 못했어요.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dungeon-${M[sim.map].name}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, "image/png");
}

function initSim() {
  const sel = $("#map-select");
  sel.innerHTML = MAPS.map((m) => `<option value="${m.key}">${esc(m.name)}</option>`).join("");
  sel.value = sim.map;
  sel.addEventListener("change", () => { sim.map = sel.value; sim.selCell = null; save(); renderMapInfo(); renderBoard(); });
  $("#btn-clear").addEventListener("click", () => {
    if (!Object.keys(layout().p).length) return;
    if (!confirm("이 맵에 놓인 시설을 모두 지울까요?")) return;
    const L = layout(); L.p = {}; L.own = []; sim.selCell = null; save(); renderBoard();
  });
  $("#btn-share").addEventListener("click", async () => {
    const url = location.href.split("#")[0] + "#s=" + encodeState();
    history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url); toast("배치 링크를 복사했어요."); }
    catch (_) { prompt("이 링크를 복사하세요", url); }
  });
  $("#btn-image").addEventListener("click", exportImage);

  const board = $("#board");
  board.addEventListener("click", (e) => {
    const x = e.target.closest("[data-remove]");
    if (x) return removeCell(x.dataset.remove);
    const o = e.target.closest("[data-own]");
    if (o) return toggleOwned(o.dataset.own);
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
    if (d && d.startsWith("cell:") && !e.target.closest("#board")) { e.preventDefault(); removeCell(d.slice(5)); }
  });
  document.addEventListener("dragover", (e) => { if (!$("#tab-sim").hidden) e.preventDefault(); });

  $("#pal-search").addEventListener("input", (e) => { sim.palQ = e.target.value.trim(); renderPalette(); });
  typeChips($("#pal-types"), (t) => { sim.palType = t; renderPalette(); }, [...TYPES, "★"]);
  $("#pal-list").addEventListener("click", (e) => { const it = e.target.closest(".pal-item"); if (it) selectPalette(it.dataset.key); });
  $("#pal-list").addEventListener("dragstart", (e) => { const it = e.target.closest(".pal-item"); if (it) e.dataTransfer.setData("text/plain", "pal:" + it.dataset.key); });
  $("#pal-selected").addEventListener("click", (e) => { if (e.target.id === "pal-clear") selectPalette(sim.selKey); });

  $("#cell-panel").addEventListener("click", (e) => {
    if (e.target.id === "cell-remove") return removeCell(sim.selCell);
    if (e.target.id === "cell-own") return toggleOwned(sim.selCell);
    if (e.target.id === "cell-dex") { const k = layout().p[sim.selCell]; showTab("dex"); return showDetail(k); }
    const c = e.target.closest(".chipf");
    if (c) { showTab("dex"); showDetail(c.dataset.key); }
  });
  $("#materials").addEventListener("click", (e) => { const c = e.target.closest(".chipf"); if (c) { showTab("dex"); showDetail(c.dataset.key); } });
  document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => {
    sim.matMode = b.dataset.mode;
    document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    save(); renderMaterials();
  }));
  document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.mode === sim.matMode));

  document.addEventListener("keydown", (e) => {
    if ($("#tab-sim").hidden || e.target.matches("input, select, textarea")) return;
    if (e.key === "Escape") { if (sim.selKey) selectPalette(sim.selKey); else if (sim.selCell) { sim.selCell = null; renderBoard(); } }
    if ((e.key === "Delete" || e.key === "Backspace") && sim.selCell) { e.preventDefault(); removeCell(sim.selCell); }
  });
  new ResizeObserver(() => renderBoard()).observe($("#board-wrap"));

  $("#inv-search").addEventListener("input", (e) => { invUi.q = e.target.value.trim(); renderInventory(); });
  $("#inventory").addEventListener("click", (e) => {
    const s = e.target.closest("[data-inv]");
    if (s) return setInv(s.dataset.inv, invCount(s.dataset.inv) + Number(s.dataset.d));
    const c = e.target.closest(".chipf");
    if (c) { showTab("dex"); showDetail(c.dataset.key); }
  });
  $("#inv-reset").addEventListener("click", () => {
    if (!confirm("입력한 보유 시설을 모두 지울까요?")) return;
    prefs.inv = {}; savePrefs(); renderInventory(); renderMaterials(); renderPalette();
  });
  renderInventory();

  if (matchMedia("(pointer: coarse)").matches) {
    $("#sim-hint").textContent = "시설 목록에서 시설을 고른 뒤 칸을 누르세요. 놓인 시설을 누르면 정보가 나오고, 모서리의 ×로 뺄 수 있어요.";
  } else {
    $("#sim-hint").textContent = "시설 목록에서 시설을 고른 뒤 칸을 누르거나 끌어다 놓으세요. 놓인 시설을 누르면 정보와 ×(빼기)가 나오고, 끌면 이동합니다. 우클릭해도 빠져요.";
  }
  renderMapInfo();
  renderPalette();
}

/* ---------------- boot ---------------- */
(async function main() {
  const [fac, maps] = await Promise.all([fetch("data/facilities.json").then((r) => r.json()), fetch("data/maps.json").then((r) => r.json())]);
  FAC = fac; MAPS = maps;
  for (const f of FAC) F[f.key] = f;
  for (const m of MAPS) M[m.key] = m;
  for (const f of FAC) for (const m of new Set(f.recipe)) (USED_IN[m] ||= []).push(f.key);
  for (const k in USED_IN) USED_IN[k].sort((a, b) => byGradeName(F[a], F[b]));

  try {
    const st = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (st && M[st.map]) { sim.map = st.map; sim.layouts = st.layouts || {}; sim.matMode = st.matMode === "direct" ? "direct" : "base"; }
  } catch (_) { /* ignore corrupt storage */ }

  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (p) {
      for (const [k, n] of Object.entries(p.inv || {})) if (F[k] && n > 0) prefs.inv[k] = Math.min(999, n | 0);
      prefs.favs = (p.favs || []).filter((k) => F[k]);
      prefs.recent = (p.recent || []).filter((k) => F[k]).slice(0, RECENT_MAX);
    }
  } catch (_) { /* ignore corrupt storage */ }

  let tab = "dex";
  const hash = location.hash.slice(1);
  if (hash.startsWith("s=") && decodeState(hash.slice(2))) { tab = "sim"; save(); }

  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
  initDex();
  initSim();
  if (hash.startsWith("f=") && F[hash.slice(2)]) showDetail(hash.slice(2));
  showTab(tab);
})();
