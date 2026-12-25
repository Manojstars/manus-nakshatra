"use strict";
/* Manu ji's Astro PWA — profile/journal/chat live only in localStorage.
   All computed data (charts/deep, panchang, hora, muhurta, compat) comes
   live from the owner's cotax backend; no keys and no personal/bundled
   chart values in this code. Caches are keyed by profile+settings and
   purged when the backend engineVersion changes; offline data is shown
   only as a labelled stale copy with its fetch timestamp, never as a
   client-side approximation. Computed fact / classical score / AI
   interpretation are kept separate; no accuracy guarantees. */
const API = "https://cotax.tail0f1e05.ts.net/nakshatra/api";
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d=null){ try{ const v = localStorage.getItem("nk_"+k); return v ? JSON.parse(v) : d; }catch{ return d; } },
  set(k, v){ try{ localStorage.setItem("nk_"+k, JSON.stringify(v)); }catch{} },
  del(k){ try{ localStorage.removeItem("nk_"+k); }catch{} }
};
const field = (form, name) => form.elements.namedItem(name);
const ord = n => n + (["th","st","nd","rd"][(n%100>10&&n%100<14)?0:Math.min(n%10,4)] || "th");
/* Production-32: search inputs re-render lists; debounce so a
   fast typist does not re-render per keystroke. */
const debounce = (fn, ms = 180) => {
  let tm = null;
  return (...args) => { clearTimeout(tm); tm = setTimeout(() => fn(...args), ms); };
};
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
let charts = null; // loaded via profile+settings+engine-keyed cache below
let chartsMeta = null; // {fetchedAt, engineVersion} for the charts in memory
let chartsStale = false; // true when showing a cache the engine has not re-confirmed
let deepData = null; // /deep payload (bodies/upagrahas live here; /charts may also carry bodies)
let deepMeta = null; // {fetchedAt, engineVersion}
let deepStale = false;
let deepError = null; // last /deep failure message, shown honestly in Deep
/* Super-deep body layers (spec 2026-12-25): L0 Lagna+9 grahas always.
   L1 upagrahas (Gu/Md + all 11), L2 modern planets and L3 extended
   points are ALL ON by default (Manu override 2026-12-25, supersedes
   spec D2/D3); toggles hide layers. Overlay bodies never feed
   classical calculations (dasha/shadbala/lordship stay 9-graha). */
let bodyLayers = (() => {
  const saved = store.get("bodyLayers", {});
  return {L1: saved.L1 !== false, L1All: saved.L1All !== false,
          L2: saved.L2 !== false, L3: saved.L3 !== false};
})();
let panchang = null; // {date, placeKey, fetchedAt, engineVersion, data, stale}
let engineVersion = store.get("engineVersion") || null; // last live backend version seen
/* Today's sky is read for where the user is, not the birthplace.
   Default: Chennai (Manu's current city); switchable on Panchang. */
const PLACES = [
  {name:"Chennai", lat:13.0827, lon:80.2707, timezone:"Asia/Calcutta"},
  {name:"Bengaluru", lat:12.9716, lon:77.5946, timezone:"Asia/Calcutta"}];
const DEFAULT_PLACE = PLACES[0];
function currentPlace(){
  const p = store.get("currentPlace");
  return (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.name)
    ? {...DEFAULT_PLACE, ...p} : DEFAULT_PLACE;
}
const placeKey = (p = currentPlace()) => [p.name, p.lat, p.lon, p.timezone].join("|");
function fmtStamp(iso){
  const d = new Date(iso || "");
  if (Number.isNaN(d)) return "unknown time";
  return new Intl.DateTimeFormat("en-IN", {day:"numeric", month:"short",
    hour:"numeric", minute:"2-digit", timeZone: profile?.timezone || "Asia/Calcutta"}).format(d);
}
let lastMuhurta = null; // last muhurta result set, for share/re-render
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

/* ---------- all languages: detection + locales (v1.1.0) ----------
   Chrome for te/kn/ml/mr/bn/gu/pa/or is AI-translated (2026-12-20)
   and needs native-speaker review before commercial release;
   see ../android/I18N-STATUS.md. Missing keys fall back to English. */
const LANGUAGES = [
  {code:"en",name:"English",native:"English",locale:"en-IN"},
  {code:"hi",name:"Hindi",native:"हिन्दी",locale:"hi-IN"},
  {code:"ta",name:"Tamil",native:"தமிழ்",locale:"ta-IN"},
  {code:"te",name:"Telugu",native:"తెలుగు",locale:"te-IN"},
  {code:"kn",name:"Kannada",native:"ಕನ್ನಡ",locale:"kn-IN"},
  {code:"ml",name:"Malayalam",native:"മലയാളം",locale:"ml-IN"},
  {code:"mr",name:"Marathi",native:"मराठी",locale:"mr-IN"},
  {code:"bn",name:"Bengali",native:"বাংলা",locale:"bn-IN"},
  {code:"gu",name:"Gujarati",native:"ગુજરાતી",locale:"gu-IN"},
  {code:"pa",name:"Punjabi",native:"ਪੰਜਾਬੀ",locale:"pa-IN"},
  {code:"or",name:"Odia",native:"ଓଡ଼ିଆ",locale:"or-IN"}
];
Object.assign(I18N.English, {aiPersonal:"Share my notes with the guide",
  aiPersonalSub:"Include journal entries, check-in notes and life events in AI chat context so answers know your life, not just your chart.",
  aiRedaction:"Redaction: emails, phone-like numbers and long digit runs are stripped before sending. Raw birth date/time/place are never in chat context — only computed values and your current screen."});
Object.assign(I18N.Hindi, {aiPersonal:"मेरे नोट्स मार्गदर्शक से साझा करें",
  aiPersonalSub:"डायरी, चेक-इन नोट्स और जीवन घटनाएँ AI चैट में शामिल करें।",
  aiRedaction:"ईमेल और फ़ोन नंबर भेजने से पहले हटा दिए जाते हैं। जन्म विवरण चैट में कभी नहीं भेजे जाते।"});
Object.assign(I18N.Tamil, {aiPersonal:"என் குறிப்புகளை வழிகாட்டியுடன் பகிர்",
  aiPersonalSub:"நாட்குறிப்பு, செக்-இன் குறிப்புகள், வாழ்க்கை நிகழ்வுகளை AI உரையாடலில் சேர்க்கவும்.",
  aiRedaction:"மின்னஞ்சல், தொலைபேசி எண்கள் நீக்கப்படும். பிறப்பு விவரங்கள் உரையாடலில் அனுப்பப்படாது."});
/* Strip labels + greeting chips + More (en/hi/ta). The other 8
   languages fall back to English for these keys via t() until
   native review — same structure, no missing-key breakage. */
Object.assign(I18N.English, {more:"More",close:"Close",languageLabel:"Language",
  themeLabel:"Toggle light and dark theme",
  stripTithi:"Tithi",stripNakshatra:"Nakshatra",stripHora:"Hora now",stripChoghadiya:"Choghadiya",
  stripTara:"Tara bala",stripChandra:"Chandra bala",stripPersonalDay:"Personal day",
  stripRahuKaal:"Rahu kaal",stripMoonIn:"Moon in {sign}",stripYoga:"Yoga {yoga}",
  stripMonth:"Month",stripYear:"Year",staleLabel:"stale",serverLabel:"server · sunrise",unavailableLabel:"unavailable",
  chipFocus:"What should I focus on today?",chipCareer:"How is my career timing?",
  chipPractice:"One practice for this evening?",
  followDeeper:"Go deeper on that",followTiming:"What timing supports this?",
  followStep:"One concrete step for tomorrow?",followAvoid:"What should I avoid?"});
Object.assign(I18N.Hindi, {more:"और",close:"बंद करें",languageLabel:"भाषा",
  themeLabel:"हल्का और गहरा थीम बदलें",
  stripTithi:"तिथि",stripNakshatra:"नक्षत्र",stripHora:"अभी होरा",stripChoghadiya:"चौघड़िया",
  stripTara:"तारा बल",stripChandra:"चंद्र बल",stripPersonalDay:"व्यक्तिगत दिन",
  stripRahuKaal:"राहु काल",stripMoonIn:"{sign} में चंद्रमा",stripYoga:"योग {yoga}",
  stripMonth:"माह",stripYear:"वर्ष",staleLabel:"पुराना",serverLabel:"सर्वर · सूर्योदय",unavailableLabel:"उपलब्ध नहीं",
  chipFocus:"आज मुझे किस पर ध्यान देना चाहिए?",chipCareer:"मेरे करियर का समय कैसा है?",
  chipPractice:"आज शाम के लिए एक अभ्यास?",
  followDeeper:"इस पर और गहराई से बताएँ",followTiming:"कौन-सा समय इसके लिए अनुकूल है?",
  followStep:"कल के लिए एक ठोस कदम?",followAvoid:"मुझे किससे बचना चाहिए?"});
Object.assign(I18N.Tamil, {more:"மேலும்",close:"மூடு",languageLabel:"மொழி",
  themeLabel:"ஒளி மற்றும் இருள் தீம் மாற்று",
  stripTithi:"திதி",stripNakshatra:"நட்சத்திரம்",stripHora:"இப்போது ஹோரை",stripChoghadiya:"சௌகடியா",
  stripTara:"தாரா பலம்",stripChandra:"சந்திர பலம்",stripPersonalDay:"தனிப்பட்ட நாள்",
  stripRahuKaal:"ராகு காலம்",stripMoonIn:"{sign} இல் சந்திரன்",stripYoga:"யோகம் {yoga}",
  stripMonth:"மாதம்",stripYear:"ஆண்டு",staleLabel:"பழையது",serverLabel:"சர்வர் · சூரிய உதயம்",unavailableLabel:"கிடைக்கவில்லை",
  chipFocus:"இன்று நான் எதில் கவனம் செலுத்த வேண்டும்?",chipCareer:"என் தொழில் நேரம் எப்படி உள்ளது?",
  chipPractice:"இந்த மாலைக்கு ஒரு பயிற்சி?",
  followDeeper:"இதை ஆழமாகச் சொல்லுங்கள்",followTiming:"எந்த நேரம் இதற்கு ஆதரவு?",
  followStep:"நாளைக்கு ஒரு உறுதியான படி?",followAvoid:"நான் எதைத் தவிர்க்க வேண்டும்?"});
/* Muhurta Finder chrome + catalogue labels (en/hi/ta; other
   languages fall back to English via t()). Category keys are
   mh_<purpose id> — ids are the shared catalogue, fixed. */
Object.assign(I18N.English, {muhurta:"Muhurta",muhurtaTitle:"Muhurta Finder",
  muhurtaHint:"Pick what you are starting and a date range. Days are scored on tithi, vara, nakshatra, yoga and karana, personalised with your chart when a profile is saved. A good muhurta supports judgement — it never replaces it.",
  muhurtaSearch:"Search categories",muhurtaSearchPh:"Search phone, gold, marriage…",
  muhurtaFrom:"From date",muhurtaTo:"To date",muhurtaFind:"Find muhurta",
  muhurtaFinding:"Scoring days…",muhurtaSelected:"Selected",muhurtaNoMatch:"No category matches that search.",
  muhurtaScore:"Score",muhurtaBestWindows:"Best windows",muhurtaWhy:"Why this day",
  muhurtaTop:"Top windows",muhurtaShare:"Share top windows",muhurtaCopied:"Copied — paste it anywhere.",
  muhurtaSaved:"Saved to your readings on this device.",
  muhurtaRangeError:"Pick a range of up to 62 days, with the end date on or after the start date.",
  muhurtaNeedsEngine:"The muhurta engine rejected this category, so no result was faked for it. These categories are known-good:",
  muhurtaNetwork:"Could not reach the muhurta engine. Check your connection and retry — nothing was guessed.",
  muhurtaRetry:"Retry",muhurtaEmpty:"The engine returned no windows for that range. Try a wider range.",
  muhurtaLimit:"Muhurta limit reached for now — try again later.",
  muhurtaServerError:"The muhurta engine could not score that request. Adjust the dates or category and retry — nothing was guessed.",
  muhurtaFinance:"Timing only, not financial advice. Crypto and investments can lose value; decide on your own research and risk.",
  muhurtaHealth:"Timing only, not medical advice. Do not delay needed care to wait for a date — follow your clinician.",
  muhurtaAvoidRahu:"Avoid rahu kaal",muhurtaAbhijit:"Abhijit",
  mhGroup_essentials:"Essentials",mhGroup_digital:"Digital & Tech",mhGroup_money:"Money",
  mhGroup_work:"Work",mhGroup_home:"Home",mhGroup_relationships:"Relationships",
  mhGroup_travel:"Travel",mhGroup_learning:"Learning",mhGroup_health:"Health",
  mhGroup_spiritual:"Spiritual",mhGroup_creative:"Creative",
  mh_general:"General",mh_business:"Business",mh_purchase:"Purchase",
  mh_digital_buy:"Digital buy",mh_gadget_phone_laptop:"Phone / laptop",
  mh_software_subscription:"Software subscription",mh_domain_website_launch:"Domain / website launch",
  mh_app_launch:"App launch",mh_online_course_buy:"Online course buy",
  mh_crypto_signup:"Crypto / investment app signup",
  mh_gold_jewellery:"Gold / jewellery",mh_vehicle_buy:"Vehicle buy",
  mh_property_registration:"Property registration",mh_loan_start:"Loan start",
  mh_investment_start:"Investment start",mh_bank_account:"Bank account",
  mh_insurance_start:"Insurance start",
  mh_job_joining:"Job joining",mh_interview:"Interview",
  mh_business_registration:"Business registration",mh_shop_opening:"Shop opening",
  mh_product_launch:"Product launch",mh_contract_signing:"Contract signing",
  mh_first_salary_spend:"First salary spend",
  mh_griha_pravesh:"Griha pravesh",mh_vastu_puja:"Vastu puja",
  mh_bhoomi_puja:"Construction / bhoomi puja",mh_house_shifting:"House shifting",
  mh_furniture_buy:"Furniture buy",
  mh_marriage:"Marriage",mh_engagement:"Engagement",mh_first_meeting:"First meeting",
  mh_flight_booking:"Flight booking",mh_journey_start:"Journey start",
  mh_foreign_travel:"Foreign travel",mh_vehicle_delivery:"Vehicle delivery",
  mh_course_start:"Course start",mh_exam:"Exam",mh_music_art_start:"Music / art start",
  mh_treatment_start:"Treatment start",mh_fitness_start:"Fitness start",
  mh_puja:"Puja",mh_mantra_initiation:"Mantra initiation",mh_pilgrimage:"Pilgrimage",
  mh_video_publish:"Video publish",mh_book_launch:"Book launch",mh_recording_start:"Recording start"});
