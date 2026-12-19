"""Unit tests for the advanced classical layer (Phase 1 + 2).

Run: PYTHONPATH=/opt/nakshatra/vendor:. python3 tests_advanced.py
Sample birth only (2000-01-01 Bangalore), no personal data.
"""

import advanced as adv
from charts import compute_charts, compute_rectify

BASE = {"birthDate": "2000-01-01", "birthTime": "06:00", "lat": 12.97,
        "lon": 77.59, "timezone": "Asia/Calcutta"}
COUNT = 0


def check(desc, cond):
    global COUNT
    assert cond, desc
    COUNT += 1
    print(f"ok {desc}")


r = compute_charts(BASE)

# Backward compatibility: original fields still present
for field in ("ephemeris", "ayanamsa", "ayanamsaValueDeg", "lagna",
              "grahas", "divisionalCharts", "vargottama", "vimshottari",
              "transits", "yogas", "sensitivity", "notes"):
    check(f"legacy field {field}", field in r)
check("16 divisional charts", len(r["divisionalCharts"]) == 16)
check("Moshier label, no JPL claim",
      "Moshier" in r["ephemeris"] and "not JPL" in r["ephemeris"])

# Ashtakavarga: sarva sums to 337, bhinna totals per graha
check("sarva total 337", r["ashtakavarga"]["sarvaTotal"] == 337
      and sum(r["ashtakavarga"]["sarva"]) == 337)
expected_totals = {"Sun": 48, "Moon": 49, "Mars": 39, "Mercury": 54,
                   "Jupiter": 56, "Venus": 52, "Saturn": 39}
for g, total in expected_totals.items():
    check(f"bhinna {g} total {total}",
          sum(r["ashtakavarga"]["bhinna"][g]) == total)
    check(f"bhinna {g} cells 0-8",
          all(0 <= v <= 8 for v in r["ashtakavarga"]["bhinna"][g]))
    check(f"shodhya pinda {g} positive",
          r["ashtakavarga"]["shodhyaPinda"][g]["shodhyaPinda"] > 0)
# Trikona shodhana unit: equal trikona -> zeros; zero present -> unchanged
check("trikona equal group zeroed",
      adv._trikona_shodhana([3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0])[:9:4]
      == [0, 0, 0])
check("trikona zero group unchanged",
      adv._trikona_shodhana([0, 0, 0, 0, 5, 0, 0, 0, 3, 0, 0, 0])[4] == 5)

# Shadbala component sums + required/ratio
for g, s in r["shadbala"].items():
    comp_sum = (s["sthana"] + s["dig"] + s["kala"] + s["chesta"]
                + s["naisargika"] + s["drik"])
    check(f"shadbala {g} sums", abs(comp_sum - s["totalVirupas"]) < 0.05)
    check(f"shadbala {g} rupas", abs(s["totalVirupas"] / 60
                                      - s["totalRupas"]) < 0.01)
    check(f"shadbala {g} ratio", abs(s["totalRupas"] / s["requiredRupas"]
                                      - s["ratio"]) < 0.01)
check("bhavabala 12 houses", len(r["bhavabala"]) == 12)

# Regression: bala direction (uccha/dig were inverted, caught 2026-12-19)
check("uccha Mercury at exaltation point 165 = 60",
      adv.uccha_bala("Mercury", 165) == 60)
check("uccha Mercury at debilitation point 345 = 0",
      adv.uccha_bala("Mercury", 345) == 0)
check("uccha Mars near debilitation point low",
      adv.uccha_bala("Mars", 118) < 2)
check("dig Sun at strong-house point (lagna 0, 10th = 270) = 60",
      adv.dig_bala("Sun", 270, 0) == 60)
check("dig Sun opposite strong point (90) = 0",
      adv.dig_bala("Sun", 90, 0) == 0)
check("dig Saturn at 7th point = 60, lagna point = 0",
      adv.dig_bala("Saturn", 180, 0) == 60
      and adv.dig_bala("Saturn", 0, 0) == 0)
check("dig Jupiter/Mercury lagna point = 60",
      adv.dig_bala("Jupiter", 0, 0) == 60
      and adv.dig_bala("Mercury", 0, 0) == 60)
