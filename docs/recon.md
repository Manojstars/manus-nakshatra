# Replica recon — AstroTalk US → Manu's personal astro app

Date: 2026-12-19 (Asia/Calcutta)
Ordered by Manu: "replicate https://astrotalk.com/us, we will make a super super personalized app just for me"
Method: replica-recon first, public sources only, clean-room. No account, no scraping, no source/bundle reading, no copied copy/images/branding.

## Scope decision (proposed from Manu's words, build proceeds on this)

- Platform: private Muse Space (fullstack, saved state, no public link), mobile-first, desktop responsive.
- Slice: the personal core loop only — Manu's birth profile → today's guidance → kundli/natal → panchang → tarot → numerology → ask-a-guide → journal/history.
- Who for: Manu only. This deliberately deletes the marketplace: no astrologer listings, no per-minute wallet, no shop, no testimonials, no pricing, no fake human experts.
- Personalization: name Manu, home base Bangalore / Asia/Calcutta defaults (editable), editable life-focus areas (products/career, money, health/energy, relationships, spiritual practice), Tamil/Hindi/English greeting + mantra preference, journal mood history feeding the daily reflection.
- Birth details are NOT known in memory and must not be invented. Onboarding asks date, optional time (with "I don't know" path), birth place (preset city list with lat/lon + manual lat/lon). Until then the app works in a clearly labelled preview mode using sun-sign-only guidance.

## Sources

| source | URL | what it gave |
|---|---|---|
| AstroTalk US landing (user-supplied) | https://astrotalk.com/us | Hero actions (chat, call, daily horoscope, free natal chart), live-now marketplace framing, services, daily horoscope by raashi, testimonials, FAQ themes (birth-chart personalization, transits, pricing) |
| AstroTalk site navigation via search index | https://astrotalk.com/astrology-blog/ | Horoscope periods (daily/tomorrow/weekly/monthly/yearly), free services (kundli, matching, compatibility, tarot), calculators (love, numerology, sun sign, rashi), panchang (rahu kaal, choghadiya, tithi, vaar, hora, karana, shubh muhurat), shop |
| Google Play listing | https://play.google.com/store/apps/details?id=com.astrotalk | Methods list (Vedic, tarot, numerology, Lal Kitab, KP, palmistry, vastu, Drik Panchang, janampatri), services (free kundli/matching, horoscopes, live sessions, chat/call, AstroMall), wallet per-minute model, marketplace disclaimer |
| Apple App Store listing | https://apps.apple.com/in/app/astrotalk-talk-to-astrologer/id1208433822 | Same service set; topics love/marriage/career/health/property; matchmaking report |

## Screen inventory (original, inferred from public pages)

| ID | screen | purpose | key components | states |
|---|---|---|---|---|
| S01 | US home / marketplace | Convert to chat/call | hero, live count, 4 primary actions, top psychics, categories, services, horoscope picker, testimonials, FAQ | filled, mobile |
| S02 | Chat with psychic list | Pick expert | filters (category/language/price/rating), expert cards, online status | empty filter, loading |
| S03 | Call psychic list | Pick expert for call | same as S02 + call CTA | busy/offline |
| S04 | Daily horoscope | Pick raashi, read pillars | sign grid, period tabs, pillar scores | no sign chosen |
| S05 | Free natal chart / kundli | Birth details → chart | date/time/place form, chart, placements | unknown time, invalid date |
| S06 | Services catalogue | Browse methods | category tiles | — |
| S07 | Tarot | Draw cards | question, shuffle/draw, meanings | no question |
| S08 | Calculators | Numerology/love/rashi etc | small forms, result cards | invalid input |
| S09 | Panchang | Today timings | tithi, vaar, rahu kaal, choghadiya, muhurat | date change |
| S10 | Kundli matching / compatibility | Two profiles → score | dual forms, guna-style breakdown | one profile missing |
| S11 | Wallet / pricing / shop | Pay per minute, remedies | recharge, product cards | payment failure |
| S12 | Reports / live sessions | Paid depth | report cards, live schedule | sold out |

## User flows

```
F01 Get today's guidance
    S01 -> S04 pick raashi -> pillars -> (upsell) S02 chat
F02 Make my chart
    S01 -> S05 birth form -> chart -> placements -> (upsell) report/chat
F03 Talk to an expert (marketplace core, DELETED for Manu)
    S02 filter -> profile -> wallet -> chat/call per minute
F04 Check timings
    S09 panchang -> rahu kaal / muhurat for a date
F05 Ask about a decision
    S07 tarot question -> draw -> meaning; or S08 calculator
F06 Match two people
    S10 dual birth forms -> compatibility breakdown
```

Happy-path clicks to guidance in original: ~3 (home → horoscope → sign). Our target: 0 after onboarding — today opens already personalized.

## Components

Sign grid, pillar score bars, expert card (deleted), birth-details form, chart diagram, period tabs, category tiles, FAQ accordion, testimonial carousel (deleted), wallet balance (deleted), bottom nav (app), result cards, empty/loading/error states.

## Inferred data model

```
Profile      name, birth_date, birth_time?, time_known, birth_place, lat, lon,
             home_city, timezone, language, focus_areas[], created_at
             evidence: S05 form, FAQ "unique birth details" — confidence high
Reading      id, kind (daily|tarot|ask|compatibility), date, question?, payload, created_at
JournalEntry id, date, mood, energy, note, gratitude, created_at
Expert       marketplace entity — intentionally not built
WalletTxn    marketplace entity — intentionally not built
```

## Personal transformation (the point of this build)

| AstroTalk pattern | Manu's version |
|---|---|
| Pick your raashi every visit | Profile saved once; today is pre-personalized |
| 1,240 psychics online | One private guide voice, clearly labelled reflective/AI-style, never a fake human |
| Per-minute wallet anxiety | Free forever, no wallet, no upsell |
| Generic pillars | Pillars weighted to Manu's editable focus areas + one concrete action for the day |
| Chat history with strangers | Private journal + reading history that compounds |
| Shop remedies | Practice suggestions (breath, mantra, journaling) — nothing to buy |
| US psychic framing | Vedic + panchang for Bangalore/IST, Tamil/Hindi/English touches |

## What cannot / will not be cloned (skip rows in features.csv)

- The astrologer/psychic network, verification, reviews, live counts (their network and data)
- Brand, copy, images, expert photos, testimonials, press logos (their IP)
- Per-minute payments, wallet, AstroMall shop, paid reports (deleted by design for a personal app)
- Professional-grade ephemeris accuracy claims: our chart math is approximate (mean longitudes, Lahiri-style ayanamsa) and must be labelled as such, for reflection/entertainment, not medical/financial/life decisions
- Palmistry/face reading (needs photo ML + dubious claims), vastu (out of personal slice)

## Size

M for the personal slice (12 original screens → 7 personal screens: Today, Kundli, Panchang, Tarot, Numbers, Ask, Journal/Profile). Hard parts: honest approximate astronomy, deterministic-but-fresh daily generation, saved state, unknown-birth-time path.
Next: replica-architect (architecture.md), replica-design/brand (design/brief.md), then build.
