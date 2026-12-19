"""Precise sidereal chart computation for Manu's Nakshatra.

Swiss Ephemeris (pyswisseph) longitudes, Lahiri ayanamsa by default,
all 16 Parashara divisional charts, Vimshottari dasha, transits,
birth-time sensitivity. Pure divisional/dasha logic is unit-tested in
tests_charts.py. No personal data is logged anywhere in this module.
"""

from datetime import datetime, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo

try:
    import swisseph as swe
except ImportError:  # pragma: no cover - reported in response
    swe = None

SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
         "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira",
              "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha",
              "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra",
              "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula",
              "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta",
              "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"]
GRAHAS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
          "Rahu", "Ketu"]
LORDS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus",
         "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]
EXALTED = {"Sun": 0, "Moon": 1, "Mars": 9, "Mercury": 5, "Jupiter": 3,
           "Venus": 11, "Saturn": 6, "Rahu": 1, "Ketu": 7}
OWN = {"Sun": [4], "Moon": [3], "Mars": [0, 7], "Mercury": [2, 5],
       "Jupiter": [8, 11], "Venus": [1, 6], "Saturn": [9, 10],
       "Rahu": [10], "Ketu": [7]}
DASHA_SEQ = [("Ketu", 7), ("Venus", 20), ("Sun", 6), ("Moon", 10),
             ("Mars", 7), ("Rahu", 18), ("Jupiter", 16), ("Saturn", 19),
             ("Mercury", 17)]
DIVISIONS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]
DIV_NAMES = {1: "Rashi", 2: "Hora", 3: "Drekkana", 4: "Chaturthamsa",
             7: "Saptamsa", 9: "Navamsa", 10: "Dashamsa", 12: "Dwadasamsa",
             16: "Shodasamsa", 20: "Vimsamsa", 24: "Chaturvimsamsa",
             27: "Bhamsa", 30: "Trimsamsa", 40: "Khavedamsa",
             45: "Akshavedamsa", 60: "Shashtiamsa"}


def _norm(x):
    return x % 360.0


