"use strict";
/* Manu's Nakshatra PWA 10x — profile/journal/chat live only in localStorage.
   Chart + AI calls go to the owner's cotax backend; no keys in this code.
   New endpoints (/panchang, /compat, /chat/stream) are feature-detected with
   honest fallbacks. Computed fact / classical score / AI interpretation are
   kept separate; no accuracy guarantees. */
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
const NAKSHATRAS = ["Ashwini","Bharani","Krittika","Rohini","Mrigashira","Ardra","Punarvasu","Pushya","Ashlesha",
"Magha","Purva Phalguni","Uttara Phalguni","Hasta","Chitra","Swati","Vishakha","Anuradha","Jyeshtha","Mula",
"Purva Ashadha","Uttara Ashadha","Shravana","Dhanishta","Shatabhisha","Purva Bhadrapada","Uttara Bhadrapada","Revati"];
const ABBR = {Lagna:"La",Sun:"Su",Moon:"Mo",Mars:"Ma",Mercury:"Me",Jupiter:"Ju",Venus:"Ve",Saturn:"Sa",Rahu:"Ra",Ketu:"Ke"};
const GRAHAS = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"];
let profile = store.get("profile");
let settings = store.get("settings", {ayanamsa:"lahiri",nodeType:"mean",dashaYearDays:365.25,topocentric:false});
let charts = null; // loaded via settings-keyed cache below
let panchang = null; // server panchang when endpoint is live
let lastFailed = null, chatAbort = null, voiceLoop = false;

/* ---------- i18n (UI chrome; deep computed content stays English) ---------- */
const I18N = {
  English:{today:"Today",ask:"Ask",deep:"Deep",panchang:"Panchang",matchNav:"Match",tarot:"Tarot",numbers:"Numbers",
    journal:"Journal",listen:"Listen",stop:"Stop",speak:"Speak",voiceLoop:"Voice conversation",regenerate:"Regenerate",
    retry:"Retry last",clearHistory:"Clear history",guideFirst:"Your guide speaks first",newGreeting:"New greeting",
    checkin:"Check in",checkinHint:"One honest line for the journal. The guide reads it tomorrow.",mood:"Mood",
    energy:"Energy",note:"Note",saveCheckin:"Save check-in",askTitle:"Ask your guide",
    askHint:"An AI reflective guide grounded in your chart and journal — not a human astrologer, no guarantees.",
    deepTitle:"Deep Analysis",engine:"Engine settings",compute:"Compute my charts",rectify:"Birth-time verification",
    analyseArea:"Analyse by life area",compatTitle:"Compatibility",partner:"Partner profile",match:"Check compatibility",
    question:"Question",spread:"Spread",draw:"Draw cards",aiInterpret:"AI interpretation",
    journalTitle:"Journal & Profile",todayEntry:"Today's entry",saveEntry:"Save today's entry",
    weekly:"Weekly AI review",lifeEvents:"Life events",search:"Search journal",profileData:"Profile & data",
    editProfile:"Edit profile",name:"Name",birthDate:"Birth date",birthTime:"Birth time",birthPlace:"Birth place",
    timeKnown:"I know my birth time (needed for lagna and D-charts)",language:"Language",focus:"Focus areas",
    profileTitle:"Your birth profile",saveProfile:"Save profile & meet my guide",sample:"Fill a sample profile to explore",
    heroEyebrow:"A personal guide, not a marketplace",heroTitle:"Your chart. Your guide. No astrologers for hire.",
    heroLede:"Save your birth profile once. The guide greets you each morning, reads all sixteen divisional charts, and answers with placements cited — never fear, never per-minute billing."},
  Hindi:{today:"आज",ask:"पूछें",deep:"गहन",panchang:"पंचांग",matchNav:"मिलान",tarot:"टैरो",numbers:"अंक",
    journal:"डायरी",listen:"सुनें",stop:"रोकें",speak:"बोलें",voiceLoop:"आवाज़ वार्तालाप",regenerate:"फिर से",
    retry:"पुनः प्रयास",clearHistory:"इतिहास मिटाएँ",guideFirst:"आपका मार्गदर्शक पहले बोलता है",newGreeting:"नया अभिवादन",
    checkin:"चेक-इन",checkinHint:"डायरी के लिए एक सच्ची पंक्ति। मार्गदर्शक कल इसे पढ़ेगा।",mood:"मनोदशा",
    energy:"ऊर्जा",note:"टिप्पणी",saveCheckin:"चेक-इन सहेजें",askTitle:"अपने मार्गदर्शक से पूछें",
    askHint:"आपकी कुंडली और डायरी पर आधारित AI मार्गदर्शक — मानव ज्योतिषी नहीं, कोई गारंटी नहीं।",
    deepTitle:"गहन विश्लेषण",engine:"इंजन सेटिंग",compute:"मेरी कुंडली बनाएँ",rectify:"जन्म-समय सत्यापन",
    analyseArea:"जीवन क्षेत्र अनुसार विश्लेषण",compatTitle:"कुंडली मिलान",partner:"साथी प्रोफ़ाइल",match:"मिलान जाँचें",
    question:"प्रश्न",spread:"स्प्रेड",draw:"कार्ड निकालें",aiInterpret:"AI व्याख्या",
    journalTitle:"डायरी और प्रोफ़ाइल",todayEntry:"आज की प्रविष्टि",saveEntry:"आज की प्रविष्टि सहेजें",
    weekly:"साप्ताहिक AI समीक्षा",lifeEvents:"जीवन घटनाएँ",search:"डायरी खोजें",profileData:"प्रोफ़ाइल और डेटा",
    editProfile:"प्रोफ़ाइल बदलें",name:"नाम",birthDate:"जन्म तिथि",birthTime:"जन्म समय",birthPlace:"जन्म स्थान",
    timeKnown:"मुझे अपना जन्म समय पता है",language:"भाषा",focus:"ध्यान क्षेत्र",
    profileTitle:"आपकी जन्म प्रोफ़ाइल",saveProfile:"प्रोफ़ाइल सहेजें",sample:"नमूना प्रोफ़ाइल भरें",
    heroEyebrow:"निजी मार्गदर्शक, बाज़ार नहीं",heroTitle:"आपकी कुंडली। आपका मार्गदर्शक।",
    heroLede:"जन्म प्रोफ़ाइल एक बार सहेजें। मार्गदर्शक हर सुबह अभिवादन करता है और सोलहों वर्ग कुंडलियाँ पढ़ता है।"},
  Tamil:{today:"இன்று",ask:"கேள்",deep:"ஆழம்",panchang:"பஞ்சாங்கம்",matchNav:"பொருத்தம்",tarot:"டாரோ",numbers:"எண்கள்",
    journal:"நாட்குறிப்பு",listen:"கேளுங்கள்",stop:"நிறுத்து",speak:"பேசு",voiceLoop:"குரல் உரையாடல்",regenerate:"மீண்டும்",
    retry:"மீண்டும் முயற்சி",clearHistory:"வரலாற்றை அழி",guideFirst:"உங்கள் வழிகாட்டி முதலில் பேசுகிறார்",newGreeting:"புதிய வாழ்த்து",
    checkin:"செக்-இன்",checkinHint:"நாட்குறிப்பிற்கு ஒரு உண்மையான வரி.",mood:"மனநிலை",
    energy:"ஆற்றல்",note:"குறிப்பு",saveCheckin:"சேமி",askTitle:"உங்கள் வழிகாட்டியிடம் கேளுங்கள்",
    askHint:"உங்கள் ஜாதகம் மற்றும் நாட்குறிப்பை அடிப்படையாகக் கொண்ட AI வழிகாட்டி — உத்தரவாதம் இல்லை.",
    deepTitle:"ஆழமான பகுப்பாய்வு",engine:"இயந்திர அமைப்புகள்",compute:"என் ஜாதகத்தை கணக்கிடு",rectify:"பிறந்த நேர சரிபார்ப்பு",
    analyseArea:"வாழ்க்கை பகுதி பகுப்பாய்வு",compatTitle:"பொருத்தம்",partner:"துணை விவரம்",match:"பொருத்தம் பார்",
    question:"கேள்வி",spread:"ஸ்ப்ரெட்",draw:"அட்டை எடு",aiInterpret:"AI விளக்கம்",
    journalTitle:"நாட்குறிப்பு & விவரம்",todayEntry:"இன்றைய பதிவு",saveEntry:"இன்றைய பதிவை சேமி",
    weekly:"வாராந்திர AI மதிப்பாய்வு",lifeEvents:"வாழ்க்கை நிகழ்வுகள்",search:"நாட்குறிப்பில் தேடு",profileData:"விவரம் & தரவு",
    editProfile:"விவரத்தை மாற்று",name:"பெயர்",birthDate:"பிறந்த தேதி",birthTime:"பிறந்த நேரம்",birthPlace:"பிறந்த இடம்",
    timeKnown:"என் பிறந்த நேரம் தெரியும்",language:"மொழி",focus:"கவனப் பகுதிகள்",
    profileTitle:"உங்கள் பிறப்பு விவரம்",saveProfile:"சேமித்து வழிகாட்டியை சந்தி",sample:"மாதிரி விவரம் நிரப்பு",
    heroEyebrow:"தனிப்பட்ட வழிகாட்டி, சந்தை அல்ல",heroTitle:"உங்கள் ஜாதகம். உங்கள் வழிகாட்டி.",
    heroLede:"பிறப்பு விவரத்தை ஒருமுறை சேமியுங்கள். வழிகாட்டி ஒவ்வொரு காலையும் வாழ்த்தி பதினாறு வர்க்க ஜாதகங்களையும் படிப்பார்."}
};
const lang = () => profile?.language || store.get("uiLang","English");
const t = k => (I18N[lang()] || I18N.English)[k] || I18N.English[k] || k;
function applyI18n(){
  $$("[data-i18n]").forEach(el => { const v = t(el.dataset.i18n); if (v) el.textContent = v; });
  document.documentElement.lang = lang() === "Hindi" ? "hi" : lang() === "Tamil" ? "ta" : "en";
  $("#lang-toggle").value = lang();
}
$("#lang-toggle").addEventListener("change", e => {
  store.set("uiLang", e.target.value);
  if (profile) { profile.language = e.target.value; store.set("profile", profile); }
  applyI18n();
});

/* ---------- theme + starfield ---------- */
function applyTheme(th){ document.documentElement.dataset.theme = th; store.set("theme", th); }
applyTheme(store.get("theme","dark"));
$("#theme-toggle").addEventListener("click", () =>
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
(function starfield(){
  const cv = $("#starfield"); if (!cv) return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  let ctx = null; try{ ctx = cv.getContext("2d"); }catch{}
  if (!ctx) return;
  let stars = [], mx = 0, my = 0, raf = null;
  function resize(){
    cv.width = innerWidth; cv.height = innerHeight;
    stars = Array.from({length: Math.min(190, innerWidth/6)}, () => ({
      x: Math.random()*cv.width, y: Math.random()*cv.height,
      r: Math.random()*1.4+.3, d: Math.random()*.8+.2, p: Math.random()*6.28}));
    draw(0);
  }
  function draw(ts){
    ctx.clearRect(0,0,cv.width,cv.height);
    for (const s of stars){
      const tw = reduced ? .8 : .55 + .45*Math.sin(ts/900 + s.p);
      ctx.globalAlpha = tw * s.d;
      ctx.fillStyle = s.d > .75 ? "#e8c877" : "#cfd4ff";
      ctx.beginPath();
      ctx.arc(s.x + mx*s.d*14, s.y + my*s.d*10, s.r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduced) raf = requestAnimationFrame(draw);
  }
  addEventListener("resize", resize);
  addEventListener("pointermove", e => { mx = e.clientX/innerWidth-.5; my = e.clientY/innerHeight-.5; });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) cancelAnimationFrame(raf);
    else if (!reduced) raf = requestAnimationFrame(draw);
  });
  resize();
})();

