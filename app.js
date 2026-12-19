"use strict";
/* Manu's Nakshatra PWA — profile/journal/chat live only in localStorage.
   Chart + AI calls go to the owner's cotax backend; no keys in this code. */
const API = "https://cotax.tail0f1e05.ts.net/nakshatra/api";
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d=null){ try{ const v = localStorage.getItem("nk_"+k); return v ? JSON.parse(v) : d; }catch{ return d; } },
  set(k, v){ try{ localStorage.setItem("nk_"+k, JSON.stringify(v)); }catch{} },
  del(k){ try{ localStorage.removeItem("nk_"+k); }catch{} }
};
const field = (form, name) => form.elements.namedItem(name);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FOCUS = ["Products & career","Money","Health & energy","Relationships","Spiritual practice","Family","Learning"];
const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const ABBR = {Lagna:"La",Sun:"Su",Moon:"Mo",Mars:"Ma",Mercury:"Me",Jupiter:"Ju",Venus:"Ve",Saturn:"Sa",Rahu:"Ra",Ketu:"Ke"};
let profile = store.get("profile");
let settings = store.get("settings", {ayanamsa:"lahiri",nodeType:"mean",dashaYearDays:365.25,topocentric:false});
let charts = store.get("chartsCache");
let lastFailed = null;

/* ---------- theme ---------- */
function applyTheme(t){ document.documentElement.dataset.theme = t; store.set("theme", t); }
applyTheme(store.get("theme","dark"));
$("#theme-toggle").addEventListener("click", () =>
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

/* ---------- navigation ---------- */
const SCREENS = ["onboard","today","ask","deep","panchang","tarot","numbers","journal"];
function show(name){
  if (!profile && name !== "onboard") name = "onboard";
  SCREENS.forEach(s => $("#screen-"+s).hidden = s !== name);
  $$(".tabbar button").forEach(b => b.setAttribute("aria-current", b.dataset.nav === name ? "page" : "false"));
  window.scrollTo({top:0});
  if (name === "today") loadToday();
  if (name === "ask") renderChat();
  if (name === "panchang") renderPanchang();
  if (name === "numbers") renderNumbers();
  if (name === "journal") renderJournal();
  if (name === "deep" && charts) renderDeep();
}
$$(".tabbar button").forEach(b => b.addEventListener("click", () => show(b.dataset.nav)));

/* ---------- profile / onboarding ---------- */
const focusBox = $("#focus-areas");
FOCUS.forEach(f => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "chip"; b.textContent = f; b.setAttribute("aria-pressed","false");
  b.addEventListener("click", () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"));
  focusBox.appendChild(b);
});
$("#sample-fill").addEventListener("click", () => {
  const f = $("#profile-form");
  field(f,"name").value = "Sample"; field(f,"birthDate").value = "2000-01-01"; field(f,"birthTime").value = "06:00";
  field(f,"birthPlace").value = "Bengaluru, India"; field(f,"lat").value = "12.9716"; field(f,"lon").value = "77.5946";
  field(f,"timezone").value = "Asia/Calcutta";
});
$("#profile-form").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target, err = $("#form-error");
  const lat = parseFloat(field(f,"lat").value), lon = parseFloat(field(f,"lon").value);
  if (!field(f,"name").value.trim() || !field(f,"birthDate").value || Number.isNaN(lat) || Number.isNaN(lon)) {
    err.textContent = "Please add your name, birth date and birth-place coordinates (latitude/longitude).";
    err.hidden = false; return;
  }
  err.hidden = true;
  profile = {
    name: field(f,"name").value.trim(), birthDate: field(f,"birthDate").value,
    birthTime: field(f,"timeKnown").checked ? (field(f,"birthTime").value || "06:00") : "06:00",
    timeKnown: field(f,"timeKnown").checked, birthPlace: field(f,"birthPlace").value.trim(),
    lat, lon, timezone: field(f,"timezone").value.trim() || "Asia/Calcutta",
    language: field(f,"language").value,
    focusAreas: $$("#focus-areas .chip[aria-pressed='true']").map(c => c.textContent)
  };
  store.set("profile", profile);
  charts = null; store.del("chartsCache"); store.del("greeting");
  show("today");
});
function profileSummary(){
  if (!profile) return "";
  let s = `Name: ${profile.name}. Focus areas: ${(profile.focusAreas||[]).join(", ") || "general"}.`;
  if (charts?.lagna) s += ` Lagna ${charts.lagna.sign} ${charts.lagna.degreeInSign?.toFixed?.(1)}°, Moon ${charts.grahas?.Moon?.sign} ${charts.grahas?.Moon?.nakshatra} pada ${charts.grahas?.Moon?.pada}, Sun ${charts.grahas?.Sun?.sign}.`;
  const cur = charts?.vimshottari?.current;
  if (cur) s += ` Current dasha ${cur.mahadasha?.lord}/${cur.antardasha?.lord}.`;
  return s;
}
function journalSummary(){
  const j = store.get("journal", []);
  return j.slice(-3).map(e => `${e.date}: mood ${e.mood ?? "-"}, energy ${e.energy ?? "-"} ${e.note||""}`).join(" | ").slice(0, 800);
}
function todayKey(){
  return new Intl.DateTimeFormat("en-CA",{timeZone:profile?.timezone||"Asia/Calcutta"}).format(new Date());
}

