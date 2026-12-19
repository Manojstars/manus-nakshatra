"""10x upgrade layer: panchang, Ashtakoota compatibility, transit
ingress + tara/chandra bala. Classical model outputs, labelled as
such; schools vary on some tables (vashya/yoni/gana matrices and
nadi exceptions) — the variant used is stated in each payload.
No personal data is logged anywhere in this module.
"""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import charts as ch

SIGNS, NAKSHATRAS, LORDS = ch.SIGNS, ch.NAKSHATRAS, ch.LORDS
swe = ch.swe

# ---------------------------------------------------------------- panchang

TITHI_NAMES = ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
               "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
               "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi"]
YOGAS = ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana",
         "Atiganda", "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi",
         "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata",
         "Variyana", "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha",
         "Shukla", "Brahma", "Indra", "Vaidhriti"]
KARANA_MOVABLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara",
                  "Vanija", "Vishti"]
VARA_LORDS = ["Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
              "Sun"]  # Monday..Sunday (datetime.weekday)
VARA_NAMES = ["Somavara", "Mangalavara", "Budhavara", "Guruvara",
              "Shukravara", "Shanivara", "Ravivara"]
# 1-indexed eighth-of-daytime segment, keyed by weekday() Mon=0..Sun=6
RAHU_SEG = {0: 2, 1: 7, 2: 5, 3: 6, 4: 4, 5: 3, 6: 8}
YAMA_SEG = {0: 4, 1: 3, 2: 2, 3: 1, 4: 7, 5: 6, 6: 5}
GULIKA_SEG = {0: 6, 1: 5, 2: 4, 3: 3, 4: 2, 5: 1, 6: 7}
CHOGHADIYA_CYCLE = ["Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog"]
CHOGHADIYA_DAY_START = {0: "Amrit", 1: "Rog", 2: "Labh", 3: "Shubh",
                        4: "Char", 5: "Kaal", 6: "Udveg"}  # Mon..Sun
CHOGHADIYA_QUALITY = {"Amrit": "auspicious", "Shubh": "auspicious",
                      "Labh": "auspicious", "Char": "neutral (movable)",
                      "Udveg": "inauspicious", "Kaal": "inauspicious",
                      "Rog": "inauspicious"}
HORA_CYCLE = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"]