/* ---------- navigation ---------- */
const SCREENS = ["onboard","today","ask","deep","panchang","compat","tarot","numbers","journal"];
let currentScreen = "onboard";
function show(name){
  if (!profile && name !== "onboard") name = "onboard";
  currentScreen = name;
  SCREENS.forEach(s => { const el = $("#screen-"+s); el.hidden = s !== name;
    if (s === name) { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; } });
  $$(".tabbar button").forEach(b => b.setAttribute("aria-current", b.dataset.nav === name ? "page" : "false"));
  window.scrollTo({top:0});
  renderRail();
  if (name === "today") loadToday();
  if (name === "ask") renderChat();
  if (name === "panchang") renderPanchangScreen();
  if (name === "numbers") renderNumbers();
  if (name === "journal") renderJournal();
  if (name === "deep") { syncSettingsUI(); renderDeep(); renderRectifyEvents(); }
  if (name === "compat") restoreCompat();
}
$$(".tabbar button").forEach(b => b.addEventListener("click", () => show(b.dataset.nav)));
function renderRail(){
  const el = $("#rail-summary"); if (!el) return;
  if (!profile) { el.innerHTML = "<strong>Manu's Nakshatra</strong><br><span class='muted'>Save your profile to begin.</span>"; return; }
  const L = charts?.lagna, M = charts?.grahas?.Moon, cur = charts?.vimshottari?.current;
  el.innerHTML = `<strong>${esc(profile.name)}</strong><br>` +
    (L ? `<span class="muted">Lagna</span> ${esc(L.sign)} ${L.degreeInSign?.toFixed(1)}°<br>
          <span class="muted">Moon</span> ${esc(M?.sign)} · ${esc(M?.nakshatra)}<br>
          ${cur ? `<span class="muted">Dasha</span> ${esc(cur.mahadasha?.lord)}/${esc(cur.antardasha?.lord)}` : ""}`
       : `<span class="muted">Charts not computed yet — open Deep.</span>`);
}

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
  store.set("profile", profile); store.set("uiLang", profile.language);
  charts = null; store.del("chartsCache"); store.del("greeting"); panchang = null;
  applyI18n(); show("today");
  prefetchCharts(); // warm Deep in background
});
function profileSummary(){
  if (!profile) return "";
  let s = `Name: ${profile.name}. Focus areas: ${(profile.focusAreas||[]).join(", ") || "general"}.`;
  if (charts?.lagna) s += ` Lagna ${charts.lagna.sign} ${charts.lagna.degreeInSign?.toFixed?.(1)}°, Moon ${charts.grahas?.Moon?.sign} ${charts.grahas?.Moon?.nakshatra} pada ${charts.grahas?.Moon?.pada}, Sun ${charts.grahas?.Sun?.sign}.`;
  const cur = charts?.vimshottari?.current;
  if (cur) s += ` Current dasha ${cur.mahadasha?.lord}/${cur.antardasha?.lord}.`;
  const ev = store.get("lifeEvents", []);
  if (ev.length) s += ` Life events: ${ev.slice(-4).map(e=>`${e.date} ${e.label}`).join("; ")}.`;
  return s;
}
function journalSummary(){
  const j = store.get("journal", []);
  const last = j.slice(-7);
  const avg = k => { const v = last.map(e=>e[k]).filter(x=>x!=null);
    return v.length ? (v.reduce((a,b)=>a+b,0)/v.length).toFixed(1) : "-"; };
  return (`7-day mood avg ${avg("mood")}, energy avg ${avg("energy")}. ` +
    j.slice(-3).map(e => `${e.date}: ${e.note||""} ${(e.tags||[]).join(",")}`).join(" | ")).slice(0, 900);
}
function todayKey(){
  return new Intl.DateTimeFormat("en-CA",{timeZone:profile?.timezone||"Asia/Calcutta"}).format(new Date());
}
function settingsKey(){ return [settings.ayanamsa, settings.nodeType, settings.dashaYearDays, settings.topocentric].join("|"); }
(function loadCachedCharts(){
  const c = store.get("chartsCache");
  if (c?.data && c.key === settingsKey()) charts = c.data;
  else if (c?.lagna) charts = c; // v1 cache shape
})();

/* ---------- API ---------- */
async function apiPost(path, body, timeoutMs = 60000){
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try{
    const r = await fetch(API + path, {method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify(body), signal: ctl.signal});
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || ("HTTP " + r.status)); e.status = r.status; throw e; }
    return data;
  } finally { clearTimeout(tm); }
}
function chatContext(){
  const p = panchangData();
  return {profileSummary: profileSummary(),
    todaySummary: `Date ${todayKey()}. ${p.paksha} ${p.tithi}, Moon in ${p.moonSign}, hora ${horaNow().lord}. Personal day ${personalNumbers().day}.`,
    journalSummary: journalSummary(), language: lang()};
}
async function fetchPanchang(){
  if (!profile) return null;
  if (panchang?.date === todayKey()) return panchang.data;
  try{
    const d = await apiPost("/panchang",
      {date: todayKey(), lat: profile.lat, lon: profile.lon, timezone: profile.timezone}, 20000);
    panchang = {date: todayKey(), data: d};
    return d;
  }catch{ return null; } // endpoint may not be live yet — client approx is labelled
}

/* ---------- panchang: server when live, labelled client approximation ---------- */
const TITHIS = ["Pratipada","Dwitiya","Tritiya","Chaturthi","Panchami","Shashthi","Saptami","Ashtami",
  "Navami","Dashami","Ekadashi","Dwadashi","Trayodashi","Chaturdashi","Purnima","Pratipada","Dwitiya","Tritiya",
  "Chaturthi","Panchami","Shashthi","Saptami","Ashtami","Navami","Dashami","Ekadashi","Dwadashi","Trayodashi",
  "Chaturdashi","Amavasya"];
const YOGAS = ["Vishkumbha","Priti","Ayushman","Saubhagya","Shobhana","Atiganda","Sukarma","Dhriti","Shula",
"Ganda","Vriddhi","Dhruva","Vyaghata","Harshana","Vajra","Siddhi","Vyatipata","Variyana","Parigha","Shiva",
"Siddha","Sadhya","Shubha","Shukla","Brahma","Indra","Vaidhriti"];
const KARANAS = ["Bava","Balava","Kaulava","Taitila","Gara","Vanija","Vishti"];
const VARA = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const VARA_LORD = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"];
const HORA_SEQ = ["Sun","Venus","Mercury","Moon","Saturn","Jupiter","Mars"]; // Chaldean order
const CHOG_DAY = {0:["Udveg","Char","Labh","Amrit","Kaal","Shubh","Rog","Udveg"],
 1:["Amrit","Kaal","Shubh","Rog","Udveg","Char","Labh","Amrit"],
 2:["Rog","Udveg","Char","Labh","Amrit","Kaal","Shubh","Rog"],
 3:["Labh","Amrit","Kaal","Shubh","Rog","Udveg","Char","Labh"],
 4:["Shubh","Rog","Udveg","Char","Labh","Amrit","Kaal","Shubh"],
 5:["Char","Labh","Amrit","Kaal","Shubh","Rog","Udveg","Char"],
 6:["Kaal","Shubh","Rog","Udveg","Char","Labh","Amrit","Kaal"]};
const CHOG_NIGHT = {0:["Shubh","Amrit","Char","Rog","Kaal","Labh","Udveg","Shubh"],
 1:["Char","Rog","Kaal","Labh","Udveg","Shubh","Amrit","Char"],
 2:["Kaal","Labh","Udveg","Shubh","Amrit","Char","Rog","Kaal"],
 3:["Udveg","Shubh","Amrit","Char","Rog","Kaal","Labh","Udveg"],
 4:["Amrit","Char","Rog","Kaal","Labh","Udveg","Shubh","Amrit"],
 5:["Rog","Kaal","Labh","Udveg","Shubh","Amrit","Char","Rog"],
 6:["Labh","Udveg","Shubh","Amrit","Char","Rog","Kaal","Labh"]};
const CHOG_QUALITY = {Amrit:"good",Shubh:"good",Labh:"good",Char:"good",Rog:"warn",Kaal:"bad",Udveg:"warn"};
const norm360 = x => ((x % 360) + 360) % 360;
function meanLongitudes(date){
  const d = (date - Date.UTC(2000,0,1,12)) / 864e5;
  return {sun: norm360(280.460 + 0.9856474*d), moon: norm360(218.316 + 13.176396*d)};
}
function localNowParts(){
  const tz = profile?.timezone || "Asia/Calcutta";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB",
    {timeZone:tz, weekday:"short", hour:"2-digit", minute:"2-digit", hourCycle:"h23"})
    .formatToParts(new Date()).map(p => [p.type, p.value]));
  const wd = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(parts.weekday);
  return {weekday: wd < 0 ? new Date().getDay() : wd,
          minutes: (+parts.hour)*60 + (+parts.minute)};
}
function fmtMin(m){ m = ((Math.round(m) % 1440) + 1440) % 1440;
  let h = Math.floor(m/60), mm = m % 60; const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12; return `${h}:${String(mm).padStart(2,"0")} ${ap}`; }
