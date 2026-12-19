# Architecture — Manu's Nakshatra (private personal astro app)

Stack in one line: private Muse fullstack Space (saved state, no public link), mobile-first single-page app, all astrology math computed client/server-side in-app with no external APIs, no payments, no accounts beyond Manu's Muse.

Why: free-first, private by construction ("just for me"), persistent profile/journal across devices, zero running cost, no marketplace backend to secure.

## Data model (saved in the Space)

- profile: name (default Manu), birthDate, birthTime, timeKnown, birthPlace, birthLat, birthLon, homeCity (default Bangalore), timezone (default Asia/Calcutta), language (en|hi|ta), focusAreas[] (products-career, money, health-energy, relationships, spiritual), theme
- readings: id, kind (tarot|ask|compatibility), createdAt, question, payload JSON
- journal: id, date (IST), mood 1-5, energy 1-5, note, gratitude
- dailyCache: date + profileHash → generated guidance (deterministic seed, so reopening today shows the same reading; journal check-in can add a reflection line, never silently rewrite the reading)

## Computation (honest approximations, labelled in UI)

- Julian day from birth date/time (IST default) → mean longitudes for Sun, Moon, planets (standard low-precision astronomical formulae), Rahu/Ketu from mean lunar node.
- Sidereal conversion with Lahiri-style ayanamsa approximation for rashi/nakshatra; tropical sun sign also shown.
- Ascendant only when birth time known + lat/lon present; otherwise explicitly "add birth time to unlock lagna".
- Panchang: tithi from Moon−Sun elongation /12°, paksha, karana, vaar; rahu kaal weekday segment of an approximate 6:00–18:00 day for home city (labelled approximate; real sunrise varies).
- Daily guidance: seeded PRNG from date + birth profile + focus areas → pillar scores, theme, do/avoid, lucky number/colour/window, mantra, one concrete action. Deterministic per day, different across days, no fake "live transit" claims beyond computed Moon sign/tithi.
- Numerology: life path, destiny (name), personal year/month/day — exact arithmetic.
- Tarot: 22 major arcana, own one-line meanings, shuffle with seed from question+timestamp, save reading.
- Ask guide: template composition from profile (sign/nakshatra/life path), today's pillars, chosen topic and question keywords. Clearly labelled "reflective guide, not an astrologer; for reflection and entertainment".

## Screens (7)

S01 Today (primary action: read today's guidance + check in) · S02 Kundli (chart + placements) · S03 Panchang · S04 Tarot · S05 Numbers · S06 Ask · S07 Journal & Profile (onboarding/edit, history, export/reset)
Nav: bottom bar on mobile, left rail on desktop. Onboarding gate only for birth date; preview mode otherwise.

## Parts that bite

- Timezones: all "today" logic in Asia/Calcutta regardless of device; birth time treated as local to birth place (IST default, note shown).
- Unknown birth time: Moon sign can shift within a day — show confidence note, no ascendant/houses.
- Determinism: same day + same profile = same reading; editing profile regenerates with a visible note.
- Privacy: birth details are sensitive — private Space, no public link, export/delete in profile, nothing sent anywhere.
- Claims hygiene: no medical/financial guarantees, no fear-based dosha selling, disclaimer in footer and Ask screen.

## Build order

1. Vertical slice: onboarding → Today personalized → save profile.
2. Kundli + Panchang computation.
3. Tarot + Numbers + Ask + compatibility.
4. Journal/history, period tabs, language greeting, theme, export/reset.
5. Replica-test (flows F01/F02/F04/F05/F06 personal versions) → replica-diff parity.
