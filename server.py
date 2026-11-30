#!/usr/bin/env python3
"""PROJECT OVERWATCH local ADS-B aggregator. Python 3.10+, stdlib only."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import json, time, math, os

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
UA = "ProjectOverwatch/1.0 (personal aviation situational-awareness PWA)"
TIMEOUT = 7

def get_json(url):
    req = Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urlopen(req, timeout=TIMEOUT) as r:
        return json.loads(r.read().decode("utf-8"))

def normalize(data, source):
    # ADSBx/readsb-compatible aircraft response
    now = int(time.time())
    aircraft = (data.get("aircraft") or data.get("ac") or []) if isinstance(data, dict) else []
    out = []
    for a in aircraft:
        lat, lon = a.get("lat"), a.get("lon")
        if lat is None or lon is None:
            continue
        seen = a.get("seen_pos", a.get("seen", None))
        age = float(seen) if seen is not None else None
        out.append({
            "hex": str(a.get("hex", "")).lower(),
            "flight": (a.get("flight") or "").strip(),
            "lat": lat, "lon": lon,
            "alt_baro": a.get("alt_baro"),
            "alt_geom": a.get("alt_geom"),
            "gs": a.get("gs"), "track": a.get("track"),
            "baro_rate": a.get("baro_rate"),
            "squawk": a.get("squawk"),
            "category": a.get("category"),
            "registration": a.get("r"), "type": a.get("t"),
            "military": bool(a.get("dbFlags", 0) & 1) or bool(a.get("mil")),
            "seen_pos": age, "source": source,
            "observed_at": now
        })
    return out

def query_sources(lat, lon, radius):
    radius = max(10, min(250, float(radius)))
    lat, lon = max(-85, min(85, float(lat))), ((float(lon)+180)%360)-180
    endpoints = {
        "airplanes.live": f"https://api.airplanes.live/v2/point/{lat:.4f}/{lon:.4f}/{radius:.0f}",
        "adsb.lol": f"https://api.adsb.lol/v2/lat/{lat:.4f}/lon/{lon:.4f}/dist/{radius:.0f}",
        "adsb.fi": f"https://opendata.adsb.fi/api/v3/lat/{lat:.4f}/lon/{lon:.4f}/dist/{radius:.0f}",
    }
    results, errors = [], {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(get_json, u): name for name, u in endpoints.items()}
        for f in as_completed(futures):
            name = futures[f]
            try:
                results.extend(normalize(f.result(), name))
            except Exception as e:
                errors[name] = str(e)[:180]
    # Merge on ICAO hex; choose the record with the freshest position age.
    merged = {}
    for a in results:
        key = a["hex"] or f'{a["lat"]:.4f}:{a["lon"]:.4f}:{a["flight"]}'
        prev = merged.get(key)
        age = a["seen_pos"] if a["seen_pos"] is not None else 9999
        prev_age = prev["seen_pos"] if prev and prev["seen_pos"] is not None else 9999
        if prev is None or age < prev_age:
            merged[key] = a
        elif prev:
            # Fill blank metadata from another source without replacing position.
            for k in ("flight","registration","type","squawk","alt_geom","category"):
                if not prev.get(k) and a.get(k): prev[k] = a[k]
            prev["military"] = prev["military"] or a["military"]
            prev["sources"] = sorted(set(prev.get("sources", [prev["source"]]) + [a["source"]]))
        if key in merged:
            merged[key].setdefault("sources", [merged[key]["source"]])
    return {"aircraft": list(merged.values()), "sources": {
        "queried": list(endpoints.keys()), "errors": errors,
        "fetched_at": int(time.time()), "radius_nm": radius
    }}

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/aircraft":
            q = parse_qs(parsed.query)
            try:
                lat = float(q.get("lat", ["0"])[0])
                lon = float(q.get("lon", ["0"])[0])
                radius = float(q.get("radius", ["250"])[0])
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    raise ValueError("Invalid map centre")
                payload = query_sources(lat, lon, radius)
                body = json.dumps(payload).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except Exception as e:
                body = json.dumps({"error": str(e)}).encode()
                self.send_response(502)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            return
        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"PROJECT OVERWATCH running at http://localhost:{port}")
    print("Keep this terminal open. Press Ctrl+C to stop.")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