function fmtTime(v){
  if (!v) return "";
  if (!String(v).includes("T")) return String(v);
  const d = new Date(v); if (Number.isNaN(d)) return String(v);
  return new Intl.DateTimeFormat("en-IN",{hour:"numeric",minute:"2-digit",
    timeZone: profile?.timezone || "Asia/Calcutta"}).format(d);
}
function panchangData(){
  const srv = panchang?.date === todayKey() ? panchang.data : null;
  if (srv && (srv.tithi || srv.panchang)) {
    const p = srv.panchang || srv;
    return {server:true, source:"engine (server panchang, sunrise convention)",
      paksha: p.tithi?.paksha || p.paksha || "", tithi: p.tithi?.name || p.tithi || "",
      nakshatra: p.nakshatra?.name || p.nakshatra || "", yoga: p.yoga?.name || p.yoga || "",
      karana: p.karana?.name || p.karana || "",
      vara: p.vara?.weekday || p.vara?.name || p.vara || VARA[localNowParts().weekday],
      moonSign: p.moonSignAtSunrise || p.moonSign || "",
      sunSign: p.sunSignAtSunrise || p.sunSign || "", raw: srv};
  }
  const t = charts?.transits?.grahas;
  let sun, moon, source;
  if (t?.Sun && t?.Moon) { sun = t.Sun.longitude; moon = t.Moon.longitude; source = "engine transits"; }
  else { const m = meanLongitudes(new Date());
    const ay = 24.1; sun = norm360(m.sun - ay); moon = norm360(m.moon - ay);
    source = "client approximation (mean longitudes)"; }
  const elong = norm360(moon - sun);
  const tithiIdx = Math.floor(elong / 12);
  const karanaIdx = Math.floor(elong / 6);
  const karana = karanaIdx === 0 ? "Kimstughna" : karanaIdx >= 57
    ? ["Shakuni","Chatushpada","Naga"][karanaIdx-57] : KARANAS[(karanaIdx-1) % 7];
  return {server:false, source, paksha: tithiIdx < 15 ? "Shukla" : "Krishna",
    tithi: TITHIS[tithiIdx], nakshatra: NAKSHATRAS[Math.floor(moon / (360/27))],
    yoga: YOGAS[Math.floor(norm360(sun+moon) / (360/27))], karana,
    vara: VARA[localNowParts().weekday],
    moonSign: SIGNS[Math.floor(moon/30)], sunSign: SIGNS[Math.floor(sun/30)],
    moonLon: moon, sunLon: sun};
}
/* Approx windows from a 6:00–18:00 solar day when server data is absent. */
function dayWindows(){
  const srv = panchang?.date === todayKey() ? panchang.data : null;
  const pick = (...keys) => { for (const k of keys) { const v = srv?.[k] ?? srv?.windows?.[k];
    if (v) return typeof v === "object" ? `${fmtTime(v.start)} – ${fmtTime(v.end)}` : fmtTime(v); } return null; };
  if (srv) {
    const w = {sunrise: pick("sunrise"), sunset: pick("sunset"), rahuKaal: pick("rahuKaal","rahu_kaal"),
      yamaganda: pick("yamaganda"), gulika: pick("gulika"), abhijit: pick("abhijit","abhijitMuhurta")};
    if (Object.values(w).some(Boolean)) return {...w, approx:false};
  }
  const wd = localNowParts().weekday, seg = 720/8; // eighth of approx day
  const slot = n => `${fmtMin(360 + (n-1)*seg)} – ${fmtMin(360 + n*seg)}`;
  const rahu = [8,2,7,5,6,4,3][wd], yama = [5,4,3,2,1,7,6][wd], gulika = [7,6,5,4,3,2,1][wd];
  return {sunrise:"~6:00 AM", sunset:"~6:00 PM", rahuKaal: slot(rahu), yamaganda: slot(yama),
          gulika: slot(gulika), abhijit: `${fmtMin(714)} – ${fmtMin(762)}`, approx:true};
}
function horaTable(){
  const srv = panchang?.date === todayKey() ? panchang.data : null;
  const arr = srv?.hora || srv?.horas;
  if (Array.isArray(arr) && arr.length) return arr.map((h,i) => ({
    lord: h.lord || h.name || String(h), start: fmtTime(h.start), end: fmtTime(h.end),
    idx:i, isCurrent: !!h.isCurrent}));
  const wd = localNowParts().weekday;
  const start = HORA_SEQ.indexOf(VARA_LORD[wd]);
  return Array.from({length:24}, (_,i) => ({
    lord: HORA_SEQ[(start+i) % 7], start: fmtMin(360 + i*60), end: fmtMin(420 + i*60), idx:i, approx:true}));
}
function horaNow(){
  const table0 = horaTable();
  const cur = table0.find(h => h.isCurrent);
  if (cur) return cur;
  const {minutes} = localNowParts();
  const idx = Math.floor(((minutes - 360) % 1440 + 1440) % 1440 / 60);
  const table = horaTable();
  return table[idx] || {lord: VARA_LORD[localNowParts().weekday], idx};
}
function choghadiyaTable(){
  const srv = panchang?.date === todayKey() ? panchang.data : null;
  const norm = a => Array.isArray(a) ? a.map((c,i) => ({name: c.name || String(c),
    start: fmtTime(c.start), end: fmtTime(c.end), idx:i, isCurrent: !!c.isCurrent,
    quality: c.quality || ""})) : null;
  const sd = norm(srv?.choghadiya?.day || srv?.choghadiyaDay), sn = norm(srv?.choghadiya?.night || srv?.choghadiyaNight);
  if (sd?.length) return {day: sd, night: sn || [], approx:false};
  const wd = localNowParts().weekday;
  const mk = (names, base) => names.map((name,i) => ({name,
    start: fmtMin(base + i*90), end: fmtMin(base + (i+1)*90), idx:i}));
  return {day: mk(CHOG_DAY[wd], 360), night: mk(CHOG_NIGHT[wd], 1080), approx:true};
}
function currentChoghadiya(){
  const {day, night} = choghadiyaTable();
  const cd = day.find(c => c.isCurrent); if (cd) return {...cd, when:"day"};
  const cn = night.find(c => c.isCurrent); if (cn) return {...cn, when:"night"};
  const {minutes} = localNowParts();
  if (minutes >= 360 && minutes < 1080) return {...day[Math.floor((minutes-360)/90)], when:"day"};
  const m = minutes >= 1080 ? minutes-1080 : minutes+360;
  return {...night[Math.floor(m/90) % 8], when:"night"};
}
function taraChandra(){
  const tb = charts?.transitBala;
  if (tb?.taraBala) return {tara: `${tb.taraBala.name} (${tb.taraBala.tara})`,
    taraGood: !!tb.taraBala.favourable,
    chandra: `Moon in ${tb.chandraBala?.houseFromNatalMoon}th from natal Moon`,
    chandraGood: !!tb.chandraBala?.favourable, source:"engine"};
  const srv = charts?.today || charts?.taraBala || charts?.bala;
  if (srv?.taraBala || srv?.tara) return {tara: srv.taraBala || srv.tara,
    chandra: srv.chandraBala || srv.chandra, source:"engine"};
  const natalMoon = charts?.grahas?.Moon, transitMoon = charts?.transits?.grahas?.Moon;
  if (!natalMoon || !transitMoon) return null;
  const natalNak = NAKSHATRAS.indexOf(natalMoon.nakshatra);
  const transitNak = Math.floor(norm360(transitMoon.longitude) / (360/27));
  const count = ((transitNak - natalNak + 27) % 27) + 1;
  const taraNames = ["Janma","Sampat","Vipat","Kshema","Pratyak","Sadhana","Naidhana","Mitra","Ati-Mitra"];
  const tara = taraNames[(count-1) % 9];
  const house = ((transitMoon.signIndex - natalMoon.signIndex + 12) % 12) + 1;
  return {tara: `${tara} (${count})`, taraGood: [2,4,6,8,9].includes(((count-1)%9)+1),
    chandra: `Moon in ${house}th from natal Moon`, chandraGood: [1,3,6,7,10,11].includes(house),
    source:"computed from engine transits"};
}

/* ---------- remedies / mantra ---------- */
const REMEDY = {
  Sun:{mantra:"Om Suryaya Namaha",day:"Sunday",colour:"deep red / copper",charity:"wheat or jaggery to someone in need",practice:"10 minutes of morning sunlight and one visible, finished task"},
  Moon:{mantra:"Om Chandraya Namaha",day:"Monday",colour:"white / silver",charity:"milk or rice on Mondays",practice:"Evening walk near water; sleep before 11 PM"},
  Mars:{mantra:"Om Mangalaya Namaha",day:"Tuesday",colour:"red",charity:"red lentils (masoor dal)",practice:"Hard exercise before noon; finish one physical task"},
  Mercury:{mantra:"Om Budhaya Namaha",day:"Wednesday",colour:"green",charity:"green vegetables or books for a student",practice:"Write 300 words; clear one inbox/notes backlog"},
  Jupiter:{mantra:"Om Gurave Namaha",day:"Thursday",colour:"yellow / gold",charity:"turmeric, bananas or teaching time",practice:"Study a scripture or mentor someone for 20 minutes"},
  Venus:{mantra:"Om Shukraya Namaha",day:"Friday",colour:"white / pastel",charity:"sweets or clothing on Fridays",practice:"Make one space beautiful; unhurried time with loved ones"},
  Saturn:{mantra:"Om Shanaye Namaha",day:"Saturday",colour:"dark blue / black",charity:"sesame oil, iron, or help for an elderly worker",practice:"One act of service; finish the oldest pending chore"},
  Rahu:{mantra:"Om Rahave Namaha",day:"Saturday",colour:"smoky blue",charity:"coconut or blankets",practice:"One hour offline; single-task the loudest distraction"},
  Ketu:{mantra:"Om Ketave Namaha",day:"Tuesday",colour:"earthy brown",charity:"feed a street dog",practice:"20 minutes of meditation; declutter one drawer"}};
function focusGraha(){
  const sb = charts?.shadbala, ik = charts?.ishtaKashta;
  if (sb) {
    let weakest = null, wr = 9;
    Object.entries(sb).forEach(([n,s]) => { if (s.ratio != null && s.ratio < wr) { wr = s.ratio; weakest = n; } });
    if (weakest) return {graha: weakest, why: `lowest Shadbala ratio (${wr.toFixed(2)})`};
  }
  if (ik) {
    let g = null, k = -1;
    Object.entries(ik).forEach(([n,v]) => { if ((v.kashtaPhala||0) > k) { k = v.kashtaPhala; g = n; } });
    if (g) return {graha: g, why: `highest Kashta phala (${k})`};
  }
  return {graha: VARA_LORD[localNowParts().weekday], why:"lord of today (compute charts for a personal pick)"};
}
function mantraState(){
  const key = todayKey();
  const m = store.get("mantra", {date:key, count:0, streak:0, lastDone:""});
  if (m.date !== key) { m.date = key; m.count = 0; }
  return m;
}
function bumpMantra(n){
  const m = mantraState();
  m.count = Math.max(0, Math.min(108, m.count + n));
  if (m.count >= 108 && m.lastDone !== m.date) {
    const y = new Date(Date.now() - 864e5);
    const yKey = new Intl.DateTimeFormat("en-CA",{timeZone:profile?.timezone||"Asia/Calcutta"}).format(y);
    m.streak = m.lastDone === yKey ? (m.streak||0) + 1 : 1;
    m.lastDone = m.date;
  }
  store.set("mantra", m);
  renderTodayPanels();
}

