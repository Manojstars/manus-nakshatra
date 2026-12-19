"""Advanced classical layer for Manu's Nakshatra charts engine.

Shadbala/Bhavabala, Ashtakavarga + shodhana, Vimshopaka, Ishta/Kashta,
sensitive points, KP sub-lords, conditional/Jaimini dashas, kaksha
transits, rectification scoring. Classical model outputs, not measured
predictive accuracy. Approximations are labelled in the payload notes.
"""

import math
from datetime import datetime, timedelta, timezone

from charts import (DASHA_SEQ, GRAHAS, LORDS, NAKSHATRAS, SIGNS, _norm,
                    _sign, dignity, divisional, nakshatra)

SEVEN = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
EXALT_POINT = {"Sun": 10, "Moon": 33, "Mars": 298, "Mercury": 165,
               "Jupiter": 95, "Venus": 357, "Saturn": 200}
DEBIL_POINT = {g: (p + 180) % 360 for g, p in EXALT_POINT.items()}
MOOLA = {"Sun": (4, 0, 20), "Moon": (1, 3, 30), "Mars": (0, 0, 12),
         "Mercury": (5, 16, 20), "Jupiter": (8, 0, 10),
         "Venus": (6, 0, 15), "Saturn": (10, 0, 20)}
# Natural friendship: F friend, N neutral, E enemy (BPHS)
NATURAL = {
    "Sun":     {"Moon": "F", "Mars": "F", "Mercury": "N", "Jupiter": "F", "Venus": "E", "Saturn": "E"},
    "Moon":    {"Sun": "F", "Mars": "N", "Mercury": "F", "Jupiter": "N", "Venus": "N", "Saturn": "N"},
    "Mars":    {"Sun": "F", "Moon": "F", "Mercury": "E", "Jupiter": "F", "Venus": "N", "Saturn": "N"},
    "Mercury": {"Sun": "F", "Moon": "E", "Mars": "N", "Jupiter": "N", "Venus": "F", "Saturn": "N"},
    "Jupiter": {"Sun": "F", "Moon": "F", "Mars": "F", "Mercury": "E", "Venus": "E", "Saturn": "N"},
    "Venus":   {"Sun": "E", "Moon": "E", "Mars": "N", "Mercury": "F", "Jupiter": "N", "Saturn": "F"},
    "Saturn":  {"Sun": "E", "Moon": "E", "Mars": "E", "Mercury": "F", "Jupiter": "N", "Venus": "F"},
}
NAISARGIKA = {"Sun": 60, "Moon": 51.43, "Venus": 42.86, "Jupiter": 34.29,
              "Mercury": 25.71, "Mars": 17.14, "Saturn": 8.57}
REQUIRED_RUPAS = {"Sun": 6.5, "Moon": 6, "Mars": 5, "Mercury": 7,
                  "Jupiter": 6.5, "Venus": 5.5, "Saturn": 5}
MEAN_SPEED = {"Sun": 0.9856, "Moon": 13.176, "Mars": 0.524, "Mercury": 1.383,
              "Jupiter": 0.0831, "Venus": 1.602, "Saturn": 0.0335}
BENEFIC = {"Jupiter", "Venus", "Mercury", "Moon"}


def _angdiff(a, b):
    d = abs(_norm(a) - _norm(b)) % 360
    return min(d, 360 - d)


def compound_relation(graha, other, pos):
    """Panchadha maitri: natural + temporary (2,3,4,10,11,12 from graha)."""
    if graha == other:
        return "own"
    nat = NATURAL[graha][other]
    house = (_sign(pos[other][0]) - _sign(pos[graha][0])) % 12 + 1
    temp_friend = house in (2, 3, 4, 10, 11, 12)
    table = {("F", True): "greatFriend", ("F", False): "neutral",
             ("N", True): "friend", ("N", False): "enemy",
             ("E", True): "neutral", ("E", False): "greatEnemy"}
    return table[(nat, temp_friend)]


def _varga_relation(graha, sign, pos):
    if sign == MOOLA[graha][0]:
        return "moolatrikona"
    if dignity(graha, sign) == "exalted":
        return "exalted"
    if dignity(graha, sign) == "own":
        return "own"
    if dignity(graha, sign) == "debilitated":
        return "debilitated"
    return compound_relation(graha, LORDS[sign], pos)


SAPTAVARGA_POINTS = {"moolatrikona": 45, "exalted": 30, "own": 30,
                     "greatFriend": 22.5, "friend": 15, "neutral": 7.5,
                     "enemy": 3.75, "greatEnemy": 1.875, "debilitated": 1.875}


def _aspect_strength(aspecting, sep):
    """BPHS drishti value 0-60 for separation sep (aspecting -> aspected)."""
    sep = _norm(sep)
    if aspecting == "Mars" and (90 <= sep < 120 or 210 <= sep < 240):
        return 60.0
    if aspecting == "Jupiter" and (120 <= sep < 150 or 240 <= sep < 270):
        return 60.0
    if aspecting == "Saturn" and (60 <= sep < 90 or 270 <= sep < 300):
        return 60.0
    if 30 <= sep < 60:
        return (sep - 30) / 2
    if 60 <= sep < 90:
        return (sep - 60) + 15
    if 90 <= sep < 120:
        return (120 - sep) / 2 + 30
    if 120 <= sep < 150:
        return 150 - sep
    if 150 <= sep <= 180:
        return (sep - 150) * 2
    return 0.0


