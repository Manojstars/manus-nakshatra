# Advanced mathematical layer + professional analysis protocol (ordered 2026-12-19)

Manu pasted a two-part spec and said "include". Already live: Swiss Ephemeris positions, Lahiri/Raman/Krishnamurti ayanamsa, all 16 D-charts, Vimshottari, transits, yogas, sensitivity, FreeLLMAPI cited analysis.

## Honest labels
- Engine is pyswisseph with built-in Moshier ephemeris (arc-second class), NOT JPL DE431/DE441 files and NOT "NASA integration". Do not claim sub-arcsecond/JPL unless ephemeris files are actually installed and named in the response.
- Scores (Shadbala etc.) are classical model outputs, not measured predictive accuracy. UI separates computed fact / classical score / AI interpretation.

## Phase 1 — quantitative core (cotax backend, one engineer)
Extend POST /nakshatra/api/charts (backward compatible), options: ayanamsa lahiri|raman|krishnamurti|true_chitra|yukteswar (map to pyswisseph sidereal modes, report mode used), topocentric bool + elevationM, nodeType mean|true, dashaYearDays 365.25|360.
New response blocks:
- shadbala: per graha (Sun..Saturn) {sthana,dig,kala,chesta,naisargika,drik,totalVirupas,totalRupas,requiredRupas,ratio} classical formulas, components itemised where feasible; bhavabala per house 1-12.
- ashtakavarga: {bhinna:{Sun:[12],...,lagna:[12]}, sarva:[12] (sum 337 check), trikonaShodhana, ekadipatiShodhana, shodhyaPinda} with bindu tables from classical rules.
- vimshopaka: per graha {shadvarga,saptavarga,dashavarga,shodashvarga} /20 using standard weights.
- ishtaKashta: per graha {uchchaRashmi,chestaRashmi,ishtaPhala,kashtaPhala}.
- sensitivePoints: per graha+lagna {pushkaraBhaga bool, pushkaraNavamsha bool, mrityuBhaga bool, degree detail}.
- kp: {cuspsPlacidus:[12]{sign,degree,starLord,subLord,subSubLord}, grahas:{...starLord,subLord,subSubLord}, rulingPlanetsAtBirth} 249 sub-lord division proportional to Vimshottari years.
Tests: sarva total 337, shadbala component sums, KP sub spans sum to nakshatra span, known-example checks where available, options toggles change Moon (topocentric) and node (true vs mean).

## Phase 2 — timing systems (same backend, sequenced)
- dashas: {vimshottari (existing, + pratyantardasha current), ashtottari, yogini, shodashottari (with applicability flag + rule), jaimini:{chara,narayana,sthira}} each with current period + timeline; convergence: windows where Vimshottari and a Jaimini dasha activate same house/sign/karaka.
- kakshaTransits: for transit date, per graha {sign, kakshaIndex 1-8, kakshaLord, binduInBhinna bool, sarvaOfSign}.
- rectification: POST /nakshatra/api/rectify {birth..., events:[{date,type,label}]} scores candidate offsets -10..+10 min (1-min steps, then seconds near best) by dasha-lord/house activation matches per event type, returns ranked offsets with evidence per event; exploratory label, never auto-applies.

## Phase 3 — app (Deep Analysis upgrade)
- Strength dashboard: Shadbala bars vs required, Bhavabala, Vimshopaka, Ishta/Kashta, Ashtakavarga heat grid (sarva per sign + bhinna), KP table (cusps + sub-lords), sensitive-point flags on planet table, settings toggles (ayanamsa, topocentric, node, dasha year) persisted in profile.
- Sudarshana view: Lagna / Chandra / Surya charts side by side.
- Timing screen: multi-dasha timelines + convergence windows + kaksha transit tracker with bindu highlights.
- Rectification helper UI using his saved events, ranked offsets with evidence, apply only on his confirm.

## Analysis protocol (AI, applies to every analyzeArea + chat chart questions)
1. Data integrity first: boundary/sensitivity flags stated before interpretation.
2. Three pillars: Lagna, Chandra Lagna, Surya Lagna.
3. Strength audit: dignity vs Shadbala/Vimshopaka/Ishta-Kashta; sleeper-powerhouse and promised-but-weak flags; Graha Yuddha if applicable.
4. Three-witness rule per question: D1 house+lord, karakas (natural + Jaimini chara karaka), specific varga; yoga delivery check in D9/D60 (dusthana placement downgrades).
5. Multi-dasha convergence: Vimshottari + Jaimini overlap required for high-confidence timing; single-system timing = medium/low.
6. Transit filter: Sarvashtakavarga score of transited sign + kaksha bindu before claiming a trigger; KP sub-lord check for date narrowing.
Every conclusion cites placements/scores, confidence + reason, disagreements stated, practical action, no guarantees/fear.