/* ---------- Today ---------- */
let greetingText = "";
async function loadToday(force = false){
  $("#today-date").textContent = new Intl.DateTimeFormat("en-IN",
    {weekday:"long", day:"numeric", month:"long", year:"numeric", timeZone: profile?.timezone || "Asia/Calcutta"}).format(new Date());
  renderTodayPanels();
  renderPanchangInto($("#today-panchang"), true);
  fetchPanchang().then(d => { if (d && currentScreen === "today") { renderTodayPanels();
    renderPanchangInto($("#today-panchang"), true); } });
  if (!charts) prefetchCharts().then(() => { if (currentScreen === "today") renderTodayPanels(); });
  const cached = store.get("greeting");
  if (!force && cached?.date === todayKey() && cached?.lang === lang()) { setGreeting(cached.text); return; }
  $("#greeting").innerHTML = '<div class="skeleton"></div><div class="skeleton short"></div>';
  try{
    const d = await apiPost("/chat", {mode:"greeting", messages:[], context: chatContext()});
    setGreeting(d.reply); store.set("greeting", {date: todayKey(), text: d.reply, lang: lang()});
  }catch(e){
    $("#greeting").innerHTML = `<p>${e.status === 429
      ? "Your guide is resting — today's message limit is reached. Your chart and journal still work."
      : "The guide could not be reached just now. Check your connection and tap New greeting."}</p>`;
  }
}
function renderTodayPanels(){
  const strip = $("#today-strip"), panels = $("#today-panels");
  if (!strip || !profile) return;
  const p = panchangData(), hora = horaNow(), chog = currentChoghadiya(), tc = taraChandra();
  const nums = personalNumbers(), w = dayWindows();
  const item = (label, val, sub="", cls="") =>
    `<div class="strip-item ${cls}"><span>${esc(label)}</span><strong>${esc(val)}</strong>${sub?`<small>${esc(sub)}</small>`:""}</div>`;
  strip.innerHTML =
    item(p.vara, `${p.paksha} ${p.tithi}`, `Moon in ${p.moonSign}`) +
    item("Nakshatra", p.nakshatra || "—", p.yoga ? `Yoga ${p.yoga}` : "") +
    item("Hora now", hora.lord, hora.start ? `${hora.start} – ${hora.end}` : "") +
    item("Choghadiya", chog.name || "—", chog.start ? `${chog.start} – ${chog.end}` : "",
         CHOG_QUALITY[chog.name] === "good" ? "good" : CHOG_QUALITY[chog.name] ? "warn" : "") +
    (tc ? item("Tara bala", String(tc.tara), tc.source, tc.taraGood ? "good" : "warn") +
          item("Chandra bala", String(tc.chandra), "", tc.chandraGood ? "good" : "warn") : "") +
    item("Personal day", String(nums.day), `Month ${nums.month} · Year ${nums.year}`) +
    item("Rahu kaal", w.rahuKaal || "—", w.approx ? "approx" : "", "warn");
  const fg = focusGraha(), rem = REMEDY[fg.graha], m = mantraState();
  const transitMoon = charts?.transits?.grahas?.Moon, natalMoon = charts?.grahas?.Moon;
  const moonHouse = transitMoon && natalMoon
    ? ((transitMoon.signIndex - natalMoon.signIndex + 12) % 12) + 1 : null;
  const doAvoid = CHOG_QUALITY[chog.name] === "good"
    ? {do:"Start the important thing in this choghadiya.", avoid:"Scattering focus across five half-tasks."}
    : {do:"Routine, review and finishing work.", avoid:"Signing or launching something irreversible in a weak window if it can wait."};
  panels.innerHTML = `
  <div class="grid2">
    <div class="card glass"><h2>Moon today</h2>
      <p>Transit Moon in <strong>${esc(p.moonSign)}</strong>${p.nakshatra ? `, ${esc(p.nakshatra)}` : ""}.
      ${moonHouse ? `That is the <strong>${moonHouse}th house from your natal Moon</strong>.` : "Compute charts in Deep for Moon-vs-natal detail."}</p>
      <p class="muted">Source: ${esc(p.source)}.</p></div>
    <div class="card glass"><h2>Do / avoid</h2>
      <p><span class="pill good">Do</span> ${esc(doAvoid.do)}</p>
      <p><span class="pill warn">Avoid</span> ${esc(doAvoid.avoid)}</p>
      <p class="muted">Abhijit muhurta: ${esc(w.abhijit || "—")}${w.approx ? " (approx)" : ""}</p></div>
  </div>
  <div class="card glass"><p class="eyebrow">Mantra of the day · ${esc(fg.graha)}</p>
    <div class="row spread"><div><h2 style="margin:0">${esc(rem.mantra)}</h2>
      <p class="muted">Chosen for ${esc(fg.why)}. Day: ${esc(rem.day)} · Colour: ${esc(rem.colour)}</p></div>
      <div style="text-align:center"><div class="mantra-count num">${m.count}</div><small class="muted">of 108 · streak ${m.streak||0} day(s)</small></div></div>
    <div class="progress"><i style="width:${m.count/108*100}%"></i></div>
    <div class="row"><button class="primary" id="mantra-plus" type="button">+1 count</button>
      <button class="ghost-btn" id="mantra-plus11" type="button">+11</button>
      <button class="ghost-btn" id="mantra-reset" type="button">Reset</button></div>
    <p><strong>Practice:</strong> ${esc(rem.practice)}. <strong>Charity:</strong> ${esc(rem.charity)}.</p>
    <p class="muted">Simple, fear-free remedies. No gemstones are sold here, ever.</p></div>
  <div class="card glass"><h2>Evening reflection</h2>
    <p>What did today teach you about your ${esc((profile.focusAreas||["focus"])[0] || "focus")}?</p>
    <button class="ghost-btn" id="evening-journal" type="button">Write it in the journal</button></div>`;
  $("#mantra-plus")?.addEventListener("click", () => bumpMantra(1));
  $("#mantra-plus11")?.addEventListener("click", () => bumpMantra(11));
  $("#mantra-reset")?.addEventListener("click", () => { const s = mantraState(); s.count = 0;
    store.set("mantra", s); renderTodayPanels(); });
  $("#evening-journal")?.addEventListener("click", () => show("journal"));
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
function speak(text, btn, onDone){
  if (!("speechSynthesis" in window) || !text) { if (btn) btn.textContent = "Voice not supported here"; onDone?.(); return; }
  if (speechSynthesis.speaking && !onDone) { speechSynthesis.cancel(); if (btn) btn.textContent = t("listen"); return; }
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.94;
  u.lang = lang() === "Hindi" ? "hi-IN" : lang() === "Tamil" ? "ta-IN" : "en-IN";
  const voices = speechSynthesis.getVoices?.() || [];
  const v = voices.find(x => x.lang?.startsWith(u.lang.slice(0,2)));
  if (v) u.voice = v;
  u.onend = () => { if (btn) btn.textContent = t("listen"); onDone?.(); };
  u.onerror = () => { if (btn) btn.textContent = t("listen"); onDone?.(); };
  if (btn) btn.textContent = t("stop");
  speechSynthesis.speak(u);
}

/* ---------- Ask chat: streaming SSE with honest fallback ---------- */
function getChat(){ return store.get("chat", []); }
const FOLLOWUPS = ["Go deeper on that","What timing supports this?","One concrete step for tomorrow?","What should I avoid?"];
function renderChat(streamingText){
  const log = $("#chat-log"); const msgs = getChat();
  log.innerHTML = msgs.length || streamingText != null ? "" :
    '<p class="muted">No messages yet. Ask your first question below — or tap a chip on Today.</p>';
  msgs.forEach((m, i) => {
    const div = document.createElement("div");
    div.className = "msg " + (m.role === "user" ? "user" : "guide");
    div.textContent = m.content;
    if (m.role !== "user") {
      const row = document.createElement("div"); row.className = "msg-actions";
      const b = document.createElement("button"); b.className = "ghost-btn"; b.type = "button"; b.textContent = t("listen");
      b.addEventListener("click", () => speak(m.content, b));
      row.appendChild(b); div.appendChild(row);
      if (i === msgs.length - 1 && streamingText == null) {
        const fu = document.createElement("div"); fu.className = "chips followups";
        FOLLOWUPS.forEach(q => { const c = document.createElement("button");
          c.className = "chip"; c.type = "button"; c.textContent = q;
          c.addEventListener("click", () => sendChat(q)); fu.appendChild(c); });
        div.appendChild(fu);
      }
    }
    log.appendChild(div);
  });
  if (streamingText != null) {
    const div = document.createElement("div");
    div.className = "msg guide typing"; div.textContent = streamingText || "…";
    log.appendChild(div);
  }
  log.lastElementChild?.scrollIntoView({block:"end"});
  $("#chat-regen").hidden = !msgs.some(m => m.role === "user") || streamingText != null;
}
async function streamChat(history, onToken){
  chatAbort = new AbortController();
  const r = await fetch(API + "/chat/stream", {method:"POST",
    headers:{"Content-Type":"application/json"},
    body: JSON.stringify({mode:"chat", messages:history, context: chatContext()}),
    signal: chatAbort.signal});
  if (!r.ok || !r.body) { const e = new Error("stream unavailable"); e.status = r.status; throw e; }
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = "", full = "";
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    buf += dec.decode(value, {stream:true});
    const lines = buf.split("\n"); buf = lines.pop();
    for (const line of lines) {
      const s = line.trim();
      if (!s.startsWith("data:")) continue;
      const payload = s.slice(5).trim();
      if (payload === "[DONE]") continue;
      let token = payload;
      try { const j = JSON.parse(payload);
        token = j.delta ?? j.token ?? j.content ?? j.reply ?? j.choices?.[0]?.delta?.content ?? "";
        if (j.error) { const e = new Error(j.error); e.status = j.status; throw e; }
      } catch(e){ if (e.status) throw e; }
      if (token) { full += token; onToken(full); }
    }
  }
  if (!full) throw new Error("empty stream");
  return full;
}
async function sendChat(text, opts = {}){
  text = (text || "").trim(); if (!text) return null;
  const msgs = getChat();
  if (!opts.regenerate) { msgs.push({role:"user", content:text}); store.set("chat", msgs); }
  renderChat("");
  const status = $("#chat-status"), sendBtn = $("#chat-send");
  status.textContent = "Your guide is thinking…"; sendBtn.disabled = true;
  $("#chat-retry").hidden = true; $("#chat-stop").hidden = false;
  const history = msgs.slice(-12).map(m => ({role:m.role, content:m.content}));
  let reply = null, stopped = false;
  try{
    try { reply = await streamChat(history, partial => renderChat(partial)); }
    catch(e){
      if (e.name === "AbortError") { stopped = true; throw e; }
      if (e.status === 429) throw e;
      const d = await apiPost("/chat", {mode:"chat", messages:history, context: chatContext()});
      reply = d.reply;
      status.textContent = d.model ? `Answered via ${d.model}` : "";
    }
    msgs.push({role:"assistant", content:reply}); store.set("chat", msgs);
    if (!status.textContent.startsWith("Answered")) status.textContent = "";
    lastFailed = null;
  }catch(e){
    if (stopped || e.name === "AbortError") status.textContent = "Stopped. Ask again when ready.";
    else {
      lastFailed = text;
      status.textContent = e.status === 429
        ? "Your guide is resting — today's limit is reached. Try again tomorrow."
        : "That reply did not arrive (free routes sometimes time out). Tap Retry last.";
      $("#chat-retry").hidden = e.status === 429;
    }
  }finally{
    sendBtn.disabled = false; $("#chat-stop").hidden = true; chatAbort = null; renderChat();
  }
  return reply;
}
$("#chat-form").addEventListener("submit", e => {
  e.preventDefault();
  const v = $("#chat-input").value; $("#chat-input").value = ""; sendChat(v);
});
$("#chat-stop").addEventListener("click", () => chatAbort?.abort());
$("#chat-regen").addEventListener("click", () => {
  const msgs = getChat();
  const lastUser = [...msgs].reverse().find(m => m.role === "user");
  if (!lastUser) return;
  while (msgs.length && msgs.at(-1).role !== "user") msgs.pop();
  store.set("chat", msgs);
  sendChat(lastUser.content, {regenerate:true});
});
$("#chat-retry").addEventListener("click", () => {
  if (!lastFailed) return;
  const msgs = getChat();
  if (msgs.at(-1)?.role === "user" && msgs.at(-1)?.content === lastFailed) { msgs.pop(); store.set("chat", msgs); }
  sendChat(lastFailed);
});
$("#chat-clear").addEventListener("click", () => { store.del("chat"); renderChat();
  $("#chat-status").textContent = "History cleared on this device."; });
function recognise(onText){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $("#chat-status").textContent = "Microphone input is not supported in this browser — type instead.";
    voiceLoop = false; syncVoiceLoopBtn(); return; }
  const rec = new SR();
  rec.lang = lang() === "Hindi" ? "hi-IN" : lang() === "Tamil" ? "ta-IN" : "en-IN";
  rec.onresult = e => onText(e.results[0][0].transcript);
  rec.onerror = () => { $("#chat-status").textContent = "Could not hear that — try again or type.";
    if (voiceLoop) { voiceLoop = false; syncVoiceLoopBtn(); } };
  $("#chat-status").textContent = voiceLoop ? "Voice conversation: listening… tap Voice conversation to stop." : "Listening…";
  try{ rec.start(); }catch{}
}
$("#chat-mic").addEventListener("click", () =>
  recognise(txt => { $("#chat-input").value = txt; }));
