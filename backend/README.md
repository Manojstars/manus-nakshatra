# Nakshatra chat proxy (cotax)

Tiny stdlib-only Python service that gives Manu's Nakshatra app a real AI
chat through his FreeLLMAPI. The FreeLLMAPI unified key lives only in
`/opt/nakshatra/.env` (chmod 600) on cotax — copied server-side from the
existing Kriyaba env, never in this repo, the client, logs, or chat.

## Contract

- `GET https://cotax.tail0f1e05.ts.net/nakshatra/api/health` → `{"ok": true}`
- `POST https://cotax.tail0f1e05.ts.net/nakshatra/api/chat`
  - Body: `{"mode":"greeting"|"chat","messages":[{"role":"user"|"assistant","content":"..."}],"context":{"profileSummary":"...","todaySummary":"...","journalSummary":"...","language":"English|Hindi|Tamil"}}`
  - 200: `{"reply":"...","model":"...","provider":"..."}` (model/provider only when FreeLLMAPI reports them)
  - Errors: `{"error":"..."}` non-200; 429 for caps.
- CORS reflects Origin (or `*`), no credentials.
- Caps: body ≤32KB, ≤20 messages, ≤2000 chars/message, ≤800 output tokens,
  model `auto`, 45s upstream timeout, ~6/min/IP, ~60/day total,
  max 2 concurrent upstream calls. Logs carry status/model/latency only —
  never request context.

## Deploy (cotax, one engineer at a time)

```sh
# check load/memory/disk + funnel first; port 8921 must be free
mkdir -p /opt/nakshatra
# copy app.py + nakshatra.service to /opt/nakshatra/
# create /opt/nakshatra/.env with your FreeLLMAPI unified key (server-side only, never commit it)
chmod 600 /opt/nakshatra/.env
cp /opt/nakshatra/nakshatra.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now nakshatra
curl -s http://127.0.0.1:8921/api/health
tailscale funnel --bg --set-path=/nakshatra http://127.0.0.1:8921
curl -s https://cotax.tail0f1e05.ts.net/nakshatra/api/health
```

Upstream is FreeLLMAPI on loopback (`http://127.0.0.1:3001/v1`), same as
Kriyaba. TLS terminates at Tailscale Funnel. The service binds 127.0.0.1
only, runs as a dynamic user, MemoryMax 128M, CPUQuota 25%.

## Rollback

```sh
tailscale funnel --set-path=/nakshatra off   # or: tailscale serve reset (careful: all paths)
systemctl disable --now nakshatra
rm /etc/systemd/system/nakshatra.service && systemctl daemon-reload
# /opt/nakshatra can then be deleted; nothing else depends on it
```

Note: `--set-path=/nakshatra off` removes only this path handler; verify
with `tailscale funnel status` that `/`, `/higgs`, `/kriyaba` are untouched
before and after any funnel change.

## Charts endpoint

- `POST https://cotax.tail0f1e05.ts.net/nakshatra/api/charts`
  - Body: `{"birthDate":"YYYY-MM-DD","birthTime":"HH:MM","lat":12.97,"lon":77.59,"timezone":"Asia/Calcutta","ayanamsa":"lahiri"}` (ayanamsa also `raman`/`krishnamurti`; optional `transitDateTime` ISO)
  - Returns: ephemeris name + ayanamsa value, lagna + 9 grahas (sidereal longitude, sign/degree, nakshatra/pada, retrograde, whole-sign houses from lagna/Moon, dignity), all 16 divisional charts (D1..D60, Parashara rules, degree-in-division, boundary distance + time-sensitive flag under 0.5°), vargottama list, Vimshottari mahadasha timeline + current maha/antardasha, today's transits vs natal Moon/lagna, rule-detected yogas with evidence, sensitivity at ±2/5/10 minutes (lagna + D9/D10/D60 flips).
  - Swiss Ephemeris via `pyswisseph` installed into `/opt/nakshatra/vendor` (`pip3 install --target /opt/nakshatra/vendor pyswisseph`); built-in Moshier ephemeris unless ephemeris files are added. Caps: 12/min/IP, 200/day. No personal data logged.
  - Not included: ashtakavarga, bhava chalit (whole-sign houses only).
  - Tests: `PYTHONPATH=/opt/nakshatra/vendor:. python3 tests_charts.py`

## Advanced layer (Phase 1 + 2, 2026-12-19)