def tithi_of(elongation):
    idx = int(ch._norm(elongation) // 12)  # 0..29
    paksha = "Shukla" if idx < 15 else "Krishna"
    if idx == 14:
        name = "Purnima"
    elif idx == 29:
        name = "Amavasya"
    else:
        name = TITHI_NAMES[idx % 15]
    return idx, paksha, name


def karana_of(elongation):
    idx = int(ch._norm(elongation) // 6)  # 0..59
    if idx == 0:
        name = "Kimstughna"
    elif idx >= 57:
        name = ["Shakuni", "Chatushpada", "Naga"][idx - 57]
    else:
        name = KARANA_MOVABLE[(idx - 1) % 7]
    return idx, name


def choghadiya_names(weekday, night=False):
    start = CHOGHADIYA_DAY_START[weekday]
    i = CHOGHADIYA_CYCLE.index(start)
    if night:  # night table starts 5 steps later in the same cycle
        i = (i + 5) % 7
    return [CHOGHADIYA_CYCLE[(i + k) % 7] for k in range(8)]


def _tz(tz_name):
    try:
        return ZoneInfo(tz_name)
    except Exception:
        fixed = {"Asia/Calcutta": 5.5, "Asia/Kolkata": 5.5, "UTC": 0.0}
        if tz_name in fixed:
            return timezone(timedelta(hours=fixed[tz_name]))
        if len(tz_name) == 6 and tz_name[0] in "+-" and tz_name[3] == ":":
            sign = 1 if tz_name[0] == "+" else -1
            return timezone(sign * timedelta(hours=int(tz_name[1:3]),
                                             minutes=int(tz_name[4:6])))
        raise ValueError("Invalid timezone.")


def _set_ayanamsa(ayanamsa):
    modes = {"lahiri": swe.SIDM_LAHIRI, "raman": swe.SIDM_RAMAN,
             "krishnamurti": swe.SIDM_KRISHNAMURTI,
             "true_chitra": swe.SIDM_TRUE_CITRA,
             "yukteswar": swe.SIDM_YUKTESHWAR}
    if ayanamsa not in modes:
        raise ValueError("ayanamsa must be one of " + ", ".join(ch.AYANAMSA_MODES))
    swe.set_sid_mode(modes[ayanamsa], 0, 0)


def _sun_moon(dt_utc, ayanamsa="lahiri"):
    """Sidereal Sun/Moon longitudes (lightweight, for panchang scans)."""
    if swe is None:
        raise RuntimeError("pyswisseph not installed on server")
    _set_ayanamsa(ayanamsa)
    jd = ch._jd(dt_utc)
    flags = swe.FLG_SIDEREAL | swe.FLG_SPEED
    (sun, *_), _ = swe.calc_ut(jd, swe.SUN, flags)
    (moon, *_), _ = swe.calc_ut(jd, swe.MOON, flags)
    return ch._norm(sun), ch._norm(moon)


def _element_indices(dt_utc, ayanamsa):
    sun, moon = _sun_moon(dt_utc, ayanamsa)
    elong = ch._norm(moon - sun)
    return {
        "tithi": int(elong // 12),
        "karana": int(elong // 6),
        "nakshatra": int(moon // (360.0 / 27.0)),
        "yoga": int(ch._norm(sun + moon) // (360.0 / 27.0)),
    }


def _boundary_time(ref_utc, element, ayanamsa, direction):
    """When `element` index next changes (direction +1) or last changed (-1),
    relative to ref_utc. Sample + bisect to ~1 minute."""
    base = _element_indices(ref_utc, ayanamsa)[element]
    step = timedelta(minutes=20)
    t = ref_utc
    for _ in range(72 * 3):  # up to 72h
        t2 = t + direction * step
        if _element_indices(t2, ayanamsa)[element] != base:
            lo, hi = (t, t2) if direction > 0 else (t2, t)
            for _ in range(24):
                mid = lo + (hi - lo) / 2
                if _element_indices(mid, ayanamsa)[element] == base:
                    if direction > 0:
                        lo = mid
                    else:
                        hi = mid
                else:
                    if direction > 0:
                        hi = mid
                    else:
                        lo = mid
            return hi if direction > 0 else hi
        t = t2
    return None


def _rise_set(local_date, lat, lon, tz):
    """Sunrise/sunset UTC datetimes for a local date via rise_trans."""
    if swe is None:
        raise RuntimeError("pyswisseph not installed on server")
    midnight_local = datetime(local_date.year, local_date.month,
                              local_date.day, tzinfo=tz)
    start_utc = midnight_local.astimezone(timezone.utc)
    jd = ch._jd(start_utc)
    geopos = (lon, lat, 0.0)
    out = {}
    for key, rsmi in (("sunrise", swe.CALC_RISE), ("sunset", swe.CALC_SET)):
        res, tret = swe.rise_trans(jd, swe.SUN, rsmi, geopos,
                                   flags=swe.FLG_MOSEPH)
        if res != 0:
            raise ValueError("Sunrise/sunset not found for this date/place "
                             "(circumpolar?).")
        out[key] = datetime.fromtimestamp((tret[0] - 2440587.5) * 86400,
                                          tz=timezone.utc)
    return out["sunrise"], out["sunset"]


def _iso(dt, tz):
    return dt.astimezone(tz).replace(microsecond=0).isoformat()


def _window(start, end, tz, now_utc):
    return {"start": _iso(start, tz), "end": _iso(end, tz),
            "startUtc": _iso(start, timezone.utc),
            "endUtc": _iso(end, timezone.utc),
            "isCurrent": bool(start <= now_utc < end)}


def compute_panchang(body):
    try:
        date_s = str(body["date"])
        lat, lon = float(body["lat"]), float(body["lon"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("date, lat and lon are required.")
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("lat/lon out of range.")
    tz_name = str(body.get("timezone") or "Asia/Calcutta")
    tz = _tz(tz_name)
    ayanamsa = str(body.get("ayanamsa") or "lahiri").lower()
    if ayanamsa not in ch.AYANAMSA_MODES:
        raise ValueError("ayanamsa must be one of " + ", ".join(ch.AYANAMSA_MODES))
    try:
        local_date = datetime.strptime(date_s, "%Y-%m-%d").date()
    except Exception:
        raise ValueError("date must be YYYY-MM-DD.")
    if not (1900 <= local_date.year <= 2100):
        raise ValueError("date year must be 1900-2100.")

    sunrise, sunset = _rise_set(local_date, lat, lon, tz)
    next_sunrise, _ = _rise_set(local_date + timedelta(days=1), lat, lon, tz)
    weekday = sunrise.astimezone(tz).weekday()  # vara runs sunrise->sunrise
    now_utc = datetime.now(timezone.utc)

    sun_lon, moon_lon = _sun_moon(sunrise, ayanamsa)
    elong = ch._norm(moon_lon - sun_lon)
    t_idx, paksha, t_name = tithi_of(elong)
    k_idx, k_name = karana_of(elong)
    nak_name, pada, nak_idx = ch.nakshatra(moon_lon)
    yoga_idx = int(ch._norm(sun_lon + moon_lon) // (360.0 / 27.0))

    def element_block(element, extra):
        start = _boundary_time(sunrise, element, ayanamsa, -1)
        end = _boundary_time(sunrise, element, ayanamsa, +1)
        block = dict(extra)
        block["start"] = _iso(start, tz) if start else None
        block["endsAt"] = _iso(end, tz) if end else None
        block["endsAtUtc"] = _iso(end, timezone.utc) if end else None
        return block

    day_len = sunset - sunrise
    seg = day_len / 8

    def eighth(n):  # 1-indexed
        return _window(sunrise + seg * (n - 1), sunrise + seg * n, tz, now_utc)

    abhijit = _window(sunrise + day_len * 7 / 15, sunrise + day_len * 8 / 15,
                      tz, now_utc)
    abhijit["note"] = ("8th of 15 daytime muhurtas; traditionally avoided "
                       "on Wednesdays in some schools.")

    def choghadiya(period_start, period_end, night):
        names = choghadiya_names(weekday, night=night)
        step = (period_end - period_start) / 8
        return [{"name": names[i],
                 "quality": CHOGHADIYA_QUALITY[names[i]],
                 **_window(period_start + step * i,
                           period_start + step * (i + 1), tz, now_utc)}
                for i in range(8)]

    hora = []
    first = HORA_CYCLE.index(VARA_LORDS[weekday])
    for i in range(12):
        step = day_len / 12
        hora.append({"lord": HORA_CYCLE[(first + i) % 7], "period": "day",
                     **_window(sunrise + step * i, sunrise + step * (i + 1),
                               tz, now_utc)})
    night_len = next_sunrise - sunset
    for i in range(12):
        step = night_len / 12
        hora.append({"lord": HORA_CYCLE[(first + 12 + i) % 7],
                     "period": "night",
                     **_window(sunset + step * i, sunset + step * (i + 1),
                               tz, now_utc)})

    return {
        "date": date_s, "timezone": tz_name, "ayanamsa": ayanamsa,
        "ephemeris": "Swiss Ephemeris (pyswisseph, built-in Moshier; "
                     "not JPL/NASA files)",
        "vara": {"name": VARA_NAMES[weekday], "lord": VARA_LORDS[weekday],
                 "weekday": ["Monday", "Tuesday", "Wednesday", "Thursday",
                             "Friday", "Saturday", "Sunday"][weekday],
                 "note": "Vara runs sunrise to next sunrise."},
        "sunrise": _iso(sunrise, tz),
        "sunset": _iso(sunset, tz),
        "nextSunrise": _iso(next_sunrise, tz),
        "sunSignAtSunrise": SIGNS[ch._sign(sun_lon)],
        "moonSignAtSunrise": SIGNS[ch._sign(moon_lon)],
        "tithi": element_block("tithi", {"index": t_idx + 1, "name": t_name,
                                         "paksha": paksha,
                                         "fullName": f"{paksha} {t_name}"}),
        "nakshatra": element_block("nakshatra",
                                   {"index": nak_idx + 1, "name": nak_name,
                                    "pada": pada}),
        "yoga": element_block("yoga", {"index": yoga_idx + 1,
                                       "name": YOGAS[yoga_idx]}),
        "karana": element_block("karana", {"index": k_idx + 1, "name": k_name}),
        "rahuKaal": eighth(RAHU_SEG[weekday]),
        "yamaganda": eighth(YAMA_SEG[weekday]),
        "gulika": eighth(GULIKA_SEG[weekday]),
        "abhijit": abhijit,
        "choghadiyaDay": choghadiya(sunrise, sunset, night=False),
        "choghadiyaNight": choghadiya(sunset, next_sunrise, night=True),
        "hora": hora,
        "notes": [
            "Elements are those prevailing at sunrise (classical "
            "convention), each with its actual start/end times.",
            "Rahu/yamaganda/gulika are eighths of daytime; choghadiya "
            "eighths of day and night; hora twelfths (Chaldean order).",
            "Classical timing model, not a guarantee of outcomes.",
        ],
    }


# ------------------------------------------------------------- compatibility

VARNA_BY_SIGN = ["Kshatriya", "Vaishya", "Shudra", "Brahmin"] * 3
VARNA_RANK = {"Brahmin": 4, "Kshatriya": 3, "Vaishya": 2, "Shudra": 1}
GANA = (["Deva", "Manushya", "Rakshasa", "Manushya", "Deva", "Manushya",
         "Deva", "Rakshasa", "Rakshasa", "Manushya", "Manushya", "Manushya",
         "Deva", "Rakshasa", "Deva", "Rakshasa", "Deva", "Rakshasa",
         "Rakshasa", "Manushya", "Manushya", "Deva", "Rakshasa", "Rakshasa",
         "Manushya", "Manushya", "Deva"])  # Ashwini..Revati
GANA_SCORE = {("Deva", "Deva"): 6, ("Deva", "Manushya"): 5,
              ("Deva", "Rakshasa"): 1, ("Manushya", "Deva"): 6,
              ("Manushya", "Manushya"): 6, ("Manushya", "Rakshasa"): 0,
              ("Rakshasa", "Deva"): 0, ("Rakshasa", "Manushya"): 0,
              ("Rakshasa", "Rakshasa"): 6}
NADI = (["Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi", "Adi",
         "Madhya", "Antya", "Antya", "Madhya", "Adi", "Adi", "Madhya",
         "Antya", "Antya", "Madhya", "Adi", "Adi", "Madhya", "Antya",
         "Antya", "Madhya", "Adi", "Adi", "Madhya", "Antya"])
YONI = ["Horse", "Elephant", "Sheep", "Serpent", "Serpent", "Dog", "Cat",
        "Sheep", "Cat", "Rat", "Rat", "Cow", "Buffalo", "Tiger", "Buffalo",
        "Tiger", "Deer", "Deer", "Dog", "Monkey", "Mongoose", "Monkey",
        "Lion", "Horse", "Lion", "Cow", "Elephant"]
YONI_ENEMY = {frozenset(p) for p in [("Horse", "Buffalo"),
                                     ("Elephant", "Lion"),
                                     ("Sheep", "Monkey"),
                                     ("Serpent", "Mongoose"),
                                     ("Dog", "Deer"), ("Cat", "Rat"),
                                     ("Cow", "Tiger")]}
YONI_FRIEND = {frozenset(p) for p in [("Horse", "Elephant"),
                                      ("Cow", "Buffalo"),
                                      ("Deer", "Monkey"),
                                      ("Sheep", "Cow"),
                                      ("Cat", "Sheep"),
                                      ("Rat", "Monkey")]}
FRIENDS = {"Sun": {"Moon", "Mars", "Jupiter"}, "Moon": {"Sun", "Mercury"},
           "Mars": {"Sun", "Moon", "Jupiter"}, "Mercury": {"Sun", "Venus"},
           "Jupiter": {"Sun", "Moon", "Mars"}, "Venus": {"Mercury", "Saturn"},
           "Saturn": {"Mercury", "Venus"}}
ENEMIES = {"Sun": {"Venus", "Saturn"}, "Moon": set(), "Mars": {"Mercury"},
           "Mercury": {"Moon"}, "Jupiter": {"Mercury", "Venus"},
           "Venus": {"Sun", "Moon"}, "Saturn": {"Sun", "Moon", "Mars"}}
VASHYA_MATRIX = {  # symmetric simplified matrix (schools vary)
    frozenset(("Chatushpada", "Manava")): 1.0,
    frozenset(("Chatushpada", "Jalachara")): 1.0,
    frozenset(("Chatushpada", "Vanachara")): 0.0,
    frozenset(("Chatushpada", "Keeta")): 1.0,
    frozenset(("Manava", "Jalachara")): 1.0,
    frozenset(("Manava", "Vanachara")): 0.0,
    frozenset(("Manava", "Keeta")): 1.0,
    frozenset(("Jalachara", "Vanachara")): 0.0,
    frozenset(("Jalachara", "Keeta")): 1.0,
    frozenset(("Vanachara", "Keeta")): 0.0,
}
TARA_NAMES = ["Janma", "Sampat", "Vipat", "Kshema", "Pratyak", "Sadhaka",
              "Vadha", "Mitra", "Param Mitra"]


def vashya_group(moon_lon):
    sign, deg = ch._sign(moon_lon), moon_lon % 30
    if sign in (0, 1) or (sign == 8 and deg >= 15) or (sign == 9 and deg < 15):
        return "Chatushpada"
    if sign in (2, 5, 6, 10) or (sign == 8 and deg < 15):
        return "Manava"
    if sign in (3, 11) or (sign == 9 and deg >= 15):
        return "Jalachara"
    if sign == 4:
        return "Vanachara"
    return "Keeta"  # Scorpio


def tara_number(from_nak_idx, to_nak_idx):
    """1..9 tara counting inclusively from one nakshatra to another."""
    count = (to_nak_idx - from_nak_idx) % 27 + 1
    return (count - 1) % 9 + 1


def _relation(a, b):
    if b in FRIENDS.get(a, set()):
        return "friend"
    if b in ENEMIES.get(a, set()):
        return "enemy"
    return "neutral"


def ashtakoota(a_moon_lon, b_moon_lon):
    """Pure 36-guna breakdown from Moon longitudes. a=groom, b=bride
    for the directional kootas (varna, gana)."""
    a_sign, b_sign = ch._sign(a_moon_lon), ch._sign(b_moon_lon)
    _, _, a_nak = ch.nakshatra(a_moon_lon)
    _, _, b_nak = ch.nakshatra(b_moon_lon)
    out = {}

    a_varna, b_varna = VARNA_BY_SIGN[a_sign], VARNA_BY_SIGN[b_sign]
    out["varna"] = {"score": 1.0 if VARNA_RANK[a_varna] >= VARNA_RANK[b_varna] else 0.0,
                    "max": 1, "a": a_varna, "b": b_varna,
                    "note": "1 if groom varna >= bride varna (a=groom)."}

    a_vash, b_vash = vashya_group(a_moon_lon), vashya_group(b_moon_lon)
    v_score = 2.0 if a_vash == b_vash else VASHYA_MATRIX[frozenset((a_vash, b_vash))]
    out["vashya"] = {"score": v_score, "max": 2, "a": a_vash, "b": b_vash,
                     "note": "Simplified symmetric matrix; schools vary."}

    tara_ab, tara_ba = tara_number(a_nak, b_nak), tara_number(b_nak, a_nak)
    good = {2, 4, 6, 8, 9}
    out["tara"] = {"score": 1.5 * ((tara_ab in good) + (tara_ba in good)),
                   "max": 3,
                   "aToB": {"tara": tara_ab, "name": TARA_NAMES[tara_ab - 1]},
                   "bToA": {"tara": tara_ba, "name": TARA_NAMES[tara_ba - 1]},
                   "note": "1.5 per direction for tara 2/4/6/8/9."}

    a_yoni, b_yoni = YONI[a_nak], YONI[b_nak]
    pair = frozenset((a_yoni, b_yoni))
    if a_yoni == b_yoni:
        y_score = 4.0
    elif pair in YONI_ENEMY:
        y_score = 0.0
    elif pair in YONI_FRIEND:
        y_score = 3.0
    else:
        y_score = 2.0
    out["yoni"] = {"score": y_score, "max": 4, "a": a_yoni, "b": b_yoni,
                   "note": "Same 4, friendly 3, neutral 2, sworn-enemy pair 0 "
                           "(simplified; schools vary)."}

    a_lord, b_lord = LORDS[a_sign], LORDS[b_sign]
    if a_lord == b_lord:
        m_score = 5.0
    else:
        rel = frozenset((_relation(a_lord, b_lord), _relation(b_lord, a_lord)))
        m_score = {frozenset(("friend",)): 5.0,
                   frozenset(("friend", "neutral")): 4.0,
                   frozenset(("neutral",)): 3.0,
                   frozenset(("friend", "enemy")): 1.0,
                   frozenset(("neutral", "enemy")): 0.5,
                   frozenset(("enemy",)): 0.0}[rel]
    out["grahaMaitri"] = {"score": m_score, "max": 5,
                          "aLord": a_lord, "bLord": b_lord,
                          "aSeesB": _relation(a_lord, b_lord),
                          "bSeesA": _relation(b_lord, a_lord)}

    out["gana"] = {"score": float(GANA_SCORE[(GANA[a_nak], GANA[b_nak])]),
                   "max": 6, "a": GANA[a_nak], "b": GANA[b_nak],
                   "note": "Directional matrix (a=groom); schools vary."}

    dist_ab = (b_sign - a_sign) % 12 + 1
    dist_ba = (a_sign - b_sign) % 12 + 1
    bad = {frozenset((2, 12)), frozenset((5, 9)), frozenset((6, 8))}
    bhakoot_ok = frozenset((dist_ab, dist_ba)) not in bad or dist_ab == dist_ba
    out["bhakoot"] = {"score": 7.0 if bhakoot_ok else 0.0, "max": 7,
                      "aToB": dist_ab, "bToA": dist_ba,
                      "note": "0 for 2-12, 5-9, 6-8 Moon-sign relations."}

    out["nadi"] = {"score": 0.0 if NADI[a_nak] == NADI[b_nak] else 8.0,
                   "max": 8, "a": NADI[a_nak], "b": NADI[b_nak],
                   "note": "Same nadi 0; classical exceptions (same nakshatra "
                           "different pada/sign) not applied."}
    return out


def _manglik(pos, lagna):
    lagna_sign, moon_sign = ch._sign(lagna), ch._sign(pos["Moon"][0])
    mars_sign = ch._sign(pos["Mars"][0])
    from_lagna = (mars_sign - lagna_sign) % 12 + 1
    from_moon = (mars_sign - moon_sign) % 12 + 1
    houses = {1, 2, 4, 7, 8, 12}
    return {"marsSign": SIGNS[mars_sign],
            "marsHouseFromLagna": from_lagna,
            "marsHouseFromMoon": from_moon,
            "manglikFromLagna": from_lagna in houses,
            "manglikFromMoon": from_moon in houses,
            "isManglik": from_lagna in houses,
            "note": "Mars in 1/2/4/7/8/12 from lagna (Moon shown too); "
                    "cancellations not evaluated."}


def compute_compat(body):
    if not isinstance(body.get("a"), dict) or not isinstance(body.get("b"), dict):
        raise ValueError("Body needs a and b birth objects.")
    people = {}
    for key in ("a", "b"):
        p = ch._parse_birth(body[key])
        pos, lagna, _ = ch._positions(p["birthUtc"], p["lat"], p["lon"],
                                      p["ayanamsa"], **ch._pos_kwargs(p))
        moon_lon = pos["Moon"][0]
        nak_name, pada, nak_idx = ch.nakshatra(moon_lon)
        people[key] = {
            "moonSign": SIGNS[ch._sign(moon_lon)],
            "moonSignIndex": ch._sign(moon_lon),
            "moonLongitude": round(moon_lon, 4),
            "moonNakshatra": nak_name, "moonPada": pada,
            "lagnaSign": SIGNS[ch._sign(lagna)],
            "manglik": _manglik(pos, lagna),
            "_moonLon": moon_lon,
        }
    breakdown = ashtakoota(people["a"]["_moonLon"], people["b"]["_moonLon"])
    total = sum(v["score"] for v in breakdown.values())
    for key in ("a", "b"):
        del people[key]["_moonLon"]
    if total >= 28:
        band = "excellent (classical band)"
    elif total >= 21:
        band = "good (classical band)"
    elif total >= 18:
        band = "acceptable (classical minimum band)"
    else:
        band = "below classical minimum band"
    both_manglik = people["a"]["manglik"]["isManglik"] and \
        people["b"]["manglik"]["isManglik"]
    return {
        "a": people["a"], "b": people["b"],
        "ashtakoota": breakdown,
        "total": total, "maxTotal": 36,
        "percent": round(total / 36 * 100, 1),
        "band": band,
        "bothManglik": both_manglik,
        "notes": [
            "a is treated as groom, b as bride for directional kootas "
            "(varna, gana); swap a/b to check the other direction.",
            "Both partners manglik is classically said to cancel the "
            "dosha; cancellations otherwise not evaluated.",
            "Classical compatibility model, not a relationship guarantee.",
        ],
    }


# ------------------------------------------- transit ingress + bala (charts)

BODY_IDS = {}  # filled lazily when swe present


def _body_lon(dt_utc, graha, ayanamsa, node_type="mean"):
    if swe is None:
        raise RuntimeError("pyswisseph not installed on server")
    _set_ayanamsa(ayanamsa)
    jd = ch._jd(dt_utc)
    if graha == "Ketu":
        lon, speed = _body_lon(dt_utc, "Rahu", ayanamsa, node_type)
        return ch._norm(lon + 180.0), speed
    ids = {"Sun": swe.SUN, "Moon": swe.MOON, "Mars": swe.MARS,
           "Mercury": swe.MERCURY, "Jupiter": swe.JUPITER,
           "Venus": swe.VENUS, "Saturn": swe.SATURN}
    if graha == "Rahu":
        body = swe.TRUE_NODE if node_type == "true" else swe.MEAN_NODE
        (lng, _la, _d, speed, *_), _ = swe.calc_ut(jd, body, swe.FLG_SPEED)
        return ch._norm(lng - swe.get_ayanamsa_ut(jd)), speed
    (lng, _la, _d, speed, *_), _ = swe.calc_ut(
        jd, ids[graha], swe.FLG_SIDEREAL | swe.FLG_SPEED)
    return ch._norm(lng), speed


def next_ingress(dt_utc, graha, ayanamsa="lahiri", node_type="mean"):
    """Next sign change for a graha after dt_utc (first crossing, even
    if retrograde motion later crosses back)."""
    lon0, speed = _body_lon(dt_utc, graha, ayanamsa, node_type)
    sign0 = ch._sign(lon0)
    # step sized to motion: fast bodies hourly-ish, slow bodies weekly
    step_days = min(7.0, max(0.02, 2.0 / max(abs(speed), 0.01)))
    t = dt_utc
    for _ in range(int(5 * 365 / step_days) + 2):  # up to ~5 years
        t2 = t + timedelta(days=step_days)
        if ch._sign(_body_lon(t2, graha, ayanamsa, node_type)[0]) != sign0:
            lo, hi = t, t2
            for _ in range(28):
                mid = lo + (hi - lo) / 2
                if ch._sign(_body_lon(mid, graha, ayanamsa, node_type)[0]) == sign0:
                    lo = mid
                else:
                    hi = mid
            to_sign = ch._sign(_body_lon(hi, graha, ayanamsa, node_type)[0])
            return {"graha": graha, "fromSign": SIGNS[sign0],
                    "toSign": SIGNS[to_sign],
                    "atUtc": hi.astimezone(timezone.utc).isoformat(),
                    "daysUntil": round((hi - dt_utc).total_seconds() / 86400, 2),
                    "retrograde": bool(speed < 0) or graha in ("Rahu", "Ketu")}
        t = t2
    return {"graha": graha, "fromSign": SIGNS[sign0], "toSign": None,
            "atUtc": None, "daysUntil": None,
            "note": "No ingress within 5 years."}


def transit_bala(natal_moon_lon, transit_moon_lon):
    _, _, natal_nak = ch.nakshatra(natal_moon_lon)
    t_name, t_pada, transit_nak = ch.nakshatra(transit_moon_lon)
    tara = tara_number(natal_nak, transit_nak)
    house = (ch._sign(transit_moon_lon) - ch._sign(natal_moon_lon)) % 12 + 1
    favourable = house in (1, 3, 6, 7, 10, 11)
    return {
        "transitMoonSign": SIGNS[ch._sign(transit_moon_lon)],
        "transitMoonNakshatra": t_name, "transitMoonPada": t_pada,
        "taraBala": {"tara": tara, "name": TARA_NAMES[tara - 1],
                     "favourable": tara in (2, 4, 6, 8, 9),
                     "note": "Counted inclusively from natal Moon nakshatra "
                             "to transit Moon nakshatra, mod 9."},
        "chandraBala": {"houseFromNatalMoon": house,
                        "favourable": favourable,
                        "note": "Transit Moon in 1/3/6/7/10/11 from natal "
                                "Moon sign is classically favourable."},
    }