function syncVoiceLoopBtn(){ $("#chat-voice-loop").setAttribute("aria-pressed", String(voiceLoop)); }
$("#chat-voice-loop").addEventListener("click", () => {
  voiceLoop = !voiceLoop; syncVoiceLoopBtn();
  if (!voiceLoop) { speechSynthesis?.cancel?.(); $("#chat-status").textContent = "Voice conversation stopped."; return; }
  const turn = () => { if (!voiceLoop) return;
    recognise(async txt => {
      if (!voiceLoop) return;
      const reply = await sendChat(txt);
      if (!voiceLoop) return;
      if (reply) speak(reply, null, () => setTimeout(turn, 350));
      else { voiceLoop = false; syncVoiceLoopBtn(); }
    }); };
  turn();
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
function dignityClass(d){
  const s = String(d || "").toLowerCase();
  if (s.includes("exalt")) return "dig-exalted";
  if (s.includes("debil")) return "dig-debilitated";
  if (s.includes("own") || s.includes("moola") || s.includes("mula")) return "dig-own";
  if (s.includes("friend")) return "dig-friend";
  if (s.includes("enemy")) return "dig-enemy";
  return "dig-neutral";
}
function chartSVG(chart, label, tappable = false){
  const bodies = chart?.bodies || {};
  const lagnaIdx = bodies.Lagna?.signIndex ?? 0;
  const byHouse = {};
  Object.entries(bodies).forEach(([name,b]) => {
    const h = b.houseFromDivisionalLagna || ((b.signIndex - lagnaIdx + 12) % 12) + 1;
    (byHouse[h] ||= []).push({name, dignity:b.dignity});
  });
  let cells = "";
  for (let h = 1; h <= 12; h++){
    const [cx, cy] = HOUSE_CENTRE[h];
    const signNum = ((lagnaIdx + h - 1) % 12) + 1;
    const planets = byHouse[h] || [];
    cells += `<polygon class="house" points="${HOUSE_POLY[h]}"/>` +
      `<text class="sign-num" x="${cx}" y="${cy-4.5}" text-anchor="middle">${signNum}</text>` +
      planets.map((p,i) => {
        const x = cx + (i - (planets.length-1)/2) * 8;
        const attrs = tappable && p.name !== "Lagna"
          ? ` data-planet="${esc(p.name)}" tabindex="0" role="button" aria-label="${esc(p.name)} details"` : "";
        return `<text class="planet ${dignityClass(p.dignity)}" x="${x}" y="${cy+5}" text-anchor="middle"${attrs}>${esc(ABBR[p.name] || p.name.slice(0,2))}</text>`;
      }).join("");
  }
  return `<svg class="chart-svg draw" viewBox="0 0 100 100" role="img" aria-label="${esc(label)} chart">${cells}</svg>`;
}
function openSheet(title, html){
  $("#modal-title").textContent = title;
  $("#modal-body").innerHTML = html;
  $("#chart-modal").hidden = false; $("#modal-close").focus();
}
function planetSheet(name){
  const g = charts?.grahas?.[name]; if (!g) return;
  const sb = charts.shadbala?.[name], vm = charts.vimshopaka?.[name], ik = charts.ishtaKashta?.[name];
  const kp = charts.kp?.grahas?.[name] || charts.kp?.planets?.[name];
  const sp = charts.sensitivePoints?.[name];
  const kv = (k,v) => v == null || v === "" ? "" : `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`;
  openSheet(`${name} — ${g.sign} ${g.degreeInSign?.toFixed(2)}°`, `
    <div class="kv">
      ${kv("Nakshatra", `${g.nakshatra} pada ${g.pada}`)}
      ${kv("House (lagna)", g.houseFromLagna)}${kv("House (Moon)", g.houseFromMoon)}
      ${kv("Dignity", g.dignity || "—")}${kv("Retrograde", g.retrograde ? "Yes" : "No")}
      ${sb ? kv("Shadbala", `${sb.totalRupas} / ${sb.requiredRupas} rupa (×${sb.ratio?.toFixed(2)})`) : ""}
      ${vm ? kv("Vimshopaka", `${vm.shodashvarga} / 20`) : ""}
      ${ik ? kv("Ishta / Kashta", `${ik.ishtaPhala} / ${ik.kashtaPhala}`) : ""}
      ${kp ? kv("KP sub-lord", kp.subLord || kp.sub_lord) : ""}
      ${sp ? kv("Pushkara navamsha", sp.pushkaraNavamsha ? "Yes" : "No") : ""}
      ${sp ? kv("Mrityu bhaga", sp.mrityuBhaga ? "Flagged" : "No") : ""}
    </div>
    <p class="muted">Computed placements and classical scores. Tap Analyse by life area for cited interpretation.</p>`);
}
function syncSettingsUI(){
  $("#set-ayanamsa").value = settings.ayanamsa;
  $("#set-node").value = settings.nodeType;
  $("#set-dashayear").value = String(settings.dashaYearDays);
  $("#set-topo").checked = !!settings.topocentric;
}
async function fetchCharts(){
  const data = await apiPost("/charts", {
    birthDate: profile.birthDate, birthTime: profile.birthTime, lat: profile.lat, lon: profile.lon,
    timezone: profile.timezone, ayanamsa: settings.ayanamsa, topocentric: settings.topocentric,
    nodeType: settings.nodeType, dashaYearDays: settings.dashaYearDays});
  charts = data;
  store.set("chartsCache", {key: settingsKey(), data});
  return data;
}
let prefetching = null;
function prefetchCharts(){
  if (!profile || charts) return Promise.resolve(charts);
  prefetching ||= fetchCharts().catch(() => null).finally(() => prefetching = null);
  return prefetching;
}
async function loadCharts(){
  if (!profile) return;
  settings = {ayanamsa: $("#set-ayanamsa").value, nodeType: $("#set-node").value,
              dashaYearDays: parseFloat($("#set-dashayear").value), topocentric: $("#set-topo").checked};
  store.set("settings", settings);
  const status = $("#charts-status"), btn = $("#charts-load");
  status.textContent = "Computing with the Swiss Ephemeris engine…"; btn.disabled = true;
  $("#deep-results").innerHTML = '<div class="card glass"><div class="skeleton tall"></div><div class="skeleton"></div><div class="skeleton short"></div></div>';
  try{
    await fetchCharts();
    status.textContent = `Computed ${new Date(charts.computedAt).toLocaleString()} · ${charts.ephemeris || ""}`;
    renderDeep(); renderRail();
  }catch(e){
    status.textContent = e.status === 429 ? "Chart engine limit reached for today — cached charts still show below."
      : "Chart engine unreachable. Check connection and retry; nothing was faked.";
    renderDeep();
  }finally{ btn.disabled = false; }
}
$("#charts-load").addEventListener("click", loadCharts);
function table(headers, rows){
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead>` +
    `<tbody>${rows.join("")}</tbody></table></div>`;
}
const tr = (cells, cls="") => `<tr class="${cls}">${cells.map(c=>`<td>${c}</td>`).join("")}</tr>`;

function sudarshanaChart(pivotName){
  const dc = charts.divisionalCharts?.D1; if (!dc?.bodies) return null;
  const pivot = dc.bodies[pivotName]; if (!pivot) return null;
  const bodies = {};
  Object.entries(dc.bodies).forEach(([n,b]) => {
    bodies[n] = {...b, houseFromDivisionalLagna: ((b.signIndex - pivot.signIndex + 12) % 12) + 1};
  });
  bodies.Lagna = {signIndex: pivot.signIndex, sign: pivot.sign, houseFromDivisionalLagna: 1};
  return {bodies};
}
function renderDeep(){
  const box = $("#deep-results");
  if (!charts) { box.innerHTML = `<div class="card glass"><div class="skeleton tall"></div>
    <p>Tap “Compute my charts” to load all sixteen divisional charts and strength scores.</p></div>`; return; }
  const L = charts.lagna || {}, G = charts.grahas || {}, cur = charts.vimshottari?.current;
  const dc = charts.divisionalCharts || {};
  let html = `<div class="card glass"><h2>Essentials</h2>
    <div class="kv">
      <div><span>Lagna</span><strong>${esc(L.sign)} ${L.degreeInSign?.toFixed(2)}°</strong><br><small>${esc(L.nakshatra)} pada ${L.pada}</small></div>
      <div><span>Moon</span><strong>${esc(G.Moon?.sign)}</strong><br><small>${esc(G.Moon?.nakshatra)}-${G.Moon?.pada}</small></div>
      <div><span>Sun</span><strong>${esc(G.Sun?.sign)}</strong><br><small>${esc(G.Sun?.nakshatra||"")}</small></div>
      ${cur ? `<div><span>Dasha now</span><strong>${esc(cur.mahadasha?.lord)} / ${esc(cur.antardasha?.lord)}${cur.pratyantardasha ? " / " + esc(cur.pratyantardasha.lord) : ""}</strong></div>` : ""}
    </div>
    ${charts.vargottama?.length ? `<p>Vargottama: ${esc(charts.vargottama.join(", "))}</p>` : ""}
    ${!profile.timeKnown ? '<p class="error">Birth time unknown — lagna and divisional charts are provisional.</p>' : ""}
    <p class="muted">${esc((charts.notes||[]).join(" "))}</p>
    ${dc.D1 ? `<h3>D1 Rashi — tap a planet</h3>${chartSVG(dc.D1, "D1", true)}
      <div class="legend"><span><i style="background:var(--success)"></i>Exalted</span>
      <span><i style="background:var(--teal)"></i>Own sign</span>
      <span><i style="background:var(--accent)"></i>Friend</span>
      <span><i style="background:var(--warning)"></i>Enemy</span>
      <span><i style="background:var(--error)"></i>Debilitated</span></div>` : ""}
  </div>`;

  const sud = [["Lagna","Lagna"],["Chandra (Moon)","Moon"],["Surya (Sun)","Sun"]]
    .map(([label,pivot]) => [label, sudarshanaChart(pivot)]).filter(([,c]) => c);
  if (sud.length === 3) html += `<div class="card glass"><h2>Sudarshana — three pillars</h2>
    <p class="muted">The same chart read from Lagna, Moon and Sun. A theme seen in all three is a strong witness.</p>
    <div class="gallery">${sud.map(([label,c]) =>
      `<div class="chart-tile" role="img" aria-label="Sudarshana ${esc(label)}">${chartSVG(c, label)}<h3>${esc(label)}</h3></div>`).join("")}
    </div></div>`;

  html += `<div class="card glass"><h2>Sixteen divisional charts</h2><div class="gallery">` +
    Object.keys(D_PURPOSE).filter(k => dc[k]).map(k =>
      `<button type="button" class="chart-tile" data-chart="${k}">${chartSVG(dc[k], k)}
       <h3>${k} ${esc(dc[k].name||"")}</h3><p>${esc(D_PURPOSE[k])}</p></button>`).join("") +
    `</div></div>`;

  html += `<div class="card glass"><h2>Planets — tap a row</h2>` + table(
    ["Graha","Sign","Degree","Nakshatra","House","Dignity"],
    Object.entries(G).map(([n,g]) => tr([esc(n)+(g.retrograde?" (R)":""), esc(g.sign),
      g.degreeInSign?.toFixed(2)+"°", `${esc(g.nakshatra)}-${g.pada}`, g.houseFromLagna,
      esc(g.dignity||"—")], "clickable").replace("<tr", `<tr data-planet-row="${esc(n)}" tabindex="0"`))) + `</div>`;

  if (charts.yogas?.length) html += `<div class="card glass"><h2>Yogas (rule-detected)</h2>` +
    charts.yogas.map(y=>`<p><strong>${esc(y.name)}</strong> — ${esc(y.evidence)}</p>`).join("") + `</div>`;

  if (charts.vimshottari?.mahadashas) {
    const now = Date.now();
    html += `<div class="card glass"><h2>Vimshottari dasha</h2><div class="dasha-scroll">` +
      charts.vimshottari.mahadashas.map(m => {
        const isNow = now >= Date.parse(m.start) && now < Date.parse(m.end);
        return `<div class="dasha-seg ${isNow?"now":""}"><strong>${esc(m.lord)}</strong>
          <small>${esc(String(m.start).slice(0,10))}</small><small>→ ${esc(String(m.end).slice(0,10))}</small></div>`;
      }).join("") + `</div>
      ${cur?.antardasha ? `<p>Antardasha now: <strong>${esc(cur.antardasha.lord)}</strong>
        ${esc(String(cur.antardasha.start||"").slice(0,10))} → ${esc(String(cur.antardasha.end||"").slice(0,10))}</p>` : ""}
      </div>`;
  }

  if (charts.shadbala) html += `<div class="card glass"><h2>Shadbala (classical strength)</h2>` +
    Object.entries(charts.shadbala).map(([n,s]) => {
      const max = 1.6, pct = Math.min(100, (s.ratio||0)/max*100), reqPct = 1/max*100;
      return `<div class="bar-row"><span>${esc(n)}</span>
        <span class="bar"><i style="width:${pct}%"></i><span class="req" style="left:${reqPct}%"></span></span>
        <span class="num">${s.totalRupas} / ${s.requiredRupas} · ×${s.ratio?.toFixed(2)}</span></div>`;
    }).join("") + `<p class="muted">White tick = classical requirement (ratio 1.0). Scores are model outputs, not measured accuracy.</p></div>`;

  if (charts.ashtakavarga?.sarva) {
    const sarva = charts.ashtakavarga.sarva, lo = Math.min(...sarva), hi = Math.max(...sarva);
    html += `<div class="card glass"><h2>Sarvashtakavarga heatmap (total ${sarva.reduce((a,b)=>a+b,0)})</h2>
    <div class="av-grid">${sarva.map((v,i) => {
      const f = hi === lo ? .5 : (v-lo)/(hi-lo);
      return `<div class="av-cell" style="background:color-mix(in oklch,var(--heat-hi) ${Math.round(f*100)}%,var(--heat-lo))">
        <strong>${v}</strong><span>${SIGNS[i]}</span></div>`; }).join("")}</div>
    <div class="legend"><span><i style="background:var(--heat-lo)"></i>Weaker sign (${lo})</span>
    <span><i style="background:var(--heat-hi)"></i>Stronger sign (${hi})</span>
    <span>Transits through high-bindu signs are classically favoured.</span></div></div>`;
  }

  if (charts.vimshopaka || charts.ishtaKashta) {
    const names = Object.keys(charts.vimshopaka || charts.ishtaKashta || {});
    html += `<div class="card glass"><h2>Vimshopaka &amp; Ishta/Kashta</h2>` + table(
      ["Graha","Shodashvarga /20","Ishta","Kashta"],
      names.map(n => tr([esc(n), charts.vimshopaka?.[n]?.shodashvarga ?? "—",
        charts.ishtaKashta?.[n]?.ishtaPhala ?? "—", charts.ishtaKashta?.[n]?.kashtaPhala ?? "—"]))) + `</div>`;
  }

  const fg = focusGraha(), rem = REMEDY[fg.graha];
  html += `<div class="card glass"><h2>Remedies &amp; practice</h2>
    <p>Focus graha: <strong>${esc(fg.graha)}</strong> (${esc(fg.why)}).</p>
    <div class="kv"><div><span>Mantra</span><strong>${esc(rem.mantra)}</strong></div>
    <div><span>Day</span><strong>${esc(rem.day)}</strong></div>
    <div><span>Colour</span><strong>${esc(rem.colour)}</strong></div>
    <div><span>Charity</span><strong>${esc(rem.charity)}</strong></div></div>
    <p><strong>Practice:</strong> ${esc(rem.practice)}. Track the daily count on Today — streak ${mantraState().streak||0} day(s).</p>
    <p class="muted">No gemstone selling, no fear. Small consistent practice over expensive panic.</p></div>`;

  if (charts.transits?.grahas) {
    const ingress = charts.transits.ingress || charts.ingress || {};
    html += `<div class="card glass"><h2>Transits now</h2>` + table(
      ["Graha","Sign","Degree","From lagna","Next ingress"],
      GRAHAS.filter(n => charts.transits.grahas[n]).map(n => {
        const g = charts.transits.grahas[n];
        const ingRaw = ingress[n];
        const ing = ingRaw?.atUtc ? `${String(ingRaw.atUtc).slice(0,10)} → ${ingRaw.toSign} (${Math.round(ingRaw.daysUntil)}d)`
          : ingRaw?.date || ingRaw?.ingressDate || g.nextIngress || g.ingressDate;
        const left = g.degreeInSign != null ? `${(30-g.degreeInSign).toFixed(1)}° left in sign` : "—";
        return tr([esc(n), esc(g.sign), g.degreeInSign?.toFixed(2)+"°", g.houseFromLagna,
          ing ? esc(String(ing)) : `<span class="muted">${left}</span>`]);
      })) + `<p class="muted">Ingress dates appear when the engine provides them; otherwise degrees remaining are shown.</p></div>`;
  }

  if (charts.kp?.cuspsPlacidus) html += `<div class="card glass"><h2>KP cusps (Placidus, 249 sub-lords)</h2>` + table(
    ["House","Sign","Degree","Star lord","Sub lord","Sub-sub"],
    charts.kp.cuspsPlacidus.map(c => tr([c.house, esc(c.sign), c.degreeInSign?.toFixed(2)+"°",
      esc(c.starLord), esc(c.subLord), esc(c.subSubLord)]))) + `</div>`;

  if (charts.dashas) {
    const rows = [];
    for (const [sys, v] of Object.entries(charts.dashas)) {
      if (sys === "convergence" || !v || typeof v !== "object") continue;
      const walk = (label, node) => { if (node?.current) rows.push(tr([esc(label),
        esc(node.current.lord || node.current.sign || "—"),
        `${esc(String(node.current.start||"").slice(0,10))} → ${esc(String(node.current.end||"").slice(0,10))}`,
        node.applicable === false ? "not applicable" : ""])); };
      if (v.current) walk(sys, v);
      else Object.entries(v).forEach(([k,node]) => walk(sys+" "+k, node));
    }
    if (rows.length) html += `<div class="card glass"><h2>Multi-dasha timing</h2>` +
      table(["System","Current","Window",""], rows) + `</div>`;
    const conv = charts.dashas.convergence;
    if (Array.isArray(conv) && conv.length) html += `<div class="card glass"><h2>Dasha convergence windows</h2>` +
      conv.slice(0,8).map(c => `<p>${esc(typeof c === "string" ? c :
        [c.start, c.end, c.theme || c.lords?.join("/") || c.note].filter(Boolean).join(" · ") ||
        JSON.stringify(c).slice(0,200))}</p>`).join("") + `</div>`;
  }

  if (charts.kakshaTransits) html += `<div class="card glass"><h2>Kaksha transits today</h2>` + table(
    ["Graha","Sign","Kaksha","Lord","Bindu","Sarva"],
    Object.entries(charts.kakshaTransits).map(([n,k]) => tr([esc(n), esc(k.sign), k.kakshaIndex,
      esc(k.kakshaLord), k.binduInBhinna ? "yes" : "no", k.sarvaOfSign]))) + `</div>`;

  if (charts.sensitivity?.length) html += `<div class="card glass"><h2>Birth-time sensitivity</h2>` + table(
    ["Offset","Lagna","What flips"],
    charts.sensitivity.map(s => tr([(s.offsetMinutes>0?"+":"")+s.offsetMinutes+" min",
      `${esc(s.lagnaSign)} ${s.lagnaDegreeInSign?.toFixed(2)}°`, esc((s.flips||[]).join("; ") || "—")]))) + `</div>`;

  box.innerHTML = html;
  $$("[data-chart]", box).forEach(tile => tile.addEventListener("click", () => {
    const k = tile.dataset.chart;
    openSheet(`${k} ${dc[k].name||""} — ${D_PURPOSE[k]}`,
      chartSVG(dc[k], k, k === "D1") + table(["Body","Sign","House","Dignity","Boundary"],
        Object.entries(dc[k].bodies||{}).map(([n,b]) => tr([esc(n), esc(b.sign),
          b.houseFromDivisionalLagna ?? "—", esc(b.dignity||"—"),
          b.timeSensitive ? "time-sensitive" : (b.boundaryDistanceDeg?.toFixed(2)+"°")]))) +
      `<p class="muted">Tap a planet in D1 for its full detail sheet.</p>`);
    wirePlanetTaps($("#modal-body"));
  }));
  wirePlanetTaps(box);
}
function wirePlanetTaps(root){
  $$("[data-planet]", root).forEach(el => {
    el.addEventListener("click", () => planetSheet(el.dataset.planet));
    el.addEventListener("keydown", e => { if (e.key === "Enter") planetSheet(el.dataset.planet); });
  });
  $$("[data-planet-row]", root).forEach(el => {
    el.addEventListener("click", () => planetSheet(el.dataset.planetRow));
    el.addEventListener("keydown", e => { if (e.key === "Enter") planetSheet(el.dataset.planetRow); });
  });
}
$("#modal-close").addEventListener("click", () => $("#chart-modal").hidden = true);
$("#chart-modal").addEventListener("click", e => { if (e.target.id === "chart-modal") e.target.hidden = true; });
document.addEventListener("keydown", e => { if (e.key === "Escape") $("#chart-modal").hidden = true; });

/* rectification UI (exploratory; never auto-applies) */
function renderRectifyEvents(){
  const box = $("#rectify-events"); if (!box) return;
  const events = store.get("lifeEvents", []);
  const rows = events.length ? events : [{date:"",label:""}];
  box.innerHTML = rows.map((e,i) => `<div class="grid2 rectify-row">
    <label>Event date <input type="date" class="rectify-date" value="${esc(e.date||"")}"></label>
    <label>Event <input class="rectify-label" maxlength="120" value="${esc(e.label||"")}" placeholder="Joined first job"></label>
  </div>`).join("");
}
$("#rectify-add").addEventListener("click", () => {
  const ev = collectRectifyEvents(); ev.push({date:"",label:""});
  store.set("lifeEvents", ev.filter(e => e.date || e.label)); renderRectifyEvents();
  const box = $("#rectify-events");
  box.insertAdjacentHTML("beforeend", `<div class="grid2 rectify-row">
    <label>Event date <input type="date" class="rectify-date"></label>
    <label>Event <input class="rectify-label" maxlength="120" placeholder="First foreign trip"></label></div>`);
});
function collectRectifyEvents(){
  return $$(".rectify-row").map(r => ({date: $(".rectify-date", r).value,
    label: $(".rectify-label", r).value.trim()})).filter(e => e.date);
}
$("#rectify-run").addEventListener("click", async () => {
  const out = $("#rectify-result"), events = collectRectifyEvents();
  if (!events.length) { out.innerHTML = "<p>Add at least one dated life event first.</p>"; return; }
  store.set("lifeEvents", events);
  out.innerHTML = '<div class="skeleton"></div><div class="skeleton short"></div>';
  try{
    const d = await apiPost("/rectify", {birthDate: profile.birthDate, birthTime: profile.birthTime,
      lat: profile.lat, lon: profile.lon, timezone: profile.timezone, events}, 60000);
    const ranked = d.ranked || d.results || d.offsets || [];
    out.innerHTML = `<p class="muted">Exploratory heuristic${d.exploratory ? " (engine-labelled)" : ""} — two or three events cannot overrule a known birth time.</p>` +
      (ranked.length ? table(["Offset","Lagna","Score","Evidence"],
        ranked.slice(0,10).map(r => tr([
          `${r.offsetMinutes > 0 ? "+" : ""}${r.offsetMinutes ?? r.offset ?? "—"} min`,
          esc(r.lagnaSign || r.lagna || "—"), r.score ?? "—",
          esc((r.evidence || []).join("; ") || r.note || "—")])))
        : `<p>${esc(JSON.stringify(d).slice(0,400))}</p>`);
  }catch(e){
    out.innerHTML = `<p>${e.status === 429 ? "Rectification limit reached for today."
      : "Rectification engine unreachable just now. Your profile is unchanged."}</p>`;
  }
});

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
    out.innerHTML = `<div class="card glass"><h3>${esc(area)}</h3><p style="white-space:pre-wrap">${esc(d.reply)}</p></div>`;
    const readings = store.get("readings", []);
    readings.push({kind:"analysis", area, at:new Date().toISOString(), text:d.reply});
    store.set("readings", readings.slice(-50));
  }catch(e){
    out.innerHTML = `<p>${e.status===429 ? "Guide resting — daily limit reached." :
      "Analysis did not arrive (free routes sometimes time out). Tap the area again to retry."}</p>`;
  }finally{ btn.disabled = false; }
}

/* ---------- Panchang screen ---------- */
function renderPanchangInto(el, compact=false){
  if (!el) return;
  const p = panchangData(), w = dayWindows();
  el.innerHTML = `${compact ? "<h2>Panchang today</h2>" : ""}
    <p><strong>${esc(p.paksha)} ${esc(p.tithi)}</strong> · ${esc(p.vara)} · Moon in ${esc(p.moonSign)} · Sun in ${esc(p.sunSign)}</p>
    <p class="muted">Nakshatra ${esc(p.nakshatra||"—")} · Yoga ${esc(p.yoga||"—")} · Karana ${esc(p.karana||"—")}.
    Sunrise ${esc(w.sunrise||"—")}, sunset ${esc(w.sunset||"—")}. Source: ${esc(p.source)}${w.approx ? "; windows approximated from a 6 AM–6 PM solar day until the server panchang is live" : ""}.</p>`;
}
async function renderPanchangScreen(){
  const el = $("#panchang-body");
  el.innerHTML = '<div class="card glass"><div class="skeleton tall"></div><div class="skeleton"></div></div>';
  await fetchPanchang();
  const p = panchangData(), w = dayWindows(), chog = choghadiyaTable(), hora = horaTable();
  const curChog = currentChoghadiya(), curHora = horaNow();
  const slotRows = (arr, curIdx, when) => arr.map(c => tr(
    [esc(c.name), `${esc(c.start)} – ${esc(c.end)}`,
     `<span class="pill ${CHOG_QUALITY[c.name]==="good"?"good":CHOG_QUALITY[c.name]==="bad"?"bad":"warn"}">${esc(c.quality || CHOG_QUALITY[c.name]||"")}</span>`],
    curChog.when === when && c.idx === curIdx ? "current" : ""));
  el.innerHTML = `
  <div class="card glass"><h2>${esc(p.vara)} · ${esc(p.paksha)} ${esc(p.tithi)}</h2>
    <div class="kv">
      <div><span>Tithi</span><strong>${esc(p.paksha)} ${esc(p.tithi)}</strong></div>
      <div><span>Nakshatra</span><strong>${esc(p.nakshatra||"—")}</strong></div>
      <div><span>Yoga</span><strong>${esc(p.yoga||"—")}</strong></div>
      <div><span>Karana</span><strong>${esc(p.karana||"—")}</strong></div>
      <div><span>Vara</span><strong>${esc(p.vara)}</strong></div>
      <div><span>Moon / Sun</span><strong>${esc(p.moonSign)} / ${esc(p.sunSign)}</strong></div>
    </div>
    <p class="muted">Source: ${esc(p.source)}.</p></div>
  <div class="card glass"><h2>Day windows${w.approx ? " (approximate)" : ""}</h2>
    <div class="kv">
      <div><span>Sunrise</span><strong>${esc(w.sunrise||"—")}</strong></div>
      <div><span>Sunset</span><strong>${esc(w.sunset||"—")}</strong></div>
      <div><span>Abhijit</span><strong>${esc(w.abhijit||"—")}</strong></div>
      <div><span>Rahu kaal</span><strong>${esc(w.rahuKaal||"—")}</strong></div>
      <div><span>Yamaganda</span><strong>${esc(w.yamaganda||"—")}</strong></div>
      <div><span>Gulika</span><strong>${esc(w.gulika||"—")}</strong></div>
    </div>${w.approx ? '<p class="muted">Approximated from a 6 AM–6 PM solar day. Exact sunrise-based windows arrive with the server panchang endpoint.</p>' : ""}</div>
  <div class="card glass"><h2>Choghadiya — day</h2>${table(["Name","Window","Quality"], slotRows(chog.day, curChog.idx, "day"))}</div>
  <div class="card glass"><h2>Choghadiya — night</h2>${table(["Name","Window","Quality"], slotRows(chog.night, curChog.idx, "night"))}</div>
  <div class="card glass"><h2>Hora table</h2>${table(["Hora lord","Window"],
    hora.map(h => tr([esc(h.lord), `${esc(h.start)} – ${esc(h.end)}`], h.idx === curHora.idx ? "current" : "")))}
    <p class="muted">Current slot is highlighted. ${hora[0]?.approx ? "Hora approximated from 6 AM; server panchang will use true sunrise." : ""}</p></div>`;
}

/* ---------- Compatibility ---------- */
function restoreCompat(){
  const partner = store.get("partner");
  if (!partner) return;
  const f = $("#compat-form");
  field(f,"name").value = partner.name || ""; field(f,"birthDate").value = partner.birthDate || "";
  field(f,"birthTime").value = partner.birthTime || "06:00";
  field(f,"lat").value = partner.lat ?? ""; field(f,"lon").value = partner.lon ?? "";
  field(f,"timezone").value = partner.timezone || "Asia/Calcutta";
}
function manglik(chart){
  const mars = chart?.grahas?.Mars; if (!mars) return null;
  const fromLagna = mars.houseFromLagna, fromMoon = mars.houseFromMoon;
  const houses = [1,2,4,7,8,12];
  return {fromLagna, fromMoon, flagged: houses.includes(fromLagna) || houses.includes(fromMoon)};
}
$("#compat-form").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $("#compat-error"), out = $("#compat-result");
  const partner = {name: field(f,"name").value.trim() || "Partner",
    birthDate: field(f,"birthDate").value, birthTime: field(f,"birthTime").value || "06:00",
    lat: parseFloat(field(f,"lat").value), lon: parseFloat(field(f,"lon").value),
    timezone: field(f,"timezone").value.trim() || "Asia/Calcutta"};
  if (!partner.birthDate || Number.isNaN(partner.lat) || Number.isNaN(partner.lon)) {
    err.textContent = "Partner birth date and coordinates are needed."; err.hidden = false; return;
  }
  err.hidden = true; store.set("partner", partner);
  out.innerHTML = '<div class="card glass"><div class="skeleton tall"></div><div class="skeleton"></div></div>';
  const mine = {birthDate: profile.birthDate, birthTime: profile.birthTime, lat: profile.lat,
                lon: profile.lon, timezone: profile.timezone};
  try{
    const d = await apiPost("/compat", {a: mine, b: partner}, 60000);
    const total = d.total ?? d.score ?? d.guna?.total ?? d.ashtakoota?.total;
    const max = d.maxTotal ?? d.max ?? d.guna?.max ?? 36;
    const parts = d.breakdown || d.kootas || d.ashtakoota?.breakdown || d.ashtakoota || d.guna?.breakdown || [];
    const detail = v => [v.a && v.b ? `${v.a} / ${v.b}` : "", v.aLord ? `${v.aLord} / ${v.bLord}` : "",
      v.aToB?.name ? `${v.aToB.name} / ${v.bToA?.name}` : "", v.note || ""].filter(Boolean).join(" · ");
    const rows = Array.isArray(parts) ? parts.map(k => tr([
      esc(k.name || k.koota || "—"), `${k.score ?? k.points ?? "—"} / ${k.max ?? "—"}`,
      esc(k.note || k.detail || k.evidence || "")]))
      : Object.entries(parts).filter(([,v]) => v && typeof v === "object" && "score" in v)
        .map(([k,v]) => tr([esc(k.replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase())),
          `${v.score} / ${v.max}`, esc(detail(v))]));
    const ma = d.a?.manglik, mb = d.b?.manglik;
    const mangLine = (label, m) => m ? `${label}: <strong>${m.isManglik ? "flagged" : "not flagged"}</strong>
      (Mars ${esc(m.marsSign||"")}, ${m.marsHouseFromLagna}th from lagna, ${m.marsHouseFromMoon}th from Moon)` : "";
    out.innerHTML = `<div class="card glass"><p class="eyebrow">Ashtakoota</p>
      <div class="score-ring num">${total ?? "—"}<small style="font-size:22px"> / ${max}</small></div>
      <div class="progress"><i style="width:${total ? total/max*100 : 0}%"></i></div>
      <p>${d.band ? `<span class="pill good">${esc(d.band)}</span>` : ""}
      ${d.percent != null ? `<span class="pill">${d.percent}%</span>` : ""}
      ${d.a ? `<span class="muted">Moon: you ${esc(d.a.moonSign)} ${esc(d.a.moonNakshatra)} · ${esc(partner.name)} ${esc(d.b.moonSign)} ${esc(d.b.moonNakshatra)}</span>` : ""}</p>
      ${rows.length ? table(["Koota","Score","Why"], rows) : ""}
      ${ma || mb ? `<p>Manglik — ${mangLine("you", ma)}; ${mangLine(esc(partner.name), mb)}.
        ${d.bothManglik ? "Both flagged: classically said to cancel." : ""}</p>` : ""}
      <p class="muted">${esc((d.notes || []).join(" ") || d.summary || "Classical model output — one lens among many, not a verdict.")}</p></div>`;
    return;
  }catch(e){ if (e.status === 429) { out.innerHTML = '<div class="card glass"><p>Compatibility limit reached for today.</p></div>'; return; } }
  /* Fallback while /compat is not live: real charts for both, partial cited view. */
  try{
    if (!charts) await fetchCharts();
    const theirs = await apiPost("/charts", {...partner, ayanamsa: settings.ayanamsa,
      nodeType: settings.nodeType, dashaYearDays: settings.dashaYearDays, topocentric: settings.topocentric}, 60000);
    const myM = manglik(charts), theirM = manglik(theirs);
    const moonRow = (label, c) => tr([esc(label), esc(c.grahas?.Moon?.sign||"—"),
      `${esc(c.grahas?.Moon?.nakshatra||"—")} pada ${c.grahas?.Moon?.pada ?? "—"}`,
      esc(c.lagna?.sign||"—")]);
    out.innerHTML = `<div class="card glass"><h2>${esc(profile.name)} × ${esc(partner.name)}</h2>
      <p class="muted">The full 36-guna Ashtakoota endpoint is still being deployed — this is a partial,
      chart-cited view, not a guna score. Nothing here is faked.</p>
      ${table(["","Moon sign","Moon nakshatra","Lagna"], [moonRow(profile.name, charts), moonRow(partner.name, theirs)])}
      <p>Manglik check (Mars in 1/2/4/7/8/12 from lagna or Moon) —
        you: <strong>${myM?.flagged ? "flagged" : "not flagged"}</strong> (Mars ${myM?.fromLagna}th from lagna, ${myM?.fromMoon}th from Moon);
        ${esc(partner.name)}: <strong>${theirM?.flagged ? "flagged" : "not flagged"}</strong> (Mars ${theirM?.fromLagna}th from lagna, ${theirM?.fromMoon}th from Moon).</p>
      <p class="muted">Classical Manglik rules have many cancellations; treat a flag as a prompt for a fuller reading, not a rejection.</p></div>`;
  }catch(e){
    out.innerHTML = `<div class="card glass"><p>${e.status === 429
      ? "Chart limit reached for today — try tomorrow."
      : "Could not compute both charts just now. Check connection and retry."}</p></div>`;
  }
});

/* ---------- Tarot ---------- */
const TAROT = [["The Fool","Begin lightly; trust the first step.","Hesitation dressed as caution."],
["The Magician","Tools are in hand — act with focus.","Scattered effort; check the trick."],
["The High Priestess","Listen inward before deciding.","Ignoring the quiet signal."],
["The Empress","Nourish what you want to grow.","Overgiving; refill yourself first."],
["The Emperor","Structure first, then speed.","Rigidity is blocking the door."],
["The Hierophant","Learn from a proven path.","Question the inherited rule."],
["The Lovers","Choose in alignment, not pressure.","A values mismatch needs naming."],
["The Chariot","Direction plus discipline wins.","Pulling in two directions."],
["Strength","Gentle persistence over force.","Self-doubt is louder than facts."],
["The Hermit","Solitude clarifies the next move.","Isolation has stopped helping."],
["Wheel of Fortune","A turn is coming — stay ready.","Resisting a change already here."],
["Justice","Facts and fairness settle it.","An imbalance to correct honestly."],
["The Hanged Man","Pause; see it inverted.","Stalling without the insight."],
["Death","End cleanly to begin truly.","Clinging to a finished chapter."],
["Temperance","Blend, pace, moderate.","Excess in one direction."],
["The Devil","Name the attachment to loosen it.","Breaking a pattern — keep going."],
["The Tower","What falls was not load-bearing.","Delaying a needed shake-up."],
["The Star","Hope with a plan heals.","Faith needs one concrete step."],
["The Moon","Not all is visible yet — wait.","Confusion lifting; trust slowly."],
["The Sun","Clarity and warmth return.","Joy postponed — let it in."],
["Judgement","Answer the call you keep hearing.","Self-doubt at the threshold."],
["The World","Completion; integrate the lesson.","One last loose end to tie."]];
const SPREAD_LABELS = {1:["Today"], 3:["Past / root","Present","Next step"],
  5:["Situation","Challenge","Root","Advice","Outcome"]};
let lastTarot = null;
$("#tarot-draw").addEventListener("click", () => {
  const n = +$("#tarot-spread").value;
  const seedStr = ($("#tarot-q").value || "") + Date.now();
  let seed = [...seedStr].reduce((a,c)=>a*31 + c.charCodeAt(0), 7);
  const rnd = () => (seed = (seed*1103515245 + 12345) % 2147483648) / 2147483648;
  const deck = [...TAROT];
  const drawn = Array.from({length:n}, () => {
    const card = deck.splice(Math.floor(rnd()*deck.length),1)[0];
    return {name: card[0], upright: card[1], reversed: card[2], isReversed: rnd() < 0.3};
  });
  lastTarot = {question: $("#tarot-q").value, drawn};
  $("#tarot-result").innerHTML = drawn.map((c,i) =>
    `<div class="tarot-card ${c.isReversed?"reversed":""}"><p class="eyebrow">${SPREAD_LABELS[n][i]}</p>
     <span class="glyph" aria-hidden="true">✦</span><h3>${esc(c.name)}${c.isReversed?" (reversed)":""}</h3>
     <p>${esc(c.isReversed ? c.reversed : c.upright)}</p></div>`).join("");
  $("#tarot-ai").hidden = false; $("#tarot-ai-result").innerHTML = "";
  const readings = store.get("readings", []);
  readings.push({kind:"tarot", at:new Date().toISOString(), question:lastTarot.question,
    cards:drawn.map(c=>c.name+(c.isReversed?" (R)":""))});
  store.set("readings", readings.slice(-50));
});
$("#tarot-ai").addEventListener("click", async e => {
  if (!lastTarot) return;
  const out = $("#tarot-ai-result"); e.target.disabled = true;
  out.innerHTML = '<div class="skeleton"></div><div class="skeleton short"></div>';
  const spread = lastTarot.drawn.map((c,i) =>
    `${SPREAD_LABELS[lastTarot.drawn.length][i]}: ${c.name}${c.isReversed?" reversed":""}`).join("; ");
  try{
    const d = await apiPost("/chat", {mode:"chat", messages:[{role:"user",
      content:`Interpret this tarot spread for reflection. Question: "${lastTarot.question || "general"}". Spread: ${spread}. Connect the cards into one story, end with one practical step. No guarantees.`}],
      context: chatContext()}, 90000);
    out.innerHTML = `<div class="card glass"><h3>Guide's reading</h3><p style="white-space:pre-wrap">${esc(d.reply)}</p></div>`;
  }catch(err){
    out.innerHTML = `<p>${err.status===429 ? "Guide resting — daily limit reached." : "Interpretation did not arrive. Tap again to retry."}</p>`;
  }finally{ e.target.disabled = false; }
});