/* ---------- API ---------- */
async function apiPost(path, body, timeoutMs = 60000){
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try{
    const r = await fetch(API + path, {method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify(body), signal: ctl.signal});
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || ("HTTP " + r.status)); e.status = r.status; throw e; }
    return data;
  } finally { clearTimeout(t); }
}
function chatContext(){
  return {profileSummary: profileSummary(), todaySummary: `Date ${todayKey()}.`,
          journalSummary: journalSummary(), language: profile?.language || "English"};
}

/* ---------- Today ---------- */
let greetingText = "";
async function loadToday(force = false){
  $("#today-date").textContent = new Intl.DateTimeFormat("en-IN",
    {weekday:"long", day:"numeric", month:"long", year:"numeric", timeZone: profile?.timezone || "Asia/Calcutta"}).format(new Date());
  renderPanchangInto($("#today-panchang"), true);
  const cached = store.get("greeting");
  if (!force && cached?.date === todayKey()) { setGreeting(cached.text); return; }
  $("#greeting").innerHTML = '<div class="skeleton"></div><div class="skeleton short"></div>';
  try{
    const d = await apiPost("/chat", {mode:"greeting", messages:[], context: chatContext()});
    setGreeting(d.reply); store.set("greeting", {date: todayKey(), text: d.reply});
  }catch(e){
    $("#greeting").innerHTML = `<p>${e.status === 429
      ? "Your guide is resting — today's message limit is reached. Your chart and journal still work."
      : "The guide could not be reached just now. Check your connection and tap New greeting."}</p>`;
  }
}
function setGreeting(text){
  greetingText = text || "";
  $("#greeting").innerHTML = `<p>${esc(greetingText)}</p>`;
  const chips = ["What should I focus on today?","How is my career timing?","One practice for this evening?"];
  $("#greeting-chips").innerHTML = "";
  chips.forEach(c => {
    const b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.textContent = c;
    b.addEventListener("click", () => { show("ask"); sendChat(c); });
    $("#greeting-chips").appendChild(b);
  });
}
$("#greeting-refresh").addEventListener("click", () => loadToday(true));
$("#greeting-listen").addEventListener("click", e => speak(greetingText, e.target));
$("#checkin-save").addEventListener("click", () => {
  saveJournalEntry({mood:+$("#checkin-mood").value || null, energy:+$("#checkin-energy").value || null,
                    note: $("#checkin-note").value.trim(), gratitude:""});
  $("#checkin-status").textContent = "Saved. The guide will read it tomorrow.";
});

/* ---------- speech ---------- */
function speak(text, btn){
  if (!("speechSynthesis" in window) || !text) { if (btn) btn.textContent = "Voice not supported here"; return; }
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); if (btn) btn.textContent = "Listen"; return; }
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.92;
  u.lang = profile?.language === "Hindi" ? "hi-IN" : profile?.language === "Tamil" ? "ta-IN" : "en-IN";
  u.onend = () => { if (btn) btn.textContent = "Listen"; };
  if (btn) btn.textContent = "Stop";
  speechSynthesis.speak(u);
}

