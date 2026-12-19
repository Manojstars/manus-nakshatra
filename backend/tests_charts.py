"""Unit tests for divisional formulas + a Swiss Ephemeris sanity check.

Run: PYTHONPATH=/opt/nakshatra/vendor:. python3 tests_charts.py
Known-example expectations are standard Parashara rules.
"""

from charts import SIGNS, divisional, nakshatra


def sign(lon, div):
    return SIGNS[divisional(lon, div)[0]]


def check(desc, got, want):
    assert got == want, f"{desc}: got {got}, want {want}"
    print(f"ok {desc} = {got}")


# D9 Navamsa starts by element: fire Aries, earth Capricorn, air Libra, water Cancer
check("D9 Aries 0", sign(0, 9), "Aries")
check("D9 Taurus 0", sign(30, 9), "Capricorn")
check("D9 Gemini 0", sign(60, 9), "Libra")
check("D9 Cancer 0", sign(90, 9), "Cancer")
check("D9 Leo 15 (fixed, 5th navamsa from Aries)", sign(135, 9), "Leo")
check("D9 Pisces 29", sign(359, 9), "Pisces")
# D2 Hora
check("D2 Aries 10", sign(10, 2), "Leo")
check("D2 Aries 20", sign(20, 2), "Cancer")
check("D2 Taurus 10", sign(40, 2), "Cancer")
check("D2 Taurus 20", sign(50, 2), "Leo")
# D3 Drekkana
check("D3 Aries 5", sign(5, 3), "Aries")
check("D3 Aries 15", sign(15, 3), "Leo")
check("D3 Aries 25", sign(25, 3), "Sagittarius")
# D4 Chaturthamsa
check("D4 Taurus 20 (3rd quarter, 7th from)", sign(50, 4), "Scorpio")
# D7 Saptamsa: odd from same, even from 7th
check("D7 Aries 1", sign(1, 7), "Aries")
check("D7 Taurus 1", sign(31, 7), "Scorpio")
# D10 Dashamsa: odd from same, even from 9th
check("D10 Aries 1", sign(1, 10), "Aries")
check("D10 Taurus 1", sign(31, 10), "Capricorn")
# D12 Dwadasamsa from same sign
check("D12 Gemini 3 (2nd division)", sign(63, 12), "Cancer")
# D16: movable Aries, fixed Leo, dual Sagittarius
check("D16 Aries 0", sign(0, 16), "Aries")
check("D16 Taurus 0", sign(30, 16), "Leo")
check("D16 Gemini 0", sign(60, 16), "Sagittarius")
# D20: movable Aries, fixed Sagittarius, dual Leo
check("D20 Taurus 0", sign(30, 20), "Sagittarius")
check("D20 Gemini 0", sign(60, 20), "Leo")
# D24: odd Leo, even Cancer
check("D24 Aries 0", sign(0, 24), "Leo")
check("D24 Taurus 0", sign(30, 24), "Cancer")
# D27 by element: fire Aries, earth Cancer, air Libra, water Capricorn
check("D27 Taurus 0", sign(30, 27), "Cancer")
check("D27 Cancer 0", sign(90, 27), "Capricorn")
# D30 Trimsamsa unequal parts
check("D30 Aries 3", sign(3, 30), "Aries")
check("D30 Aries 7", sign(7, 30), "Aquarius")
check("D30 Aries 15", sign(15, 30), "Sagittarius")
check("D30 Aries 22", sign(22, 30), "Gemini")
check("D30 Aries 27", sign(27, 30), "Libra")
check("D30 Taurus 3", sign(33, 30), "Taurus")
check("D30 Taurus 8", sign(38, 30), "Virgo")
check("D30 Taurus 16", sign(46, 30), "Pisces")
check("D30 Taurus 22", sign(52, 30), "Capricorn")
check("D30 Taurus 27", sign(57, 30), "Scorpio")
# D40: odd Aries, even Libra. D45: movable Aries, fixed Leo, dual Sagittarius
check("D40 Taurus 0", sign(30, 40), "Libra")
check("D45 Taurus 0", sign(30, 45), "Leo")
check("D45 Gemini 0", sign(60, 45), "Sagittarius")
# D60 from same sign, 0.5-degree divisions; boundary distance flags
check("D60 Aries 0.4", sign(0.4, 60), "Aries")
check("D60 Aries 0.6", sign(0.6, 60), "Taurus")
_s, _d, dist = divisional(0.4, 60)
assert abs(dist - 0.1) < 1e-9 and dist < 0.5, dist
print("ok D60 boundary distance at 0.4deg =", round(dist, 3), "(time-sensitive)")
_s, _d, dist = divisional(15.0, 9)
assert dist > 0.5, dist
print("ok D9 mid-division boundary distance =", round(dist, 3))
# Nakshatra/pada
check("nakshatra 0deg", nakshatra(0)[:2], ("Ashwini", 1))
check("nakshatra 240.7deg", nakshatra(240.7)[:2], ("Mula", 1))

# Swiss Ephemeris sanity: Sun tropical longitude at J2000.0 is ~280.37 deg
try:
    import swisseph as swe
    (lng, *_), _ = swe.calc_ut(2451545.0, swe.SUN)
    assert abs(lng - 280.37) < 0.05, lng
    print(f"ok Swiss Ephemeris {swe.version} Sun J2000 tropical = {lng:.3f}")
except ImportError:
    print("skip Swiss Ephemeris check (pyswisseph not installed here)")

print("ALL TESTS PASSED")