/* ---------- Numbers ---------- */
function reduceNum(n){ while (n > 9 && n !== 11 && n !== 22) n = String(n).split("").reduce((a,c)=>a+ +c,0); return n; }
const digitSum = s => [...String(s)].filter(c=>/\d/.test(c)).reduce((a,c)=>a+ +c,0);
function personalNumbers(){
  if (!profile) return {year:"—",month:"—",day:"—"};
  const now = new Date();
  const bd = profile.birthDate.slice(5).replace("-","");
  const year = reduceNum(digitSum(now.getFullYear()) + digitSum(bd));
  const month = reduceNum(year + (now.getMonth()+1));
  const day = reduceNum(month + now.getDate());
  return {year, month, day};
}
function renderNumbers(){
  const el = $("#numbers-body");
  if (!profile) { el.innerHTML = '<div class="card glass"><p>Save your profile first.</p></div>'; return; }
  const lifePath = reduceNum(digitSum(profile.birthDate));
  const letters = [...profile.name.toUpperCase()].filter(c=>/[A-Z]/.test(c));
  const val = c => ((c.charCodeAt(0)-65)%9)+1;
  const destiny = reduceNum(letters.reduce((a,c)=>a+val(c),0));
  const soulUrge = reduceNum(letters.filter(c=>"AEIOU".includes(c)).reduce((a,c)=>a+val(c),0)) || "—";
  const personality = reduceNum(letters.filter(c=>!"AEIOU".includes(c)).reduce((a,c)=>a+val(c),0)) || "—";
  const birthday = reduceNum(+profile.birthDate.slice(8));
  const nums = personalNumbers();
  const card = (label, v, hint) => `<div class="card glass"><p class="eyebrow">${label}</p>
    <div class="score-ring num">${v}</div><p class="muted">${hint}</p></div>`;
  el.innerHTML = `<div class="grid3">
    ${card("Life Path", lifePath, "From your full birth date — the road itself.")}
    ${card("Destiny", destiny, "From your name — what you build toward.")}
    ${card("Soul Urge", soulUrge, "From name vowels — the inner motive.")}
    ${card("Personality", personality, "From name consonants — how others meet you.")}
    ${card("Birthday", birthday, "Your birth day, reduced.")}
    ${card("Personal Year", nums.year, `Theme of ${new Date().getFullYear()} for you.`)}
    </div>
    <div class="card glass"><h2>Cycles now</h2>
    <div class="kv"><div><span>Personal year</span><strong>${nums.year}</strong></div>
    <div><span>Personal month</span><strong>${nums.month}</strong></div>
    <div><span>Personal day</span><strong>${nums.day}</strong></div></div>
    <p class="muted">Exact arithmetic, reflective meaning. Numbers describe themes, not fate. Master numbers 11 and 22 are kept unreduced.</p></div>`;
}