/* ---------- Ask chat ---------- */
function getChat(){ return store.get("chat", []); }
function renderChat(){
  const log = $("#chat-log"); const msgs = getChat();
  log.innerHTML = msgs.length ? "" : '<p class="muted">No messages yet. Ask your first question below — or tap a chip on Today.</p>';
  msgs.forEach(m => {
    const div = document.createElement("div");
    div.className = "msg " + (m.role === "user" ? "user" : "guide");
    div.textContent = m.content;
    if (m.role !== "user") {
      const row = document.createElement("div"); row.className = "msg-actions";
      const b = document.createElement("button"); b.className = "ghost-btn"; b.type = "button"; b.textContent = "Listen";
      b.addEventListener("click", () => speak(m.content, b));
      row.appendChild(b); div.appendChild(row);
    }
    log.appendChild(div);
  });
  log.lastElementChild?.scrollIntoView({block:"end"});
}
async function sendChat(text){
  text = (text || "").trim(); if (!text) return;
  const msgs = getChat(); msgs.push({role:"user", content:text}); store.set("chat", msgs);
  renderChat();
  const status = $("#chat-status"), sendBtn = $("#chat-send");
  status.textContent = "Your guide is thinking…"; sendBtn.disabled = true; $("#chat-retry").hidden = true;
  try{
    const history = msgs.slice(-12).map(m => ({role:m.role, content:m.content}));
    const d = await apiPost("/chat", {mode:"chat", messages:history, context: chatContext()});
    msgs.push({role:"assistant", content:d.reply}); store.set("chat", msgs);
    status.textContent = d.model ? `Answered via ${d.model}` : "";
    lastFailed = null;
  }catch(e){
    lastFailed = text;
    status.textContent = e.status === 429
      ? "Your guide is resting — today's limit is reached. Try again tomorrow."
      : "That reply did not arrive (free routes sometimes time out). Tap Retry last.";
    $("#chat-retry").hidden = e.status === 429;
  }finally{ sendBtn.disabled = false; renderChat(); }
}
$("#chat-form").addEventListener("submit", e => {
  e.preventDefault();
  const v = $("#chat-input").value; $("#chat-input").value = ""; sendChat(v);
});
$("#chat-retry").addEventListener("click", () => {
  if (!lastFailed) return;
  const msgs = getChat();
  if (msgs.at(-1)?.role === "user" && msgs.at(-1)?.content === lastFailed) { msgs.pop(); store.set("chat", msgs); }
  sendChat(lastFailed);
});
$("#chat-clear").addEventListener("click", () => { store.del("chat"); renderChat(); $("#chat-status").textContent = "History cleared on this device."; });
$("#chat-mic").addEventListener("click", () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $("#chat-status").textContent = "Microphone input is not supported in this browser — type instead."; return; }
  const rec = new SR();
  rec.lang = profile?.language === "Hindi" ? "hi-IN" : profile?.language === "Tamil" ? "ta-IN" : "en-IN";
  rec.onresult = e => { $("#chat-input").value = e.results[0][0].transcript; };
  rec.onerror = () => { $("#chat-status").textContent = "Could not hear that — try again or type."; };
  $("#chat-status").textContent = "Listening…";
  rec.start();
});

/* ---------- Deep Analysis ---------- */
const D_PURPOSE = {D1:"Rashi — life overall",D2:"Hora — wealth",D3:"Drekkana — siblings, courage",D4:"Chaturthamsa — home, fortune",
D7:"Saptamsa — children, creativity",D9:"Navamsa — marriage, dharma",D10:"Dashamsa — career",D12:"Dwadasamsa — parents, lineage",
D16:"Shodasamsa — vehicles, comforts",D20:"Vimsamsa — spiritual practice",D24:"Chaturvimsamsa — education",
D27:"Bhamsa — strengths, weaknesses",D30:"Trimsamsa — misfortune, character",D40:"Khavedamsa — maternal lineage",
D45:"Akshavedamsa — paternal lineage",D60:"Shashtiamsa — root karma (time-sensitive)"};
const HOUSE_POLY = {
  1:"50,2 74,26 50,50 26,26", 2:"2,2 50,2 26,26", 3:"2,2 26,26 2,50", 4:"2,50 26,26 50,50 26,74",
  5:"2,50 26,74 2,98", 6:"2,98 26,74 50,98", 7:"50,98 74,74 50,50 26,74", 8:"50,98 74,74 98,98",
  9:"98,98 74,74 98,50", 10:"98,50 74,74 50,50 74,26", 11:"98,50 74,26 98,2", 12:"98,2 74,26 50,2"};