Object.assign(I18N.Hindi, {muhurta:"मुहूर्त",muhurtaTitle:"मुहूर्त खोजक",
  muhurtaHint:"आप क्या शुरू कर रहे हैं और तिथि-सीमा चुनें। दिन तिथि, वार, नक्षत्र, योग और करण पर मूल्यांकित होते हैं; प्रोफ़ाइल होने पर आपकी कुंडली से व्यक्तिगत भी। अच्छा मुहूर्त निर्णय का साथ देता है — उसका स्थान नहीं लेता।",
  muhurtaSearch:"श्रेणियाँ खोजें",muhurtaSearchPh:"फ़ोन, सोना, विवाह खोजें…",
  muhurtaFrom:"प्रारंभ तिथि",muhurtaTo:"अंतिम तिथि",muhurtaFind:"मुहूर्त खोजें",
  muhurtaFinding:"दिनों का मूल्यांकन हो रहा है…",muhurtaSelected:"चुना गया",muhurtaNoMatch:"इस खोज से कोई श्रेणी नहीं मिली।",
  muhurtaScore:"अंक",muhurtaBestWindows:"सर्वोत्तम समय",muhurtaWhy:"यह दिन क्यों",
  muhurtaTop:"शीर्ष समय",muhurtaShare:"शीर्ष समय साझा करें",muhurtaCopied:"कॉपी हो गया — कहीं भी चिपकाएँ।",
  muhurtaSaved:"इस डिवाइस पर आपकी रीडिंग में सहेजा गया।",
  muhurtaRangeError:"अधिकतम 62 दिनों की सीमा चुनें, अंतिम तिथि प्रारंभ तिथि के बाद या उसी दिन हो।",
  muhurtaNeedsEngine:"मुहूर्त इंजन ने इस श्रेणी को अस्वीकार किया, इसलिए कोई नकली परिणाम नहीं दिखाया गया। ये श्रेणियाँ निश्चित रूप से चलती हैं:",
  muhurtaNetwork:"मुहूर्त इंजन से संपर्क नहीं हुआ। कनेक्शन जाँचकर फिर प्रयास करें — कुछ भी अनुमान से नहीं बनाया गया।",
  muhurtaRetry:"फिर प्रयास करें",muhurtaEmpty:"इंजन ने इस सीमा के लिए कोई समय नहीं दिया। बड़ी सीमा आज़माएँ।",
  muhurtaLimit:"मुहूर्त सीमा अभी पूरी हो गई है — बाद में फिर प्रयास करें।",
  muhurtaServerError:"मुहूर्त इंजन इस अनुरोध का मूल्यांकन नहीं कर सका। तिथियाँ या श्रेणी बदलकर फिर प्रयास करें — कुछ भी अनुमान से नहीं बनाया गया।",
  muhurtaFinance:"केवल समय-सुझाव, वित्तीय सलाह नहीं। क्रिप्टो और निवेश का मूल्य घट सकता है; अपने शोध और जोखिम से निर्णय लें।",
  muhurtaHealth:"केवल समय-सुझाव, चिकित्सा सलाह नहीं। तिथि की प्रतीक्षा में ज़रूरी उपचार न टालें — अपने चिकित्सक की सलाह मानें।",
  muhurtaAvoidRahu:"राहु काल से बचें",muhurtaAbhijit:"अभिजित",
  mhGroup_essentials:"मूलभूत",mhGroup_digital:"डिजिटल और तकनीक",mhGroup_money:"धन",
  mhGroup_work:"कार्य",mhGroup_home:"घर",mhGroup_relationships:"संबंध",
  mhGroup_travel:"यात्रा",mhGroup_learning:"सीखना",mhGroup_health:"स्वास्थ्य",
  mhGroup_spiritual:"आध्यात्मिक",mhGroup_creative:"रचनात्मक",
  mh_general:"सामान्य",mh_business:"व्यापार",mh_purchase:"खरीदारी",
  mh_digital_buy:"डिजिटल खरीदारी",mh_gadget_phone_laptop:"फ़ोन / लैपटॉप",
  mh_software_subscription:"सॉफ़्टवेयर सदस्यता",mh_domain_website_launch:"डोमेन / वेबसाइट लॉन्च",
  mh_app_launch:"ऐप लॉन्च",mh_online_course_buy:"ऑनलाइन कोर्स खरीदारी",
  mh_crypto_signup:"क्रिप्टो / निवेश ऐप साइनअप",
  mh_gold_jewellery:"सोना / गहने",mh_vehicle_buy:"वाहन खरीदारी",
  mh_property_registration:"संपत्ति पंजीकरण",mh_loan_start:"ऋण शुरुआत",
  mh_investment_start:"निवेश शुरुआत",mh_bank_account:"बैंक खाता",
  mh_insurance_start:"बीमा शुरुआत",
  mh_job_joining:"नौकरी जॉइनिंग",mh_interview:"साक्षात्कार",
  mh_business_registration:"व्यवसाय पंजीकरण",mh_shop_opening:"दुकान उद्घाटन",
  mh_product_launch:"उत्पाद लॉन्च",mh_contract_signing:"अनुबंध हस्ताक्षर",
  mh_first_salary_spend:"पहला वेतन खर्च",
  mh_griha_pravesh:"गृह प्रवेश",mh_vastu_puja:"वास्तु पूजा",
  mh_bhoomi_puja:"निर्माण / भूमि पूजा",mh_house_shifting:"घर बदलना",
  mh_furniture_buy:"फ़र्नीचर खरीदारी",
  mh_marriage:"विवाह",mh_engagement:"सगाई",mh_first_meeting:"पहली मुलाकात",
  mh_flight_booking:"उड़ान बुकिंग",mh_journey_start:"यात्रा शुरुआत",
  mh_foreign_travel:"विदेश यात्रा",mh_vehicle_delivery:"वाहन डिलीवरी",
  mh_course_start:"कोर्स शुरुआत",mh_exam:"परीक्षा",mh_music_art_start:"संगीत / कला शुरुआत",
  mh_treatment_start:"उपचार शुरुआत",mh_fitness_start:"फिटनेस शुरुआत",
  mh_puja:"पूजा",mh_mantra_initiation:"मंत्र दीक्षा",mh_pilgrimage:"तीर्थ यात्रा",
  mh_video_publish:"वीडियो प्रकाशन",mh_book_launch:"पुस्तक लॉन्च",mh_recording_start:"रिकॉर्डिंग शुरुआत"});
Object.assign(I18N.Tamil, {muhurta:"முகூர்த்தம்",muhurtaTitle:"முகூர்த்தம் கண்டறிதல்",
  muhurtaHint:"நீங்கள் தொடங்குவதையும் தேதி வரம்பையும் தேர்ந்தெடுக்கவும். நாட்கள் திதி, வாரம், நட்சத்திரம், யோகம், கரணம் அடிப்படையில் மதிப்பிடப்படும்; விவரம் இருந்தால் உங்கள் ஜாதகத்துடன் தனிப்பயனாக்கப்படும். நல்ல முகூர்த்தம் முடிவுக்கு துணை — அதற்கு மாற்று அல்ல.",
  muhurtaSearch:"வகைகளைத் தேடு",muhurtaSearchPh:"தொலைபேசி, தங்கம், திருமணம் தேடு…",
  muhurtaFrom:"தொடக்க தேதி",muhurtaTo:"முடிவு தேதி",muhurtaFind:"முகூர்த்தம் கண்டறி",
  muhurtaFinding:"நாட்கள் மதிப்பிடப்படுகின்றன…",muhurtaSelected:"தேர்ந்தெடுக்கப்பட்டது",muhurtaNoMatch:"இந்தத் தேடலுக்கு வகை எதுவும் இல்லை.",
  muhurtaScore:"மதிப்பெண்",muhurtaBestWindows:"சிறந்த நேரங்கள்",muhurtaWhy:"இந்த நாள் ஏன்",
  muhurtaTop:"முதன்மை நேரங்கள்",muhurtaShare:"முதன்மை நேரங்களைப் பகிர்",muhurtaCopied:"நகலெடுக்கப்பட்டது — எங்கும் ஒட்டவும்.",
  muhurtaSaved:"இந்த சாதனத்தில் உங்கள் வாசிப்புகளில் சேமிக்கப்பட்டது.",
  muhurtaRangeError:"அதிகபட்சம் 62 நாட்கள் வரம்பைத் தேர்ந்தெடுக்கவும்; முடிவு தேதி தொடக்கத்திற்குப் பிறகு இருக்க வேண்டும்.",
  muhurtaNeedsEngine:"முகூர்த்த இயந்திரம் இந்த வகையை நிராகரித்தது, எனவே போலி முடிவு காட்டப்படவில்லை. இந்த வகைகள் உறுதியாக வேலை செய்யும்:",
  muhurtaNetwork:"முகூர்த்த இயந்திரத்தை அடைய முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும் — எதுவும் யூகிக்கப்படவில்லை.",
  muhurtaRetry:"மீண்டும் முயற்சி",muhurtaEmpty:"இந்த வரம்பிற்கு இயந்திரம் நேரங்களைத் தரவில்லை. பெரிய வரம்பை முயற்சிக்கவும்.",
  muhurtaLimit:"முகூர்த்த வரம்பு இப்போது முடிந்தது — பின்னர் முயற்சிக்கவும்.",
  muhurtaServerError:"முகூர்த்த இயந்திரம் இந்தக் கோரிக்கையை மதிப்பிட முடியவில்லை. தேதிகள் அல்லது வகையை மாற்றி மீண்டும் முயற்சிக்கவும் — எதுவும் யூகிக்கப்படவில்லை.",
  muhurtaFinance:"நேர ஆலோசனை மட்டுமே, நிதி ஆலோசனை அல்ல. கிரிப்டோ மற்றும் முதலீடுகள் மதிப்பு இழக்கலாம்; உங்கள் ஆய்வு மற்றும் ஆபத்தின் அடிப்படையில் முடிவெடுக்கவும்.",
  muhurtaHealth:"நேர ஆலோசனை மட்டுமே, மருத்துவ ஆலோசனை அல்ல. தேதிக்காக தேவையான சிகிச்சையைத் தாமதிக்காதீர்கள் — மருத்துவரின் ஆலோசனையைப் பின்பற்றவும்.",
  muhurtaAvoidRahu:"ராகு காலத்தைத் தவிர்க்கவும்",muhurtaAbhijit:"அபிஜித்",
  mhGroup_essentials:"அடிப்படை",mhGroup_digital:"டிஜிட்டல் & தொழில்நுட்பம்",mhGroup_money:"பணம்",
  mhGroup_work:"வேலை",mhGroup_home:"வீடு",mhGroup_relationships:"உறவுகள்",
  mhGroup_travel:"பயணம்",mhGroup_learning:"கற்றல்",mhGroup_health:"ஆரோக்கியம்",
  mhGroup_spiritual:"ஆன்மிகம்",mhGroup_creative:"படைப்பு",
  mh_general:"பொது",mh_business:"வணிகம்",mh_purchase:"வாங்குதல்",
  mh_digital_buy:"டிஜிட்டல் வாங்குதல்",mh_gadget_phone_laptop:"தொலைபேசி / மடிக்கணினி",
  mh_software_subscription:"மென்பொருள் சந்தா",mh_domain_website_launch:"டொமைன் / இணையதள தொடக்கம்",
  mh_app_launch:"செயலி வெளியீடு",mh_online_course_buy:"ஆன்லைன் பாடநெறி வாங்குதல்",
  mh_crypto_signup:"கிரிப்டோ / முதலீட்டு செயலி பதிவு",
  mh_gold_jewellery:"தங்கம் / நகை",mh_vehicle_buy:"வாகனம் வாங்குதல்",
  mh_property_registration:"சொத்து பதிவு",mh_loan_start:"கடன் தொடக்கம்",
  mh_investment_start:"முதலீடு தொடக்கம்",mh_bank_account:"வங்கிக் கணக்கு",
  mh_insurance_start:"காப்பீடு தொடக்கம்",
  mh_job_joining:"வேலையில் சேருதல்",mh_interview:"நேர்காணல்",
  mh_business_registration:"வணிகப் பதிவு",mh_shop_opening:"கடை திறப்பு",
  mh_product_launch:"தயாரிப்பு வெளியீடு",mh_contract_signing:"ஒப்பந்தம் கையெழுத்து",
  mh_first_salary_spend:"முதல் சம்பளச் செலவு",
  mh_griha_pravesh:"கிரகப் பிரவேசம்",mh_vastu_puja:"வாஸ்து பூஜை",
  mh_bhoomi_puja:"கட்டுமானம் / பூமி பூஜை",mh_house_shifting:"வீடு மாற்றம்",
  mh_furniture_buy:"மரச்சாமான் வாங்குதல்",
  mh_marriage:"திருமணம்",mh_engagement:"நிச்சயதார்த்தம்",mh_first_meeting:"முதல் சந்திப்பு",
  mh_flight_booking:"விமான முன்பதிவு",mh_journey_start:"பயணத் தொடக்கம்",
  mh_foreign_travel:"வெளிநாட்டுப் பயணம்",mh_vehicle_delivery:"வாகன ஒப்படைப்பு",
  mh_course_start:"பாடநெறி தொடக்கம்",mh_exam:"தேர்வு",mh_music_art_start:"இசை / கலை தொடக்கம்",
  mh_treatment_start:"சிகிச்சை தொடக்கம்",mh_fitness_start:"உடற்பயிற்சி தொடக்கம்",
  mh_puja:"பூஜை",mh_mantra_initiation:"மந்திர தீட்சை",mh_pilgrimage:"புனிதப் பயணம்",
  mh_video_publish:"காணொளி வெளியீடு",mh_book_launch:"புத்தக வெளியீடு",mh_recording_start:"பதிவு தொடக்கம்"});
