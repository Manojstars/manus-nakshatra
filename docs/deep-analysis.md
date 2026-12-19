# Deep analysis — all D-charts, all lenses (ordered 2026-12-19)

Manu: "i want super super analysis seeing all my d charts in all of the possible ways accuracy has to bypass the real pandits by 100X"

## Honest ceiling (say it plainly, build to it)
- No system can honestly promise 100X a pandit's predictive accuracy; astrology interpretation is not empirically verifiable that way, and fear/claim marketing is banned in this app.
- What CAN beat a typical pandit session: completeness (every chart computed, none skipped), precision (real ephemeris, arc-minute positions), consistency (same rules every time, cross-chart checks), memory (journal + life events), and transparency (every claim cites its placements, confidence shown).
- Accuracy bottlenecks in order: (1) birth-time exactness — D60 changes ~every 2 minutes, D45/D40 similar, lagna degree moves ~1°/4min; Manu's lagna sits late in its sign on approximate math, so minutes matter; (2) ephemeris precision — upgrade from mean longitudes to Swiss Ephemeris-grade positions on cotax; (3) ayanamsa choice (Lahiri default, shown, switchable later); (4) interpretation — AI must cite placements and separate computed fact from interpretation.

## Compute layer (cotax backend, sequenced after chat proxy)
- POST /nakshatra/api/charts {birthDate, birthTime, lat, lon, timezone, ayanamsa:"lahiri"}
- Precise sidereal longitudes (Swiss Ephemeris pyswisseph if installable on cotax; else best available library, named in response) for Lagna, Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu + nakshatra/pada, retrograde flags, house placements (whole-sign + bhava chalit note).
- All 16 divisional charts: D1 Rashi, D2 Hora, D3 Drekkana, D4 Chaturthamsa, D7 Saptamsa, D9 Navamsa, D10 Dashamsa, D12 Dwadasamsa, D16 Shodasamsa, D20 Vimsamsa, D24 Chaturvimsamsa, D27 Bhamsa, D30 Trimsamsa, D40 Khavedamsa, D45 Akshavedamsa, D60 Shashtiamsa — standard Parashara rules, each planet's divisional sign + degree-in-division + boundary distance (flag if within 0.5° of a division edge = time-sensitive).
- Derived: vargottama planets, dignity per chart (exalted/own/debilitated), Vimshottari dasha/antardasha timeline from Moon, current dasha, transits today vs natal Moon/lagna, ashtakavarga bindus if feasible, key yogas detected by rule (name + evidence placements, no vague claims).
- Sensitivity report: recompute lagna + D9/D10/D60 at birth time ±2/±5/±10 minutes and show what flips — this is the rectification tool.
- Response includes ephemeris name, ayanamsa value, computation timestamp. No personal data logged server-side.

## App layer (Kundli screen becomes Deep Analysis)
- Chart gallery: all 16 D-charts as north-Indian SVG diamonds, tap to enlarge, each with purpose line (D9 marriage/dharma, D10 career, D2 wealth, D7 children/creativity, D24 education, D20 spiritual, D30 misfortune, D60 past-life/root...).
- Planet table: degree, nakshatra/pada, house, dignity, vargottama, boundary warnings.
- Dasha timeline visual, current period highlighted.
- "Analyse deeply" per life area (career/products, wealth, relationships/marriage, health/energy, education, spiritual, timing/next 12 months): app sends structured chart JSON (not prose) to FreeLLMAPI chat endpoint with an analysis instruction — multi-lens cross-check (e.g. career = D1 10th + D10 + D9 + dasha + transit), every conclusion cites placements, confidence high/medium/low with reason, disagreements between charts stated, practical actions, no guarantees.
- Full-report mode: one long structured report saved to readings history, exportable.
- Rectification helper: enter 3-5 dated life events; AI + sensitivity data suggest whether [birth time redacted]fits or a few minutes either way fits better — labelled exploratory, never overwrites profile without Manu confirming.

## Verification
- Cross-check computed longitudes for Manu's birth moment against an independent source/calculator value for Sun/Moon/lagna within arc-minutes; divisional formulas unit-tested with known examples; boundary flags tested; AI analysis sample checked that every cited placement exists in the chart JSON.