const HOUSE_CENTRE = {1:[50,24],2:[26,10],3:[10,26],4:[24,50],5:[10,74],6:[26,90],7:[50,76],8:[74,90],9:[90,74],10:[76,50],11:[90,26],12:[74,10]};
function chartSVG(chart, label){
  const bodies = chart?.bodies || {};
  const lagnaIdx = bodies.Lagna?.signIndex ?? 0;
  const byHouse = {};
  Object.entries(bodies).forEach(([name,b]) => {
    const h = b.houseFromDivisionalLagna || ((b.signIndex - lagnaIdx + 12) % 12) + 1;
    (byHouse[h] ||= []).push(ABBR[name] || name.slice(0,2));
  });
  let cells = "";
  for (let h = 1; h <= 12; h++){
    const [cx, cy] = HOUSE_CENTRE[h];
    const signNum = ((lagnaIdx + h - 1) % 12) + 1;
    const planets = (byHouse[h] || []).join(" ");
    cells += `<polygon class="house" points="${HOUSE_POLY[h]}"/>` +
      `<text class="sign-num" x="${cx}" y="${cy-4}" text-anchor="middle">${signNum}</text>` +
      (planets ? `<text class="planet" x="${cx}" y="${cy+5}" text-anchor="middle">${esc(planets)}</text>` : "");
  }
  return `<svg class="chart-svg" viewBox="0 0 100 100" role="img" aria-label="${esc(label)} chart">${cells}</svg>`;
}
function syncSettingsUI(){
  $("#set-ayanamsa").value = settings.ayanamsa;
  $("#set-node").value = settings.nodeType;
  $("#set-dashayear").value = String(settings.dashaYearDays);
  $("#set-topo").checked = !!settings.topocentric;
}
async function loadCharts(){
  if (!profile) return;
  settings = {ayanamsa: $("#set-ayanamsa").value, nodeType: $("#set-node").value,
              dashaYearDays: parseFloat($("#set-dashayear").value), topocentric: $("#set-topo").checked};
  store.set("settings", settings);
  const status = $("#charts-status"), btn = $("#charts-load");
  status.textContent = "Computing with the Swiss Ephemeris engine…"; btn.disabled = true;
  try{
    charts = await apiPost("/charts", {
      birthDate: profile.birthDate, birthTime: profile.birthTime, lat: profile.lat, lon: profile.lon,
      timezone: profile.timezone, ayanamsa: settings.ayanamsa, topocentric: settings.topocentric,
      nodeType: settings.nodeType, dashaYearDays: settings.dashaYearDays});
    store.set("chartsCache", charts);
    status.textContent = `Computed ${new Date(charts.computedAt).toLocaleString()} · ${charts.ephemeris || ""}`;
    renderDeep();
  }catch(e){
    status.textContent = e.status === 429 ? "Chart engine limit reached for today — cached charts still show below."
      : "Chart engine unreachable. Check connection and retry; nothing was faked.";
    if (charts) renderDeep();
  }finally{ btn.disabled = false; }
}
$("#charts-load").addEventListener("click", loadCharts);