def _sign(lon):
    return int(_norm(lon) // 30)


def dignity(graha, sign):
    if EXALTED.get(graha) == sign:
        return "exalted"
    if sign in OWN.get(graha, []):
        return "own"
    if (EXALTED.get(graha, -9) + 6) % 12 == sign:
        return "debilitated"
    return "neutral"


def divisional(lon, div):
    """Return (sign_index, degree_in_division_sign, boundary_distance_deg).

    Standard Parashara rules. boundary distance is in natal longitude
    degrees to the nearest division edge (time-sensitivity measure).
    """
    lon = _norm(lon)
    s, d = _sign(lon), lon % 30.0
    odd = (s % 2 == 0)          # Aries is the 1st (odd) sign
    movable = s in (0, 3, 6, 9)
    fixed = s in (1, 4, 7, 10)
    element = s % 4             # 0 fire, 1 earth, 2 air, 3 water

    if div == 30:
        # Unequal Trimsamsa parts, ruler-signs per Parashara.
        if odd:
            edges = [0, 5, 10, 18, 25, 30]
            signs = [0, 10, 8, 2, 6]        # Ar Aq Sg Ge Li
        else:
            edges = [0, 5, 12, 20, 25, 30]
            signs = [1, 5, 11, 9, 7]        # Ta Vi Pi Cp Sc
        for i in range(5):
            if edges[i] <= d < edges[i + 1] or (i == 4 and d == 30):
                width = edges[i + 1] - edges[i]
                deg = (d - edges[i]) / width * 30.0
                dist = min(d - edges[i], edges[i + 1] - d)
                return signs[i], deg, dist
    if div == 2:
        first = 4 if odd else 3             # Leo / Cancer
        second = 3 if odd else 4
        sign = first if d < 15 else second
        return sign, (d % 15) * 2.0, min(d % 15, 15 - d % 15)

    width = 30.0 / div
    n = min(int(d // width), div - 1)
    if div == 1:
        start = s
    elif div == 3:
        start = s + (0, 4, 8)[n]
        return start % 12, (d - n * width) / width * 30.0, \
            min(d - n * width, (n + 1) * width - d)
    elif div == 4:
        start = s + (0, 3, 6, 9)[n]
        return start % 12, (d - n * width) / width * 30.0, \
            min(d - n * width, (n + 1) * width - d)
    elif div == 7:
        start = s if odd else s + 6
    elif div == 9:
        start = [0, 9, 6, 3][element]       # Ar Cp Li Cn by element
    elif div == 10:
        start = s if odd else s + 8
    elif div == 12:
        start = s
    elif div == 16:
        start = 0 if movable else 4 if fixed else 8    # Ar Le Sg
    elif div == 20:
        start = 0 if movable else 8 if fixed else 4    # Ar Sg Le
    elif div == 24:
        start = 4 if odd else 3                        # Le Cn
    elif div == 27:
        start = [0, 3, 6, 9][element]                  # Ar Cn Li Cp
    elif div == 40:
        start = 0 if odd else 6                        # Ar Li
    elif div == 45:
        start = 0 if movable else 4 if fixed else 8    # Ar Le Sg
    elif div == 60:
        start = s
    else:
        raise ValueError(f"unsupported division {div}")
    sign = (start + n) % 12
    deg = (d - n * width) / width * 30.0
    dist = min(d - n * width, (n + 1) * width - d)
    return sign, deg, dist


def nakshatra(lon):
    span = 360.0 / 27.0
    idx = int(_norm(lon) // span)
    pada = int((_norm(lon) % span) // (span / 4)) + 1
    return NAKSHATRAS[idx], pada, idx


def _jd(dt_utc):
    return dt_utc.timestamp() / 86400.0 + 2440587.5


AYANAMSAS = {}  # filled when swe present


AYANAMSA_MODES = ("lahiri", "raman", "krishnamurti", "true_chitra",
                  "yukteswar")


def _positions(dt_utc, lat, lon, ayanamsa="lahiri", topocentric=False,
               elevation_m=0.0, node_type="mean", return_extra=False):
    """Sidereal longitudes + speeds + lagna via Swiss Ephemeris."""
    if swe is None:
        raise RuntimeError("pyswisseph not installed on server")
    modes = {"lahiri": swe.SIDM_LAHIRI, "raman": swe.SIDM_RAMAN,
             "krishnamurti": swe.SIDM_KRISHNAMURTI,
             "true_chitra": swe.SIDM_TRUE_CITRA,
             "yukteswar": swe.SIDM_YUKTESHWAR}
    if ayanamsa not in modes:
        raise ValueError("ayanamsa must be one of " + ", ".join(AYANAMSA_MODES))
    swe.set_sid_mode(modes[ayanamsa], 0, 0)
    jd = _jd(dt_utc)
    flags = swe.FLG_SIDEREAL | swe.FLG_SPEED
    if topocentric:
        swe.set_topo(lon, lat, elevation_m)
        flags |= swe.FLG_TOPOCTR
    bodies = {"Sun": swe.SUN, "Moon": swe.MOON, "Mars": swe.MARS,
              "Mercury": swe.MERCURY, "Jupiter": swe.JUPITER,
              "Venus": swe.VENUS, "Saturn": swe.SATURN,
              "Rahu": swe.TRUE_NODE if node_type == "true" else swe.MEAN_NODE}
    out = {}
    for name, body in bodies.items():
        if name == "Rahu":
            # Node is geocentric by convention. Compute tropical and
            # subtract ayanamsa: TRUE_NODE+FLG_SIDEREAL trips a
            # pyswisseph/Moshier edge under SIDM_TRUE_CITRA.
            (lng, _lat, _dist, speed, *_), _ret = swe.calc_ut(
                jd, body, swe.FLG_SPEED)
            lng -= swe.get_ayanamsa_ut(jd)
        else:
            (lng, _lat, _dist, speed, *_), _ret = swe.calc_ut(jd, body, flags)
        out[name] = (_norm(lng), speed)
    out["Ketu"] = (_norm(out["Rahu"][0] + 180.0), out["Rahu"][1])
    _cusps, ascmc = swe.houses_ex(jd, lat, lon, b"W", swe.FLG_SIDEREAL)
    lagna = _norm(ascmc[0])
    if not return_extra:
        return out, lagna, swe.get_ayanamsa_ut(jd)
    placidus, _a = swe.houses_ex(jd, lat, lon, b"P", swe.FLG_SIDEREAL)
    declinations = {}
    for name, body in bodies.items():
        if name == "Rahu":
            continue
        (ra, dec, *_), _ret = swe.calc_ut(
            jd, body, swe.FLG_EQUATORIAL | (swe.FLG_TOPOCTR if topocentric else 0))
        declinations[name] = dec
    extra = {"placidusCusps": list(placidus), "declinations": declinations,
             "siderealMode": ayanamsa}
    return out, lagna, swe.get_ayanamsa_ut(jd), extra


def _body_block(name, lon, speed, lagna_sign, moon_sign):
    sign = _sign(lon)
    nak, pada, _ = nakshatra(lon)
    return {
        "name": name,
        "longitude": round(lon, 4),
        "sign": SIGNS[sign],
        "signIndex": sign,
        "degreeInSign": round(lon % 30, 4),
        "nakshatra": nak,
        "pada": pada,
        "retrograde": bool(speed < 0) if name not in ("Rahu", "Ketu") else True,
        "houseFromLagna": (sign - lagna_sign) % 12 + 1,
        "houseFromMoon": (sign - moon_sign) % 12 + 1,
        "dignity": dignity(name, sign) if name != "Lagna" else None,
    }


def _dasha(moon_lon, birth_utc, now_utc, year_days=365.25):
    span = 360.0 / 27.0
    idx = int(_norm(moon_lon) // span)
    frac_elapsed = (_norm(moon_lon) % span) / span
    lord, years = DASHA_SEQ[idx % 9]
    balance_years = years * (1.0 - frac_elapsed)
    periods = []
    start = birth_utc
    seq_start = idx % 9
    first = True
    total = 0.0
    i = 0
    while total < 120 and i < 20:
        lord_i, years_i = DASHA_SEQ[(seq_start + i) % 9]
        dur = balance_years if first else float(years_i)
        end = start + timedelta(days=dur * year_days)
        periods.append({"lord": lord_i,
                        "start": start.date().isoformat(),
                        "end": end.date().isoformat(),
                        "years": round(dur, 3)})
        total += dur
        start = end
        first = False
        i += 1
    current = None
    for p in periods:
        s = datetime.fromisoformat(p["start"]).replace(tzinfo=timezone.utc)
        e = datetime.fromisoformat(p["end"]).replace(tzinfo=timezone.utc)
        if s <= now_utc < e:
            # antardashas within current mahadasha, proportional
            maha_years = dict(DASHA_SEQ)[p["lord"]]
            # For a partial first mahadasha the antardasha sequence is
            # still proportional to the full period; approximate by
            # scaling from the period start (labelled in response).
            antars = []
            order = [DASHA_SEQ[([x[0] for x in DASHA_SEQ].index(p["lord"]) + k) % 9]
                     for k in range(9)]
            span_days = (e - s).days
            # Proportional shares of this mahadasha's actual span,
            # normalised so they sum to the span (exact for full periods).
            raw = [(a_lord, span_days * a_years / 120.0) for a_lord, a_years in order]
            norm = span_days / sum(days for _l, days in raw)
            antars = [(a_lord, days * norm) for a_lord, days in raw]
            antar_list, cur_antar = [], None
            a_start = s
            for a_lord, a_days in antars:
                a_end = a_start + timedelta(days=a_days)
                entry = {"lord": a_lord, "start": a_start.date().isoformat(),
                         "end": a_end.date().isoformat()}
                antar_list.append(entry)
                if a_start <= now_utc < a_end:
                    cur_antar = entry
                a_start = a_end
            pratyantar = None
            if cur_antar:
                pa_start = datetime.fromisoformat(cur_antar["start"]).replace(tzinfo=timezone.utc)
                pa_end = datetime.fromisoformat(cur_antar["end"]).replace(tzinfo=timezone.utc)
                pa_span = (pa_end - pa_start).total_seconds()
                pa_order = [DASHA_SEQ[([x[0] for x in DASHA_SEQ].index(cur_antar["lord"]) + k) % 9]
                            for k in range(9)]
                cursor = pa_start
                for pa_lord, pa_years in pa_order:
                    cursor_end = cursor + timedelta(seconds=pa_span * pa_years / 120.0)
                    if cursor <= now_utc < cursor_end:
                        pratyantar = {"lord": pa_lord,
                                      "start": cursor.date().isoformat(),
                                      "end": cursor_end.date().isoformat()}
                        break
                    cursor = cursor_end
            current = {"mahadasha": p, "antardasha": cur_antar,
                       "pratyantardasha": pratyantar,
                       "antardashas": antar_list,
                       "note": "Antardasha dates proportional; first-period "
                               "balance approximated from Moon nakshatra."}
            break
    return {"birthNakshatraLord": DASHA_SEQ[idx % 9][0],
            "balanceYearsAtBirth": round(balance_years, 3),
            "mahadashas": periods, "current": current}


def _yogas(pos, lagna_sign, moon_sign):
    signs = {g: _sign(pos[g][0]) for g in GRAHAS}
    out = []
    def add(name, evidence):
        out.append({"name": name, "evidence": evidence})
    if (signs["Jupiter"] - moon_sign) % 12 in (0, 3, 6, 9):
        add("Gajakesari", f"Jupiter in {SIGNS[signs['Jupiter']]} is in a "
            f"kendra from Moon in {SIGNS[moon_sign]}")
    if signs["Sun"] == signs["Mercury"]:
        add("Budhaditya", f"Sun and Mercury together in {SIGNS[signs['Sun']]}")
    if signs["Moon"] == signs["Mars"]:
        add("Chandra-Mangala", f"Moon and Mars together in {SIGNS[signs['Moon']]}")
    for g, yoga in (("Mars", "Ruchaka"), ("Mercury", "Bhadra"),
                    ("Jupiter", "Hamsa"), ("Venus", "Malavya"),
                    ("Saturn", "Sasa")):
        if dignity(g, signs[g]) in ("own", "exalted") and \
                (signs[g] - lagna_sign) % 12 in (0, 3, 6, 9):
            add(f"Pancha Mahapurusha ({yoga})",
                f"{g} {dignity(g, signs[g])} in {SIGNS[signs[g]]}, "
                f"kendra from lagna")
    others = [g for g in ("Mars", "Mercury", "Jupiter", "Venus", "Saturn")
              if (signs[g] - moon_sign) % 12 in (1, 11)]
    if not others:
        add("Kemadruma (check)", "No graha (excl. Sun/Rahu/Ketu) in 2nd/12th "
            "from Moon; cancellations not evaluated")
    kendra_lords = {LORDS[(lagna_sign + h) % 12] for h in (0, 3, 6, 9)}
    trikona_lords = {LORDS[(lagna_sign + h) % 12] for h in (0, 4, 8)}
    for a in sorted(kendra_lords):
        for b in sorted(trikona_lords):
            if a != b and signs[a] == signs[b]:
                add("Raja yoga (kendra-trikona)",
                    f"{a} (kendra lord) and {b} (trikona lord) together "
                    f"in {SIGNS[signs[a]]}")
    l2 = LORDS[(lagna_sign + 1) % 12]
    l11 = LORDS[(lagna_sign + 10) % 12]
    if l2 != l11 and signs[l2] == signs[l11]:
        add("Dhana yoga (2nd-11th lords)",
            f"{l2} (2nd lord) and {l11} (11th lord) together in "
            f"{SIGNS[signs[l2]]}")
    return out



def _parse_birth(body):
    """Validate shared birth input; return parsed dict."""
    try:
        birth_date = str(body["birthDate"])
        birth_time = str(body["birthTime"])
        lat = float(body["lat"])
        lon = float(body["lon"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("birthDate, birthTime, lat and lon are required.")
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("lat/lon out of range.")
    tz_name = str(body.get("timezone") or "Asia/Calcutta")
    ayanamsa = str(body.get("ayanamsa") or "lahiri").lower()
    if ayanamsa not in AYANAMSA_MODES:
        raise ValueError("ayanamsa must be one of " + ", ".join(AYANAMSA_MODES))
    topocentric = bool(body.get("topocentric") or False)
    try:
        elevation_m = float(body.get("elevationM") or 0)
    except (TypeError, ValueError):
        raise ValueError("elevationM must be a number.")
    if not (-500 <= elevation_m <= 9000):
        raise ValueError("elevationM out of range.")
    node_type = str(body.get("nodeType") or "mean").lower()
    if node_type not in ("mean", "true"):
        raise ValueError("nodeType must be 'mean' or 'true'.")
    try:
        dasha_year_days = float(body.get("dashaYearDays") or 365.25)
    except (TypeError, ValueError):
        raise ValueError("dashaYearDays must be 365.25 or 360.")
    if dasha_year_days not in (365.25, 360.0):
        raise ValueError("dashaYearDays must be 365.25 or 360.")
    try:
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            fixed = {"Asia/Calcutta": 5.5, "Asia/Kolkata": 5.5, "UTC": 0.0}
            if tz_name in fixed:
                tz = timezone(timedelta(hours=fixed[tz_name]))
            elif len(tz_name) == 6 and tz_name[0] in "+-" and tz_name[3] == ":":
                sign = 1 if tz_name[0] == "+" else -1
                tz = timezone(sign * timedelta(hours=int(tz_name[1:3]),
                                               minutes=int(tz_name[4:6])))
            else:
                raise
        fmt = "%Y-%m-%d %H:%M:%S" if birth_time.count(":") == 2 else "%Y-%m-%d %H:%M"
        local = datetime.strptime(f"{birth_date} {birth_time}", fmt).replace(tzinfo=tz)
    except Exception:
        raise ValueError("Invalid birthDate/birthTime/timezone.")
    if not (1900 <= local.year <= 2100):
        raise ValueError("birthDate year must be 1900-2100.")
    return {"lat": lat, "lon": lon, "tzName": tz_name, "ayanamsa": ayanamsa,
            "topocentric": topocentric, "elevationM": elevation_m,
            "nodeType": node_type, "dashaYearDays": dasha_year_days,
            "local": local, "birthUtc": local.astimezone(timezone.utc)}


def _pos_kwargs(p):
    return {"topocentric": p["topocentric"], "elevation_m": p["elevationM"],
            "node_type": p["nodeType"]}


def compute_charts(body):
    """Validate input dict and return the full chart payload."""
    p = _parse_birth(body)
    lat, lon, ayanamsa = p["lat"], p["lon"], p["ayanamsa"]
    tz_name, local, birth_utc = p["tzName"], p["local"], p["birthUtc"]
    now_utc = datetime.now(timezone.utc)
    transit_utc = now_utc
    if body.get("transitDateTime"):
        try:
            transit_utc = datetime.fromisoformat(
                str(body["transitDateTime"]).replace("Z", "+00:00"))
            if transit_utc.tzinfo is None:
                transit_utc = transit_utc.replace(tzinfo=timezone.utc)
        except Exception:
            raise ValueError("Invalid transitDateTime.")

    pos, lagna, ayan_value, extra = _positions(
        birth_utc, lat, lon, ayanamsa, return_extra=True, **_pos_kwargs(p))
    lagna_sign = _sign(lagna)
    moon_sign = _sign(pos["Moon"][0])

    bodies = {"Lagna": _body_block("Lagna", lagna, 1.0, lagna_sign, moon_sign)}
    for g in GRAHAS:
        bodies[g] = _body_block(g, pos[g][0], pos[g][1], lagna_sign, moon_sign)

    longitudes = {"Lagna": lagna, **{g: pos[g][0] for g in GRAHAS}}
    divisional_charts = {}
    vargottama = []
    for div in DIVISIONS:
        chart = {}
        for name, lng in longitudes.items():
            sign, deg, dist = divisional(lng, div)
            chart[name] = {
                "sign": SIGNS[sign], "signIndex": sign,
                "degreeInSign": round(deg, 3),
                "boundaryDistanceDeg": round(dist, 4),
                "timeSensitive": bool(dist < 0.5),
                "dignity": dignity(name, sign) if name != "Lagna" else None,
                "houseFromDivisionalLagna": None,
            }
        d_lagna = chart["Lagna"]["signIndex"]
        for name in chart:
            chart[name]["houseFromDivisionalLagna"] = \
                (chart[name]["signIndex"] - d_lagna) % 12 + 1
        divisional_charts[f"D{div}"] = {"name": DIV_NAMES[div], "bodies": chart}
    for g in GRAHAS:
        if divisional(pos[g][0], 9)[0] == _sign(pos[g][0]):
            vargottama.append(g)

    t_pos, t_lagna, _ = _positions(transit_utc, lat, lon, ayanamsa,
                                   **_pos_kwargs(p))
    transits = {g: _body_block(g, t_pos[g][0], t_pos[g][1],
                                lagna_sign, moon_sign) for g in GRAHAS}

    sensitivity = []
    base = {name: {"lagnaSign": SIGNS[lagna_sign],
                   **{f"D{d}": divisional(longitudes[name], d)[0]
                      for d in (9, 10, 60)}}
            for name in ("Lagna", "Moon", "Sun")}
    for offset in (-10, -5, -2, 2, 5, 10):
        p2, lag2, _ = _positions(birth_utc + timedelta(minutes=offset),
                                 lat, lon, ayanamsa, **_pos_kwargs(p))
        lng2 = {"Lagna": lag2, "Moon": p2["Moon"][0], "Sun": p2["Sun"][0]}
        entry = {"offsetMinutes": offset,
                 "lagnaSign": SIGNS[_sign(lag2)],
                 "lagnaDegreeInSign": round(lag2 % 30, 3), "flips": []}
        if _sign(lag2) != lagna_sign:
            entry["flips"].append(
                f"Lagna sign {SIGNS[lagna_sign]} -> {SIGNS[_sign(lag2)]}")
        for name in ("Lagna", "Moon", "Sun"):
            for d in (9, 10, 60):
                s2 = divisional(lng2[name], d)[0]
                if s2 != base[name][f"D{d}"]:
                    entry["flips"].append(
                        f"{name} D{d} {SIGNS[base[name][f'D{d}']]} -> {SIGNS[s2]}")
        sensitivity.append(entry)

    vimshottari = _dasha(pos["Moon"][0], birth_utc, now_utc,
                         p["dashaYearDays"])

    # ---- Advanced classical layer (Phase 1 + 2) ----
    import advanced as adv
    shad = adv.shadbala(pos, lagna, local, extra["declinations"])
    ashtaka = adv.ashtakavarga(pos, lagna)
    jaimini = adv.jaimini_dashas(pos, lagna, birth_utc, now_utc,
                                 p["dashaYearDays"])
    dashas = adv.conditional_dashas(pos, lagna, birth_utc, now_utc, local,
                                    p["dashaYearDays"])
    dashas["jaimini"] = jaimini
    dashas["convergence"] = adv.convergence_windows(
        vimshottari, jaimini, pos, lagna, now_utc)

    # ---- 10x additions: transit ingress + tara/chandra bala ----
    import upgrade as upg
    ingress = {g: upg.next_ingress(transit_utc, g, ayanamsa,
                                   p["nodeType"]) for g in GRAHAS}
    bala = upg.transit_bala(pos["Moon"][0], t_pos["Moon"][0])

    return {
        "ephemeris": f"Swiss Ephemeris (pyswisseph {swe.version}, "
                     "built-in Moshier ephemeris; not JPL/NASA files)",
        "ayanamsa": ayanamsa,
        "ayanamsaValueDeg": round(ayan_value, 4),
        "options": {"ayanamsa": ayanamsa, "siderealMode": extra["siderealMode"],
                    "topocentric": p["topocentric"],
                    "elevationM": p["elevationM"], "nodeType": p["nodeType"],
                    "dashaYearDays": p["dashaYearDays"]},
        "computedAt": now_utc.isoformat(),
        "birthUtc": birth_utc.isoformat(),
        "timezone": tz_name,
        "lagna": bodies["Lagna"],
        "grahas": {g: bodies[g] for g in GRAHAS},
        "divisionalCharts": divisional_charts,
        "vargottama": vargottama,
        "vimshottari": vimshottari,
        "transits": {"at": transit_utc.isoformat(), "grahas": transits,
                     "ingress": ingress,
                     "note": "houseFromLagna/houseFromMoon are whole-sign "
                             "from natal lagna/Moon sign; ingress is each "
                             "graha's next sign change (first crossing)"},
        "transitBala": bala,
        "yogas": _yogas(pos, lagna_sign, moon_sign),
        "sensitivity": sensitivity,
        "shadbala": shad,
        "bhavabala": adv.bhavabala(pos, lagna, shad),
        "ashtakavarga": ashtaka,
        "vimshopaka": adv.vimshopaka(pos),
        "ishtaKashta": adv.ishta_kashta(pos, shad),
        "sensitivePoints": adv.sensitive_points(longitudes),
        "kp": adv.kp_block(pos, lagna, extra["placidusCusps"], local),
        "dashas": dashas,
        "kakshaTransits": adv.kaksha_transits(t_pos, pos, lagna, ashtaka),
        "notes": [
            "Whole-sign houses for D1; KP cusps are Placidus.",
            "Shadbala/ashtakavarga/vimshopaka are classical model scores, "
            "not measured predictive accuracy; approximations are "
            "labelled in each block.",
            "Computed placements are facts of the model; interpretation "
            "is separate and not guaranteed.",
        ],
    }


def compute_rectify(body):
    """Score birth-time offsets -10..+10 min against dated life events.

    Exploratory only; never auto-applies a corrected time.
    """
    import advanced as adv
    p = _parse_birth(body)
    events = body.get("events")
    if not isinstance(events, list) or not (1 <= len(events) <= 10):
        raise ValueError("events must be a list of 1-10 dated events.")
    parsed_events = []
    for ev in events:
        if not isinstance(ev, dict):
            raise ValueError("Each event must be an object.")
        try:
            ev_dt = datetime.strptime(str(ev["date"]), "%Y-%m-%d").replace(
                hour=12, tzinfo=timezone.utc)
        except Exception:
            raise ValueError("Each event needs date YYYY-MM-DD.")
        if not (1900 <= ev_dt.year <= 2100):
            raise ValueError("Event year must be 1900-2100.")
        parsed_events.append({"date": str(ev["date"]),
                              "type": str(ev.get("type") or "general")[:40],
                              "label": str(ev.get("label") or "")[:120],
                              "_dt": ev_dt})
    # Transit signs per event are candidate-independent; compute once.
    transit_signs = []
    for ev in parsed_events:
        t_pos, _l, _a = _positions(ev["_dt"], p["lat"], p["lon"],
                                   p["ayanamsa"], **_pos_kwargs(p))
        transit_signs.append({g: _sign(t_pos[g][0]) for g in GRAHAS})

    def evaluate(offset_seconds):
        cand_utc = p["birthUtc"] + timedelta(seconds=offset_seconds)
        pos, lagna, _a = _positions(cand_utc, p["lat"], p["lon"],
                                    p["ayanamsa"], **_pos_kwargs(p))
        dasha_lords = []
        for ev in parsed_events:
            d = _dasha(pos["Moon"][0], cand_utc, ev["_dt"],
                       p["dashaYearDays"])
            cur = d.get("current") or {}
            lords = {}
            if cur.get("mahadasha"):
                lords["mahadasha"] = cur["mahadasha"]["lord"]
            if cur.get("antardasha"):
                lords["antardasha"] = cur["antardasha"]["lord"]
            if cur.get("pratyantardasha"):
                lords["pratyantardasha"] = cur["pratyantardasha"]["lord"]
            dasha_lords.append(lords)
        score, evidence = adv.score_candidate(
            pos, lagna, dasha_lords, transit_signs, parsed_events)
        return {"offsetMinutes": round(offset_seconds / 60, 3),
                "offsetSeconds": offset_seconds,
                "lagnaSign": SIGNS[_sign(lagna)],
                "lagnaDegreeInSign": round(lagna % 30, 3),
                "d9LagnaSign": SIGNS[divisional(lagna, 9)[0]],
                "d10LagnaSign": SIGNS[divisional(lagna, 10)[0]],
                "d60LagnaSign": SIGNS[divisional(lagna, 60)[0]],
                "score": score, "evidence": evidence}

    ranked = sorted((evaluate(m * 60) for m in range(-10, 11)),
                    key=lambda r: -r["score"])
    best = ranked[0]
    refined = []
    for delta in (-50, -40, -30, -20, -10, 10, 20, 30, 40, 50):
        refined.append(evaluate(best["offsetSeconds"] + delta))
    refined.sort(key=lambda r: -r["score"])
    return {"exploratory": True,
            "note": "Exploratory scoring only — dasha/house/transit "
                    "activation matches per event type. Never auto-applies; "
                    "a higher score is a hypothesis, not proof.",
            "rankedOffsets": ranked,
            "refinedNearBest": refined,
            "bestOffsetMinutes": best["offsetMinutes"]}