Object.assign(I18N, {"Telugu": {"today": "నేడు", "ask": "అడగండి", "deep": "లోతు", "panchang": "పంచాంగం", "matchNav": "పొంతన", "journal": "డైరీ", "listen": "వినండి", "speak": "వాయిస్ ఇన్‌పుట్", "voiceLoop": "వాయిస్ సంభాషణ", "regenerate": "మళ్ళీ చేయండి", "checkin": "చెక్-ఇన్", "mood": "మనోభావం", "energy": "శక్తి", "saveCheckin": "చెక్-ఇన్ సేవ్", "askTitle": "మీ మార్గదర్శిని అడగండి", "askHint": "మీ జాతకం గురించి అడగండి…", "deepTitle": "లోతైన విశ్లేషణ", "engine": "ఇంజిన్ సెట్టింగ్‌లు", "compatTitle": "పొంతన", "match": "పొంతన చూడండి", "weekly": "వారపు AI సమీక్ష", "lifeEvents": "జీవిత ఘటనలు", "editProfile": "జనన ప్రొఫైల్ మార్చండి", "name": "పేరు", "birthDate": "జనన తేదీ", "birthTime": "జనన సమయం", "birthPlace": "జనన స్థలం", "timeKnown": "నా జనన సమయం నాకు తెలుసు (లగ్నం, వర్గ చార్ట్‌లకు అవసరం)", "language": "భాష", "focus": "దృష్టి రంగాలు", "profileTitle": "మీ జనన ప్రొఫైల్", "saveProfile": "సేవ్ చేసి మార్గదర్శిని కలవండి", "aiPersonal": "నా నోట్స్ మార్గదర్శితో పంచుకోండి", "aiPersonalSub": "డైరీ, చెక్-ఇన్ నోట్స్, జీవిత ఘటనలు AI చాట్‌లో చేర్చండి.", "aiRedaction": "ఇమెయిల్‌లు, ఫోన్ లాంటి నంబర్లు పంపే ముందు తొలగించబడతాయి. జనన తేదీ/సమయం/స్థలం చాట్‌లో ఎప్పుడూ పంపబడవు — లెక్కించిన విలువలు మరియు ప్రస్తుత స్క్రీన్ మాత్రమే."}, "Kannada": {"today": "ಇಂದು", "ask": "ಕೇಳಿ", "deep": "ಆಳ", "panchang": "ಪಂಚಾಂಗ", "matchNav": "ಹೊಂದಾಣಿಕೆ", "journal": "ಡೈರಿ", "listen": "ಕೇಳಿ", "speak": "ಧ್ವನಿ ಇನ್‌ಪುಟ್", "voiceLoop": "ಧ್ವನಿ ಸಂಭಾಷಣೆ", "regenerate": "ಮತ್ತೆ ಮಾಡಿ", "checkin": "ಚೆಕ್-ಇನ್", "mood": "ಮನಸ್ಥಿತಿ", "energy": "ಶಕ್ತಿ", "saveCheckin": "ಚೆಕ್-ಇನ್ ಉಳಿಸಿ", "askTitle": "ನಿಮ್ಮ ಮಾರ್ಗದರ್ಶಿಯನ್ನು ಕೇಳಿ", "askHint": "ನಿಮ್ಮ ಜಾತಕದ ಬಗ್ಗೆ ಕೇಳಿ…", "deepTitle": "ಆಳವಾದ ವಿಶ್ಲೇಷಣೆ", "engine": "ಎಂಜಿನ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", "compatTitle": "ಹೊಂದಾಣಿಕೆ", "match": "ಹೊಂದಾಣಿಕೆ ನೋಡಿ", "weekly": "ವಾರದ AI ಪರಿಶೀಲನೆ", "lifeEvents": "ಜೀವನ ಘಟನೆಗಳು", "editProfile": "ಜನ್ಮ ಪ್ರೊಫೈಲ್ ಬದಲಾಯಿಸಿ", "name": "ಹೆಸರು", "birthDate": "ಜನ್ಮ ದಿನಾಂಕ", "birthTime": "ಜನ್ಮ ಸಮಯ", "birthPlace": "ಜನ್ಮ ಸ್ಥಳ", "timeKnown": "ನನ್ನ ಜನ್ಮ ಸಮಯ ನನಗೆ ಗೊತ್ತು (ಲಗ್ನ, ವರ್ಗ ಚಾರ್ಟ್‌ಗಳಿಗೆ ಬೇಕು)", "language": "ಭಾಷೆ", "focus": "ಗಮನ ಕ್ಷೇತ್ರಗಳು", "profileTitle": "ನಿಮ್ಮ ಜನ್ಮ ಪ್ರೊಫೈಲ್", "saveProfile": "ಉಳಿಸಿ ಮಾರ್ಗದರ್ಶಿಯನ್ನು ಭೇಟಿ ಮಾಡಿ", "aiPersonal": "ನನ್ನ ಟಿಪ್ಪಣಿಗಳನ್ನು ಮಾರ್ಗದರ್ಶಿಯೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಿ", "aiPersonalSub": "ಡೈರಿ, ಚೆಕ್-ಇನ್ ಟಿಪ್ಪಣಿಗಳು, ಜೀವನ ಘಟನೆಗಳನ್ನು AI ಚಾಟ್‌ನಲ್ಲಿ ಸೇರಿಸಿ.", "aiRedaction": "ಇಮೇಲ್‌ಗಳು, ಫೋನ್ ಸಂಖ್ಯೆಗಳು ಕಳುಹಿಸುವ ಮೊದಲು ತೆಗೆದುಹಾಕಲಾಗುತ್ತದೆ. ಜನ್ಮ ದಿನಾಂಕ/ಸಮಯ/ಸ್ಥಳ ಚಾಟ್‌ನಲ್ಲಿ ಎಂದಿಗೂ ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ."}, "Malayalam": {"today": "ഇന്ന്", "ask": "ചോദിക്കൂ", "deep": "ആഴം", "panchang": "പഞ്ചാംഗം", "matchNav": "പൊരുത്തം", "journal": "ഡയറി", "listen": "കേൾക്കൂ", "speak": "ശബ്ദ ഇൻപുട്ട്", "voiceLoop": "ശബ്ദ സംഭാഷണം", "regenerate": "വീണ്ടും ഉണ്ടാക്കൂ", "checkin": "ചെക്ക്-ഇൻ", "mood": "മാനസികാവസ്ഥ", "energy": "ഊർജം", "saveCheckin": "ചെക്ക്-ഇൻ സേവ്", "askTitle": "നിങ്ങളുടെ വഴികാട്ടിയോട് ചോദിക്കൂ", "askHint": "നിങ്ങളുടെ ജാതകത്തെക്കുറിച്ച് ചോദിക്കൂ…", "deepTitle": "ആഴത്തിലുള്ള വിശകലനം", "engine": "എഞ്ചിൻ ക്രമീകരണങ്ങൾ", "compatTitle": "പൊരുത്തം", "match": "പൊരുത്തം നോക്കൂ", "weekly": "ആഴ്ചതോറുമുള്ള AI അവലോകനം", "lifeEvents": "ജീവിത സംഭവങ്ങൾ", "editProfile": "ജനന പ്രൊഫൈൽ മാറ്റൂ", "name": "പേര്", "birthDate": "ജനന തീയതി", "birthTime": "ജനന സമയം", "birthPlace": "ജനന സ്ഥലം", "timeKnown": "എന്റെ ജനന സമയം എനിക്കറിയാം (ലഗ്നത്തിനും വർഗ ചാർട്ടുകൾക്കും വേണം)", "language": "ഭാഷ", "focus": "ശ്രദ്ധാ മേഖലകൾ", "profileTitle": "നിങ്ങളുടെ ജനന പ്രൊഫൈൽ", "saveProfile": "സേവ് ചെയ്ത് വഴികാട്ടിയെ കാണൂ", "aiPersonal": "എന്റെ കുറിപ്പുകൾ വഴികാട്ടിയുമായി പങ്കിടൂ", "aiPersonalSub": "ഡയറി, ചെക്ക്-ഇൻ കുറിപ്പുകൾ, ജീവിത സംഭവങ്ങൾ AI ചാറ്റിൽ ഉൾപ്പെടുത്തൂ.", "aiRedaction": "ഇമെയിലുകളും ഫോൺ നമ്പറുകളും അയയ്ക്കുന്നതിന് മുമ്പ് നീക്കം ചെയ്യും. ജനന തീയതി/സമയം/സ്ഥലം ചാറ്റിൽ ഒരിക്കലും അയയ്ക്കില്ല."}, "Marathi": {"today": "आज", "ask": "विचारा", "deep": "खोल", "panchang": "पंचांग", "matchNav": "जुळणी", "journal": "डायरी", "listen": "ऐका", "speak": "आवाज इनपुट", "voiceLoop": "आवाज संभाषण", "regenerate": "पुन्हा बनवा", "checkin": "चेक-इन", "mood": "मनस्थिती", "energy": "ऊर्जा", "saveCheckin": "चेक-इन जतन करा", "askTitle": "तुमच्या मार्गदर्शकाला विचारा", "askHint": "तुमच्या कुंडलीबद्दल विचारा…", "deepTitle": "खोल विश्लेषण", "engine": "इंजिन सेटिंग्ज", "compatTitle": "कुंडली जुळणी", "match": "जुळणी पहा", "weekly": "आठवड्याचा AI आढावा", "lifeEvents": "जीवन घटना", "editProfile": "जन्म प्रोफाइल बदला", "name": "नाव", "birthDate": "जन्म तारीख", "birthTime": "जन्म वेळ", "birthPlace": "जन्म ठिकाण", "timeKnown": "मला माझी जन्म वेळ माहीत आहे (लग्न व वर्ग चार्टसाठी आवश्यक)", "language": "भाषा", "focus": "लक्ष क्षेत्रे", "profileTitle": "तुमची जन्म प्रोफाइल", "saveProfile": "जतन करा आणि मार्गदर्शकाला भेटा", "aiPersonal": "माझ्या नोंदी मार्गदर्शकाशी शेअर करा", "aiPersonalSub": "डायरी, चेक-इन नोंदी, जीवन घटना AI चॅटमध्ये समाविष्ट करा.", "aiRedaction": "ईमेल, फोन नंबर पाठवण्यापूर्वी काढले जातात. जन्म तारीख/वेळ/ठिकाण चॅटमध्ये कधीही पाठवले जात नाही."}, "Bengali": {"today": "আজ", "ask": "জিজ্ঞাসা", "deep": "গভীর", "panchang": "পঞ্জিকা", "matchNav": "মিল", "journal": "ডায়েরি", "listen": "শুনুন", "speak": "কণ্ঠ ইনপুট", "voiceLoop": "কণ্ঠ কথোপকথন", "regenerate": "আবার তৈরি করুন", "checkin": "চেক-ইন", "mood": "মনোভাব", "energy": "শক্তি", "saveCheckin": "চেক-ইন সংরক্ষণ", "askTitle": "আপনার পথপ্রদর্শককে জিজ্ঞাসা করুন", "askHint": "আপনার কুণ্ডলী সম্পর্কে জিজ্ঞাসা করুন…", "deepTitle": "গভীর বিশ্লেষণ", "engine": "ইঞ্জিন সেটিংস", "compatTitle": "কুণ্ডলী মিল", "match": "মিল দেখুন", "weekly": "সাপ্তাহিক AI পর্যালোচনা", "lifeEvents": "জীবনের ঘটনা", "editProfile": "জন্ম প্রোফাইল বদলান", "name": "নাম", "birthDate": "জন্ম তারিখ", "birthTime": "জন্ম সময়", "birthPlace": "জন্মস্থান", "timeKnown": "আমার জন্ম সময় জানি (লগ্ন ও বর্গ চার্টের জন্য দরকার)", "language": "ভাষা", "focus": "মনোযোগের ক্ষেত্র", "profileTitle": "আপনার জন্ম প্রোফাইল", "saveProfile": "সংরক্ষণ করে পথপ্রদর্শকের সঙ্গে দেখা করুন", "aiPersonal": "আমার নোট পথপ্রদর্শকের সঙ্গে শেয়ার করুন", "aiPersonalSub": "ডায়েরি, চেক-ইন নোট, জীবনের ঘটনা AI চ্যাটে অন্তর্ভুক্ত করুন।", "aiRedaction": "ইমেল, ফোন নম্বর পাঠানোর আগে মুছে দেওয়া হয়। জন্ম তারিখ/সময়/স্থান চ্যাটে কখনও পাঠানো হয় না।"}, "Gujarati": {"today": "આજે", "ask": "પૂછો", "deep": "ઊંડું", "panchang": "પંચાંગ", "matchNav": "મેળ", "journal": "ડાયરી", "listen": "સાંભળો", "speak": "અવાજ ઇનપુટ", "voiceLoop": "અવાજ વાર્તાલાપ", "regenerate": "ફરી બનાવો", "checkin": "ચેક-ઇન", "mood": "મનોભાવ", "energy": "ઊર્જા", "saveCheckin": "ચેક-ઇન સાચવો", "askTitle": "તમારા માર્ગદર્શકને પૂછો", "askHint": "તમારી કુંડળી વિશે પૂછો…", "deepTitle": "ઊંડું વિશ્લેષણ", "engine": "એન્જિન સેટિંગ્સ", "compatTitle": "કુંડળી મેળ", "match": "મેળ જુઓ", "weekly": "અઠવાડિક AI સમીક્ષા", "lifeEvents": "જીવન ઘટનાઓ", "editProfile": "જન્મ પ્રોફાઇલ બદલો", "name": "નામ", "birthDate": "જન્મ તારીખ", "birthTime": "જન્મ સમય", "birthPlace": "જન્મ સ્થળ", "timeKnown": "મને મારો જન્મ સમય ખબર છે (લગ્ન અને વર્ગ ચાર્ટ માટે જરૂરી)", "language": "ભાષા", "focus": "ધ્યાન ક્ષેત્રો", "profileTitle": "તમારી જન્મ પ્રોફાઇલ", "saveProfile": "સાચવીને માર્ગદર્શકને મળો", "aiPersonal": "મારી નોંધો માર્ગદર્શક સાથે શેર કરો", "aiPersonalSub": "ડાયરી, ચેક-ઇન નોંધો, જીવન ઘટનાઓ AI ચેટમાં સામેલ કરો.", "aiRedaction": "ઈમેલ, ફોન નંબર મોકલતા પહેલા કાઢી નાખવામાં આવે છે. જન્મ તારીખ/સમય/સ્થળ ચેટમાં ક્યારેય મોકલાતા નથી."}, "Punjabi": {"today": "ਅੱਜ", "ask": "ਪੁੱਛੋ", "deep": "ਡੂੰਘਾ", "panchang": "ਪੰਚਾਂਗ", "matchNav": "ਮੇਲ", "journal": "ਡਾਇਰੀ", "listen": "ਸੁਣੋ", "speak": "ਆਵਾਜ਼ ਇਨਪੁਟ", "voiceLoop": "ਆਵਾਜ਼ ਗੱਲਬਾਤ", "regenerate": "ਮੁੜ ਬਣਾਓ", "checkin": "ਚੈੱਕ-ਇਨ", "mood": "ਮਨੋਭਾਵ", "energy": "ਊਰਜਾ", "saveCheckin": "ਚੈੱਕ-ਇਨ ਸੇਵ ਕਰੋ", "askTitle": "ਆਪਣੇ ਮਾਰਗਦਰਸ਼ਕ ਨੂੰ ਪੁੱਛੋ", "askHint": "ਆਪਣੀ ਕੁੰਡਲੀ ਬਾਰੇ ਪੁੱਛੋ…", "deepTitle": "ਡੂੰਘਾ ਵਿਸ਼ਲੇਸ਼ਣ", "engine": "ਇੰਜਣ ਸੈਟਿੰਗਜ਼", "compatTitle": "ਕੁੰਡਲੀ ਮੇਲ", "match": "ਮੇਲ ਵੇਖੋ", "weekly": "ਹਫਤਾਵਾਰੀ AI ਸਮੀਖਿਆ", "lifeEvents": "ਜੀਵਨ ਘਟਨਾਵਾਂ", "editProfile": "ਜਨਮ ਪ੍ਰੋਫਾਈਲ ਬਦਲੋ", "name": "ਨਾਮ", "birthDate": "ਜਨਮ ਤਾਰੀਖ", "birthTime": "ਜਨਮ ਸਮਾਂ", "birthPlace": "ਜਨਮ ਸਥਾਨ", "timeKnown": "ਮੈਨੂੰ ਆਪਣਾ ਜਨਮ ਸਮਾਂ ਪਤਾ ਹੈ (ਲਗਨ ਅਤੇ ਵਰਗ ਚਾਰਟ ਲਈ ਜ਼ਰੂਰੀ)", "language": "ਭਾਸ਼ਾ", "focus": "ਧਿਆਨ ਖੇਤਰ", "profileTitle": "ਤੁਹਾਡੀ ਜਨਮ ਪ੍ਰੋਫਾਈਲ", "saveProfile": "ਸੇਵ ਕਰਕੇ ਮਾਰਗਦਰਸ਼ਕ ਨੂੰ ਮਿਲੋ", "aiPersonal": "ਮੇਰੇ ਨੋਟ ਮਾਰਗਦਰਸ਼ਕ ਨਾਲ ਸਾਂਝੇ ਕਰੋ", "aiPersonalSub": "ਡਾਇਰੀ, ਚੈੱਕ-ਇਨ ਨੋਟ, ਜੀਵਨ ਘਟਨਾਵਾਂ AI ਚੈਟ ਵਿੱਚ ਸ਼ਾਮਲ ਕਰੋ।", "aiRedaction": "ਈਮੇਲ, ਫੋਨ ਨੰਬਰ ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਹਟਾਏ ਜਾਂਦੇ ਹਨ। ਜਨਮ ਤਾਰੀਖ/ਸਮਾਂ/ਸਥਾਨ ਚੈਟ ਵਿੱਚ ਕਦੇ ਨਹੀਂ ਭੇਜਿਆ ਜਾਂਦਾ।"}, "Odia": {"today": "ଆଜି", "ask": "ପଚାରନ୍ତୁ", "deep": "ଗଭୀର", "panchang": "ପଞ୍ଜିକା", "matchNav": "ମେଳ", "journal": "ଡାଏରୀ", "listen": "ଶୁଣନ୍ତୁ", "speak": "ସ୍ୱର ଇନପୁଟ୍", "voiceLoop": "ସ୍ୱର କଥାବାର୍ତ୍ତା", "regenerate": "ପୁଣି ତିଆରି କରନ୍ତୁ", "checkin": "ଚେକ୍-ଇନ୍", "mood": "ମନୋଭାବ", "energy": "ଶକ୍ତି", "saveCheckin": "ଚେକ୍-ଇନ୍ ସେଭ୍", "askTitle": "ଆପଣଙ୍କ ମାର୍ଗଦର୍ଶକଙ୍କୁ ପଚାରନ୍ତୁ", "askHint": "ଆପଣଙ୍କ କୁଣ୍ଡଳୀ ବିଷୟରେ ପଚାରନ୍ତୁ…", "deepTitle": "ଗଭୀର ବିଶ୍ଳେଷଣ", "engine": "ଇଞ୍ଜିନ ସେଟିଂ", "compatTitle": "କୁଣ୍ଡଳୀ ମେଳ", "match": "ମେଳ ଦେଖନ୍ତୁ", "weekly": "ସାପ୍ତାହିକ AI ସମୀକ୍ଷା", "lifeEvents": "ଜୀବନ ଘଟଣା", "editProfile": "ଜନ୍ମ ପ୍ରୋଫାଇଲ୍ ବଦଳାନ୍ତୁ", "name": "ନାମ", "birthDate": "ଜନ୍ମ ତାରିଖ", "birthTime": "ଜନ୍ମ ସମୟ", "birthPlace": "ଜନ୍ମ ସ୍ଥାନ", "timeKnown": "ମୋ ଜନ୍ମ ସମୟ ମୁଁ ଜାଣେ (ଲଗ୍ନ ଓ ବର୍ଗ ଚାର୍ଟ ପାଇଁ ଦରକାର)", "language": "ଭାଷା", "focus": "ଧ୍ୟାନ କ୍ଷେତ୍ର", "profileTitle": "ଆପଣଙ୍କ ଜନ୍ମ ପ୍ରୋଫାଇଲ୍", "saveProfile": "ସେଭ୍ କରି ମାର୍ଗଦର୍ଶକଙ୍କୁ ଭେଟନ୍ତୁ", "aiPersonal": "ମୋ ନୋଟ୍ ମାର୍ଗଦର୍ଶକଙ୍କ ସହ ବାଣ୍ଟନ୍ତୁ", "aiPersonalSub": "ଡାଏରୀ, ଚେକ୍-ଇନ୍ ନୋଟ୍, ଜୀବନ ଘଟଣା AI ଚାଟ୍‌ରେ ସାମିଲ କରନ୍ତୁ।", "aiRedaction": "ଇମେଲ୍, ଫୋନ୍ ନମ୍ବର ପଠାଇବା ପୂର୍ବରୁ ହଟାଯାଏ। ଜନ୍ମ ତାରିଖ/ସମୟ/ସ୍ଥାନ ଚାଟ୍‌ରେ କେବେ ପଠାଯାଏ ନାହିଁ।"}});
/* More/Close for the other 8 (strip/chip keys fall back to English). */
for (const [name, more, close] of [["Telugu","మరిన్ని","మూసివేయండి"],["Kannada","ಇನ್ನಷ್ಟು","ಮುಚ್ಚಿ"],
  ["Malayalam","കൂടുതൽ","അടയ്ക്കുക"],["Marathi","अधिक","बंद करा"],["Bengali","আরও","বন্ধ করুন"],
  ["Gujarati","વધુ","બંધ કરો"],["Punjabi","ਹੋਰ","ਬੰਦ ਕਰੋ"],["Odia","ଅଧିକ","ବନ୍ଦ କରନ୍ତୁ"]])
  if (I18N[name]) Object.assign(I18N[name], {more, close});