`POST /api/charts` options (backward compatible): `ayanamsa`
lahiri|raman|krishnamurti|true_chitra|yukteswar, `topocentric` bool +
`elevationM`, `nodeType` mean|true, `dashaYearDays` 365.25|360. New
blocks: `options`, `shadbala` (6 components itemised, virupas/rupas/
required/ratio), `bhavabala`, `ashtakavarga` (bhinna grids, sarva
summing to 337, trikona + ekadipati shodhana, shodhya pinda),
`vimshopaka` (6/7/10/16-varga /20), `ishtaKashta`, `sensitivePoints`
(pushkara bhaga/navamsha, mrityu bhaga), `kp` (Placidus cusps, 249
sub-lords + sub-sub, ruling planets), `dashas` (ashtottari/yogini/
shodashottari with applicability flags, Jaimini chara/narayana/sthira,
convergence windows; vimshottari now includes pratyantardasha),
`kakshaTransits`. Ephemeris is pyswisseph built-in Moshier — no
JPL/NASA claim. Labelled approximations: shadbala kala (clock-based
day/night, masa/abda lords omitted), chesta (speed-based), dig/bhava
digbala (whole-sign midpoints), ekadipati variant, Jaimini sequence
rules, shodashottari start counting.

- `POST https://cotax.tail0f1e05.ts.net/nakshatra/api/rectify`
  - Body: birth fields as charts + `events:[{date,type,label}]` (1-10;
    types career/foreign/marriage/relationship/wealth/education/
    health/loss/spiritual/general)
  - Returns ranked offsets -10..+10 min with per-event evidence,
    seconds refinement near best, `exploratory: true`. Never auto-applies.
  - Caps: 6/min/IP, 60/day. No personal data logged.
- Tests: `PYTHONPATH=/opt/nakshatra/vendor:. python3 tests_advanced.py`
  (152 checks) plus `tests_charts.py`.
- Bala-direction fix 2026-12-19: uccha/dig were inverted (exalted
  Mercury scored uccha 0.81); also fixed Mars special aspect (4th/8th),
  Venus ayana (north-loving), Sun chesta cap, Moon drik benefic only
  waxing. Regression tests pin exaltation=60/debilitation=0 and
  strong-house dig=60/opposite=0. Pre-fix shadbala/ishta values are void.

## 10x backend layer (2026-12-19)

- `POST /nakshatra/api/panchang` — body `{"date":"YYYY-MM-DD","lat":12.97,"lon":77.59,"timezone":"Asia/Calcutta"}` (optional `ayanamsa`).
  Returns vara, sunrise/sunset/next sunrise (pyswisseph `rise_trans`,
  Moshier), tithi/nakshatra/yoga/karana prevailing at sunrise each with
  actual start/end times, rahu kaal / yamaganda / gulika / abhijit
  windows, choghadiya day + night tables (8+8, quality labelled), hora
  table (24, Chaldean order). Windows carry local + UTC ISO times and
  `isCurrent`. Caps 12/min/IP, 200/day.
- `POST /nakshatra/api/compat` — body `{"a":{...birth},"b":{...birth}}`
  (birth fields as charts). Returns cited Moon sign/nakshatra/pada and
  lagna for both, full Ashtakoota 36-guna breakdown (varna, vashya,
  tara, yoni, graha maitri, gana, bhakoot, nadi; each with score/max/
  inputs/note), total + classical band, manglik check for both (Mars
  house from lagna and Moon; cancellations not evaluated). `a` is
  treated as groom, `b` as bride for directional kootas. Vashya/yoni/
  gana use labelled simplified matrices (schools vary); nadi
  exceptions not applied. Caps 12/min/IP, 200/day.
- `POST /nakshatra/api/chat/stream` — same body, caps (6/min/IP,
  60/day, shared with `/chat`), system prompt and validation as
  `/chat`; responds `text/event-stream` with
  `data: {"delta":"..."}` events, ending `data: {"done":true,"model":...}`
  or `data: {"error":"..."}` on upstream failure. Validation/cap
  failures are plain JSON errors before the stream starts.
- Charts payload additions (backward compatible): `transits.ingress`
  (next sign-change date per graha, first crossing) and `transitBala`
  (tara bala + chandra bala of transit Moon vs natal Moon).
- Tests: `PYTHONPATH=/opt/nakshatra/vendor:. python3 tests_upgrade.py`
  (67 checks incl. fake-upstream SSE integration) plus the charts and
  advanced suites.