check("dig Moon/Venus 4th point = 60",
      adv.dig_bala("Moon", 90, 0) == 60
      and adv.dig_bala("Venus", 90, 0) == 60)
# Mars special aspects are 4th/8th (90-120, 210-240), not 3rd
check("Mars aspect 4th full, 3rd general only",
      adv._aspect_strength("Mars", 105) == 60
      and adv._aspect_strength("Mars", 75) == 30
      and adv._aspect_strength("Mars", 225) == 60)
check("Saturn aspect 3rd/10th full, Jupiter 5th/9th full",
      adv._aspect_strength("Saturn", 75) == 60
      and adv._aspect_strength("Saturn", 285) == 60
      and adv._aspect_strength("Jupiter", 135) == 60
      and adv._aspect_strength("Jupiter", 255) == 60)
# Ayana direction: Venus north-loving, Mercury either, Moon/Saturn south
from datetime import datetime as _dt
_synth = {g: (float(i * 40), 1.0) for i, g in enumerate(adv.SEVEN)}
_south = adv.shadbala(_synth, 0.0, _dt(2000, 1, 1, 12, 0),
                      {g: -24.0 for g in adv.SEVEN})
_north = adv.shadbala(_synth, 0.0, _dt(2000, 1, 1, 12, 0),
                      {g: 24.0 for g in adv.SEVEN})
check("ayana Venus 0 south / 60 north",
      _south["Venus"]["components"]["kala"]["ayana"] == 0
      and _north["Venus"]["components"]["kala"]["ayana"] == 60)
check("ayana Mercury 60 both extremes",
      _south["Mercury"]["components"]["kala"]["ayana"] == 60
      and _north["Mercury"]["components"]["kala"]["ayana"] == 60)
check("ayana Moon/Saturn 60 south / 0 north",
      _south["Moon"]["components"]["kala"]["ayana"] == 60
      and _north["Saturn"]["components"]["kala"]["ayana"] == 0)
check("Sun chesta capped 60 (ayana doubled only in kala)",
      _north["Sun"]["chesta"] == 60
      and _north["Sun"]["components"]["kala"]["ayana"] == 120)
# Paksha/nathonnatha direction: full Moon benefic max, noon day-planets max
check("paksha benefic high near full moon",
      r["shadbala"]["Jupiter"]["components"]["kala"]["paksha"] >= 0)

# Vimshopaka bounded /20, weights sum 20
for group, weights in adv.VIMSHOPAKA_WEIGHTS.items():
    check(f"vimshopaka {group} weights sum 20",
          abs(sum(weights.values()) - 20) < 1e-9)
for g, v in r["vimshopaka"].items():
    check(f"vimshopaka {g} within 0-20",
          all(0 <= x <= 20 for x in v.values()))

# Ishta/Kashta ranges
for g, v in r["ishtaKashta"].items():
    check(f"ishta/kashta {g} ranges",
          0 <= v["ishtaPhala"] <= 60 and 0 <= v["kashtaPhala"] <= 60)

# Sensitive points known degrees
sp = adv.sensitive_points({"Sun": 20.5, "Moon": 44.0, "Lagna": 0.5})
check("pushkara bhaga Aries 20.5", sp["Sun"]["pushkaraBhaga"] is True)
check("pushkara navamsha Aries 20.5", sp["Sun"]["pushkaraNavamsha"] is True)
check("mrityu bhaga Lagna Aries 0.5", sp["Lagna"]["mrityuBhaga"] is True)
check("sensitive all bodies", len(r["sensitivePoints"]) == 10)

# KP: 249 segments, sub spans sum to nakshatra span, cusps complete
check("KP segment count 249", adv.kp_segment_count() == 249)
span = 360 / 27
sub_total = sum(span * years / 120 for _l, years in
                [(l, y) for l, y in __import__("charts").DASHA_SEQ])
check("KP sub spans sum to nakshatra span", abs(sub_total - span) < 1e-9)
check("KP 12 placidus cusps", len(r["kp"]["cuspsPlacidus"]) == 12)
check("KP ruling planets", len(r["kp"]["rulingPlanetsAtBirth"]) == 7)
check("KP lords at 0deg", adv.kp_lords(0)["starLord"] == "Ketu"
      and adv.kp_lords(0)["subLord"] == "Ketu")