const langInfo = name => LANGUAGES.find(l => l.name === name) || LANGUAGES[0];
const ROMANISED = {"hi": ["mera", "meri", "mere", "mujhe", "kya", "kaise", "kab", "kahan", "kyun", "kyu", "nahi", "nahin", "hai", "hain", "hoga", "hogi", "batao", "bataiye", "chahiye", "aaj", "kal", "abhi", "bahut", "accha", "acha", "theek", "thik", "kuch", "kaam", "paisa", "shaadi", "shadi", "naukri", "kundli", "jyotish", "bhai", "kripya", "dhanyavaad", "dhanyavad", "samajh", "raha", "rahi", "karna", "karun", "karo", "hota", "hoti", "milega", "milegi", "kabhi", "phir", "lekin", "aur", "bhi", "matlab", "wala", "wali"], "ta": ["enna", "eppo", "eppadi", "epdi", "enakku", "enaku", "naan", "neenga", "neengal", "illa", "illai", "irukku", "irukkirathu", "sollunga", "sollu", "venum", "vendum", "romba", "konjam", "nalla", "nandri", "vanakkam", "aama", "aamam", "eppa", "enga", "enge", "yaaru", "yaar", "edhu", "ethu", "adhu", "idhu", "velai", "kaasu", "panam", "kalyanam", "jadagam", "jadhagam", "rasi", "palangal", "palum", "varum", "pogum", "seyyanum", "pannanum", "theriyum", "theriyadhu", "puriyala", "kudunga", "paarunga", "parunga", "sari", "seri", "iniki", "innaiku", "naalaiku", "nalaiku", "eppovum", "mudiyum"], "te": ["enti", "ela", "eppudu", "naaku", "naku", "nenu", "meeru", "ledu", "undi", "cheppandi", "cheppu", "kavali", "chaala", "chala", "konchem", "bagundi", "dhanyavadalu", "avunu", "ekkada", "evaru", "edi", "adi", "idi", "pani", "dabbu", "pelli", "jatakam", "rashi", "phalalu", "vastundi", "cheyali", "telusu", "teliyadu", "ivvandi", "chudandi", "sare", "eroju", "repu", "eppatiki", "avutundi", "jarugutundi"], "kn": ["enu", "hege", "yavaga", "nanage", "nanu", "neevu", "illa", "ide", "heli", "helu", "beku", "tumbla", "tumba", "swalpa", "chennagide", "dhanyavada", "howdu", "elli", "yaaru", "yavudu", "adu", "idu", "kelasa", "hannu", "maduve", "jataka", "rashi", "phala", "baruthe", "madabeku", "gottu", "gottilla", "kodi", "nodi", "sari", "ivattu", "naale", "aguthe", "agutte"], "ml": ["entha", "engane", "eppol", "enikku", "njan", "ningal", "illa", "undu", "parayu", "parayamo", "venam", "valare", "kurachu", "nallatha", "nanni", "athe", "evide", "aaru", "ethu", "athu", "ithu", "joli", "panam", "kalyanam", "jathakam", "rashi", "phalam", "varum", "cheyyanam", "ariyam", "ariyilla", "tharu", "nokku", "shari", "innu", "naale", "akum", "aakum"], "mr": ["kay", "kase", "kadhi", "mala", "tumhi", "nahi", "aahe", "ahe", "aahet", "sanga", "sang", "pahije", "khup", "thoda", "changla", "dhanyavad", "ho", "kuthe", "kon", "konta", "te", "he", "kaam", "paise", "lagna", "kundali", "bhavishya", "yeil", "karaycha", "mahit", "mahiti", "dya", "bagha", "barobar", "aaj", "udya", "hoil", "ghadel"], "bn": ["ki", "kemon", "kokhon", "amar", "ami", "tumi", "apni", "na", "ache", "bolun", "bolo", "chai", "khub", "ektu", "bhalo", "dhonnobad", "hya", "kothay", "ke", "konta", "seta", "eta", "kaaj", "taka", "biye", "kundoli", "rashi", "phol", "asbe", "korte", "jani", "janina", "din", "dekhun", "thik", "aaj", "kalke", "hobe", "ghotbe"], "gu": ["shu", "kem", "kyare", "mane", "hu", "tame", "nathi", "chhe", "kaho", "joiye", "bau", "thodu", "saras", "aabhar", "ha", "kya", "kon", "kayu", "te", "aa", "kaam", "paisa", "lagna", "kundli", "bhavishya", "aavse", "karvu", "khabar", "aapo", "juo", "barabar", "aaje", "kaale", "thase", "thashe"], "pa": ["ki", "kiven", "kado", "mainu", "main", "tusi", "nahi", "hai", "dasso", "chahida", "bahut", "thoda", "vadhiya", "dhannvaad", "haan", "kithe", "kaun", "kehda", "oh", "eh", "kamm", "paisa", "viah", "kundli", "bhavikh", "aavega", "karna", "pata", "deyo", "vekho", "theek", "ajj", "kall", "hovega", "hovegi"], "or": ["kana", "kemiti", "kebe", "mate", "mun", "tume", "nahin", "achhi", "kuhantu", "kuha", "darkar", "bahut", "tike", "bhala", "dhanyabad", "han", "kouthi", "kie", "keun", "seita", "eita", "kama", "tanka", "bibaha", "kundali", "rashi", "phala", "asiba", "kariba", "jani", "janini", "diantu", "dekhantu", "thik", "aji", "kali", "heba", "ghatiba"]};
const SCRIPT_RANGES = [[0x0B80,0x0BFF,"ta"],[0x0C00,0x0C7F,"te"],[0x0C80,0x0CFF,"kn"],
  [0x0D00,0x0D7F,"ml"],[0x0980,0x09FF,"bn"],[0x0A80,0x0AFF,"gu"],[0x0A00,0x0A7F,"pa"],
  [0x0B00,0x0B7F,"or"]];
const MR_WORDS = new Set(["आहे","आहेत","नाही","मला","तुम्ही","काय","कसे","कधी","माझे","माझा","आणि","पण","होईल","सांगा","कुठे","झाले","नको"]);
const HI_WORDS = new Set(["है","हैं","नहीं","मुझे","आप","क्या","कैसे","कब","मेरा","मेरी","और","लेकिन","होगा","बताओ","कहाँ","हुआ","चाहिए"]);
/* Detect reply language from the user's own text: script first
   (Devanagari split Hindi/Marathi by common words), then romanised
   common words (Hinglish/Tanglish/...), else the selected language. */
function detectLanguage(text, fallbackName){
  const fallback = langInfo(fallbackName || lang());
  const trimmed = String(text || "").trim();
  if (!trimmed) return {...fallback, style:"selected", confidence:0};
  const counts = {}; let deva = 0, letters = 0;
  for (const ch of trimmed) {
    if (!/\p{L}/u.test(ch)) continue;
    letters++;
    const cp = ch.codePointAt(0);
    if (cp >= 0x0900 && cp <= 0x097F) { deva++; continue; }
    for (const [lo,hi,code] of SCRIPT_RANGES)
      if (cp >= lo && cp <= hi) { counts[code] = (counts[code]||0)+1; break; }
  }
  const best = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
  if (best && best[1] >= 2 && best[1] >= deva) {
    const info = LANGUAGES.find(l=>l.code===best[0]);
    return {...info, style:"native", confidence:best[1]/Math.max(letters,1)};
  }
  if (deva >= 2) {
    const words = trimmed.split(/\s+/).map(w=>w.replace(/[.,?!।]/g,""));
    const mr = words.filter(w=>MR_WORDS.has(w)).length;
    const hi = words.filter(w=>HI_WORDS.has(w)).length;
    const info = LANGUAGES.find(l=>l.code===(mr>hi?"mr":"hi"));
    return {...info, style:"native", confidence:deva/Math.max(letters,1)};
  }
  const words = trimmed.toLowerCase().split(/[^a-z']+/).filter(Boolean);
  if (words.length) {
    let bestCode = null, bestScore = 0;
    for (const [code,set] of Object.entries(ROMANISED)) {
      const score = words.filter(w=>set.includes(w)).length;
      if (score > bestScore) { bestScore = score; bestCode = code; }
    }
    if (bestCode && (bestScore >= 2 || (words.length <= 4 && bestScore/words.length >= 0.25))) {
      const info = LANGUAGES.find(l=>l.code===bestCode);
      return {...info, style:"romanised", confidence:bestScore/words.length};
    }
  }
  return {...fallback, style:"selected", confidence:0};
}
function replyHint(d){
  if (d.style === "romanised" && d.code === "hi")
    return "Reply in Hinglish (Hindi in Roman script, natural mix with English), mirroring the user.";
  if (d.style === "romanised" && d.code === "ta")
    return "Reply in Tanglish (Tamil in Roman script, natural mix with English), mirroring the user.";
  if (d.style === "romanised")
    return `Reply in ${d.name} written in Roman script, mirroring the user.`;
  return `Reply in ${d.name}.`;
}
/* Consent: journal/check-ins/notes/life-events in AI context.
   PWA default OFF (public/commercial surface) until the user opts in
   via the toggle on the Ask/Journal screens. */
const aiPersonalConsent = () => store.get("aiPersonalContext", false) === true;
function redact(text){
  return String(text || "")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/(\+?\d[\d\s-]{7,}\d)/g, "[number]")
    .replace(/\b\d{6,}\b/g, "[number]");
}
let lastContentScreen = "today";
let replyLang = null; // detected language of the user's last message

const lang = () => profile?.language || store.get("uiLang","English");
const t = k => (I18N[lang()] || I18N.English)[k] || I18N.English[k] || k;
function applyI18n(){
  $$("[data-i18n]").forEach(el => { const v = t(el.dataset.i18n); if (v) el.textContent = v; });
  document.documentElement.lang = langInfo(lang()).code;
  $("#lang-toggle").value = lang();
  $("#lang-toggle").setAttribute("aria-label", t("languageLabel"));
  $("#theme-toggle").setAttribute("aria-label", t("themeLabel"));
  $("#more-sheet")?.setAttribute("aria-label", t("more"));
}
for (const sel of [$("#lang-toggle"), document.querySelector('select[name="language"]')]) {
  if (!sel) continue;
  const current = sel.value;
  sel.innerHTML = LANGUAGES.map(l =>
    `<option value="${l.name}">${l.native}</option>`).join("");
  if (current) sel.value = current;
}
$("#lang-toggle").addEventListener("change", e => {
  store.set("uiLang", e.target.value);
  if (profile) { profile.language = e.target.value; store.set("profile", profile); }
  applyI18n();
  if (profile && currentScreen === "today") loadToday(); // strip, chips, greeting in new language
  else if (profile) renderTodayPanels();
  if (currentScreen === "muhurta") { renderMuhurta(); if (lastMuhurta) renderMuhurtaResults(); }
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
const SCREENS = ["onboard","today","ask","deep","panchang","muhurta","compat","tarot","numbers","journal"];
const MORE_SCREENS = ["muhurta","compat","tarot","numbers","journal"];
let currentScreen = "onboard";
function setMoreOpen(open, returnFocus = true){
  const sheet = $("#more-sheet"), backdrop = $("#more-backdrop"), toggle = $("#more-toggle");
  if (!sheet || !toggle) return;
  sheet.hidden = !open; backdrop.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  if (open) $("#more-close")?.focus();
  else if (returnFocus && document.activeElement?.closest?.("#more-sheet")) toggle.focus();
}
const moreIsOpen = () => !$("#more-sheet")?.hidden;
function show(name){
  if (!profile && name !== "onboard") name = "onboard";
  currentScreen = name;
  if (name !== "ask") lastContentScreen = name;
  SCREENS.forEach(s => { const el = $("#screen-"+s); el.hidden = s !== name;
    if (s === name) { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; } });
  $$("[data-nav]").forEach(b => b.setAttribute("aria-current", b.dataset.nav === name ? "page" : "false"));
  const moreToggle = $("#more-toggle");
  if (moreToggle) {
    const inMore = MORE_SCREENS.includes(name);
    moreToggle.classList.toggle("is-active", inMore);
    if (inMore) moreToggle.setAttribute("aria-current", "page");
    else moreToggle.removeAttribute("aria-current");
  }
  setMoreOpen(false, false);
  window.scrollTo({top:0});
  renderRail();
  if (name === "today") loadToday();
  if (name === "ask") renderChat();
  if (name === "panchang") renderPanchangScreen();
  if (name === "muhurta") renderMuhurta();
  if (name === "numbers") renderNumbers();
  if (name === "journal") renderJournal();
  if (name === "deep") { syncSettingsUI(); renderDeep(); renderRectifyEvents();
    checkEngine().then(() => ensureFreshData()).then(() => {
      if (currentScreen === "deep") { renderDeep(); renderRail(); } }); }
  if (name === "compat") restoreCompat();
}
$$("[data-nav]").forEach(b => b.addEventListener("click", () => show(b.dataset.nav)));
$("#more-toggle")?.addEventListener("click", () => setMoreOpen(!moreIsOpen()));
$("#more-close")?.addEventListener("click", () => setMoreOpen(false));
$("#more-backdrop")?.addEventListener("click", () => setMoreOpen(false));
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && moreIsOpen()) setMoreOpen(false);
});
addEventListener("resize", () => { if (innerWidth >= 1024 && moreIsOpen()) setMoreOpen(false, false); });
function renderRail(){
  const el = $("#rail-summary"); if (!el) return;
  if (!profile) { el.innerHTML = "<strong>Manu ji's Astro</strong><br><span class='muted'>Save your profile to begin.</span>"; return; }
  const L = charts?.lagna, M = charts?.grahas?.Moon, cur = charts?.vimshottari?.current;
  el.innerHTML = `<strong>${esc(profile.name)}</strong><br>` +
    (L ? `<span class="muted">Lagna</span> ${esc(L.sign)} ${L.degreeInSign?.toFixed(1)}°<br>
          <span class="muted">Moon</span> ${esc(M?.sign)} · ${esc(M?.nakshatra)}<br>
          ${cur ? `<span class="muted">Dasha</span> ${esc(cur.mahadasha?.lord)}/${esc(cur.antardasha?.lord)}` : ""}` +
          (chartsStale ? `<br><span class="muted">Stale copy · ${esc(fmtStamp(chartsMeta?.fetchedAt))}</span>` : "")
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
  charts = null; chartsMeta = null; chartsStale = false;
  deepData = null; deepMeta = null; deepStale = false; deepError = null;
  store.del("chartsCache"); store.del("deepCache"); store.del("greeting");
  applyI18n(); show("today");
  ensureFreshData(); // warm Deep (charts + bodies) in background
});
function profileSummary(){
  if (!profile) return "";
  let s = `Name: ${profile.name}. Focus areas: ${(profile.focusAreas||[]).join(", ") || "general"}.`;
  if (charts?.lagna) s += ` Lagna ${charts.lagna.sign} ${charts.lagna.degreeInSign?.toFixed?.(1)}°, Moon ${charts.grahas?.Moon?.sign} ${charts.grahas?.Moon?.nakshatra} pada ${charts.grahas?.Moon?.pada}, Sun ${charts.grahas?.Sun?.sign}.`;
  const cur = charts?.vimshottari?.current;
  if (cur) s += ` Current dasha ${cur.mahadasha?.lord}/${cur.antardasha?.lord}.`;
  if (aiPersonalConsent()) {
    const ev = store.get("lifeEvents", []);
    if (ev.length) s += ` Life events: ${ev.slice(-4).map(e=>`${e.date} ${redact(e.label)}`).join("; ")}.`;
  }
  return s;
}
function journalSummary(){
  if (!aiPersonalConsent()) return "";
  const j = store.get("journal", []);
  const last = j.slice(-7);
  const avg = k => { const v = last.map(e=>e[k]).filter(x=>x!=null);
    return v.length ? (v.reduce((a,b)=>a+b,0)/v.length).toFixed(1) : "-"; };
  return (`7-day mood avg ${avg("mood")}, energy avg ${avg("energy")}. ` +
    j.slice(-3).map(e => `${e.date}: ${redact(e.note||"")} ${redact((e.tags||[]).join(","))}`).join(" | ")).slice(0, 900);
}
function todayKey(){
  return new Intl.DateTimeFormat("en-CA",{timeZone:profile?.timezone||"Asia/Calcutta"}).format(new Date());
}
function settingsKey(){ return [settings.ayanamsa, settings.nodeType, settings.dashaYearDays, settings.topocentric].join("|"); }
const hashStr = str => { let h = 5381;
  for (const ch of String(str)) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return h.toString(36); };
/* Fingerprint only — raw birth details are never copied into cache keys. */
const profileKey = () => profile
  ? hashStr([profile.birthDate, profile.birthTime, profile.lat, profile.lon, profile.timezone].join("|")) : "";
const chartsKey = () => profileKey() + "|" + settingsKey();
function chartsStaleReason(){
  if (!charts) return "missing";
  if (engineVersion && chartsMeta?.engineVersion !== engineVersion) return "engine";
  const at = charts.computedAt || chartsMeta?.fetchedAt, d = new Date(at || "");
  if (Number.isNaN(d)) return "undated";
  const day = new Intl.DateTimeFormat("en-CA",
    {timeZone: profile?.timezone || "Asia/Calcutta"}).format(d);
  if (day !== todayKey()) return "day"; // transits/dasha-current move daily
  if (Date.now() - d.getTime() > 12 * 3600e3) return "age";
  return null;
}
const chartsFreshnessLabel = () => !charts ? ""
  : chartsStale
    ? `Stale/offline copy · computed ${fmtStamp(charts.computedAt || chartsMeta?.fetchedAt)} · engine ${chartsMeta?.engineVersion || charts.engineVersion || "unknown"} — reconnect to refresh.`
    : `Live engine ${charts.engineVersion || engineVersion || ""} · computed ${fmtStamp(charts.computedAt || chartsMeta?.fetchedAt)}${charts.ephemerisMode ? " · " + charts.ephemerisMode : ""}.`;
(function loadCachedCharts(){
  const c = store.get("chartsCache");
  if (c?.data && c.key === chartsKey() && c.fetchedAt
      && (!engineVersion || c.engineVersion === engineVersion)) {
    charts = c.data;
    chartsMeta = {fetchedAt: c.fetchedAt, engineVersion: c.engineVersion || null};
    chartsStale = chartsStaleReason() !== null;
  } else if (c) store.del("chartsCache"); // v1/unkeyed/engine-mismatched: never render
})();
(function loadCachedDeep(){
  const c = store.get("deepCache");
  if (c?.data && c.key === chartsKey() && c.fetchedAt
      && (!engineVersion || c.engineVersion === engineVersion)) {
    deepData = c.data;
    deepMeta = {fetchedAt: c.fetchedAt, engineVersion: c.engineVersion || null};
    deepStale = true; // until the live engine re-confirms it this launch
  } else if (c) store.del("deepCache");
})();
/* Engine upgraded (e.g. Dhana-yoga correction, swieph_full): every derived
   cache from another engine version is purged, except a payload that just
   arrived from the new engine itself (keep). */
function noteEngineVersion(v, keep){
  if (!v || v === engineVersion) return false;
  engineVersion = v; store.set("engineVersion", v);
  if (keep !== "charts" && chartsMeta?.engineVersion !== v) {
    charts = null; chartsMeta = null; chartsStale = false; store.del("chartsCache");
  }
  if (keep !== "deep" && deepMeta?.engineVersion !== v) {
    deepData = null; deepMeta = null; deepStale = false; store.del("deepCache");
  }
  const g = store.get("greeting");
  if (keep !== "greeting" && g && g.engineVersion !== v) store.del("greeting");
  const pc = store.get("panchangCache");
  if (keep !== "panchang" && pc && pc.engineVersion !== v) {
    panchang = null; store.del("panchangCache");
  }
  return true;
}
async function checkEngine(){
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(API + "/health", {signal: ctl.signal});
    clearTimeout(tm);
    if (!r.ok) return null;
    const d = await r.json().catch(() => ({}));
    noteEngineVersion(d.engineVersion);
    return d;
  } catch { return null; } // offline: stale labels carry the honesty
}

