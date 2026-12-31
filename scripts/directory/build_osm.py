"""Adds OpenStreetMap places that the Overture files do not already have.

  python scripts/directory/build_osm.py            (run after build_overture.py)

Writes apps/api/data/directory/<city>.osm.json. OpenStreetMap data is under the ODbL (share-alike),
so it stays in its own files and must be credited "© OpenStreetMap contributors".
"""
import argparse, collections, json, re, urllib.parse, urllib.request
from pathlib import Path

from build_overture import CITIES, JUNK, OTHER_CITY, OUT, RADIUS_KM, category, clean, km, norm, phone

URL = "https://overpass.kumi.systems/api/interpreter"
KEYS = "shop amenity healthcare office tourism craft leisure railway".split()
TAGS = {
    "amenity=clinic": "doctors", "amenity=doctors": "doctors", "healthcare=centre": "doctors",
    "amenity=hospital": "hospitals", "amenity=blood_bank": "hospitals", "amenity=dentist": "dentists",
    "railway=station": "transport", "railway=halt": "transport", "office=courier": "transport", "shop=ticket": "transport",
    "amenity=school": "schools", "amenity=college": "colleges", "amenity=university": "colleges",
    "office=educational_institution": "colleges", "amenity=library": "coaching",
    "tourism=hotel": "hotels", "leisure=resort": "hotels", "amenity=restaurant": "restaurants", "amenity=cafe": "restaurants",
    "amenity=fuel": "petrol-pumps", "shop=car": "vehicle-showrooms", "shop=car_repair": "vehicle-repair",
    "shop=chemist": "medical-shops", "amenity=pharmacy": "medical-shops", "shop=supermarket": "grocery", "shop=mall": "malls-stores",
    "amenity=bank": "banks-atm", "amenity=atm": "banks-atm", "amenity=police": "government", "amenity=post_office": "government",
    "amenity=townhall": "government", "amenity=courthouse": "government", "amenity=place_of_worship": "worship",
    "amenity=cinema": "places", "leisure=park": "places", "leisure=stadium": "gym-sports",
}
TITLE = re.compile(r"\b(dr|doctor|clinic|hospital|centre|center|nursing|home|consultant)\b\.?", re.I)


def fetch():
    around = "".join(
        f'nwr(around:{RADIUS_KM * 1000},{lat},{lng})[name][~"^({"|".join(KEYS)})$"~"."];' for lat, lng in CITIES.values())
    data = urllib.parse.urlencode({"data": f"[out:json][timeout:50];({around});out center meta;"}).encode()
    req = urllib.request.Request(URL, data, {"User-Agent": "city-directory-import/1.0"})
    return json.load(urllib.request.urlopen(req, timeout=55))["elements"]


def key(name, city):
    return " ".join(norm(TITLE.sub(" ", name), city).split())


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--raw", help="use a saved Overpass answer instead of downloading")
    a = p.parse_args()
    els = json.loads(Path(a.raw).read_text("utf-8"))["elements"] if a.raw else fetch()
    areas = json.loads((Path(__file__).parent / "areas.json").read_text("utf-8"))
    for city, center in CITIES.items():
        have = json.loads((OUT / f"{city}.json").read_text("utf-8"))["listings"]
        seen = [(key(r["name"], city), r["phone"], (r["lat"], r["lng"])) for r in have if r["status"] == "published"]
        out, stats = [], collections.Counter()
        for e in sorted(els, key=lambda e: (e["type"], e["id"])):
            t = e["tags"]
            pos = e if "lat" in e else e.get("center", {})
            if not pos or km(pos["lat"], pos["lon"], center) > RADIUS_KM:
                continue
            name = clean(t["name"])
            tag = next((f"{k}={t[k]}" for k in KEYS if f"{k}={t.get(k)}" in TAGS), None)
            if not name or not tag or (JUNK.search(name) and "railway" not in tag):
                stats["no clear category"] += 1; continue
            addr = clean(t.get("addr:full") or ", ".join(filter(None, (t.get("addr:housenumber"), t.get("addr:street")))))
            # A plus code with the full country line is how Google Maps writes an address: do not reuse those.
            if addr and re.search(r"\b\w{4}\+\w{2,3}\b|, India$", addr) or OTHER_CITY.search(t.get("addr:city", "")):
                stats["address looks copied, or another city"] += 1; continue
            if tag.startswith("railway"):
                name = name if re.search("station|halt", name, re.I) else f"{name} Railway Station"
                if any(n == key(name, city) for n, _, _ in seen):
                    stats["already listed"] += 1; continue
            ph, lat, lng = phone(re.split("[;,/]", t.get("phone") or t.get("contact:phone") or "")), round(pos["lat"], 6), round(pos["lon"], 6)
            k = key(name, city)
            if any((ph and ph == p2) or (k and k == n and km(lat, lng, c2) < 3) for n, p2, c2 in seen):
                stats["already listed"] += 1; continue
            seen.append((k, ph, (lat, lng)))
            area = next(([en, hi] for en, hi, rx in areas[city] if re.search(rx, f"{addr or ''} {name}", re.I)), [None, None])
            pin = t.get("addr:postcode", "").replace(" ", "")
            web = t.get("website") or t.get("contact:website") or ""
            by_name = category(name, None) if tag not in ("railway=station", "railway=halt", "shop=ticket", "office=courier") else None
            out.append({
                "sourceId": f"{e['type']}/{e['id']}", "name": name, "category": by_name or TAGS[tag], "address": addr[:250] if addr else None,
                "areaEn": area[0], "areaHi": area[1], "pincode": pin if re.fullmatch(r"845\d{3}", pin) else None, "phone": ph,
                "website": web if re.match(r"https?://\S+$", web) else None, "lat": lat, "lng": lng, "confidence": None,
                "provider": "OpenStreetMap", "license": "ODbL-1.0", "sourceUpdatedAt": e["timestamp"][:10], "status": "published",
            })
        out.sort(key=lambda r: (r["category"], r["name"].lower(), r["sourceId"]))
        body = ",\n".join("    " + json.dumps(r, ensure_ascii=False) for r in out)
        (OUT / f"{city}.osm.json").write_text(f'{{\n  "city": "{city}",\n  "source": "osm",\n  "listings": [\n{body}\n  ]\n}}\n', "utf-8")
        print(city, len(out), "added", sum(bool(r["phone"]) for r in out), "phones", sum(bool(r["address"]) for r in out), "addresses", dict(stats),
              dict(collections.Counter(r["category"] for r in out)))


if __name__ == "__main__":
    main()
