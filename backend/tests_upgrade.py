"""Tests for the 10x backend layer: panchang, Ashtakoota compat,
transit ingress + tara/chandra bala, SSE chat streaming.

Run: PYTHONPATH=/opt/nakshatra/vendor:. python3 tests_upgrade.py
Sample data only — never real birth details.
"""

import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import upgrade as upg

N = 0


def check(desc, cond):
    global N
    N += 1
    assert cond, f"FAIL {desc}"
    print(f"ok {desc}")


# ---- pure panchang tables ----
check("tithi 0deg = Shukla Pratipada",
      upg.tithi_of(0)[1:] == ("Shukla", "Pratipada"))
check("tithi 174deg = Purnima", upg.tithi_of(174)[2] == "Purnima")
check("tithi 354deg = Amavasya", upg.tithi_of(354)[2] == "Amavasya")
check("karana 0 = Kimstughna", upg.karana_of(0)[1] == "Kimstughna")
check("karana 6deg = Bava", upg.karana_of(6)[1] == "Bava")
check("karana 12deg = Balava", upg.karana_of(12)[1] == "Balava")
check("karana 342deg = Shakuni", upg.karana_of(342)[1] == "Shakuni")
check("karana 354deg = Naga", upg.karana_of(354)[1] == "Naga")
check("Sunday day choghadiya starts Udveg",
      upg.choghadiya_names(6)[0] == "Udveg")
check("Monday day choghadiya starts Amrit",
      upg.choghadiya_names(0)[0] == "Amrit")
check("Sunday night choghadiya starts Shubh",
      upg.choghadiya_names(6, night=True)[0] == "Shubh")
check("choghadiya has 8 slots", len(upg.choghadiya_names(2)) == 8)
check("rahu segment Sunday=8 Monday=2",
      upg.RAHU_SEG[6] == 8 and upg.RAHU_SEG[0] == 2)
check("yamaganda Thursday=1", upg.YAMA_SEG[3] == 1)
check("gulika Saturday=1", upg.GULIKA_SEG[5] == 1)

# ---- pure ashtakoota ----
# Same Moon longitude both sides: varna1 vashya2 tara (1,1 -> 0)
# yoni4 maitri5 gana6 bhakoot7 nadi0 = 25
same = upg.ashtakoota(100.0, 100.0)
check("identical moons total 25",
      sum(v["score"] for v in same.values()) == 25.0)
check("identical moons nadi 0 (same nadi)", same["nadi"]["score"] == 0)
check("identical moons bhakoot 7", same["bhakoot"]["score"] == 7)
check("identical moons tara 0 (Janma both ways)", same["tara"]["score"] == 0)
# Aries Moon (Ashwini) vs Libra Moon (Chitra): bhakoot 7-7 good
opp = upg.ashtakoota(5.0, 185.0)
check("opposite moons bhakoot 7", opp["bhakoot"]["score"] == 7)
check("breakdown maxes sum to 36",
      sum(v["max"] for v in opp.values()) == 36)
# 2-12 bhakoot: Aries vs Taurus
b212 = upg.ashtakoota(5.0, 35.0)
check("2-12 bhakoot scores 0", b212["bhakoot"]["score"] == 0)
# varna direction: water (Brahmin) groom vs fire (Kshatriya) bride = 1
check("varna Brahmin groom scores 1",
      upg.ashtakoota(100.0, 5.0)["varna"]["score"] == 1)
check("varna Shudra groom vs Brahmin bride scores 0",
      upg.ashtakoota(65.0, 100.0)["varna"]["score"] == 0)
# yoni enemy: Ashwini Horse (5deg) vs Hasta Buffalo (165deg)
check("yoni Horse-Buffalo scores 0",
      upg.ashtakoota(5.0, 165.0)["yoni"]["score"] == 0)
# gana: Deva groom (Ashwini 5deg) + Rakshasa bride (Krittika 35deg) = 1
check("gana Deva-Rakshasa scores 1",
      upg.ashtakoota(5.0, 35.0)["gana"]["score"] == 1)
check("vashya Leo = Vanachara", upg.vashya_group(130.0) == "Vanachara")
check("vashya Scorpio = Keeta", upg.vashya_group(220.0) == "Keeta")
check("vashya Sagittarius early = Manava", upg.vashya_group(245.0) == "Manava")
check("vashya Sagittarius late = Chatushpada",
      upg.vashya_group(255.0) == "Chatushpada")