/* ---------- API ---------- */
async function apiPost(path, body, timeoutMs = 60000){
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try{
    const r = await fetch(API + path, {method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify(body), signal: ctl.signal});
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error || ("HTTP " + r.status)); e.status = r.status; throw e; }
    noteEngineVersion(data?.engineVersion,
      path === "/charts" ? "charts" : path === "/deep" ? "deep"
      : path === "/panchang" ? "panchang" : undefined);
    return data;
  } finally { clearTimeout(tm); }
}
/* Summary of what is on the current screen, from the same computed
   data the screen renders. Computed values only — never raw birth
   date/time/place or coordinates. */
function visibleSummary(screen){
  const scr = screen || (currentScreen === "ask" ? lastContentScreen : currentScreen);
  const parts = [`Screen: ${scr}.`];
  try {
    const h = horaNow();
    if (h?.lord && !h.unavailable) parts.push(`Current hora (${currentPlace().name}${h.stale ? ", stale copy" : ""}): ${h.lord}${h.end ? ` till ${h.end}` : ""}.`);
  } catch {}
  if (["today","panchang","ask"].includes(scr)) {
    try {
      const p = panchangData();
      const bits = [p.paksha && p.tithi ? `${p.paksha} ${p.tithi} tithi` : "",
        p.nakshatra ? `nakshatra ${p.nakshatra}` : "",
        p.yoga ? `yoga ${p.yoga}` : "", p.karana ? `karana ${p.karana}` : "",
        p.moonSign ? `Moon in ${p.moonSign}` : ""].filter(Boolean);
      if (bits.length) parts.push(p.server
        ? `Panchang shown (server, sunrise convention — use these values verbatim): ${bits.join(", ")}.`
        : `Panchang unavailable from server — do not assert tithi/nakshatra.`);
      const w = dayWindows();
      if (w.rahuKaal) parts.push(`Rahu kaal shown${w.stale ? " (stale copy)" : ""}: ${w.rahuKaal}.`);
    } catch {}
  }
  if (["today","deep","compat","ask"].includes(scr) && charts?.lagna) {
    const L = charts.lagna, M = charts.grahas?.Moon, cur = charts.vimshottari?.current;
    parts.push(`Lagna ${L.sign} ${L.degreeInSign?.toFixed?.(1)}°, Moon ${M?.sign} ${M?.nakshatra} pada ${M?.pada}.`);
    if (cur) parts.push(`Dasha ${cur.mahadasha?.lord}/${cur.antardasha?.lord}.`);
    if (scr === "deep") {
      const placements = GRAHAS.map(g => charts.grahas?.[g])
        .map((g,i) => g ? `${GRAHAS[i]} ${g.sign} house ${g.house}` : "").filter(Boolean);
      if (placements.length) parts.push(`Grahas shown: ${placements.join(", ")}.`);
      const tier1 = normalizeBodies().layers.L1
        .filter(b => b.code === "Gu" || b.code === "Md");
      if (tier1.length) parts.push("Upagrahas shown on chart: " +
        tier1.map(b => `${b.code} ${b.name} ${b.sign} house ${b.house}`).join(", ") + ".");
      if (charts.divisionalCharts) parts.push("Divisional charts on screen: D1-D60 (16 vargas).");
    }
  }
  if (scr === "journal")
    parts.push("Journal screen: entries, mood/energy trend and life events visible to the user (contents shared only with consent).");
  if (scr === "tarot") parts.push("Tarot screen: card spread.");
  if (scr === "numbers") parts.push("Numbers screen: personal day/month/year numbers.");
  if (scr === "compat") parts.push("Compatibility screen: Ashtakoota matching.");
  if (scr === "muhurta") {
    parts.push("Muhurta Finder screen: category picker and date-range scoring.");
    const top = lastMuhurta?.windows?.[0];
    if (top) parts.push(`Top muhurta shown for ${lastMuhurta.purpose}: ${top.date}` +
      `${top.vara ? " " + mhField(top.vara) : ""}, score ${top.score ?? "—"}` +
      `${mhField(top.tithi) ? ", " + mhField(top.tithi) : ""}` +
      `${mhField(top.nakshatra) ? ", " + mhField(top.nakshatra) : ""} (engine values, verbatim).`);
  }
  return parts.join(" ").slice(0, 1400);
}
function chatContext(userText){
  const p = panchangData();
  const detected = detectLanguage(userText || "");
  if (userText) replyLang = detected;
  const screen = currentScreen;
  const contextScreen = screen === "ask" ? lastContentScreen : screen;
  return {profileSummary: profileSummary(),
    todaySummary: p.server
      ? `Date ${todayKey()}. Place ${p.place}. Tithi (server panchang, sunrise convention — verbatim${p.stale ? ", stale copy fetched " + fmtStamp(p.fetchedAt) : ""}): ${p.paksha} ${p.tithi}. Nakshatra (server): ${p.nakshatra}. Moon sign at sunrise: ${p.moonSign}. Hora ${horaNow().lord}. Personal day ${personalNumbers().day}.`
      : `Date ${todayKey()}. Place ${currentPlace().name}. Panchang unavailable from server — do not assert tithi/nakshatra/hora. Personal day ${personalNumbers().day}.`,
    journalSummary: journalSummary(),
    screen, contextScreen, visibleSummary: visibleSummary(contextScreen),
    personalContextIncluded: aiPersonalConsent(),
    language: detected.name, selectedLanguage: lang(),
    replyLanguage: detected.name, replyLanguageHint: replyHint(detected),
    detectedLanguage: {code: detected.code, name: detected.name,
      locale: detected.locale, style: detected.style,
      confidence: detected.confidence}};
}
/* Chat request body: context plus screen/visibleSummary/language
   mirrored at top level for backends that read them there. Additive;
   older backends ignore unknown fields. */
function chatBody(history, userText){
  const context = chatContext(userText);
  return {mode:"chat", messages:history, context,
    screen: context.screen, visibleSummary: context.visibleSummary,
    detectedLanguage: context.detectedLanguage,
    replyLanguage: context.replyLanguage};
}
async function fetchPanchang(force = false){
  const place = currentPlace(), key = placeKey(place);
  if (!force && panchang?.date === todayKey() && panchang.placeKey === key
      && !panchang.stale
      && Date.now() - Date.parse(panchang.fetchedAt || 0) < 30 * 60e3)
    return panchang.data;
  try {
    const d = await apiPost("/panchang",
      {date: todayKey(), lat: place.lat, lon: place.lon, timezone: place.timezone}, 10000);
    panchang = {date: todayKey(), placeKey: key, fetchedAt: new Date().toISOString(),
      engineVersion: d.engineVersion || engineVersion, data: d, stale: false};
    store.set("panchangCache", panchang);
    return d;
  } catch {
    const c = store.get("panchangCache");
    if (c?.data && c.date === todayKey() && c.placeKey === key
        && (!engineVersion || c.engineVersion === engineVersion)) {
      panchang = {...c, stale: true}; // offline: same-day copy, labelled stale
      return c.data;
    }
    panchang = null;
    return null; // honest unavailable state — never approximated on device
  }
}
function restorePanchangCache(){
  const c = store.get("panchangCache");
  if (c?.data && c.date === todayKey() && c.placeKey === placeKey()
      && (!engineVersion || c.engineVersion === engineVersion))
    panchang = {...c, stale: true};
}

/* ---------- panchang: server only (single source of truth) ---------- */
const VARA = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const VARA_LORD = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn"];
const CHOG_QUALITY = {Amrit:"good",Shubh:"good",Labh:"good",Char:"good",Rog:"warn",Kaal:"bad",Udveg:"warn"};
const norm360 = x => ((x % 360) + 360) % 360;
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
  const place = currentPlace();
  const srv = (panchang?.date === todayKey() && panchang.placeKey === placeKey(place))
    ? panchang.data : null;
  if (srv && (srv.tithi || srv.panchang)) {
    const p = srv.panchang || srv, stale = !!panchang.stale;
    return {server:true, stale, fetchedAt: panchang.fetchedAt, place: place.name,
      engineVersion: panchang.engineVersion || srv.engineVersion || null,
      source: stale
        ? `stale server panchang for ${place.name} · fetched ${fmtStamp(panchang.fetchedAt)} · engine ${panchang.engineVersion || "unknown"}`
        : `engine ${srv.engineVersion || engineVersion || ""} (server panchang, ${place.name}, sunrise convention)`,
      paksha: p.tithi?.paksha || p.paksha || "", tithi: p.tithi?.name || p.tithi || "",
      nakshatra: p.nakshatra?.name || p.nakshatra || "", yoga: p.yoga?.name || p.yoga || "",
      karana: p.karana?.name || p.karana || "",
      vara: p.vara?.weekday || p.vara?.name || p.vara || VARA[localNowParts().weekday],
      moonSign: p.moonSignAtSunrise || p.moonSign || "",
      sunSign: p.sunSignAtSunrise || p.sunSign || "", raw: srv};
  }
  // Single source of truth: panchang elements come only from the server.
  // No client recomputation — absent server data is "unavailable", and a
  // same-day offline copy is labelled stale with its fetch timestamp.
  return {server:false, unavailable:true, stale:false, place: place.name,
    source:`server panchang for ${place.name} unavailable — not approximated on device`,
    paksha:"", tithi:"—", nakshatra:"", yoga:"", karana:"",
    vara: VARA[localNowParts().weekday], moonSign:"—", sunSign:"—"};
}
const serverPanchang = () =>
  (panchang?.date === todayKey() && panchang.placeKey === placeKey()) ? panchang : null;
