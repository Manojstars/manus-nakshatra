# Manu's Nakshatra

A personal Vedic astrology companion — the opposite of a marketplace. No astrologers
for hire, no per-minute wallet, no fear-based selling. One saved birth profile, a
guide that talks first each morning, and every chart computed and cited.

Live app: https://manojstars.github.io/manus-nakshatra/

## Features

- **Today** — an AI guide greets you first from your chart, focus areas and journal,
  with quick-reply chips and Listen (text-to-speech); panchang strip with hora and
  choghadiya now, tara/chandra bala, personal day, do/avoid, mantra-of-the-day
  counter with streaks, evening reflection prompt.
- **Ask** — streaming chat (SSE when the backend provides it, honest fallback),
  stop/regenerate, suggested follow-ups, voice conversation loop, persistent
  history, retry/resting states.
- **Deep Analysis** — all 16 divisional charts (D1–D60) as north-Indian diamonds,
  planet table, Vimshottari + Ashtottari/Yogini/Shodashottari + Jaimini
  Chara/Narayana/Sthira dashas with convergence, Shadbala/Bhavabala, Ashtakavarga
  with shodhana, Vimshopaka, Ishta/Kashta, KP 249 sub-lords with Placidus cusps,
  Kaksha transit tracker, birth-time sensitivity. Per-area AI analysis follows a
  5-step professional protocol (integrity audit, three pillars, strength audit,
  three-witness rule, multi-dasha convergence, ashtakavarga/KP transit filter)
  and cites placements for every conclusion.
- **Engine settings** — ayanamsa (Lahiri, True Chitra, Krishnamurti, Raman,
  Yukteswar), topocentric/geocentric, mean/true node, 365.25/360-day dasha years.
- **Panchang** — tithi/nakshatra/yoga/karana/vara, sunrise/sunset, rahu kaal,
  yamaganda, gulika, abhijit, choghadiya day/night and hora tables with the
  current slot highlighted (server-computed when the endpoint is live, labelled
  client approximation otherwise).
- **Compatibility** — Ashtakoota 36-guna breakdown with Manglik check for both
  charts (partial chart-cited view until the endpoint is live, never a faked score).
- **Tarot** — 1/3/Celtic-lite spreads with reversals and AI interpretation.
- **Numbers** — life path, destiny, soul urge, personality, personal year/month/day cycles.
- **Journal** — mood/energy trend chart, search, tags, life-events timeline linked
  to dasha periods, weekly AI review, export.
- **Languages** — English/Hindi/Tamil UI toggle; AI replies in the chosen language.
- **Experience** — animated starfield hero (reduced-motion safe), glass cards,
  screen transitions and skeletons, tap-a-planet detail sheets, Sudarshana
  three-pillar view, birth-time verification UI, remedies with streaks.
- **Installable PWA** — works from the home screen; app shell cached offline.

## Privacy

Your profile, journal, chats and readings are stored **only in your browser's
localStorage on your device**. Nothing personal is in this repository. Birth
details are sent to the chart engine only when you compute charts or chat, so it
can calculate and reply; the engine does not log personal context. Export or
delete everything from Journal & Profile at any time.

## Architecture

- Static vanilla JS/CSS PWA, no build step, relative paths (GitHub Pages subpath-safe).
- Backend (`backend/`, Python + pyswisseph) runs on the owner's server:
  - `POST /nakshatra/api/charts` — sidereal positions, 16 divisional charts,
    dashas, strength scores, KP, kaksha, sensitivity.
  - `POST /nakshatra/api/chat` — AI guide via the owner's FreeLLMAPI router
    (key stays server-side; rate-capped).
  - `POST /nakshatra/api/rectify` — exploratory birth-time scoring vs dated events.
  - `GET /nakshatra/api/health`

## Honest labels

- Ephemeris is **pyswisseph with the built-in Moshier ephemeris** (arc-second
  class) — not NASA/JPL DE431/DE441 files, and not claimed as such.
- Shadbala, Ashtakavarga and similar scores are **classical model outputs**, not
  measured predictive accuracy. No system can honestly guarantee predictions.
- For reflection and entertainment. No medical, financial or life guarantees.

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Design and product docs live in `docs/`. Backend source and tests in `backend/`.

## License

MIT — see `LICENSE`.