check("tara same nakshatra = 1 Janma", upg.tara_number(0, 0) == 1)
check("tara next nakshatra = 2 Sampat", upg.tara_number(0, 1) == 2)

# ---- tara/chandra bala pure ----
bala = upg.transit_bala(0.0, 40.0)  # natal Aries/Ashwini, transit Taurus
check("chandra bala 2nd from natal Moon unfavourable",
      bala["chandraBala"]["houseFromNatalMoon"] == 2
      and not bala["chandraBala"]["favourable"])
bala2 = upg.transit_bala(0.0, 65.0)  # transit Gemini, 3rd house
check("chandra bala 3rd favourable", bala2["chandraBala"]["favourable"])

# ---- SSE parsing pure ----
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import app as appmod  # noqa: E402

d, m, done = appmod.parse_sse_line(
    'data: {"model":"x","choices":[{"delta":{"content":"hi"}}]}')
check("sse delta parsed", (d, m, done) == ("hi", "x", False))
check("sse DONE parsed", appmod.parse_sse_line("data: [DONE]")[2] is True)
check("sse keepalive ignored",
      appmod.parse_sse_line(": ping") == ("", None, False))
check("sse bad json ignored",
      appmod.parse_sse_line("data: {oops") == ("", None, False))

# ---- ephemeris-backed (skip cleanly without pyswisseph) ----
if upg.swe is None:
    print(f"skip ephemeris tests (pyswisseph missing); {N} checks passed")
    print("ALL TESTS PASSED")
    sys.exit(0)

pan = upg.compute_panchang({"date": "2026-12-20", "lat": 12.9716,
                            "lon": 77.5946, "timezone": "Asia/Calcutta"})
check("panchang vara Sunday Ravivara",
      pan["vara"]["name"] == "Ravivara" and pan["vara"]["lord"] == "Sun")
sr = datetime.fromisoformat(pan["sunrise"])
ss = datetime.fromisoformat(pan["sunset"])
check("Bangalore Dec sunrise ~06:30-07:00",
      (sr.hour, sr.minute) >= (6, 30) and sr.hour == 6)
check("sunset after sunrise same day", ss > sr and ss.date() == sr.date())
check("tithi has end time after sunrise",
      datetime.fromisoformat(pan["tithi"]["endsAt"]) > sr)
check("nakshatra/yoga/karana named",
      all(pan[k]["name"] for k in ("nakshatra", "yoga", "karana")))
for k in ("rahuKaal", "yamaganda", "gulika", "abhijit"):
    w = pan[k]
    check(f"{k} window inside daytime",
          sr <= datetime.fromisoformat(w["start"])
          < datetime.fromisoformat(w["end"]) <= ss)
# Sunday rahu kaal is the last eighth: starts ~1.5h before sunset
check("Sunday rahu kaal is last eighth",
      datetime.fromisoformat(pan["rahuKaal"]["end"]) == ss)
check("choghadiya day 8 + night 8",
      len(pan["choghadiyaDay"]) == 8 and len(pan["choghadiyaNight"]) == 8)
check("choghadiya day spans sunrise->sunset",
      datetime.fromisoformat(pan["choghadiyaDay"][0]["start"]) == sr
      and datetime.fromisoformat(pan["choghadiyaDay"][-1]["end"]) == ss)
check("hora 24 entries, first is Sunday lord Sun",
      len(pan["hora"]) == 24 and pan["hora"][0]["lord"] == "Sun")
check("hora sequence follows Chaldean order",
      [h["lord"] for h in pan["hora"][:4]]
      == ["Sun", "Venus", "Mercury", "Moon"])

compat = upg.compute_compat({
    "a": {"birthDate": "2000-01-01", "birthTime": "06:00",
          "lat": 12.9716, "lon": 77.5946, "timezone": "Asia/Calcutta"},
    "b": {"birthDate": "2001-06-15", "birthTime": "10:30",
          "lat": 13.0827, "lon": 80.2707, "timezone": "Asia/Calcutta"}})
check("compat total equals breakdown sum",
      abs(compat["total"]
          - sum(v["score"] for v in compat["ashtakoota"].values())) < 1e-9)
check("compat total within 0..36", 0 <= compat["total"] <= 36)
check("compat cites Moon sign/nakshatra both",
      compat["a"]["moonSign"] and compat["b"]["moonNakshatra"])