/* Day windows: server values only; unavailable (never 6 AM–6 PM guesses). */
function dayWindows(){
  const rec = serverPanchang(), srv = rec?.data;
  const pick = (...keys) => { for (const k of keys) { const v = srv?.[k] ?? srv?.windows?.[k];
    if (v) return typeof v === "object" ? `${fmtTime(v.start)} – ${fmtTime(v.end)}` : fmtTime(v); } return null; };
  if (srv) {
    const w = {sunrise: pick("sunrise"), sunset: pick("sunset"), rahuKaal: pick("rahuKaal","rahu_kaal"),
      yamaganda: pick("yamaganda"), gulika: pick("gulika"), abhijit: pick("abhijit","abhijitMuhurta")};
    if (Object.values(w).some(Boolean)) return {...w, stale: !!rec.stale, fetchedAt: rec.fetchedAt};
  }
  return {sunrise:null, sunset:null, rahuKaal:null, yamaganda:null, gulika:null,
          abhijit:null, unavailable:true, stale:false};
}
const slotNow = (arr, now = Date.now()) => arr.find(x => {
  const a = Date.parse(x.rawStart || ""), b = Date.parse(x.rawEnd || "");
  return !Number.isNaN(a) && !Number.isNaN(b) && now >= a && now < b;
});
function horaTable(){
  const rec = serverPanchang(), arr = rec?.data?.hora || rec?.data?.horas;
  if (!Array.isArray(arr) || !arr.length) return [];
  const now = Date.now();
  return arr.map((h,i) => {
    const a = Date.parse(h.start || ""), b = Date.parse(h.end || "");
    return {lord: h.lord || h.name || String(h), start: fmtTime(h.start), end: fmtTime(h.end),
      rawStart: h.start, rawEnd: h.end, idx:i, stale: !!rec.stale,
      isCurrent: (!Number.isNaN(a) && !Number.isNaN(b)) ? (now >= a && now < b) : !!h.isCurrent};
  });
}
function horaNow(){
  const table = horaTable();
  // Recompute "current" from the server slot times, so a copy fetched
  // hours ago (or restored offline) still names the right hora.
  const cur = slotNow(table) || table.find(h => h.isCurrent);
  if (cur) return cur;
  return {lord:"—", start:"", end:"", unavailable:true, stale: !!serverPanchang()?.stale};
}
function choghadiyaTable(){
  const rec = serverPanchang(), srv = rec?.data;
  const norm = a => Array.isArray(a) ? a.map((c,i) => ({name: c.name || String(c),
    start: fmtTime(c.start), end: fmtTime(c.end), rawStart: c.start, rawEnd: c.end,
    idx:i, isCurrent: !!c.isCurrent, quality: c.quality || ""})) : null;
  const sd = norm(srv?.choghadiya?.day || srv?.choghadiyaDay),
        sn = norm(srv?.choghadiya?.night || srv?.choghadiyaNight);
  if (sd?.length) return {day: sd, night: sn || [], stale: !!rec.stale};
  return {day: [], night: [], unavailable:true, stale:false};
}
function currentChoghadiya(){
  const {day, night, stale, unavailable} = choghadiyaTable();
  if (unavailable) return {name:"—", start:"", end:"", unavailable:true, stale:false};
  const cd = slotNow(day), cn = slotNow(night);
  if (cd) return {...cd, when:"day", stale};
  if (cn) return {...cn, when:"night", stale};
  const fd = day.find(c => c.isCurrent), fn = night.find(c => c.isCurrent);
  if (fd) return {...fd, when:"day", stale};
  if (fn) return {...fn, when:"night", stale};
  return {name:"—", start:"", end:"", unavailable:true, stale};
}
function taraChandra(){
  const tb = charts?.transitBala;
  if (tb?.taraBala) return {tara: `${tb.taraBala.name} (${tb.taraBala.tara})`,
    taraGood: !!tb.taraBala.favourable,
    chandra: `Moon in ${ord(tb.chandraBala?.houseFromNatalMoon)} from natal Moon`,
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
    chandra: `Moon in ${ord(house)} from natal Moon`, chandraGood: [1,3,6,7,10,11].includes(house),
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
  renderTodayPanels(); // stale-labelled copy (if any) until live data lands
  renderPanchangInto($("#today-panchang"), true);
  const serverPanchang = checkEngine().then(() => fetchPanchang()).then(d => {
    if (currentScreen === "today") { renderTodayPanels();
      renderPanchangInto($("#today-panchang"), true); }
    return d;
  });
  ensureFreshCharts().then(() => {
    if (currentScreen === "today") { renderTodayPanels(); renderRail(); } });
  const cached = store.get("greeting");
  if (!force && cached?.date === todayKey() && cached?.lang === lang()
      && cached?.profileKey === profileKey()
      && (!engineVersion || cached?.engineVersion === engineVersion)) {
    setGreeting(cached.text);
    // Regenerate once live data lands if the cached greeting was made
    // without the server tithi, for another place, or on an old engine.
    serverPanchang.then(d => {
      if (!d || currentScreen !== "today") return;
      const sp = panchangData();
      if ((sp.server && cached.serverTithi !== `${sp.paksha} ${sp.tithi}`)
          || cached.placeKey !== placeKey()
          || (engineVersion && cached.engineVersion !== engineVersion)) loadToday(true);
    });
    return;
  }
  $("#greeting").innerHTML = '<div class="skeleton"></div><div class="skeleton short"></div>';
  await serverPanchang; // greeting context must carry server tithi/nakshatra when available
  try{
    const d = await apiPost("/chat", {mode:"greeting", messages:[], context: chatContext()});
    setGreeting(d.reply);
    const sp = panchangData();
    store.set("greeting", {date: todayKey(), text: d.reply, lang: lang(),
      profileKey: profileKey(), placeKey: placeKey(),
      engineVersion: engineVersion || sp.engineVersion || null,
      serverTithi: sp.server ? `${sp.paksha} ${sp.tithi}` : null});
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
  const sourceLabel = p.server
    ? (p.stale ? `${t("staleLabel")} · ${fmtStamp(p.fetchedAt)}` : `${t("serverLabel")} · ${p.place}`)
    : t("unavailableLabel");
  const staleSuffix = a => a ? ` · ${t("staleLabel")}` : "";
  strip.innerHTML =
    item(t("stripTithi"), `${p.paksha} ${p.tithi}`,
      `${t("stripMoonIn").replace("{sign}", p.moonSign)} · ${sourceLabel}`) +
    item(t("stripNakshatra"), p.nakshatra || "—",
      (p.yoga ? t("stripYoga").replace("{yoga}", p.yoga) : "") + (p.server ? "" : ` · ${t("unavailableLabel")}`)) +
    item(t("stripHora"), hora.lord,
      hora.unavailable ? `${currentPlace().name} · ${t("unavailableLabel")}`
        : `${currentPlace().name} · ${hora.start} – ${hora.end}` + staleSuffix(hora.stale)) +
    item(t("stripChoghadiya"), chog.name || "—",
      chog.unavailable ? t("unavailableLabel")
        : `${chog.start} – ${chog.end}` + staleSuffix(chog.stale),
         CHOG_QUALITY[chog.name] === "good" ? "good" : CHOG_QUALITY[chog.name] ? "warn" : "") +
    (tc ? item(t("stripTara"), String(tc.tara), tc.source, tc.taraGood ? "good" : "warn") +
          item(t("stripChandra"), String(tc.chandra), "", tc.chandraGood ? "good" : "warn") : "") +
    item(t("stripPersonalDay"), String(nums.day), `${t("stripMonth")} ${nums.month} · ${t("stripYear")} ${nums.year}`) +
    item(t("stripRahuKaal"), w.rahuKaal || "—",
      w.unavailable ? t("unavailableLabel") : w.stale ? `${t("staleLabel")} · ${fmtStamp(w.fetchedAt)}` : "", "warn");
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
      ${moonHouse ? `That is the <strong>${ord(moonHouse)} house from your natal Moon</strong>.` : "Compute charts in Deep for Moon-vs-natal detail."}</p>
      <p class="muted">Source: ${esc(p.source)}.</p></div>
    <div class="card glass"><h2>Do / avoid</h2>
      <p><span class="pill good">Do</span> ${esc(doAvoid.do)}</p>
      <p><span class="pill warn">Avoid</span> ${esc(doAvoid.avoid)}</p>
      <p class="muted">Abhijit muhurta: ${esc(w.abhijit || "—")}${w.stale ? ` (${t("staleLabel")} · ${esc(fmtStamp(w.fetchedAt))})` : ""}</p></div>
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
  const chips = [t("chipFocus"), t("chipCareer"), t("chipPractice")];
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
  u.lang = (replyLang || detectLanguage(text, lang())).locale;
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
const FOLLOWUPS = () => [t("followDeeper"), t("followTiming"), t("followStep"), t("followAvoid")];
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
        FOLLOWUPS().forEach(q => { const c = document.createElement("button");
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
async function streamChat(history, onToken, userText){
  chatAbort = new AbortController();
  const r = await fetch(API + "/chat/stream", {method:"POST",
    headers:{"Content-Type":"application/json"},
    body: JSON.stringify(chatBody(history, userText)),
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
  // Ground the reply in live data: refresh panchang + charts if stale
  // (bounded, so a slow engine never hangs the chat).
  await Promise.race([
    Promise.allSettled([checkEngine().then(() => fetchPanchang()), ensureFreshCharts()]),
    new Promise(r => setTimeout(r, 10000))]);
  let reply = null, stopped = false;
  try{
    try { reply = await streamChat(history, partial => renderChat(partial), text); }
    catch(e){
      if (e.name === "AbortError") { stopped = true; throw e; }
      if (e.status === 429) throw e;
      const d = await apiPost("/chat", chatBody(history, text));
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
for (const id of ["#ai-personal-toggle", "#ai-personal-toggle-journal"]) {
  const el = $(id);
  if (!el) continue;
  el.checked = aiPersonalConsent();
  el.addEventListener("change", () => {
    store.set("aiPersonalContext", el.checked);
    for (const other of ["#ai-personal-toggle", "#ai-personal-toggle-journal"]) {
      const o = $(other); if (o) o.checked = el.checked;
    }
  });
}
$("#chat-clear").addEventListener("click", () => { store.del("chat"); renderChat();
  $("#chat-status").textContent = "History cleared on this device."; });
function recognise(onText){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { $("#chat-status").textContent = "Microphone input is not supported in this browser — type instead.";
    voiceLoop = false; syncVoiceLoopBtn(); return; }
  const rec = new SR();
  rec.lang = (replyLang || langInfo(lang())).locale;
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

/* ---------- Super-deep bodies (upagrahas + modern overlay) ----------
   Payload contract (Phase A): /charts and /deep may include
   bodies:{convention, layers:{L1:[body],L2:[],L3:[],L4:[]}} with
   body={code,name,aliases,layer,longitude,sign,signIndex,house,
   degreeInSign,nakshatra,pada,retrograde,grade,modern,
   vargas:{D1:{sign,house}},conjunctions,note,houseResult?}.
   Defensive parse: anything missing/malformed is dropped or derived
   only from other payload fields — never invented. If bodies is
   absent, fall back to the legacy deep.upagrahas dict. Overlay bodies
   are display-only; no classical calculation reads them. */
const BODY_CODE = {Gulika:"Gu",Kuligan:"Gu",Mandi:"Md",Maandhi:"Md",
  Yamakantaka:"Ya",Dhuma:"Dh",Upaketu:"Uk",Kala:"Ka",Mrityu:"Mr",
  Ardhaprahara:"Ar",Vyatipata:"Vy",Parivesha:"Pv",Indrachapa:"Ic",
  Uranus:"Ur",Neptune:"Ne",Pluto:"Pl",Chiron:"Ch",Ceres:"Ce",
  Pallas:"Pa",Juno:"Jn",Vesta:"Vs",Lilith:"Li",Vertex:"Vx"};
const BODY_ALIASES = {Gulika:["Kuligan","Kuligai"],Mandi:["Maandhi"],
  Uranus:["Arun"],Neptune:["Varun"],Pluto:["Yam"]};
const numOr = (v, d=null) => Number.isFinite(+v) && v !== null && v !== "" ? +v : d;
function bodyText(v){
  if (typeof v === "string") return v;
  if (v && typeof v === "object") return v.text || v.result || v.summary || "";
  return "";
}
function normalizeBody(raw, layer){
  if (!raw || typeof raw !== "object") return null;
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : null;
  if (!name) return null;
  let code = typeof raw.code === "string" ? raw.code.trim() : "";
  if (!/^[A-Za-z⊕]{1,3}$/.test(code)) code = BODY_CODE[name] || name.slice(0,2);
  const longitude = numOr(raw.longitude);
  let signIndex = numOr(raw.signIndex);
  if (signIndex == null && longitude != null)
    signIndex = Math.floor(((longitude % 360) + 360) % 360 / 30);
  if (signIndex == null && SIGNS.includes(raw.sign)) signIndex = SIGNS.indexOf(raw.sign);
  if (signIndex != null) signIndex = ((Math.round(signIndex) % 12) + 12) % 12;
  const sign = SIGNS.includes(raw.sign) ? raw.sign
    : signIndex != null ? SIGNS[signIndex] : null;
  if (!sign) return null; // no placement in payload -> do not plot or list
  const vargas = {};
  if (raw.vargas && typeof raw.vargas === "object")
    for (const [k,v] of Object.entries(raw.vargas)) {
      if (!/^D\d+$/.test(k) || !v || typeof v !== "object") continue;
      const vSign = SIGNS.includes(v.sign) ? v.sign : null;
      let vIdx = numOr(v.signIndex);
      if (vIdx == null && vSign) vIdx = SIGNS.indexOf(vSign);
      const vHouse = numOr(v.house ?? v.houseFromDivisionalLagna);
      if (vSign || vHouse != null)
        vargas[k] = {sign: vSign, signIndex: vIdx == null ? null
          : ((Math.round(vIdx) % 12) + 12) % 12,
          house: vHouse == null ? null : Math.round(vHouse)};
    }
  let house = numOr(raw.house ?? raw.houseFromLagna ?? vargas.D1?.house);
  const lagnaIdx = numOr(charts?.lagna?.signIndex)
    ?? (SIGNS.includes(charts?.lagna?.sign) ? SIGNS.indexOf(charts.lagna.sign) : null);
  if (house == null && signIndex != null && lagnaIdx != null)
    house = ((signIndex - lagnaIdx + 12) % 12) + 1;
  const conjunctions = (Array.isArray(raw.conjunctions) ? raw.conjunctions : [])
    .map(c => {
      if (typeof c === "string") return c;
      if (!c || typeof c !== "object") return "";
      const who = c.name || c.code || c.body || "";
      const sep = numOr(c.separationDeg ?? c.separation ?? c.orbDeg ?? c.orb);
      return who ? who + (sep != null ? ` (${sep.toFixed(1)}°)` : "") : "";
    }).filter(Boolean);
  const aliases = [...new Set([...(Array.isArray(raw.aliases)
      ? raw.aliases.filter(a => typeof a === "string" && a.trim()) : []),
    ...(BODY_ALIASES[name] || [])])].filter(a => a !== name);
  return {code, name, aliases, layer, longitude, sign, signIndex,
    house: house == null ? null : Math.round(house),
    degreeInSign: numOr(raw.degreeInSign)
      ?? (longitude != null ? ((longitude % 30) + 30) % 30 : null),
    nakshatra: typeof raw.nakshatra === "string" ? raw.nakshatra : null,
    pada: numOr(raw.pada), retrograde: raw.retrograde === true,
    grade: typeof raw.grade === "string" ? raw.grade : null,
    modern: typeof raw.modern === "boolean" ? raw.modern : layer !== "L1",
    vargas, conjunctions, note: bodyText(raw.note),
    houseResult: bodyText(raw.houseResult)};
}
function normalizeBodies(){
  const empty = {convention:"", source:null,
    layers:{L1:[],L2:[],L3:[],L4:[]}};
  const block = [deepData?.bodies, charts?.bodies]
    .find(b => b && typeof b === "object" && b.layers
      && typeof b.layers === "object");
  if (block) {
    const out = {...empty, source:"bodies",
      convention: typeof block.convention === "string" ? block.convention : "",
      layers:{L1:[],L2:[],L3:[],L4:[]}};
    for (const layer of ["L1","L2","L3","L4"]) {
      const seen = new Set();
      for (const raw of Array.isArray(block.layers[layer]) ? block.layers[layer] : []) {
        const b = normalizeBody(raw, layer);
        if (b && !seen.has(b.code + "|" + b.name)) {
          seen.add(b.code + "|" + b.name); out.layers[layer].push(b);
        }
      }
    }
    if (Object.values(out.layers).some(a => a.length)) return out;
  }
  /* Legacy fallback: deep.upagrahas = {Gulika:{...point}, note:"..."} */
  const legacy = [deepData?.upagrahas, charts?.upagrahas]
    .find(u => u && typeof u === "object" && !Array.isArray(u));
  if (legacy) {
    const out = {...empty, source:"legacy",
      convention: typeof legacy.note === "string" ? legacy.note : "",
      layers:{L1:[],L2:[],L3:[],L4:[]}};
    for (const [key, v] of Object.entries(legacy)) {
      if (key === "note" || !v || typeof v !== "object") continue;
      const b = normalizeBody({name: v.name || key, ...v}, "L1");
      if (b) out.layers.L1.push(b);
    }
    if (out.layers.L1.length) return out;
  }
  return empty;
}
const bodiesAvailable = () => {
  const n = normalizeBodies();
  return Object.values(n.layers).some(a => a.length) ? n : null;
};
/* Bodies to draw on a chart: layer toggles + varga placement must
   exist in the payload (D1 from sign/house; other vargas only when
   the engine sent that varga — never extrapolated). */
function chartOverlayBodies(varga, lagnaIdx, recomputeHouse = false){
  const n = bodiesAvailable(); if (!n) return [];
  const picked = [];
  if (bodyLayers.L1) picked.push(...n.layers.L1.filter(b =>
    bodyLayers.L1All || b.code === "Gu" || b.code === "Md"));
  if (bodyLayers.L2) picked.push(...n.layers.L2);
  if (bodyLayers.L3) picked.push(...n.layers.L3);
  return picked.map(b => {
    let house = null, sign = b.sign;
    if (varga === "D1") {
      house = recomputeHouse && b.signIndex != null && lagnaIdx != null
        ? ((b.signIndex - lagnaIdx + 12) % 12) + 1
        : b.house ?? b.vargas.D1?.house
          ?? (b.signIndex != null && lagnaIdx != null
            ? ((b.signIndex - lagnaIdx + 12) % 12) + 1 : null);
    } else {
      const v = b.vargas[varga]; if (!v) return null;
      sign = v.sign || sign;
      house = v.house ?? (v.signIndex != null && lagnaIdx != null
        ? ((v.signIndex - lagnaIdx + 12) % 12) + 1 : null);
    }
    return house >= 1 && house <= 12 ? {...b, chartHouse: house, chartSign: sign} : null;
  }).filter(Boolean);
}
function layerTogglesHTML(){
  const n = bodiesAvailable();
  const counts = n ? Object.fromEntries(Object.entries(n.layers)
    .map(([k,a]) => [k, a.length])) : {L1:0,L2:0,L3:0,L4:0};
  const tgl = (key, label, sub, disabled=false) =>
    `<label class="layer-toggle${disabled ? " is-disabled" : ""}">
       <input type="checkbox" data-layer="${key}" ${bodyLayers[key] ? "checked" : ""}
         ${disabled ? "disabled" : ""}>
       <span><strong>${esc(label)}</strong><small>${esc(sub)}</small></span></label>`;
  return `<div class="layer-toggles" role="group" aria-label="Chart body layers">
    ${tgl("L1", "L1 · Gu + Md", counts.L1
      ? "Gulika/Kuligan + Mandi/Maandhi on chart" : "upagrahas unavailable", !counts.L1)}
    ${tgl("L1All", "All upagrahas", counts.L1
      ? `all ${counts.L1} L1 points on chart` : "—", !counts.L1 || !bodyLayers.L1)}
    ${tgl("L2", "L2 · Modern", counts.L2
      ? "Uranus · Neptune · Pluto — on, tap to hide" : "not provided by engine", !counts.L2)}
    ${tgl("L3", "L3 · Extended", counts.L3
      ? "asteroids · Chiron · Lilith · Vertex — on, tap to hide" : "not provided by engine", !counts.L3)}
  </div>
  <div class="legend body-legend">
    <span><b class="layer-l1">Gu</b> Gulika / Kuligan</span>
    <span><b class="layer-l1">Md</b> Mandi / Maandhi</span>
    <span><b class="layer-l2">Ur Ne Pl</b> modern planets — not classical grahas</span>
    <span><b class="layer-l3">Ch Ce Pa Jn Vs Li Vx</b> extended points</span>
  </div>
  ${n?.convention ? `<p class="muted">Convention: ${esc(n.convention)}</p>` : ""}
  ${!n ? `<p class="muted">Upagraha / modern bodies are not in the engine
    response yet — charts show Lagna + 9 grahas only. Nothing is estimated
    on this device.${deepError ? " Deep fetch: " + esc(deepError) : ""}</p>` : ""}
  ${n && deepStale ? `<p class="muted">Bodies from stale/offline Deep copy ·
    fetched ${esc(fmtStamp(deepMeta?.fetchedAt))} — reconnect to refresh.</p>` : ""}`;
}
function bodySheet(code, layer){
  const n = bodiesAvailable(); if (!n) return;
  const b = (n.layers[layer] || []).concat(
    ...Object.values(n.layers)).find(x => x.code === code
      && (!layer || x.layer === layer));
  if (!b) return;
  const kv = (k,v) => v == null || v === "" ? ""
    : `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`;
  const vargaRows = Object.entries(b.vargas)
    .sort(([a],[c]) => (+a.slice(1)) - (+c.slice(1)))
    .map(([k,v]) => tr([k, esc(v.sign || "—"),
      v.house != null ? "house " + v.house : "—"]));
  openSheet(`${b.code} · ${b.name}${b.aliases.length
      ? " (" + b.aliases.join(" / ") + ")" : ""}`, `
    <div class="kv">
      ${kv("Layer", b.layer + (b.modern ? " · modern overlay" : " · upagraha"))}
      ${kv("Sign", b.sign + (b.degreeInSign != null
        ? " " + b.degreeInSign.toFixed(2) + "°" : ""))}
      ${kv("House (lagna)", b.house)}
      ${kv("Nakshatra", b.nakshatra
        ? b.nakshatra + (b.pada ? " pada " + b.pada : "") : null)}
      ${kv("Retrograde", b.retrograde ? "Yes" : "No")}
      ${kv("Evidence grade", b.grade)}
      ${kv("Conjunct (same sign)", b.conjunctions.join(", ") || "—")}
    </div>
    ${b.houseResult ? `<p><strong>House result:</strong> ${esc(b.houseResult)}</p>` : ""}
    ${b.note ? `<p class="muted">${esc(b.note)}</p>` : ""}
    ${vargaRows.length ? `<h3>Varga placements (engine-provided)</h3>`
      + table(["Varga","Sign","House"], vargaRows) : ""}
    <p class="muted">${b.modern
      ? "Modern overlay point: no classical lordship, dignity, dasha or shadbala."
      : "Upagraha: read with its dispositor and conjunct grahas; it has no Vimshottari period of its own."}
      ${n.convention ? " Convention: " + esc(n.convention) : ""}</p>`);
}
function bodiesTableHTML(list, caption){
  if (!list.length) return "";
  return `<div class="bodies-table">` + table(
    ["Body","Sign · degree","Nakshatra","H","With","Grade"],
    list.map(b => tr([
      `<b class="layer-${b.layer.toLowerCase()}">${esc(b.code)}</b> ${esc(b.name)}` +
        (b.aliases.length ? ` <span class="muted">(${esc(b.aliases.join(" / "))})</span>` : "") +
        (b.retrograde ? " (R)" : ""),
      esc(b.sign) + (b.degreeInSign != null
        ? " " + b.degreeInSign.toFixed(2) + "°" : ""),
      b.nakshatra ? `${esc(b.nakshatra)}${b.pada ? "-" + b.pada : ""}` : "—",
      b.house ?? "—", esc(b.conjunctions.join(", ") || "—"),
      esc(b.grade || "—")], "clickable")
      .replace("<tr", `<tr data-body-row="${esc(b.code)}" data-body-layer="${b.layer}" tabindex="0"`)))
    + `</div>` + (caption ? `<p class="muted">${caption}</p>` : "");
}
function bodiesSectionsHTML(){
  const n = bodiesAvailable();
  if (!n) return `<div class="card glass"><h2>Upagrahas &amp; modern bodies</h2>
    <p class="muted">The engine response did not include upagraha or modern-body
    placements, so none are shown — this app never estimates them on-device.
    ${deepError ? "Deep fetch: " + esc(deepError) : ""}</p></div>`;
  let html = "";
  if (n.layers.L1.length) {
    const tier1 = n.layers.L1.filter(b => b.code === "Gu" || b.code === "Md");
    html += `<div class="card glass"><h2>Upagrahas (L1)</h2>
      <p class="muted">Gu = Gulika / Kuligan · Md = Mandi / Maandhi — all
      upagrahas on the Kundli and varga charts by default; toggles above
      the D1 chart hide layers.
      ${n.convention ? "Convention: " + esc(n.convention) : ""}
      ${deepStale ? ` Stale/offline Deep copy · fetched ${esc(fmtStamp(deepMeta?.fetchedAt))}.` : ""}</p>
      ${bodiesTableHTML(n.layers.L1,
        "Tap a row for house result, conjunctions and varga placements. Upagrahas have no dasha, shadbala or lordship of their own.")}
      ${tier1.filter(b => b.houseResult).map(b =>
        `<p><strong>${esc(b.code)} ${esc(b.name)} — house ${b.house}:</strong>
         ${esc(b.houseResult)}</p>`).join("")}
    </div>`;
  }
  if (n.layers.L2.length) html += `<div class="card glass"><h2>Modern planets (L2)</h2>
    <p class="muted">Uranus (Arun), Neptune (Varun) and Pluto (Yam) are a modern
    overlay, shown on charts by default (L2 toggle hides them). They are not classical grahas:
    no sign lordship (Aquarius stays Saturn's, Scorpio stays Mars's), no dignity,
    dasha or shadbala — slow generational background only.</p>
    ${bodiesTableHTML(n.layers.L2, "Tap a row for detail.")}</div>`;
  const extended = [...n.layers.L3, ...n.layers.L4];
  if (extended.length) html += `<div class="card glass"><h2>Extended points (L3${n.layers.L4.length ? " + L4 research" : ""})</h2>
    <p class="muted">Asteroids, Chiron, Lilith, Vertex and research points —
    Western/modern imports, shown on charts by default (L3 toggle hides them)
    ${n.layers.L4.length ? "(L4 stays table-only)" : ""}. Tight conjunctions to
    Lagna/grahas only; never classical strength or lordship.</p>
    ${bodiesTableHTML(extended, "Tap a row for detail.")}</div>`;
  return html;
}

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
function chartSVG(chart, label, tappable = false, opts = {}){
  const bodies = chart?.bodies || {};
  const lagnaIdx = bodies.Lagna?.signIndex ?? 0;
  const varga = opts.varga || label;
  const byHouse = {};
  Object.entries(bodies).forEach(([name,b]) => {
    const h = b.houseFromDivisionalLagna || ((b.signIndex - lagnaIdx + 12) % 12) + 1;
    (byHouse[h] ||= []).push({name, glyph: ABBR[name] || name.slice(0,2),
      dignity: b.dignity, retrograde: b.retrograde === true});
  });
  /* Overlay layers (all on by default; toggles hide). Core grahas stay
     first in each house; overlay glyphs carry layer colour + title. */
  chartOverlayBodies(varga, lagnaIdx, opts.recomputeHouse)
    .forEach(b => (byHouse[b.chartHouse] ||= []).push({
      name: b.name, glyph: b.code, layer: b.layer, code: b.code,
      retrograde: b.retrograde,
      title: `${b.code} ${b.name}${b.aliases.length
        ? " (" + b.aliases.join("/") + ")" : ""} — ${b.chartSign}, house ${b.chartHouse} (${b.layer})`}));
  let cells = "";
  for (let h = 1; h <= 12; h++){
    const [cx, cy] = HOUSE_CENTRE[h];
    const signNum = ((lagnaIdx + h - 1) % 12) + 1;
    const planets = byHouse[h] || [];
    const cols = Math.min(planets.length, 3) || 1;
    const rows = Math.ceil(planets.length / cols) || 1;
    cells += `<polygon class="house" points="${HOUSE_POLY[h]}"/>` +
      `<text class="sign-num" x="${cx}" y="${cy-4.5}" text-anchor="middle">${signNum}</text>` +
      planets.map((p,i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const inRow = Math.min(cols, planets.length - row * cols);
        const spacing = inRow > 1 ? Math.min(9.8, 19.6/(inRow-1)) : 0;
        const gx = Math.max(14, Math.min(86, cx));
        const x = gx + (col - (inRow-1)/2) * spacing;
        const y = cy + 4.6 + (row - (rows-1)/2) * 5.6;
        const attrs = tappable && p.code
          ? ` data-body="${esc(p.code)}" data-body-layer="${p.layer}" tabindex="0" role="button" aria-label="${esc(p.title)} details"`
          : tappable && p.name !== "Lagna"
          ? ` data-planet="${esc(p.name)}" tabindex="0" role="button" aria-label="${esc(p.name)} details"` : "";
        const fs = planets.length >= 5 ? ' font-size="4.4"'
          : planets.length >= 3 ? ' font-size="5.0"' : "";
        const cls = p.layer ? `planet layer-${p.layer.toLowerCase()}`
          : `planet ${dignityClass(p.dignity)}`;
        return `<text class="${cls}" x="${x}" y="${y}" text-anchor="middle"${fs}${attrs}>` +
          (p.title ? `<title>${esc(p.title)}</title>` : "") +
          `${esc(p.glyph)}${p.retrograde ? "ᴿ" : ""}</text>`;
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
  chartsMeta = {fetchedAt: new Date().toISOString(),
    engineVersion: data.engineVersion || engineVersion};
  chartsStale = false;
  store.set("chartsCache", {key: chartsKey(), fetchedAt: chartsMeta.fetchedAt,
    engineVersion: chartsMeta.engineVersion, data});
  return data;
}
let prefetching = null;
/* Refresh whenever the copy is missing, from another engine, or not
   computed today (transits/dasha move). Offline: keep the copy, flag stale. */
function ensureFreshCharts(force = false){
  if (!profile) return Promise.resolve(null);
  if (!force && charts && chartsStaleReason() === null) {
    chartsStale = false; return Promise.resolve(charts);
  }
  prefetching ||= fetchCharts()
    .catch(() => { chartsStale = !!charts; return charts; })
    .finally(() => prefetching = null);
  return prefetching;
}
const prefetchCharts = () => ensureFreshCharts();
async function fetchDeep(){
  const data = await apiPost("/deep", {
    birthDate: profile.birthDate, birthTime: profile.birthTime, lat: profile.lat, lon: profile.lon,
    timezone: profile.timezone, ayanamsa: settings.ayanamsa, topocentric: settings.topocentric,
    nodeType: settings.nodeType, dashaYearDays: settings.dashaYearDays});
  deepData = data;
  deepMeta = {fetchedAt: new Date().toISOString(),
    engineVersion: data.engineVersion || engineVersion};
  deepStale = false; deepError = null;
  store.set("deepCache", {key: chartsKey(), fetchedAt: deepMeta.fetchedAt,
    engineVersion: deepMeta.engineVersion, data});
  return data;
}
let prefetchingDeep = null;
function deepStaleReason(){
  if (!deepData) return "missing";
  if (engineVersion && deepMeta?.engineVersion !== engineVersion) return "engine";
  const at = deepData.computedAt || deepMeta?.fetchedAt, d = new Date(at || "");
  if (Number.isNaN(d)) return "undated";
  const day = new Intl.DateTimeFormat("en-CA",
    {timeZone: profile?.timezone || "Asia/Calcutta"}).format(d);
  if (day !== todayKey()) return "day";
  if (Date.now() - d.getTime() > 12 * 3600e3) return "age";
  return null;
}
/* /deep failure never blocks charts: keep any labelled stale copy,
   record the error for the Deep bodies section, fabricate nothing. */
function ensureFreshDeep(force = false){
  if (!profile) return Promise.resolve(null);
  if (!force && deepData && deepStaleReason() === null) {
    deepStale = false; return Promise.resolve(deepData);
  }
  prefetchingDeep ||= fetchDeep()
    .catch(e => { deepStale = !!deepData;
      deepError = e.status === 429 ? "chart engine limit reached for today"
        : "engine unreachable"; return deepData; })
    .finally(() => prefetchingDeep = null);
  return prefetchingDeep;
}
const ensureFreshData = (force = false) =>
  Promise.allSettled([ensureFreshCharts(force), ensureFreshDeep(force)]);
async function loadCharts(){
  if (!profile) return;
  settings = {ayanamsa: $("#set-ayanamsa").value, nodeType: $("#set-node").value,
              dashaYearDays: parseFloat($("#set-dashayear").value), topocentric: $("#set-topo").checked};
  store.set("settings", settings);
  const status = $("#charts-status"), btn = $("#charts-load");
  status.textContent = "Computing with the Swiss Ephemeris engine…"; btn.disabled = true;
  $("#deep-results").innerHTML = '<div class="card glass"><div class="skeleton tall"></div><div class="skeleton"></div><div class="skeleton short"></div></div>';
  try{
    const [chartsResult] = await Promise.allSettled([fetchCharts(),
      fetchDeep().catch(e => {
        deepStale = !!deepData;
        deepError = e.status === 429 ? "chart engine limit reached for today"
          : "engine unreachable"; })]);
    if (chartsResult.status === "rejected") throw chartsResult.reason;
    status.textContent = `${chartsFreshnessLabel()} ${charts.ephemeris || ""}` +
      (deepError ? ` Deep bodies: ${deepError}.` : "");
    renderDeep(); renderRail();
  }catch(e){
    chartsStale = !!charts;
    status.textContent = e.status === 429 ? "Chart engine limit reached for today — cached charts still show below."
      : charts ? `Chart engine unreachable — showing ${chartsFreshnessLabel()}`
      : "Chart engine unreachable. Check connection and retry; nothing was faked.";
    renderDeep();
  }finally{ btn.disabled = false; }
}
$("#charts-load").addEventListener("click", loadCharts);
function table(headers, rows){
  return `<div class="table-wrap" tabindex="0"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead>` +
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
    <p class="muted">${esc(chartsFreshnessLabel())}</p>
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
    ${layerTogglesHTML()}
  </div>`;

  const sud = [["Lagna","Lagna"],["Chandra (Moon)","Moon"],["Surya (Sun)","Sun"]]
    .map(([label,pivot]) => [label, sudarshanaChart(pivot)]).filter(([,c]) => c);
  if (sud.length === 3) html += `<div class="card glass"><h2>Sudarshana — three pillars</h2>
    <p class="muted">The same chart read from Lagna, Moon and Sun. A theme seen in all three is a strong witness.</p>
    <div class="gallery">${sud.map(([label,c]) =>
      `<div class="chart-tile" role="img" aria-label="Sudarshana ${esc(label)}">${chartSVG(c, label, false, {varga:"D1", recomputeHouse:true})}<h3>${esc(label)}</h3></div>`).join("")}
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

  html += bodiesSectionsHTML();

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
    const overlay = chartOverlayBodies(k, dc[k].bodies?.Lagna?.signIndex ?? 0);
    openSheet(`${k} ${dc[k].name||""} — ${D_PURPOSE[k]}`,
      chartSVG(dc[k], k, k === "D1") + table(["Body","Sign","House","Dignity","Boundary"],
        Object.entries(dc[k].bodies||{}).map(([n,b]) => tr([esc(n), esc(b.sign),
          b.houseFromDivisionalLagna ?? "—", esc(b.dignity||"—"),
          b.timeSensitive ? "time-sensitive" : (b.boundaryDistanceDeg?.toFixed(2)+"°")]))
        .concat(overlay.map(b => tr([
          `<b class="layer-${b.layer.toLowerCase()}">${esc(b.code)}</b> ${esc(b.name)}`,
          esc(b.chartSign), b.chartHouse, b.layer + (b.modern ? " modern" : " upagraha"),
          "—"], "clickable").replace("<tr",
            `<tr data-body-row="${esc(b.code)}" data-body-layer="${b.layer}" tabindex="0"`)))) +
      `<p class="muted">Tap a planet in D1 for its full detail sheet.` +
      (k !== "D1" && !overlay.length && bodiesAvailable()
        ? " Overlay bodies appear in a varga only when the engine provides that varga placement." : "") +
      `</p>`);
    wirePlanetTaps($("#modal-body"));
  }));
  wirePlanetTaps(box);
  $$("[data-layer]", box).forEach(el => el.addEventListener("change", () => {
    bodyLayers[el.dataset.layer] = el.checked;
    if (el.dataset.layer === "L1" && !el.checked) bodyLayers.L1All = false;
    store.set("bodyLayers", bodyLayers);
    const y = scrollY; renderDeep(); scrollTo({top: y});
    const again = $(`[data-layer="${el.dataset.layer}"]`, $("#deep-results"));
    if (again && !again.disabled) again.focus({preventScroll: true});
  }));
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
  $$("[data-body]", root).forEach(el => {
    el.addEventListener("click", () => bodySheet(el.dataset.body, el.dataset.bodyLayer));
    el.addEventListener("keydown", e => { if (e.key === "Enter") bodySheet(el.dataset.body, el.dataset.bodyLayer); });
  });
  $$("[data-body-row]", root).forEach(el => {
    el.addEventListener("click", () => bodySheet(el.dataset.bodyRow, el.dataset.bodyLayer));
    el.addEventListener("keydown", e => { if (e.key === "Enter") bodySheet(el.dataset.bodyRow, el.dataset.bodyLayer); });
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
  await ensureFreshCharts();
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
    out.innerHTML = `<div class="card glass"><h3>${esc(area)}</h3>
      <p class="muted">${esc(chartsFreshnessLabel())}</p>
      <p style="white-space:pre-wrap">${esc(d.reply)}</p></div>`;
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
    Sunrise ${esc(w.sunrise||"—")}, sunset ${esc(w.sunset||"—")}. Source: ${esc(p.source)}.</p>`;
}
async function renderPanchangScreen(){
  const el = $("#panchang-body");
  el.innerHTML = '<div class="card glass"><div class="skeleton tall"></div><div class="skeleton"></div></div>';
  syncPlaceUI();
  await checkEngine();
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
  <div class="card glass"><h2>Day windows — ${esc(p.place)}${w.stale ? ` (${t("staleLabel")} · ${esc(fmtStamp(w.fetchedAt))})` : ""}</h2>
    <div class="kv">
      <div><span>Sunrise</span><strong>${esc(w.sunrise||"—")}</strong></div>
      <div><span>Sunset</span><strong>${esc(w.sunset||"—")}</strong></div>
      <div><span>Abhijit</span><strong>${esc(w.abhijit||"—")}</strong></div>
      <div><span>Rahu kaal</span><strong>${esc(w.rahuKaal||"—")}</strong></div>
      <div><span>Yamaganda</span><strong>${esc(w.yamaganda||"—")}</strong></div>
      <div><span>Gulika</span><strong>${esc(w.gulika||"—")}</strong></div>
    </div>${w.unavailable ? '<p class="muted">Server windows unavailable — nothing is approximated on this device.</p>' : ""}</div>
  <div class="card glass"><h2>Choghadiya — day</h2>${chog.day.length ? table(["Name","Window","Quality"], slotRows(chog.day, curChog.idx, "day")) : '<p class="muted">Unavailable from server.</p>'}</div>
  <div class="card glass"><h2>Choghadiya — night</h2>${chog.night.length ? table(["Name","Window","Quality"], slotRows(chog.night, curChog.idx, "night")) : '<p class="muted">Unavailable from server.</p>'}</div>
  <div class="card glass"><h2>Hora table — ${esc(p.place)}</h2>${hora.length ? table(["Hora lord","Window"],
    hora.map(h => tr([esc(h.lord), `${esc(h.start)} – ${esc(h.end)}`], h.idx === curHora.idx ? "current" : "")))
    : '<p class="muted">Unavailable from server.</p>'}
    <p class="muted">Current slot is highlighted, recomputed from the server sunrise-based slot times.${hora[0]?.stale ? ` Showing the stale copy fetched ${esc(fmtStamp(p.fetchedAt))}.` : ""}</p></div>
  <div class="card glass"><h2>${esc(t("muhurtaTitle"))}</h2>
    <p class="muted">${esc(t("muhurtaHint"))}</p>
    <button class="primary" id="panchang-muhurta-link" type="button">${esc(t("muhurtaFind"))}</button></div>`;
  $("#panchang-muhurta-link")?.addEventListener("click", () => show("muhurta"));
}

/* ---------- current place (panchang/hora/muhurta location) ---------- */
function syncPlaceUI(){
  const sel = $("#place-select"); if (!sel) return;
  sel.value = currentPlace().name;
}
$("#place-select")?.addEventListener("change", async e => {
  const place = PLACES.find(x => x.name === e.target.value) || DEFAULT_PLACE;
  store.set("currentPlace", place);
  panchang = null; store.del("panchangCache"); store.del("greeting");
  await fetchPanchang(true);
  if (currentScreen === "panchang") renderPanchangScreen();
  if (currentScreen === "today") loadToday();
});

/* ---------- Muhurta Finder ----------
   Shared catalogue: 47 purpose ids, fixed across PWA/Android/backend,
   all live on engine 2.0.0. Results are fetched live per search for the
   current place (Chennai by default); a rejected category is reported
   honestly, never faked. */
const MUHURTA_LEGACY = ["general","business","purchase"];
const MUHURTA_GROUPS = [
  ["essentials", ["general","business","purchase"]],
  ["digital", ["digital_buy","gadget_phone_laptop","software_subscription",
    "domain_website_launch","app_launch","online_course_buy","crypto_signup"]],
  ["money", ["gold_jewellery","vehicle_buy","property_registration","loan_start",
    "investment_start","bank_account","insurance_start"]],
  ["work", ["job_joining","interview","business_registration","shop_opening",
    "product_launch","contract_signing","first_salary_spend"]],
  ["home", ["griha_pravesh","vastu_puja","bhoomi_puja","house_shifting","furniture_buy"]],
  ["relationships", ["marriage","engagement","first_meeting"]],
  ["travel", ["flight_booking","journey_start","foreign_travel","vehicle_delivery"]],
  ["learning", ["course_start","exam","music_art_start"]],
  ["health", ["treatment_start","fitness_start"]],
  ["spiritual", ["puja","mantra_initiation","pilgrimage"]],
  ["creative", ["video_publish","book_launch","recording_start"]]
];
const MUHURTA_ICONS = {
  essentials:'<circle cx="12" cy="12" r="9"/><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>',
  digital:'<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  money:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  work:'<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a3 3 0 0 1 3-3h0a3 3 0 0 1 3 3v2M3 13h18"/>',
  home:'<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  relationships:'<circle cx="8" cy="12" r="5"/><circle cx="16" cy="12" r="5"/>',
  travel:'<path d="M3 20l18-9-7 9-2.5-6.5L3 20zM11.5 13.5L21 11"/>',
  learning:'<path d="M5 4h13v16H5zM5 4v16M9 8h6M9 12h6"/>',
  health:'<path d="M12 20s-7-4.3-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.7-9 9-9 9z"/>',
  spiritual:'<path d="M12 3c2 3.5 5 5.6 5 9a5 5 0 0 1-10 0c0-3.4 3-5.5 5-9zM12 21v-6"/>',
  creative:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5l5 2.5-5 2.5z"/>'
};
const mhIcon = g => `<svg viewBox="0 0 24 24" aria-hidden="true">${MUHURTA_ICONS[g] || MUHURTA_ICONS.essentials}</svg>`;
const mhLabel = id => t("mh_" + id);
let muhurtaPurpose = "general";
function mhDisclaimerFor(id){
  if (id === "crypto_signup" || id === "investment_start") return t("muhurtaFinance");
  if (id === "treatment_start") return t("muhurtaHealth");
  return "";
}
function renderMuhurta(){
  const box = $("#muhurta-groups"); if (!box) return;
  const search = $("#muhurta-search");
  search.placeholder = t("muhurtaSearchPh");
  const q = (search.value || "").trim().toLowerCase();
  const matches = id => !q || [id, I18N.English["mh_"+id], I18N.Hindi["mh_"+id],
    I18N.Tamil["mh_"+id]].some(v => String(v || "").toLowerCase().includes(q));
  let html = "", any = false;
  for (const [group, ids] of MUHURTA_GROUPS) {
    const shown = ids.filter(matches);
    if (!shown.length) continue;
    any = true;
    html += `<h3 class="muhurta-group">${mhIcon(group)}<span>${esc(t("mhGroup_"+group))}</span></h3>
      <div class="chips">${shown.map(id =>
        `<button type="button" class="chip muhurta-chip" data-purpose="${id}"
          aria-pressed="${id === muhurtaPurpose}">${mhIcon(group)}<span>${esc(mhLabel(id))}</span></button>`).join("")}</div>`;
  }
  box.innerHTML = any ? html : `<p class="muted">${esc(t("muhurtaNoMatch"))}</p>`;
  $$(".muhurta-chip", box).forEach(b => b.addEventListener("click", () => {
    muhurtaPurpose = b.dataset.purpose; renderMuhurta();
  }));
  $("#muhurta-selected").textContent = `${t("muhurtaSelected")}: ${mhLabel(muhurtaPurpose)}`;
  const disc = $("#muhurta-disclaimer"), discText = mhDisclaimerFor(muhurtaPurpose);
  disc.textContent = discText; disc.hidden = !discText;
  const from = $("#muhurta-from"), to = $("#muhurta-to");
  if (!from.value || !to.value) {
    const start = todayKey();
    const end = new Date(Date.parse(start + "T12:00:00Z") + 30 * 864e5).toISOString().slice(0, 10);
    if (!from.value) from.value = start;
    if (!to.value) to.value = end;
  }
}
$("#muhurta-search")?.addEventListener("input", debounce(renderMuhurta, 150));
const mhField = v => (v && typeof v === "object") ? (v.fullName || v.name || "") : (v || "");
function mhTime(v){
  if (!v) return "";
  const s = String(v);
  if (!s.includes("T")) return s;
  const d = new Date(s);
  if (Number.isNaN(d)) return s;
  return new Intl.DateTimeFormat(langInfo(lang()).locale,
    {hour:"numeric", minute:"2-digit", timeZone:profile?.timezone || "Asia/Calcutta"}).format(d);
}
function mhWindowText(w){
  if (typeof w === "string") return w;
  const name = w.choghadiya || w.name || w.label || "";
  const span = [mhTime(w.start), mhTime(w.end)].filter(Boolean).join(" – ");
  return [name, span].filter(Boolean).join(" · ");
}
function mhDateText(dateStr){
  const d = new Date(String(dateStr) + "T12:00:00");
  if (Number.isNaN(d)) return String(dateStr || "");
  return new Intl.DateTimeFormat(langInfo(lang()).locale,
    {weekday:"short", day:"numeric", month:"short", year:"numeric"}).format(d);
}
function mhShareText(){
  if (!lastMuhurta) return "";
  const lines = [`${t("muhurtaTitle")} — ${mhLabel(lastMuhurta.purpose)}`,
    `${lastMuhurta.fromDate} → ${lastMuhurta.toDate}`];
  lastMuhurta.windows.slice(0, 3).forEach((w, i) => {
    lines.push(`${i + 1}. ${mhDateText(w.date)}${w.vara ? " · " + mhField(w.vara) : ""}` +
      ` · ${t("muhurtaScore")} ${w.score ?? "—"}` +
      `${mhField(w.tithi) ? " · " + mhField(w.tithi) : ""}` +
      `${mhField(w.nakshatra) ? " · " + mhField(w.nakshatra) : ""}`);
    (w.bestWindows || []).slice(0, 2).forEach(bw => lines.push(`   ${mhWindowText(bw)}`));
  });
  const disc = mhDisclaimerFor(lastMuhurta.purpose);
  if (disc) lines.push(disc);
  return lines.join("\n");
}
function renderMuhurtaResults(){
  const out = $("#muhurta-results"); if (!out || !lastMuhurta) return;
  const disc = mhDisclaimerFor(lastMuhurta.purpose);
  out.innerHTML = `
    <div class="row spread"><h2>${esc(t("muhurtaTop"))} — ${esc(mhLabel(lastMuhurta.purpose))}</h2>
      <button class="ghost-btn" id="muhurta-share" type="button">${esc(t("muhurtaShare"))}</button></div>
    ${disc ? `<p class="privacy-note">${esc(disc)}</p>` : ""}
    <p class="muted">Live engine ${esc(lastMuhurta.engineVersion || "")} · ${esc(lastMuhurta.place || currentPlace().name)} · fetched ${esc(fmtStamp(lastMuhurta.fetchedAt))}.</p>
    ${lastMuhurta.note ? `<p class="muted">${esc(lastMuhurta.note)}</p>` : ""}
    ${lastMuhurta.windows.map((w, i) => {
      const score = Math.max(0, Math.min(100, Number(w.score) || 0));
      const wins = (w.bestWindows || []).map(mhWindowText).filter(Boolean);
      const rahu = w.rahuKaal ? [mhTime(w.rahuKaal.start), mhTime(w.rahuKaal.end)].filter(Boolean).join(" – ") : "";
      const abhijit = w.abhijit ? [mhTime(w.abhijit.start), mhTime(w.abhijit.end)].filter(Boolean).join(" – ") : "";
      return `<div class="card glass muhurta-card">
        <div class="row spread muhurta-card-head">
          <h3>${i + 1}. ${esc(mhDateText(w.date))}${w.vara ? ` · ${esc(mhField(w.vara))}` : ""}</h3>
          <span class="pill ${score >= 70 ? "good" : score >= 50 ? "warn" : "bad"} num">${esc(t("muhurtaScore"))} ${esc(w.score ?? "—")}</span>
        </div>
        <div class="progress" aria-hidden="true"><i style="width:${score}%"></i></div>
        <div class="kv">
          <div><span>${esc(t("stripTithi"))}</span><strong>${esc(mhField(w.tithi) || "—")}</strong></div>
          <div><span>${esc(t("stripNakshatra"))}</span><strong>${esc(mhField(w.nakshatra) || "—")}</strong></div>
          ${abhijit ? `<div><span>${esc(t("muhurtaAbhijit"))}</span><strong>${esc(abhijit)}</strong></div>` : ""}
          ${rahu ? `<div><span>${esc(t("muhurtaAvoidRahu"))}</span><strong>${esc(rahu)}</strong></div>` : ""}
        </div>
        ${wins.length ? `<p><strong>${esc(t("muhurtaBestWindows"))}:</strong> ${wins.map(esc).join(" · ")}</p>` : ""}
        ${(w.reasons || []).length ? `<p class="muted"><strong>${esc(t("muhurtaWhy"))}:</strong></p>
          <ul class="muhurta-reasons">${w.reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
      </div>`;
    }).join("")}
    <p class="muted">${esc(t("muhurtaSaved"))}</p>`;
  $("#muhurta-share")?.addEventListener("click", async () => {
    const text = mhShareText(), status = $("#muhurta-status");
    try {
      if (navigator.share) { await navigator.share({title: t("muhurtaTitle"), text}); return; }
      throw new Error("no share sheet");
    } catch (e) {
      if (e && e.name === "AbortError") return; // user closed the share sheet
      try { await navigator.clipboard.writeText(text); status.textContent = t("muhurtaCopied"); }
      catch { status.textContent = text; }
    }
  });
}
function mhErrorHtml(kind){
  if (kind === "needsEngine") return `<div class="card glass">
    <p>${esc(t("muhurtaNeedsEngine"))}</p>
    <div class="chips">${MUHURTA_LEGACY.map(id =>
      `<button type="button" class="chip muhurta-legacy" data-purpose="${id}">${esc(mhLabel(id))}</button>`).join("")}</div></div>`;
  return `<div class="card glass"><p>${esc(t(kind === "limit" ? "muhurtaLimit" : kind === "server" ? "muhurtaServerError" : "muhurtaNetwork"))}</p>
    <button class="ghost-btn" id="muhurta-retry" type="button">${esc(t("muhurtaRetry"))}</button></div>`;
}
async function findMuhurta(){
  const btn = $("#muhurta-find"), status = $("#muhurta-status"), out = $("#muhurta-results");
  const fromDate = $("#muhurta-from").value, toDate = $("#muhurta-to").value;
  const days = (Date.parse(toDate) - Date.parse(fromDate)) / 864e5;
  if (!fromDate || !toDate || Number.isNaN(days) || days < 0 || days > 61) {
    status.textContent = t("muhurtaRangeError"); return;
  }
  if (!profile) { show("onboard"); return; }
  btn.disabled = true; status.textContent = t("muhurtaFinding");
  out.innerHTML = '<div class="card glass"><div class="skeleton tall"></div><div class="skeleton"></div></div>';
  const place = currentPlace();
  const body = {fromDate, toDate, purpose: muhurtaPurpose,
    lat: place.lat, lon: place.lon, timezone: place.timezone,
    birth: {birthDate: profile.birthDate, birthTime: profile.birthTime,
      lat: profile.lat, lon: profile.lon, timezone: profile.timezone || "Asia/Calcutta"}};
  try {
    const d = await apiPost("/muhurta", body, 60000);
    const windows = d.topWindows || d.windows || d.results || [];
    if (!windows.length) { lastMuhurta = null; out.innerHTML = `<div class="card glass"><p>${esc(t("muhurtaEmpty"))}</p></div>`; status.textContent = ""; return; }
    lastMuhurta = {purpose: muhurtaPurpose, fromDate, toDate, windows, note: d.note || "",
      place: place.name, engineVersion: d.engineVersion || engineVersion,
      fetchedAt: new Date().toISOString()};
    const readings = store.get("readings", []);
    readings.push({kind:"muhurta", at:new Date().toISOString(), purpose:muhurtaPurpose,
      fromDate, toDate, top: windows.slice(0, 3).map(w => ({date:w.date, score:w.score,
        vara:mhField(w.vara), tithi:mhField(w.tithi), nakshatra:mhField(w.nakshatra),
        bestWindows:(w.bestWindows || []).map(mhWindowText)}))});
    store.set("readings", readings.slice(-50));
    status.textContent = "";
    renderMuhurtaResults();
  } catch (e) {
    lastMuhurta = null; status.textContent = "";
    const kind = e.status === 400 && !MUHURTA_LEGACY.includes(muhurtaPurpose) ? "needsEngine"
      : e.status === 429 ? "limit" : e.status ? "server" : "network";
    out.innerHTML = mhErrorHtml(kind);
    $$(".muhurta-legacy", out).forEach(b => b.addEventListener("click", () => {
      muhurtaPurpose = b.dataset.purpose; renderMuhurta(); findMuhurta();
    }));
    $("#muhurta-retry")?.addEventListener("click", findMuhurta);
  } finally { btn.disabled = false; }
}
$("#muhurta-find")?.addEventListener("click", findMuhurta);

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
      (Mars ${esc(m.marsSign||"")}, ${ord(m.marsHouseFromLagna)} from lagna, ${ord(m.marsHouseFromMoon)} from Moon)` : "";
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
  /* Fallback if /compat fails: real live charts for both, partial cited view. */
  try{
    await ensureFreshCharts(true);
    if (!charts) throw new Error("charts unavailable");
    const theirs = await apiPost("/charts", {...partner, ayanamsa: settings.ayanamsa,
      nodeType: settings.nodeType, dashaYearDays: settings.dashaYearDays, topocentric: settings.topocentric}, 60000);
    const myM = manglik(charts), theirM = manglik(theirs);
    const moonRow = (label, c) => tr([esc(label), esc(c.grahas?.Moon?.sign||"—"),
      `${esc(c.grahas?.Moon?.nakshatra||"—")} pada ${c.grahas?.Moon?.pada ?? "—"}`,
      esc(c.lagna?.sign||"—")]);
    out.innerHTML = `<div class="card glass"><h2>${esc(profile.name)} × ${esc(partner.name)}</h2>
      <p class="muted">The full 36-guna Ashtakoota endpoint did not answer — this is a partial,
      chart-cited view, not a guna score. Nothing here is faked. ${esc(chartsFreshnessLabel())}</p>
      ${table(["","Moon sign","Moon nakshatra","Lagna"], [moonRow(profile.name, charts), moonRow(partner.name, theirs)])}
      <p>Manglik check (Mars in 1/2/4/7/8/12 from lagna or Moon) —
        you: <strong>${myM?.flagged ? "flagged" : "not flagged"}</strong> (Mars ${ord(myM?.fromLagna)} from lagna, ${ord(myM?.fromMoon)} from Moon);
        ${esc(partner.name)}: <strong>${theirM?.flagged ? "flagged" : "not flagged"}</strong> (Mars ${ord(theirM?.fromLagna)} from lagna, ${ord(theirM?.fromMoon)} from Moon).</p>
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
      context: chatContext(lastTarot.question || "")}, 90000);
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
$("#journal-search").addEventListener("input", debounce(() => { journalShown = 50; renderJournal(); }, 200));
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
let journalShown = 50; // render pagination cap (production-32)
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
  $("#journal-list").innerHTML = j.length ? j.slice(0, journalShown).map(e =>
    `<div class="card glass"><strong>${esc(e.date)}</strong>
     <span class="muted">mood ${e.mood ?? "—"} · energy ${e.energy ?? "—"}</span>
     ${(e.tags||[]).map(tag=>`<span class="pill">${esc(tag)}</span>`).join(" ")}
     ${e.note ? `<p>${esc(e.note)}</p>` : ""}${e.gratitude ? `<p class="muted">Gratitude: ${esc(e.gratitude)}</p>` : ""}</div>`).join("")
    : `<div class="card glass"><p class="muted">${q ? "No entries match that search." : "No entries yet. Save today's entry above."}</p></div>`;
  if (j.length > journalShown) {
    const more = document.createElement("button");
    more.className = "ghost-btn"; more.type = "button";
    more.textContent = `Show more (${j.length - journalShown} older)`;
    more.addEventListener("click", () => { journalShown += 50; renderJournal(); });
    $("#journal-list").appendChild(more);
  }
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
  const j = aiPersonalConsent() ? store.get("journal", []).slice(-7) : [];
  try{
    const d = await apiPost("/chat", {mode:"chat", messages:[{role:"user",
      content:`Write my weekly review ${j.length ? `from these journal entries: ${redact(JSON.stringify(j)).slice(0,3000)}` : "from my chart and timing (journal sharing is off)"}. ` +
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
  ["profile","journal","chat","readings","chartsCache","deepCache","greeting","settings","partner","lifeEvents","mantra","aiPersonalContext","panchangCache","currentPlace","engineVersion"]
    .forEach(k => store.del(k));
  profile = null; charts = null; chartsMeta = null; panchang = null; engineVersion = null;
  deepData = null; deepMeta = null; deepStale = false; deepError = null;
  show("onboard");
});

/* ---------- boot ---------- */
applyI18n();
syncSettingsUI();
syncPlaceUI();
restorePanchangCache(); // stale-labelled first paint; live fetch follows
show(profile ? "today" : "onboard");
// Engine-version check on every launch: an upgraded backend purges all
// derived caches above, then the visible screen re-pulls live data.
checkEngine().then(async () => {
  if (!profile) return;
  await Promise.allSettled([fetchPanchang(), ensureFreshData()]);
  renderRail();
  if (currentScreen === "today") { renderTodayPanels();
    renderPanchangInto($("#today-panchang"), true); }
  if (currentScreen === "deep") renderDeep();
  if (currentScreen === "panchang") renderPanchangScreen();
});
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("sw.js").then(r => r.update()).catch(()=>{});