/* ---------- Journal & data ---------- */
function saveJournalEntry(part){
  const j = store.get("journal", []);
  const date = part.date || todayKey();
  const i = j.findIndex(e => e.date === date);
  const entry = {date, mood:part.mood ?? j[i]?.mood ?? null, energy:part.energy ?? j[i]?.energy ?? null,
                 note:part.note || j[i]?.note || "", gratitude:part.gratitude || j[i]?.gratitude || "",
                 tags:part.tags?.length ? part.tags : (j[i]?.tags || [])};
  if (i >= 0) j[i] = entry; else j.push(entry);
  store.set("journal", j.slice(-365));
}
$("#journal-save").addEventListener("click", () => {
  saveJournalEntry({note: $("#journal-note").value.trim(), gratitude: $("#journal-gratitude").value.trim(),
    tags: $("#journal-tags").value.split(",").map(s=>s.trim()).filter(Boolean)});
  renderJournal();
});
$("#journal-search").addEventListener("input", renderJournal);
function trendSVG(j){
  const pts = j.slice(-30).filter(e => e.mood != null || e.energy != null);
  if (pts.length < 2) return "<p class='muted'>Check in for a few days and your mood/energy trend appears here.</p>";
  const W = 640, H = 160, pad = 24;
  const line = key => pts.map((e,i) => e[key] == null ? null :
    `${pad + i*(W-2*pad)/(pts.length-1)},${H-pad - (e[key]-1)/4*(H-2*pad)}`).filter(Boolean).join(" ");
  return `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mood and energy trend">
    ${[1,3,5].map(v => `<line x1="${pad}" x2="${W-pad}" y1="${H-pad-(v-1)/4*(H-2*pad)}" y2="${H-pad-(v-1)/4*(H-2*pad)}" stroke="var(--border)"/>
      <text x="4" y="${H-pad-(v-1)/4*(H-2*pad)+4}" fill="var(--muted)" font-size="11">${v}</text>`).join("")}
    <polyline points="${line("mood")}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
    <polyline points="${line("energy")}" fill="none" stroke="var(--violet)" stroke-width="2.5" stroke-linejoin="round"/>
    </svg><div class="legend"><span><i style="background:var(--accent)"></i>Mood</span>
    <span><i style="background:var(--violet)"></i>Energy</span><span>Last ${pts.length} check-ins</span></div>`;
}
function dashaAt(dateStr){
  const md = charts?.vimshottari?.mahadashas; if (!md) return "";
  const m = md.find(x => dateStr >= String(x.start).slice(0,10) && dateStr < String(x.end).slice(0,10));
  return m ? ` · ${m.lord} mahadasha` : "";
}
function renderJournal(){
  $("#profile-summary").textContent = profile
    ? `${profile.name} · born ${profile.birthDate}${profile.timeKnown ? " " + profile.birthTime : " (time unknown)"} · ${profile.birthPlace || ""} · ${profile.timezone}. Stored only on this device.`
    : "No profile yet.";
  const all = store.get("journal", []);
  $("#journal-trend").innerHTML = `<h2>Mood &amp; energy trend</h2>${trendSVG(all)}`;
  const events = [...store.get("lifeEvents", [])].sort((a,b)=>a.date.localeCompare(b.date));
  $("#event-list").innerHTML = events.length ? events.map(e =>
    `<p><strong>${esc(e.date)}</strong> ${esc(e.label)}<span class="muted">${esc(dashaAt(e.date))}</span></p>`).join("")
    : '<p class="muted">No life events yet. Add first job, first foreign trip — they also power birth-time verification in Deep.</p>';
  const q = ($("#journal-search").value || "").toLowerCase();
  const j = [...all].reverse().filter(e => !q ||
    [e.date, e.note, e.gratitude, ...(e.tags||[])].join(" ").toLowerCase().includes(q));
  $("#journal-list").innerHTML = j.length ? j.map(e =>
    `<div class="card glass"><strong>${esc(e.date)}</strong>
     <span class="muted">mood ${e.mood ?? "—"} · energy ${e.energy ?? "—"}</span>
     ${(e.tags||[]).map(tag=>`<span class="pill">${esc(tag)}</span>`).join(" ")}
     ${e.note ? `<p>${esc(e.note)}</p>` : ""}${e.gratitude ? `<p class="muted">Gratitude: ${esc(e.gratitude)}</p>` : ""}</div>`).join("")
    : `<div class="card glass"><p class="muted">${q ? "No entries match that search." : "No entries yet. Save today's entry above."}</p></div>`;
}
$("#event-add").addEventListener("click", () => {
  const date = $("#event-date").value, label = $("#event-label").value.trim();
  if (!date || !label) return;
  const events = store.get("lifeEvents", []);
  events.push({date, label}); store.set("lifeEvents", events);
  $("#event-label").value = ""; renderJournal();
});
$("#weekly-review").addEventListener("click", async e => {
  const out = $("#weekly-result"); e.target.disabled = true;
  out.innerHTML = '<div class="skeleton"></div><div class="skeleton short"></div>';
  const j = store.get("journal", []).slice(-7);
  try{
    const d = await apiPost("/chat", {mode:"chat", messages:[{role:"user",
      content:`Write my weekly review from these journal entries: ${JSON.stringify(j).slice(0,3000)}. ` +
      `Name the pattern you see, one win, one leak, and one focus for next week. Cite my chart/dasha where relevant.`}],
      context: chatContext()}, 90000);
    out.innerHTML = `<div class="card glass"><h3>Weekly review</h3><p style="white-space:pre-wrap">${esc(d.reply)}</p></div>`;
    saveJournalEntry({note: `Weekly review: ${d.reply}`, tags:["weekly-review"]});
  }catch(err){
    out.innerHTML = `<p>${err.status===429 ? "Guide resting — daily limit reached." : "Review did not arrive. Tap again to retry."}</p>`;
  }finally{ e.target.disabled = false; }
});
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
    lifeEvents:store.get("lifeEvents",[]), chat:getChat(), readings:store.get("readings",[])}, null, 2)],
    {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "nakshatra-my-data.json"; a.click();
  URL.revokeObjectURL(a.href);
});
$("#data-reset").addEventListener("click", () => {
  if (!confirm("Delete profile, journal, chats and readings from this device?")) return;
  ["profile","journal","chat","readings","chartsCache","greeting","settings","partner","lifeEvents","mantra"]
    .forEach(k => store.del(k));
  profile = null; charts = null; panchang = null; show("onboard");
});

/* ---------- boot ---------- */
applyI18n();
syncSettingsUI();
show(profile ? "today" : "onboard");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