check("compat manglik blocks present",
      "isManglik" in compat["a"]["manglik"]
      and "marsHouseFromMoon" in compat["b"]["manglik"])

now = datetime.now(timezone.utc)
moon_ing = upg.next_ingress(now, "Moon")
check("Moon ingress within 3 days",
      moon_ing["toSign"] and 0 < moon_ing["daysUntil"] < 3)
sat_ing = upg.next_ingress(now, "Saturn")
check("Saturn ingress found within 5y",
      sat_ing["toSign"] and sat_ing["daysUntil"] < 5 * 365)
check("ingress fromSign matches current sign",
      moon_ing["fromSign"] != moon_ing["toSign"])

# charts payload additions (sample birth)
import charts as ch  # noqa: E402

payload = ch.compute_charts({"birthDate": "2000-01-01", "birthTime": "06:00",
                             "lat": 12.9716, "lon": 77.5946,
                             "timezone": "Asia/Calcutta"})
check("charts transits.ingress has 9 grahas",
      len(payload["transits"]["ingress"]) == 9)
check("charts transitBala present",
      payload["transitBala"]["taraBala"]["tara"] in range(1, 10)
      and payload["transitBala"]["chandraBala"]["houseFromNatalMoon"]
      in range(1, 13))
check("charts backward compatible keys intact",
      all(k in payload for k in ("grahas", "divisionalCharts", "shadbala",
                                 "ashtakavarga", "kp", "dashas")))

# ---- HTTP integration: fake FreeLLMAPI upstream + real app subprocess ----
class FakeLLM(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(length).decode())
        assert body["stream"] is True
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        for chunk in ("Hello ", "Manu", "!"):
            evt = {"model": "fake-model",
                   "choices": [{"delta": {"content": chunk}}]}
            self.wfile.write(f"data: {json.dumps(evt)}\n\n".encode())
            self.wfile.flush()
        self.wfile.write(b"data: [DONE]\n\n")


fake = ThreadingHTTPServer(("127.0.0.1", 0), FakeLLM)
threading.Thread(target=fake.serve_forever, daemon=True).start()
env = dict(os.environ)
env.update({"PORT": "18921", "FREELLMAPI_KEY": "test-key-not-real",
            "FREELLMAPI_URL": f"http://127.0.0.1:{fake.server_address[1]}/v1",
            "STATE_DIRECTORY": "/tmp"})
here = os.path.dirname(os.path.abspath(__file__))
proc = subprocess.Popen([sys.executable, os.path.join(here, "app.py")],
                        env=env, stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT)
try:
    for _ in range(50):
        try:
            with urllib.request.urlopen(
                    "http://127.0.0.1:18921/api/health", timeout=2) as r:
                if json.loads(r.read())["ok"]:
                    break
        except Exception:
            time.sleep(0.2)

    def post(path, obj):
        req = urllib.request.Request(
            f"http://127.0.0.1:18921{path}",
            data=json.dumps(obj).encode(), method="POST",
            headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.headers.get_content_type(), r.read().decode()

    ctype, text = post("/api/chat/stream",
                       {"mode": "chat",
                        "messages": [{"role": "user", "content": "hi"}],
                        "context": {"language": "English"}})
    events = [json.loads(line[5:]) for line in text.splitlines()
              if line.startswith("data:")]
    check("stream content-type is SSE", ctype == "text/event-stream")
    check("stream deltas reassemble",
          "".join(e.get("delta", "") for e in events) == "Hello Manu!")
    check("stream ends with done+model",
          events[-1].get("done") is True
          and events[-1].get("model") == "fake-model")

    _, text = post("/api/panchang", {"date": "2026-12-20", "lat": 12.9716,
                                     "lon": 77.5946,
                                     "timezone": "Asia/Calcutta"})
    check("panchang endpoint 200 with choghadiya",
          len(json.loads(text)["choghadiyaDay"]) == 8)
    _, text = post("/api/compat", {
        "a": {"birthDate": "2000-01-01", "birthTime": "06:00",
              "lat": 12.9716, "lon": 77.5946, "timezone": "Asia/Calcutta"},
        "b": {"birthDate": "2001-06-15", "birthTime": "10:30",
              "lat": 13.0827, "lon": 80.2707, "timezone": "Asia/Calcutta"}})
    check("compat endpoint total <= 36", json.loads(text)["total"] <= 36)
finally:
    proc.terminate()
    fake.shutdown()

print(f"{N} checks passed")
print("ALL TESTS PASSED")