function table(headers, rows){
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead>` +
    `<tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function renderDeep(){
  syncSettingsUI();
  const box = $("#deep-results");
  if (!charts) { box.innerHTML = '<div class="card"><p>Tap “Compute my charts” to load all sixteen divisional charts and strength scores.</p></div>'; return; }
  const L = charts.lagna || {}, G = charts.grahas || {}, cur = charts.vimshottari?.current;
  let html = `<div class="card"><h2>Essentials</h2>
    <p><strong>Lagna</strong> ${esc(L.sign)} ${L.degreeInSign?.toFixed(2)}° (${esc(L.nakshatra)} pada ${L.pada}) ·
    <strong>Moon</strong> ${esc(G.Moon?.sign)} ${esc(G.Moon?.nakshatra)}-${G.Moon?.pada} ·
    <strong>Sun</strong> ${esc(G.Sun?.sign)}</p>
    ${cur ? `<p><strong>Dasha now:</strong> ${esc(cur.mahadasha?.lord)} / ${esc(cur.antardasha?.lord)}${cur.pratyantardasha ? " / " + esc(cur.pratyantardasha.lord) : ""}</p>` : ""}
    ${charts.vargottama?.length ? `<p>Vargottama: ${esc(charts.vargottama.join(", "))}</p>` : ""}
    ${!profile.timeKnown ? '<p class="error">Birth time unknown — lagna and divisional charts are provisional.</p>' : ""}
    <p class="muted">${esc((charts.notes||[]).join(" "))}</p></div>`;

  const dc = charts.divisionalCharts || {};
  html += `<div class="card"><h2>Sixteen divisional charts</h2><div class="gallery">` +
    Object.keys(D_PURPOSE).filter(k => dc[k]).map(k =>
      `<button type="button" class="chart-tile" data-chart="${k}">${chartSVG(dc[k], k)}
       <h3>${k} ${esc(dc[k].name||"")}</h3><p>${esc(D_PURPOSE[k])}</p></button>`).join("") +
    `</div></div>`;

  html += `<div class="card"><h2>Planets</h2>` + table(
    ["Graha","Sign","Degree","Nakshatra","House","Dignity"],
    Object.entries(G).map(([n,g]) => [esc(n)+(g.retrograde?" (R)":""), esc(g.sign), g.degreeInSign?.toFixed(2)+"°",
      `${esc(g.nakshatra)}-${g.pada}`, g.houseFromLagna, esc(g.dignity||"—")])) + `</div>`;

  if (charts.yogas?.length) html += `<div class="card"><h2>Yogas (rule-detected)</h2>` +
    charts.yogas.map(y=>`<p><strong>${esc(y.name)}</strong> — ${esc(y.evidence)}</p>`).join("") + `</div>`;

  if (charts.vimshottari?.mahadashas) html += `<div class="card"><h2>Vimshottari dasha</h2>` + table(
    ["Lord","From","To"], charts.vimshottari.mahadashas.map(m =>
      [esc(m.lord) + (cur?.mahadasha?.lord===m.lord && cur?.mahadasha?.start===m.start ? " ← now" : ""), esc(m.start), esc(m.end)])) + `</div>`;

  if (charts.shadbala) html += `<div class="card"><h2>Shadbala (classical strength)</h2>` +
    Object.entries(charts.shadbala).map(([n,s]) => {
      const pct = Math.min(100, (s.ratio||0) * 66);
      return `<div class="bar-row"><span>${esc(n)}</span><span class="bar"><i style="width:${pct}%"></i></span>
        <span>${s.totalRupas} / ${s.requiredRupas} rupa</span></div>`;
    }).join("") + `<p class="muted">Ratio above 1.0 meets the classical requirement. Scores are model outputs, not measured accuracy.</p></div>`;

  if (charts.ashtakavarga?.sarva) html += `<div class="card"><h2>Sarvashtakavarga (total ${charts.ashtakavarga.sarva.reduce((a,b)=>a+b,0)})</h2>
    <div class="av-grid">${charts.ashtakavarga.sarva.map((v,i)=>
      `<div class="av-cell"><strong>${v}</strong><span>${SIGNS[i]}</span></div>`).join("")}</div></div>`;

  if (charts.vimshopaka || charts.ishtaKashta) {
    const names = Object.keys(charts.vimshopaka || charts.ishtaKashta || {});
    html += `<div class="card"><h2>Vimshopaka &amp; Ishta/Kashta</h2>` + table(
      ["Graha","Shodashvarga /20","Ishta","Kashta"],
      names.map(n => [esc(n), charts.vimshopaka?.[n]?.shodashvarga ?? "—",
        charts.ishtaKashta?.[n]?.ishtaPhala ?? "—", charts.ishtaKashta?.[n]?.kashtaPhala ?? "—"])) + `</div>`;
  }

  if (charts.kp?.cuspsPlacidus) html += `<div class="card"><h2>KP cusps (Placidus, 249 sub-lords)</h2>` + table(
    ["House","Sign","Degree","Star lord","Sub lord","Sub-sub"],
    charts.kp.cuspsPlacidus.map(c => [c.house, esc(c.sign), c.degreeInSign?.toFixed(2)+"°",
      esc(c.starLord), esc(c.subLord), esc(c.subSubLord)])) + `</div>`;

  if (charts.dashas) {
    const rows = [];
    for (const [sys, v] of Object.entries(charts.dashas)) {
      if (sys === "convergence" || !v || typeof v !== "object") continue;
      const walk = (label, node) => { if (node?.current) rows.push([esc(label),
        esc(node.current.lord || node.current.sign || "—"),
        `${esc(node.current.start||"")} → ${esc(node.current.end||"")}`,
        node.applicable === false ? "not applicable" : ""]); };
      if (v.current) walk(sys, v);
      else Object.entries(v).forEach(([k,node]) => walk(sys+" "+k, node));
    }
    if (rows.length) html += `<div class="card"><h2>Multi-dasha timing</h2>` +
      table(["System","Current","Window",""], rows) + `</div>`;
    const conv = charts.dashas.convergence;
    if (Array.isArray(conv) && conv.length) html += `<div class="card"><h2>Dasha convergence windows</h2>` +
      conv.slice(0,8).map(c=>`<p>${esc(JSON.stringify(c).slice(0,240))}</p>`).join("") + `</div>`;
  }

  if (charts.kakshaTransits) html += `<div class="card"><h2>Kaksha transits today</h2>` + table(
    ["Graha","Sign","Kaksha","Lord","Bindu","Sarva"],
    Object.entries(charts.kakshaTransits).map(([n,k]) => [esc(n), esc(k.sign), k.kakshaIndex,
      esc(k.kakshaLord), k.binduInBhinna ? "yes" : "no", k.sarvaOfSign])) + `</div>`;

  if (charts.sensitivity?.length) html += `<div class="card"><h2>Birth-time sensitivity</h2>` + table(
    ["Offset","Lagna","What flips"],
    charts.sensitivity.map(s => [(s.offsetMinutes>0?"+":"")+s.offsetMinutes+" min",
      `${esc(s.lagnaSign)} ${s.lagnaDegreeInSign?.toFixed(2)}°`, esc((s.flips||[]).join("; ") || "—")])) + `</div>`;

  box.innerHTML = html;
  $$("[data-chart]", box).forEach(tile => tile.addEventListener("click", () => {
    const k = tile.dataset.chart;
    $("#modal-title").textContent = `${k} ${dc[k].name||""} — ${D_PURPOSE[k]}`;
    $("#modal-body").innerHTML = chartSVG(dc[k], k) + table(["Body","Sign","House","Dignity","Boundary"],
      Object.entries(dc[k].bodies||{}).map(([n,b]) => [esc(n), esc(b.sign), b.houseFromDivisionalLagna ?? "—",
        esc(b.dignity||"—"), b.timeSensitive ? "time-sensitive" : (b.boundaryDistanceDeg?.toFixed(2)+"°")]));
    $("#chart-modal").hidden = false; $("#modal-close").focus();
  }));
}
$("#modal-close").addEventListener("click", () => $("#chart-modal").hidden = true);
$("#chart-modal").addEventListener("click", e => { if (e.target.id === "chart-modal") e.target.hidden = true; });
document.addEventListener("keydown", e => { if (e.key === "Escape") $("#chart-modal").hidden = true; });

/* per-area analysis with the 5-step protocol */
const AREAS = ["Career & products","Wealth","Relationships","Health & energy","Education","Spiritual practice","Next 12 months","Full report"];
const PROTOCOL = "Analyse using the 5-step professional protocol: (1) data-integrity/boundary flags first, " +
 "(2) three pillars Lagna/Chandra/Surya, (3) dignity vs Shadbala/Vimshopaka/Ishta-Kashta strength audit, " +
 "(4) three-witness rule (D1 house+lord, karakas, specific varga) with yoga delivery check in D9/D60, " +
 "(5) multi-dasha convergence for timing confidence and ashtakavarga/kaksha/KP transit filter. " +
 "Cite placements and scores for every conclusion, give confidence with reasons, state chart disagreements, " +
 "end with practical actions. No guarantees, no fear-based claims.";
AREAS.forEach(a => {
  const b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.textContent = a;
  b.addEventListener("click", () => analyseArea(a, b));
  $("#analysis-areas").appendChild(b);
});
async function analyseArea(area, btn){
  const out = $("#analysis-result");
  if (!charts) { out.innerHTML = "<p>Compute your charts first (button above), then analyse.</p>"; return; }
  btn.disabled = true; out.innerHTML = '<div class="skeleton"></div><div class="skeleton short"></div>';
  const compact = JSON.stringify({
    lagna: charts.lagna, grahas: charts.grahas, yogas: charts.yogas,
    vimshottariCurrent: charts.vimshottari?.current,
    shadbala: Object.fromEntries(Object.entries(charts.shadbala||{}).map(([k,v])=>[k,{rupas:v.totalRupas,ratio:v.ratio}])),
    sarva: charts.ashtakavarga?.sarva, sensitivity: charts.sensitivity}).slice(0, 6000);
  try{
    const d = await apiPost("/chat", {mode:"chat",
      messages:[{role:"user", content:`${PROTOCOL}\n\nArea: ${area}.\nChart data (JSON): ${compact}`}],
      context: chatContext()}, 90000);
    out.innerHTML = `<div class="card"><h3>${esc(area)}</h3><p style="white-space:pre-wrap">${esc(d.reply)}</p></div>`;
    const readings = store.get("readings", []);
    readings.push({kind:"analysis", area, at:new Date().toISOString(), text:d.reply});
    store.set("readings", readings.slice(-50));
  }catch(e){
    out.innerHTML = `<p>${e.status===429 ? "Guide resting — daily limit reached." :
      "Analysis did not arrive (free routes sometimes time out). Tap the area again to retry."}</p>`;
  }finally{ btn.disabled = false; }
}

/* ---------- Panchang (client approximation) ---------- */
function meanLongitudes(date){
  const d = (date - Date.UTC(2000,0,1,12)) / 864e5;
  const norm = x => ((x % 360) + 360) % 360;
  return {sun: norm(280.460 + 0.9856474*d), moon: norm(218.316 + 13.176396*d)};
}
function panchangData(){
  const t = charts?.transits?.grahas;
  let sun, moon, source;
  if (t?.Sun && t?.Moon) { sun = t.Sun.longitude; moon = t.Moon.longitude; source = "engine transits"; }
  else { const m = meanLongitudes(new Date()); sun = m.sun; moon = m.moon; source = "client approximation"; }
  const elong = ((moon - sun) % 360 + 360) % 360;
  const tithiIdx = Math.floor(elong / 12);
  const names = ["Pratipada","Dwitiya","Tritiya","Chaturthi","Panchami","Shashthi","Saptami","Ashtami",
                 "Navami","Dashami","Ekadashi","Dwadashi","Trayodashi","Chaturdashi","Purnima/Amavasya"];
  return {paksha: tithiIdx < 15 ? "Shukla" : "Krishna", tithi: names[tithiIdx % 15],
          moonSign: SIGNS[Math.floor(moon/30)], sunSign: SIGNS[Math.floor(sun/30)], source};
}
function renderPanchangInto(el, compact=false){
  if (!el) return;
  const p = panchangData();
  el.innerHTML = `${compact ? "<h2>Panchang today</h2>" : ""}
    <p><strong>${p.paksha} ${p.tithi}</strong> · Moon in ${p.moonSign} · Sun in ${p.sunSign}</p>
    <p class="muted">Source: ${p.source}. Tithi from Moon–Sun elongation; sunrise-based details vary by place.</p>`;
}
function renderPanchang(){ renderPanchangInto($("#panchang-body")); }

/* ---------- Tarot ---------- */
const TAROT = [["The Fool","Begin lightly; trust the first step."],["The Magician","Tools are in hand — act with focus."],
["The High Priestess","Listen inward before deciding."],["The Empress","Nourish what you want to grow."],
["The Emperor","Structure first, then speed."],["The Hierophant","Learn from a proven path."],
["The Lovers","Choose in alignment, not pressure."],["The Chariot","Direction plus discipline wins."],
["Strength","Gentle persistence over force."],["The Hermit","Solitude clarifies the next move."],
["Wheel of Fortune","A turn is coming — stay ready."],["Justice","Facts and fairness settle it."],
["The Hanged Man","Pause; see it inverted."],["Death","End cleanly to begin truly."],
["Temperance","Blend, pace, moderate."],["The Devil","Name the attachment to loosen it."],
["The Tower","What falls was not load-bearing."],["The Star","Hope with a plan heals."],
["The Moon","Not all is visible yet — wait."],["The Sun","Clarity and warmth return."],
["Judgement","Answer the call you keep hearing."],["The World","Completion; integrate the lesson."]];
$("#tarot-draw").addEventListener("click", () => {
  const seedStr = ($("#tarot-q").value || "") + Date.now();
  let seed = [...seedStr].reduce((a,c)=>a*31 + c.charCodeAt(0), 7);
  const rnd = () => (seed = (seed*1103515245 + 12345) % 2147483648) / 2147483648;
  const deck = [...TAROT];
  const drawn = [0,1,2].map(() => deck.splice(Math.floor(rnd()*deck.length),1)[0]);
  const labels = ["Past / root","Present","Next step"];
  $("#tarot-result").innerHTML = drawn.map((c,i) =>
    `<div class="tarot-card"><p class="eyebrow">${labels[i]}</p><h3>${esc(c[0])}</h3><p>${esc(c[1])}</p></div>`).join("");
  const readings = store.get("readings", []);
  readings.push({kind:"tarot", at:new Date().toISOString(), question:$("#tarot-q").value, cards:drawn.map(c=>c[0])});
  store.set("readings", readings.slice(-50));
});

/* ---------- Numbers ---------- */
function reduceNum(n){ while (n > 9 && n !== 11 && n !== 22) n = String(n).split("").reduce((a,c)=>a+ +c,0); return n; }
function renderNumbers(){
  const el = $("#numbers-body");
  if (!profile) { el.innerHTML = "<p>Save your profile first.</p>"; return; }
  const digits = profile.birthDate.replaceAll("-","");
  const lifePath = reduceNum([...digits].reduce((a,c)=>a+ +c,0));
  const nameVal = [...profile.name.toUpperCase()].filter(c=>/[A-Z]/.test(c))
    .reduce((a,c)=>a + ((c.charCodeAt(0)-65)%9)+1, 0);
  const now = new Date();
  const personalYear = reduceNum([...String(now.getFullYear())].reduce((a,c)=>a+ +c,0) +
    [...profile.birthDate.slice(5).replace("-","")].reduce((a,c)=>a+ +c,0));
  el.innerHTML = `<p><strong>Life Path ${lifePath}</strong> — from your birth date.</p>
    <p><strong>Destiny ${reduceNum(nameVal)}</strong> — from your name.</p>
    <p><strong>Personal Year ${personalYear}</strong> — for ${now.getFullYear()}.</p>
    <p class="muted">Exact arithmetic, reflective meaning. Numbers describe themes, not fate.</p>`;
}

/* ---------- Journal & data ---------- */
function saveJournalEntry(part){
  const j = store.get("journal", []);
  const date = todayKey();
  const i = j.findIndex(e => e.date === date);
  const entry = {date, mood:part.mood ?? j[i]?.mood ?? null, energy:part.energy ?? j[i]?.energy ?? null,
                 note:part.note || j[i]?.note || "", gratitude:part.gratitude || j[i]?.gratitude || ""};
  if (i >= 0) j[i] = entry; else j.push(entry);
  store.set("journal", j.slice(-365));
}
$("#journal-save").addEventListener("click", () => {
  saveJournalEntry({note: $("#journal-note").value.trim(), gratitude: $("#journal-gratitude").value.trim()});
  renderJournal();
});
function renderJournal(){
  $("#profile-summary").textContent = profile
    ? `${profile.name} · born ${profile.birthDate}${profile.timeKnown ? " " + profile.birthTime : " (time unknown)"} · ${profile.birthPlace || ""} · ${profile.timezone}. Stored only on this device.`
    : "No profile yet.";
  const j = [...store.get("journal", [])].reverse();
  $("#journal-list").innerHTML = j.length ? j.map(e =>
    `<div class="card"><strong>${esc(e.date)}</strong>
     <span class="muted">mood ${e.mood ?? "—"} · energy ${e.energy ?? "—"}</span>
     ${e.note ? `<p>${esc(e.note)}</p>` : ""}${e.gratitude ? `<p class="muted">Gratitude: ${esc(e.gratitude)}</p>` : ""}</div>`).join("")
    : '<div class="card"><p class="muted">No entries yet. Save today\'s entry above.</p></div>';
}
$("#profile-edit").addEventListener("click", () => {
  if (!profile) return show("onboard");
  const f = $("#profile-form");
  field(f,"name").value = profile.name; field(f,"birthDate").value = profile.birthDate; field(f,"birthTime").value = profile.birthTime;
  field(f,"timeKnown").checked = profile.timeKnown; field(f,"birthPlace").value = profile.birthPlace || "";
  field(f,"lat").value = profile.lat; field(f,"lon").value = profile.lon; field(f,"timezone").value = profile.timezone;
  field(f,"language").value = profile.language;
  $$("#focus-areas .chip").forEach(c => c.setAttribute("aria-pressed", (profile.focusAreas||[]).includes(c.textContent)));
  show("onboard");
});
$("#data-export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({profile, journal:store.get("journal",[]),
    chat:getChat(), readings:store.get("readings",[])}, null, 2)], {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "nakshatra-my-data.json"; a.click();
  URL.revokeObjectURL(a.href);
});
$("#data-reset").addEventListener("click", () => {
  if (!confirm("Delete profile, journal, chats and readings from this device?")) return;
  ["profile","journal","chat","readings","chartsCache","greeting","settings"].forEach(k => store.del(k));
  profile = null; charts = null; show("onboard");
});

/* ---------- boot ---------- */
syncSettingsUI();
show(profile ? "today" : "onboard");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