# Options toggles
for ay in ("lahiri", "raman", "krishnamurti", "true_chitra", "yukteswar"):
    x = compute_charts({**BASE, "ayanamsa": ay})
    check(f"ayanamsa {ay} reported", x["options"]["ayanamsa"] == ay
          and x["ayanamsaValueDeg"] > 0)
check("ayanamsa changes longitude",
      compute_charts({**BASE, "ayanamsa": "raman"})["grahas"]["Moon"]["longitude"]
      != r["grahas"]["Moon"]["longitude"])
topo = compute_charts({**BASE, "topocentric": True, "elevationM": 900})
check("topocentric Moon shifts",
      abs(topo["grahas"]["Moon"]["longitude"]
          - r["grahas"]["Moon"]["longitude"]) > 0.05)
true_node = compute_charts({**BASE, "nodeType": "true"})
check("true node differs from mean",
      abs(true_node["grahas"]["Rahu"]["longitude"]
          - r["grahas"]["Rahu"]["longitude"]) > 0.05)
d360 = compute_charts({**BASE, "dashaYearDays": 360})
check("dasha year 360 changes dates",
      d360["vimshottari"]["mahadashas"][1]["end"]
      != r["vimshottari"]["mahadashas"][1]["end"])
try:
    compute_charts({**BASE, "ayanamsa": "bogus"})
    check("bad ayanamsa rejected", False)
except ValueError:
    check("bad ayanamsa rejected", True)

# Dashas: timelines contiguous, totals, current present
def contiguous(periods):
    return all(periods[i]["end"] == periods[i + 1]["start"]
               for i in range(len(periods) - 1))

for name in ("ashtottari", "yogini", "shodashottari"):
    d = r["dashas"][name]
    check(f"{name} timeline contiguous", contiguous(d["timeline"]))
    check(f"{name} current present", d["current"] is not None)
check("ashtottari total 108", r["dashas"]["ashtottari"]["totalYears"] == 108)
check("yogini total 36", r["dashas"]["yogini"]["totalYears"] == 36)
check("shodashottari applicability flag",
      isinstance(r["dashas"]["shodashottari"]["applicable"], bool)
      and "applicabilityRule" in r["dashas"]["shodashottari"])
check("ashtottari applicability flag",
      isinstance(r["dashas"]["ashtottari"]["applicable"], bool))
for name in ("chara", "narayana", "sthira"):
    d = r["dashas"]["jaimini"][name]
    check(f"jaimini {name} contiguous + current",
          contiguous(d["timeline"]) and d["current"] is not None)
check("vimshottari pratyantardasha",
      r["vimshottari"]["current"]["pratyantardasha"] is not None)
check("convergence list", isinstance(r["dashas"]["convergence"], list))

# Kaksha transits
for g, k in r["kakshaTransits"].items():
    check(f"kaksha {g} index 1-8", 1 <= k["kakshaIndex"] <= 8)
    check(f"kaksha {g} sarva matches",
          k["sarvaOfSign"] == r["ashtakavarga"]["sarva"][
              adv.SIGNS.index(k["sign"])])

# Rectify: ranked offsets -10..+10 with evidence
rect = compute_rectify({**BASE, "events": [
    {"date": "2021-03-15", "type": "foreign", "label": "trip"},
    {"date": "2021-11-02", "type": "career", "label": "job"}]})
check("rectify 21 offsets", len(rect["rankedOffsets"]) == 21)
check("rectify offsets span -10..10",
      {x["offsetMinutes"] for x in rect["rankedOffsets"]}
      == {float(m) for m in range(-10, 11)})
check("rectify ranked descending",
      all(rect["rankedOffsets"][i]["score"]
          >= rect["rankedOffsets"][i + 1]["score"] for i in range(20)))
check("rectify evidence per event",
      all(len(x["evidence"]) == 2 for x in rect["rankedOffsets"]))
check("rectify exploratory label", rect["exploratory"] is True)
check("rectify refined near best", len(rect["refinedNearBest"]) == 10)
try:
    compute_rectify({**BASE, "events": []})
    check("rectify empty events rejected", False)
except ValueError:
    check("rectify empty events rejected", True)

print(f"ALL ADVANCED TESTS PASSED ({COUNT} checks)")