def _is_benefic(g, pos):
    # Moon is benefic waxing (Shukla), malefic waning (Krishna);
    # Mercury retained as benefic (conditional in texts, approximation).
    if g == "Moon":
        return _norm(pos["Moon"][0] - pos["Sun"][0]) <= 180
    return g in BENEFIC


def _drik(target_lon, pos, exclude=None):
    total = 0.0
    for g in SEVEN:
        if g == exclude:
            continue
        val = _aspect_strength(g, target_lon - pos[g][0])
        total += val if _is_benefic(g, pos) else -val
    return total / 4.0


def uccha_bala(graha, lon):
    """60 at exaltation point, 0 at debilitation point."""
    return _angdiff(lon, DEBIL_POINT[graha]) / 3


def dig_bala(graha, lon, lagna):
    """60 at the strong-house point, 0 opposite it."""
    strong_house = {"Sun": 10, "Mars": 10, "Jupiter": 1, "Mercury": 1,
                    "Moon": 4, "Venus": 4, "Saturn": 7}[graha]
    strong_point = lagna + (strong_house - 1) * 30
    return (180 - _angdiff(lon, strong_point)) / 3


def shadbala(pos, lagna, local_dt, declinations):
    lagna_sign = _sign(lagna)
    # local solar approx: clock fraction (labelled approximation)
    hour = local_dt.hour + local_dt.minute / 60 + local_dt.second / 3600
    day_frac = 1 - abs(hour - 12) / 12          # 1 at noon, 0 at midnight
    weekday_lords = ["Moon", "Mars", "Mercury", "Jupiter", "Venus",
                     "Saturn", "Sun"]           # Mon..Sun
    vara_lord = weekday_lords[local_dt.weekday()]
    # Hora lord: sequence Saturn,Jupiter,Mars,Sun,Venus,Mercury,Moon;
    # first hora of day (from ~06:00 approx) is vara lord.
    hora_seq = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"]
    start = hora_seq.index(vara_lord)
    hora_idx = int((hour - 6) % 24)
    hora_lord = hora_seq[(start + hora_idx) % 7]
    is_day = 6 <= hour < 18
    third = int(((hour - 6) % 12) // 4)
    tribhaga_lord = (["Mercury", "Sun", "Saturn"] if is_day
                     else ["Moon", "Venus", "Mars"])[third]
    moon_elong = _norm(pos["Moon"][0] - pos["Sun"][0])
    paksha_base = moon_elong / 3 if moon_elong <= 180 else (360 - moon_elong) / 3
    out = {}
    for g in SEVEN:
        lon, speed = pos[g]
        sign = _sign(lon)
        house = (sign - lagna_sign) % 12 + 1
        # --- Sthana ---
        uccha = uccha_bala(g, lon)
        sapta = 0.0
        sapta_detail = {}
        for div in (1, 2, 3, 7, 9, 12, 30):
            vsign = divisional(lon, div)[0]
            rel = _varga_relation(g, vsign, pos)
            pts = SAPTAVARGA_POINTS[rel]
            sapta += pts
            sapta_detail[f"D{div}"] = {"sign": SIGNS[vsign], "relation": rel,
                                       "points": pts}
        odd_sign = sign % 2 == 0
        nav_sign = divisional(lon, 9)[0]
        odd_nav = nav_sign % 2 == 0
        wants_odd = g not in ("Moon", "Venus")
        ojha = (15 if odd_sign == wants_odd else 0) + \
               (15 if odd_nav == wants_odd else 0)
        kendradi = 60 if house in (1, 4, 7, 10) else 30 if house in (2, 5, 8, 11) else 15
        drek = int((lon % 30) // 10) + 1
        drek_want = 1 if g in ("Sun", "Mars", "Jupiter") else \
            2 if g in ("Moon", "Venus") else 3
        drekkana = 15 if drek == drek_want else 0
        sthana = uccha + sapta + ojha + kendradi + drekkana
        # --- Dig ---
        dig = dig_bala(g, lon, lagna)
        # --- Kala ---
        if g == "Mercury":
            nathonnatha = 60.0
        elif g in ("Sun", "Jupiter", "Venus"):
            nathonnatha = 60 * day_frac
        else:
            nathonnatha = 60 * (1 - day_frac)
        paksha = paksha_base if g in BENEFIC else 60 - paksha_base
        if g == "Moon":
            paksha = min(120.0, paksha * 2)
        tribhaga = 60.0 if (g == "Jupiter" or g == tribhaga_lord) else 0.0
        vara = 45.0 if g == vara_lord else 0.0
        hora = 60.0 if g == hora_lord else 0.0
        decl = declinations.get(g, 0.0)
        if g in ("Sun", "Mars", "Jupiter", "Venus"):
            ayana = (24 + decl) / 48 * 60   # north declination strong
        elif g in ("Moon", "Saturn"):
            ayana = (24 - decl) / 48 * 60   # south declination strong
        else:  # Mercury: either declination strong
            ayana = (24 + abs(decl)) / 48 * 60
        ayana = max(0.0, min(60.0, ayana))
        if g == "Sun":
            ayana *= 2
        kala = nathonnatha + paksha + tribhaga + vara + hora + ayana
        # --- Chesta (documented approximation from speed) ---
        if g == "Sun":
            chesta = ayana / 2   # ayana already doubled for Sun in kala
        elif g == "Moon":
            chesta = paksha / 2
        elif speed < 0:
            chesta = 60.0
        else:
            ratio = speed / MEAN_SPEED[g] if MEAN_SPEED[g] else 1
            chesta = max(0.0, min(60.0, 60 * (1 - min(ratio, 1.5) / 1.5) + 15))
            if ratio < 0.5:
                chesta = max(chesta, 45.0)   # near-stationary
        naisargika = NAISARGIKA[g]
        drik = _drik(lon, pos, exclude=g)
        total = sthana + dig + kala + chesta + naisargika + drik
        out[g] = {
            "sthana": round(sthana, 2), "dig": round(dig, 2),
            "kala": round(kala, 2), "chesta": round(chesta, 2),
            "naisargika": naisargika, "drik": round(drik, 2),
            "totalVirupas": round(total, 2),
            "totalRupas": round(total / 60, 3),
            "requiredRupas": REQUIRED_RUPAS[g],
            "ratio": round(total / 60 / REQUIRED_RUPAS[g], 3),
            "components": {
                "sthana": {"uccha": round(uccha, 2),
                           "saptavargaja": round(sapta, 2),
                           "saptavargaDetail": sapta_detail,
                           "ojhayugma": ojha, "kendradi": kendradi,
                           "drekkana": drekkana},
                "kala": {"nathonnatha": round(nathonnatha, 2),
                         "paksha": round(paksha, 2), "tribhaga": tribhaga,
                         "varadhipati": vara, "horadhipati": hora,
                         "ayana": round(ayana, 2),
                         "note": "masa/abda lords omitted; clock-based "
                                 "day/night approximation"},
            },
        }
    return out


def bhavabala(pos, lagna, shad):
    lagna_sign = _sign(lagna)
    out = {}
    for house in range(1, 13):
        sign = (lagna_sign + house - 1) % 12
        lord = LORDS[sign]
        lord_bala = shad[lord]["totalVirupas"] if lord in shad else 0
        # Bhava digbala by sign nature (BPHS), scaled to house position
        if sign in (2, 5, 6, 10) or (sign == 8):
            nature, strong = "human", 1
        elif sign in (0, 1, 4, 9):
            nature, strong = "quadruped", 10
        elif sign in (3, 11):
            nature, strong = "watery", 4
        else:
            nature, strong = "insect", 7
        dist = min(abs(house - strong), 12 - abs(house - strong))
        dig = 60 * (1 - dist / 6)
        midpoint = sign * 30 + 15
        drishti = _drik(midpoint, pos)
        total = lord_bala + dig + drishti
        out[str(house)] = {"sign": SIGNS[sign], "lord": lord,
                           "bhavadhipati": round(lord_bala, 2),
                           "bhavaDigbala": round(dig, 2),
                           "bhavaDrishti": round(drishti, 2),
                           "totalVirupas": round(total, 2),
                           "totalRupas": round(total / 60, 3)}
    return out


# Bindu houses (from contributor) per graha table, BPHS. Totals sum to 337.
ASHTAKA = {
    "Sun": {"Sun": [1,2,4,7,8,9,10,11], "Moon": [3,6,10,11],
            "Mars": [1,2,4,7,8,9,10,11], "Mercury": [3,5,6,9,10,11,12],
            "Jupiter": [5,6,9,11], "Venus": [6,7,12],
            "Saturn": [1,2,4,7,8,9,10,11], "Lagna": [3,4,6,10,11,12]},
    "Moon": {"Sun": [3,6,7,8,10,11], "Moon": [1,3,6,7,10,11],
             "Mars": [2,3,5,6,9,10,11], "Mercury": [1,3,4,5,7,8,10,11],
             "Jupiter": [1,4,7,8,10,11,12], "Venus": [3,4,5,7,9,10,11],
             "Saturn": [3,5,6,11], "Lagna": [3,6,10,11]},
    "Mars": {"Sun": [3,5,6,10,11], "Moon": [3,6,11],
             "Mars": [1,2,4,7,8,10,11], "Mercury": [3,5,6,11],
             "Jupiter": [6,10,11,12], "Venus": [6,8,11,12],
             "Saturn": [1,4,7,8,9,10,11], "Lagna": [1,3,6,10,11]},
    "Mercury": {"Sun": [5,6,9,11,12], "Moon": [2,4,6,8,10,11],
                "Mars": [1,2,4,7,8,9,10,11],
                "Mercury": [1,3,5,6,9,10,11,12], "Jupiter": [6,8,11,12],
                "Venus": [1,2,3,4,5,8,9,11],
                "Saturn": [1,2,4,7,8,9,10,11],
                "Lagna": [1,2,4,6,8,10,11]},
    "Jupiter": {"Sun": [1,2,3,4,7,8,9,10,11], "Moon": [2,5,7,9,11],
                "Mars": [1,2,4,7,8,10,11],
                "Mercury": [1,2,4,5,6,9,10,11],
                "Jupiter": [1,2,3,4,7,8,10,11], "Venus": [2,5,6,9,10,11],
                "Saturn": [3,5,6,12], "Lagna": [1,2,4,5,6,7,9,10,11]},
    "Venus": {"Sun": [8,11,12], "Moon": [1,2,3,4,5,8,9,11,12],
              "Mars": [3,4,6,9,11,12], "Mercury": [3,5,6,9,11],
              "Jupiter": [5,8,9,10,11], "Venus": [1,2,3,4,5,8,9,10,11],
              "Saturn": [3,4,5,8,9,10,11], "Lagna": [1,2,3,4,5,8,9,11]},
    "Saturn": {"Sun": [1,2,4,7,8,10,11], "Moon": [3,6,11],
               "Mars": [3,5,6,10,11,12], "Mercury": [6,8,9,10,11,12],
               "Jupiter": [5,6,11,12], "Venus": [6,11,12],
               "Saturn": [3,5,6,11], "Lagna": [1,3,4,6,10,11]},
}
RASHI_GUNA = [7, 10, 8, 4, 10, 5, 7, 8, 9, 5, 11, 12]
GRAHA_GUNA = {"Sun": 5, "Moon": 5, "Mars": 8, "Mercury": 5, "Jupiter": 10,
              "Venus": 7, "Saturn": 5}


def _trikona_shodhana(grid):
    out = list(grid)
    for group in ((0, 4, 8), (1, 5, 9), (2, 6, 10), (3, 7, 11)):
        vals = [grid[i] for i in group]
        if 0 in vals:
            continue
        m = min(vals)
        for i in group:
            out[i] = grid[i] - m
    return out


def _ekadipati_shodhana(grid, occupied):
    out = list(grid)
    for a, b in ((0, 7), (1, 6), (2, 5), (8, 11), (9, 10)):
        va, vb = grid[a], grid[b]
        if va == 0 or vb == 0:
            continue
        oa, ob = a in occupied, b in occupied
        if oa and ob:
            continue
        if not oa and not ob:
            if va == vb:
                out[a] = out[b] = 0
            else:
                out[a] = out[b] = min(va, vb)
        else:
            empty, occ_val, empty_val = (b, va, vb) if oa else (a, vb, va)
            out[empty] = empty_val - occ_val if empty_val > occ_val else 0
    return out


def ashtakavarga(pos, lagna):
    signs = {g: _sign(pos[g][0]) for g in SEVEN}
    signs["Lagna"] = _sign(lagna)
    bhinna, trikona, ekadipati, pinda = {}, {}, {}, {}
    occupied = {signs[g] for g in SEVEN}
    for g in SEVEN:
        grid = [0] * 12
        for contributor, houses in ASHTAKA[g].items():
            base = signs[contributor]
            for h in houses:
                grid[(base + h - 1) % 12] += 1
        bhinna[g] = grid
        t = _trikona_shodhana(grid)
        e = _ekadipati_shodhana(t, occupied)
        trikona[g], ekadipati[g] = t, e
        rashi_pinda = sum(e[i] * RASHI_GUNA[i] for i in range(12))
        graha_pinda = sum(e[signs[p]] * GRAHA_GUNA[p] for p in SEVEN)
        pinda[g] = {"rashiPinda": rashi_pinda, "grahaPinda": graha_pinda,
                    "shodhyaPinda": rashi_pinda + graha_pinda}
    sarva = [sum(bhinna[g][i] for g in SEVEN) for i in range(12)]
    return {"bhinna": bhinna, "sarva": sarva, "sarvaTotal": sum(sarva),
            "trikonaShodhana": trikona, "ekadipatiShodhana": ekadipati,
            "shodhyaPinda": pinda,
            "signOrder": SIGNS,
            "note": "Ekadipati variant: empty sign keeps excess over "
                    "occupied sign; occupancy counts Sun..Saturn only."}


VIMSHOPAKA_WEIGHTS = {
    "shadvarga": {1: 6, 2: 2, 3: 4, 9: 5, 12: 2, 30: 1},
    "saptavarga": {1: 5, 2: 2, 3: 3, 7: 2.5, 9: 4.5, 12: 2, 30: 1},
    "dashavarga": {1: 3, 2: 1.5, 3: 1.5, 7: 1.5, 9: 2.5, 10: 2, 12: 1,
                   16: 2, 30: 1, 60: 4},
    "shodashvarga": {1: 3.5, 2: 1, 3: 1, 4: 0.5, 7: 0.5, 9: 3, 10: 0.5,
                     12: 0.5, 16: 2, 20: 0.5, 24: 0.5, 27: 0.5, 30: 1,
                     40: 0.5, 45: 0.5, 60: 4},
}
RELATION_FRACTION = {"moolatrikona": 1.0, "exalted": 1.0, "own": 1.0,
                     "greatFriend": 0.875, "friend": 0.75, "neutral": 0.5,
                     "enemy": 0.25, "greatEnemy": 0.125, "debilitated": 0.0}


def vimshopaka(pos):
    out = {}
    for g in SEVEN:
        lon = pos[g][0]
        entry = {}
        for group, weights in VIMSHOPAKA_WEIGHTS.items():
            score = 0.0
            for div, w in weights.items():
                rel = _varga_relation(g, divisional(lon, div)[0], pos)
                score += w * RELATION_FRACTION[rel]
            entry[group] = round(score, 3)
        out[g] = entry
    return out


def ishta_kashta(pos, shad):
    out = {}
    for g in SEVEN:
        uchcha_rashmi = shad[g]["components"]["sthana"]["uccha"]
        chesta_rashmi = shad[g]["chesta"]
        if g == "Moon":
            chesta_rashmi = shad[g]["components"]["kala"]["paksha"] / 2
        ishta = math.sqrt(max(0.0, uchcha_rashmi * chesta_rashmi))
        kashta = math.sqrt(max(0.0, (60 - uchcha_rashmi) * (60 - chesta_rashmi)))
        out[g] = {"uchchaRashmi": round(uchcha_rashmi, 2),
                  "chestaRashmi": round(chesta_rashmi, 2),
                  "ishtaPhala": round(ishta, 2),
                  "kashtaPhala": round(kashta, 2)}
    return out


PUSHKARA_BHAGA = [21, 14, 18, 8, 19, 9, 24, 11, 23, 14, 19, 9]
PUSHKARA_NAVAMSHA = {0: (7, 9), 1: (3, 5), 2: (6, 8), 3: (1, 3)}  # by element
MRITYU = {
    "Sun": [20, 9, 12, 6, 8, 24, 16, 17, 22, 2, 3, 23],
    "Moon": [26, 12, 13, 25, 24, 11, 26, 14, 13, 25, 5, 12],
    "Mars": [19, 28, 25, 23, 29, 28, 14, 21, 2, 15, 11, 6],
    "Mercury": [15, 14, 13, 12, 8, 18, 20, 10, 21, 22, 7, 5],
    "Jupiter": [19, 29, 12, 27, 6, 4, 13, 10, 17, 11, 15, 28],
    "Venus": [28, 15, 11, 17, 10, 13, 4, 6, 27, 12, 29, 19],
    "Saturn": [10, 4, 7, 9, 12, 16, 3, 18, 28, 14, 13, 15],
    "Rahu": [14, 13, 12, 11, 24, 23, 22, 21, 10, 20, 18, 8],
    "Ketu": [8, 18, 20, 10, 21, 22, 23, 24, 11, 12, 13, 14],
    "Lagna": [1, 9, 22, 22, 25, 2, 4, 23, 18, 20, 24, 10],
}


def sensitive_points(longitudes):
    out = {}
    for name, lon in longitudes.items():
        sign, deg = _sign(lon), lon % 30
        nav_index = int(deg // (30 / 9)) + 1
        pb = PUSHKARA_BHAGA[sign]
        mb = MRITYU[name][sign]
        out[name] = {
            "sign": SIGNS[sign], "degreeInSign": round(deg, 3),
            "pushkaraBhaga": bool(pb - 1 <= deg < pb),
            "pushkaraBhagaDegree": pb,
            "pushkaraNavamsha": nav_index in PUSHKARA_NAVAMSHA[sign % 4],
            "navamshaIndex": nav_index,
            "mrityuBhaga": bool(mb - 1 <= deg < mb),
            "mrityuBhagaDegree": mb,
            "note": "1-degree spans (degree N = N-1 to N); tables vary "
                    "by text, Jataka Parijata values used",
        }
    return out


# ---------------- KP ----------------
def kp_lords(lon):
    """Star lord, sub lord, sub-sub lord for a longitude (KP division)."""
    span = 360 / 27
    lon = _norm(lon)
    nak_idx = int(lon // span)
    star_lord = DASHA_SEQ[nak_idx % 9][0]
    within = lon - nak_idx * span
    order = [DASHA_SEQ[(nak_idx % 9 + k) % 9] for k in range(9)]
    acc = 0.0
    sub_lord, sub_start, sub_span = order[-1][0], 0.0, span
    for lord, years in order:
        w = span * years / 120
        if within < acc + w or lord == order[-1][0]:
            sub_lord, sub_start, sub_span = lord, acc, w
            break
        acc += w
    within_sub = within - sub_start
    sub_order = [DASHA_SEQ[([x[0] for x in DASHA_SEQ].index(sub_lord) + k) % 9]
                 for k in range(9)]
    acc2, sub_sub = 0.0, sub_order[-1][0]
    for lord, years in sub_order:
        w = sub_span * years / 120
        if within_sub < acc2 + w or lord == sub_order[-1][0]:
            sub_sub = lord
            break
        acc2 += w
    return {"nakshatra": NAKSHATRAS[nak_idx], "starLord": star_lord,
            "subLord": sub_lord, "subSubLord": sub_sub}


def kp_segment_count():
    """Count KP sub segments across zodiac, split at sign boundaries."""
    span = 360 / 27
    count = 0
    for nak in range(27):
        acc = nak * span
        for k in range(9):
            _lord, years = DASHA_SEQ[(nak % 9 + k) % 9]
            w = span * years / 120
            seg_start, seg_end = acc, acc + w
            # split if crosses a sign boundary strictly inside
            boundary = (int(seg_start // 30) + 1) * 30
            count += 2 if seg_start + 1e-9 < boundary < seg_end - 1e-9 else 1
            acc += w
    return count


def kp_block(pos, lagna, placidus_cusps, local_dt):
    cusps = []
    for i, cusp in enumerate(placidus_cusps[:12]):
        entry = {"house": i + 1, "longitude": round(_norm(cusp), 4),
                 "sign": SIGNS[_sign(cusp)],
                 "degreeInSign": round(cusp % 30, 3),
                 "signLord": LORDS[_sign(cusp)]}
        entry.update(kp_lords(cusp))
        cusps.append(entry)
    grahas = {}
    for g in GRAHAS:
        entry = {"sign": SIGNS[_sign(pos[g][0])],
                 "signLord": LORDS[_sign(pos[g][0])]}
        entry.update(kp_lords(pos[g][0]))
        grahas[g] = entry
    weekday_lords = ["Moon", "Mars", "Mercury", "Jupiter", "Venus",
                     "Saturn", "Sun"]
    lagna_kp, moon_kp = kp_lords(lagna), kp_lords(pos["Moon"][0])
    ruling = []
    for label, lord in (("dayLord", weekday_lords[local_dt.weekday()]),
                        ("lagnaSignLord", LORDS[_sign(lagna)]),
                        ("lagnaStarLord", lagna_kp["starLord"]),
                        ("lagnaSubLord", lagna_kp["subLord"]),
                        ("moonSignLord", LORDS[_sign(pos["Moon"][0])]),
                        ("moonStarLord", moon_kp["starLord"]),
                        ("moonSubLord", moon_kp["subLord"])):
        ruling.append({"role": label, "lord": lord})
    return {"cuspsPlacidus": cusps, "grahas": grahas,
            "rulingPlanetsAtBirth": ruling,
            "subSegmentCount": kp_segment_count(),
            "note": "249 sub-lords arise from sign-boundary splits of the "
                    "243 nakshatra subs; Placidus cusps sidereal."}


# ---------------- Dashas (Phase 2) ----------------
def _timeline(seq, start_lord_idx, balance_years, birth_utc, now_utc,
              year_days, cycles=2):
    periods, start, total = [], birth_utc, 0.0
    cycle_years = sum(y for _l, y in seq)
    i = 0
    while total < cycle_years * cycles and i < 60:
        lord, years = seq[(start_lord_idx + i) % len(seq)]
        dur = balance_years if i == 0 else float(years)
        end = start + timedelta(days=dur * year_days)
        periods.append({"lord": lord, "start": start.date().isoformat(),
                        "end": end.date().isoformat(),
                        "years": round(dur, 3)})
        total += dur
        start, i = end, i + 1
    current = None
    for p in periods:
        s = datetime.fromisoformat(p["start"]).replace(tzinfo=timezone.utc)
        e = datetime.fromisoformat(p["end"]).replace(tzinfo=timezone.utc)
        if s <= now_utc < e:
            current = p
            break
    return {"timeline": periods, "current": current}


ASHTOTTARI = [("Sun", 6), ("Moon", 15), ("Mars", 8), ("Mercury", 17),
              ("Saturn", 10), ("Jupiter", 19), ("Rahu", 12), ("Venus", 21)]
# nakshatra groups from Ardra (index 5): sizes per lord in sequence
ASHTOTTARI_GROUPS = [4, 3, 4, 3, 3, 3, 3, 4]
YOGINI = [("Mangala", "Moon", 1), ("Pingala", "Sun", 2),
          ("Dhanya", "Jupiter", 3), ("Bhramari", "Mars", 4),
          ("Bhadrika", "Mercury", 5), ("Ulka", "Saturn", 6),
          ("Siddha", "Venus", 7), ("Sankata", "Rahu", 8)]
SHODASHOTTARI = [("Sun", 11), ("Mars", 12), ("Jupiter", 13),
                 ("Saturn", 14), ("Ketu", 15), ("Moon", 16),
                 ("Mercury", 17), ("Venus", 18)]


def _nakshatra_frac(moon_lon):
    span = 360 / 27
    idx = int(_norm(moon_lon) // span)
    return idx, (_norm(moon_lon) % span) / span


def conditional_dashas(pos, lagna, birth_utc, now_utc, local_dt, year_days):
    moon_lon = pos["Moon"][0]
    idx, frac = _nakshatra_frac(moon_lon)
    # Ashtottari lord from nakshatra group counting from Ardra
    rel = (idx - 5) % 27
    acc, a_idx = 0, 0
    for i, size in enumerate(ASHTOTTARI_GROUPS):
        if rel < acc + size:
            a_idx = i
            break
        acc += size
    a_balance = ASHTOTTARI[a_idx][1] * (1 - frac)
    lagna_lord = LORDS[_sign(lagna)]
    rahu_house_from_lagna_lord = \
        (_sign(pos["Rahu"][0]) - _sign(pos[lagna_lord][0])) % 12 + 1 \
        if lagna_lord in pos else None
    ashtottari_applicable = rahu_house_from_lagna_lord in (1, 4, 5, 7, 9, 10)
    ashtottari = _timeline(ASHTOTTARI, a_idx, a_balance, birth_utc,
                           now_utc, year_days)
    ashtottari.update({
        "applicable": bool(ashtottari_applicable),
        "applicabilityRule": "Rahu in kendra/trikona from lagna lord "
                             "(one classical condition; schools vary)",
        "rahuHouseFromLagnaLord": rahu_house_from_lagna_lord,
        "totalYears": 108})
    # Yogini
    y_idx = (idx + 3) % 8
    y_seq = [(name, years) for name, _lord, years in YOGINI]
    yogini = _timeline(y_seq, y_idx, YOGINI[y_idx][2] * (1 - frac),
                       birth_utc, now_utc, year_days, cycles=3)
    yogini["lords"] = {name: lord for name, lord, _y in YOGINI}
    yogini["totalYears"] = 36
    if yogini["current"]:
        yogini["current"] = dict(yogini["current"])
        yogini["current"]["lord"] = yogini["lords"][yogini["current"]["lord"]]
        yogini["current"]["yogini"] = [n for n, l, _y in YOGINI
                                       if l == yogini["current"]["lord"]][0]
    # Shodashottari: applicable Krishna paksha + day, or Shukla + night
    elong = _norm(moon_lon - pos["Sun"][0])
    krishna = elong > 180
    is_day = 6 <= local_dt.hour < 18
    s_applicable = (krishna and is_day) or (not krishna and not is_day)
    s_idx = (idx - 7) % 8     # counting from Pushya (index 7), cyclic
    shodashottari = _timeline(SHODASHOTTARI, s_idx,
                              SHODASHOTTARI[s_idx][1] * (1 - frac),
                              birth_utc, now_utc, year_days)
    shodashottari.update({
        "applicable": bool(s_applicable),
        "applicabilityRule": "Krishna paksha birth by day or Shukla "
                             "paksha by night (clock-based day/night)",
        "paksha": "Krishna" if krishna else "Shukla",
        "totalYears": 116,
        "note": "Starting lord counted cyclically from Pushya; "
                "traditions vary."})
    return {"ashtottari": ashtottari, "yogini": yogini,
            "shodashottari": shodashottari}


def _sign_dasha_duration(sign, pos, reverse_count=False):
    lord = LORDS[sign]
    lord_sign = _sign(pos[lord][0]) if lord in pos else sign
    if lord_sign == sign:
        return 12
    if sign % 2 == 0:      # odd sign: count forward to lord
        return (lord_sign - sign) % 12
    return (sign - lord_sign) % 12   # even sign: count reverse


def jaimini_dashas(pos, lagna, birth_utc, now_utc, year_days):
    lagna_sign = _sign(lagna)
    forward = lagna_sign % 2 == 0
    order = [(lagna_sign + (i if forward else -i)) % 12 for i in range(12)]

    def build(duration_fn, cycles=2):
        periods, start = [], birth_utc
        for c in range(cycles):
            for sign in order:
                years = duration_fn(sign)
                end = start + timedelta(days=years * year_days)
                periods.append({"sign": SIGNS[sign], "signIndex": sign,
                                "lord": LORDS[sign],
                                "start": start.date().isoformat(),
                                "end": end.date().isoformat(),
                                "years": years})
                start = end
        current = None
        for p in periods:
            s = datetime.fromisoformat(p["start"]).replace(tzinfo=timezone.utc)
            e = datetime.fromisoformat(p["end"]).replace(tzinfo=timezone.utc)
            if s <= now_utc < e:
                current = p
                break
        return {"timeline": periods, "current": current}

    chara = build(lambda s: _sign_dasha_duration(s, pos))
    narayana = build(lambda s: _sign_dasha_duration(s, pos))
    sthira = build(lambda s: 7 if s in (0, 3, 6, 9) else
                   8 if s in (1, 4, 7, 10) else 9)
    note = ("Chara/Narayana durations count sign-to-lord (odd forward, "
            "even reverse; 12 if lord in sign); sequence direction from "
            "lagna parity; Sthira fixed 7/8/9 by sign type from lagna. "
            "Jaimini schools vary in sequence rules — simplified, labelled.")
    return {"chara": chara, "narayana": narayana, "sthira": sthira,
            "note": note}


def convergence_windows(vimshottari, jaimini, pos, lagna, now_utc):
    """Next ~10y overlaps: Jaimini sign = sign of Vimshottari lord or
    10th/9th/1st from lagna activated by both (sign-level check)."""
    lagna_sign = _sign(lagna)
    windows = []
    horizon = now_utc + timedelta(days=365.25 * 10)
    maha_periods = vimshottari.get("mahadashas", [])
    for system in ("chara", "narayana"):
        for jp in jaimini[system]["timeline"]:
            js = datetime.fromisoformat(jp["start"]).replace(tzinfo=timezone.utc)
            je = datetime.fromisoformat(jp["end"]).replace(tzinfo=timezone.utc)
            if je < now_utc or js > horizon:
                continue
            for mp in maha_periods:
                ms = datetime.fromisoformat(mp["start"]).replace(tzinfo=timezone.utc)
                me = datetime.fromisoformat(mp["end"]).replace(tzinfo=timezone.utc)
                start, end = max(js, ms, now_utc), min(je, me, horizon)
                if start >= end:
                    continue
                lord = mp["lord"]
                lord_sign = _sign(pos[lord][0]) if lord in pos else None
                house = (jp["signIndex"] - lagna_sign) % 12 + 1
                reasons = []
                if lord_sign == jp["signIndex"]:
                    reasons.append(f"{system} sign {jp['sign']} holds "
                                   f"Vimshottari lord {lord}")
                if house in (1, 9, 10) and lord_sign is not None and \
                        (lord_sign - lagna_sign) % 12 + 1 == house:
                    reasons.append(f"both activate house {house} from lagna")
                if reasons:
                    windows.append({
                        "system": system, "sign": jp["sign"],
                        "vimshottariLord": lord,
                        "start": start.date().isoformat(),
                        "end": end.date().isoformat(),
                        "reason": "; ".join(reasons)})
    windows.sort(key=lambda w: w["start"])
    return windows[:12]


KAKSHA_LORDS = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury",
                "Moon", "LagnaLord"]


def kaksha_transits(transit_pos, natal_pos, lagna, ashtaka):
    lagna_lord = LORDS[_sign(lagna)]
    natal_signs = {g: _sign(natal_pos[g][0]) for g in SEVEN}
    natal_signs["Lagna"] = _sign(lagna)
    out = {}
    for g in GRAHAS:
        lon = transit_pos[g][0]
        sign, deg = _sign(lon), lon % 30
        kaksha = int(deg // 3.75) + 1
        lord = KAKSHA_LORDS[kaksha - 1]
        lord_name = lagna_lord if lord == "LagnaLord" else lord
        bindu = None
        contributor_bindu = None
        if g in SEVEN:
            bindu = ashtaka["bhinna"][g][sign] > 0
            contributor = lord_name if lord_name in ASHTAKA[g] else "Lagna"
            houses = ASHTAKA[g].get(contributor, [])
            contributor_bindu = (sign - natal_signs[contributor]) % 12 + 1 in houses
        out[g] = {"sign": SIGNS[sign], "degreeInSign": round(deg, 3),
                  "kakshaIndex": kaksha, "kakshaLord": lord_name,
                  "binduInBhinna": bindu,
                  "kakshaLordContributesBindu": contributor_bindu,
                  "sarvaOfSign": ashtaka["sarva"][sign]}
    return out


# ---------------- Rectification scoring ----------------
EVENT_RULES = {
    "career": {"houses": [10, 6, 2, 11], "karakas": ["Saturn", "Sun", "Mercury"]},
    "foreign": {"houses": [9, 12, 3], "karakas": ["Rahu", "Jupiter"]},
    "marriage": {"houses": [7, 2, 11], "karakas": ["Venus", "Jupiter"]},
    "relationship": {"houses": [7, 5, 11], "karakas": ["Venus", "Moon"]},
    "wealth": {"houses": [2, 11, 5, 9], "karakas": ["Jupiter", "Venus"]},
    "education": {"houses": [4, 5, 9], "karakas": ["Mercury", "Jupiter"]},
    "health": {"houses": [1, 6, 8], "karakas": ["Mars", "Saturn"]},
    "loss": {"houses": [8, 12, 6], "karakas": ["Saturn", "Ketu"]},
    "spiritual": {"houses": [9, 12, 5], "karakas": ["Jupiter", "Ketu"]},
    "general": {"houses": [1, 9, 10], "karakas": ["Sun", "Moon"]},
}


def score_candidate(pos, lagna, dasha_lords_at_events, transit_signs_at_events,
                    events):
    """Score one candidate birth moment against dated events.

    dasha_lords_at_events / transit_signs_at_events: per-event dicts
    precomputed by caller (dasha depends on candidate Moon).
    """
    lagna_sign = _sign(lagna)
    total, evidence = 0.0, []
    for i, ev in enumerate(events):
        rule = EVENT_RULES.get(str(ev.get("type") or "general").lower(),
                               EVENT_RULES["general"])
        houses, karakas = rule["houses"], rule["karakas"]
        score, why = 0.0, []
        for level, lord in dasha_lords_at_events[i].items():
            if lord in karakas:
                score += 2
                why.append(f"{level} lord {lord} is a karaka")
            if lord in pos:
                lord_house = (_sign(pos[lord][0]) - lagna_sign) % 12 + 1
                if lord_house in houses:
                    score += 2
                    why.append(f"{level} lord {lord} occupies house "
                               f"{lord_house}")
                owned = [h for h in houses
                         if LORDS[(lagna_sign + h - 1) % 12] == lord]
                if owned:
                    score += 1.5
                    why.append(f"{level} lord {lord} owns house(s) {owned}")
        for g, sign in transit_signs_at_events[i].items():
            house = (sign - lagna_sign) % 12 + 1
            if g in karakas and house in houses:
                score += 1
                why.append(f"transit {g} in house {house}")
        # divisional lagna lords matching dasha lords
        for div in (9, 10, 60):
            d_lagna_sign = divisional(lagna, div)[0]
            if LORDS[d_lagna_sign] in dasha_lords_at_events[i].values():
                score += 0.5
                why.append(f"D{div} lagna lord {LORDS[d_lagna_sign]} "
                           f"is a dasha lord")
        total += score
        evidence.append({"date": ev.get("date"), "type": ev.get("type"),
                         "label": ev.get("label"), "score": round(score, 2),
                         "evidence": why})
    return round(total, 2), evidence
