"""Builds the Bettiah and Motihari directory files from Overture Maps "places" (open data).

  pip install pyarrow
  python scripts/directory/build_overture.py [--release 2026-12-16.0]

Writes apps/api/data/directory/<city>.json. Load them with `pnpm --filter @nextzen/api db:directory`.
Nothing is invented: a missing phone or address stays empty, and every record keeps its source.
"""
import argparse, collections, json, math, os, re
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "apps/api/data/directory"
CITIES = {"bettiah": (26.8029, 84.5030), "motihari": (26.6470, 84.9089)}
RADIUS_KM = 10
PUBLISH_AT, KEEP_AT = 0.5, 0.3  # Overture "confidence that the place exists"; between the two = hidden for review

# Taxonomy -> our category. Anything not listed (and not matched by name) is left out.
TAX = {
    "grocery": "grocery_store indian_grocery_store ethical_grocery_store organic_grocery_store convenience_store food_and_beverage_store produce_store specialty_foods_store butcher_shop fmcg_wholesaler",
    "medical-shops": "pharmacy medical_supply_store pharmaceutical_products_wholesaler b2b_surgical_appliances_and_supplies",
    "doctors": "doctors_office health_care outpatient_care_facility naturopathic_medicine family_practice gastroenterology surgery cardiology urology orthopedics dermatology neurology psychiatry pediatric_clinic homeopathy physical_therapy proctology chiropractic allergy_and_immunology fertility_clinic speech_therapy plastic_and_reconstructive_surgery reproductive_perinatal_and_womens_care occupational_therapy medical_service_organization",
    "hospitals": "hospital blood_and_plasma_donation_center",
    "dentists": "dental_clinic general_dentistry",
    "eye-care": "eyewear_store vision_or_eye_care_clinic optometry",
    "labs": "laboratory_testing diagnostic_imaging b2b_clinical_lab laboratory",
    "transport": "train_station bus_station motor_freight_trucking shipping_center",
    "travel-taxi": "travel_service travel_and_transportation taxi_service travel_company car_rental_service truck_rental_service tour_operator bike_rental",
    "hotels": "hotel lodging resort hostel lodge holiday_rental_home",
    "restaurants": "restaurant indian_restaurant fast_food_restaurant cafe pizza_restaurant tea_room theme_restaurant chinese_restaurant cafeteria bar vegetarian_restaurant food_delivery_service food_and_drink bar_and_grill_restaurant live_and_raw_food_restaurant",
    "sweets-bakery": "bakery candy_store dessert_shop indian_sweets_shop cupcake_shop chocolatier",
    "clothing": "clothing_store mens_clothing_store womens_clothing_store fashion_boutique fashion_accessories_store fashion_and_apparel_store fabric_store designer_clothing childrens_clothing_store uniform_store sewing_and_alterations sportswear_store clothing_company",
    "footwear": "shoe_store luggage_store",
    "jewellery": "jewelry_store jewelry_and_watches_manufacturer watch_store",
    "mobiles": "mobile_phone_store mobile_phone_repair",
    "electronics": "electronics_store computer_store appliance_store computer_hardware_company electronic_parts_supplier battery_store electrical_supply_store audio_visual_equipment_store camera_and_photography_store it_service_and_computer_repair lighting_store home_security",
    "furniture-home": "furniture_store home_goods_store kitchen_supply_store",
    "hardware-building": "hardware_store cement_supplier home_improvement_store paint_store building_supply_store tile_store granite_supplier glass_and_mirror_sales_service lumber_store masonry_concrete",
    "books-stationery": "bookstore books_music_and_video_store",
    "malls-stores": "shopping shopping_mall flowers_and_gifts_store toy_store outlet_store sporting_goods_store warehouse_club_store baby_gear_and_nursery_store",
    "agriculture-garden": "agricultural_service nursery_and_gardening_store pet_store animal_or_pet_service livestock_feed_and_supply_store agricultural_cooperative",
    "vehicle-showrooms": "auto_dealer motorcycle_dealer used_auto_dealer commercial_vehicle_dealer motorsport_vehicle_dealer auto_company",
    "vehicle-repair": "automotive_repair automotive_service auto_parts_store motorcycle_repair tire_shop tire_dealer_and_repair bike_repair_maintenance",
    "petrol-pumps": "gas_station fueling_station",
    "home-services": "interior_design building_or_construction_service electrician hvac_service dry_cleaning laundromat painting tiling well_drilling home_cleaning elevator_service solar_installation architectural_designer architect windows_installation",
    "beauty": "beauty_salon spa hair_salon beauty_supply_store skin_care_and_makeup hair_stylist massage_therapy makeup_artist barber health_spa tattoo_and_piercing beauty_product_supplier hair_supply_store",
    "events-photo": "party_and_event_planning event_photography_service caterer wedding_planning",
    "printing-digital": "printing_service internet_cafe software_development internet_service_provider advertising_agency marketing_agency web_designer information_technology_company telecommunications_service internet_marketing_service sign_making",
    "professional": "attorney_or_law_firm legal_service accountant employment_agency criminal_defense_law",
    "property": "real_estate_service home_developer",
    "gym-sports": "gym fitness_trainer martial_arts_club dance_studio stadium_arena sport_or_fitness_facility",
    "banks-atm": "bank_or_credit_union bank atm credit_union",
    "finance-insurance": "financial_service life_insurance insurance_agency money_transfer_service stock_and_bond_broker broker",
    "schools": "school high_school preschool elementary_school private_school middle_school public_school day_care_preschool",
    "colleges": "college_university vocational_and_technical_school medical_school educational_research_institute campus_building",
    "coaching": "tutoring_service computer_coaching test_preparation library education educational_service specialty_school language_school art_school music_school driving_school",
    "government": "post_office police_station courthouse town_hall fire_station",
    "worship": "hindu_place_of_worship muslim_place_of_worship christian_place_of_worship roman_catholic_place_of_worship",
    "places": "movie_theater park museum water_park amusement_park national_park wildlife_sanctuary",
}
BY_TAX = {t: c for c, ts in TAX.items() for t in ts.split()}

# Clear words in the name win over the source's category (which is often wrong). First match wins.
NAME = [
    ("hospitals", r"blood bank|हॉस्पिटल"),
    ("colleges", r"college of|(pharmacy|paramedical|nursing) (college|institute)"),
    ("grocery", r"milk parlou?r"),
    ("coaching", r"(aakash|akash|medical) institute"),
    ("gas-agencies", r"^indane\b|\b(hp|bharat|lpg)[ -]*gas\b|gas agency|gramin vitrak"),
    ("banks-atm", r"\batm\b|\bbank\b(?!.*(chowk|road|public|classes|roti))"),
    ("finance-insurance", r"insurance|\blic\b|\bfinance\b|loan\b|securities|angel one|motilal oswal"),
    ("vehicle-repair", r"gulf (bikestop|retail)|\bty[r]e|work ?shop|spare part|servic(e|ing) cent(er|re).*(bike|auto|hero|bajaj)|(motorcycle|bike|auto).*(repair|servic)|washing"),
    ("dentists", r"dental|dentist"),
    ("eye-care", r"optical|opticals|netralaya|\beye\b|lenskart"),
    ("labs", r"diagnostic|patholog|path ?labs?\b|x-?ray|ultrasound|imaging"),
    ("medical-shops", r"medical (store|hall|shop|agency)|medico|pharma\b|pharmacy|drug agency|medicine|aushadhi|surgical$"),
    ("hospitals", r"hospital(?! (road|chowk))|nursing home|sewa sadan|seva sadan"),
    ("doctors", r"\bclinic\b|^dr\.? |homoe?o|physiotherap|chikitsalay|ayurved"),
    ("petrol-pumps", r"petrol|filling station|fuel"),
    ("transport", r"bus (stand|stop)|railway station|रेलवे स्टेशन|courier|transport(?!.*finance)|dtdc|delhivery|blue dart"),
    ("travel-taxi", r"\btravels?\b|\btaxi\b|\bcabs?\b|\btours?\b"),
    ("hotels", r"\bhotel\b|guest house|\blodge\b|\binn\b|\bresort\b|marriage hall|vivah|banquet"),
    ("jewellery", r"jewel|ज्वेलर्स|\bwatch\b"),
    ("schools", r"\bschool\b|विद्यालय(?!.*महा)|play ?way|kids zone"),
    ("coaching", r"coaching|\bclasses\b|tutorial|library|computer (institute|education|cent(er|re))"),
    ("colleges", r"\bcollege\b(?! (road|chowk|ground))|university|polytechnic|कॉलेज|\biti\b|institute of"),
    ("worship", r"\bmandir\b|temple|masjid|mosque|\bchurch\b|gurudwara|मंदिर|मस्जिद"),
    ("government", r"\bpolice\b|post office|panchayat|collectorate|samaharnalay|nagar nigam|नगर निगम|block office|\bcourt$|\baa?dhaa?r\b|\bdistrict .*(office|agency|society)|custom office|registar office"),
    ("printing-digital", r"cyber|\bcsc\b|vakrangee|वसुधा|\bflex\b|printing|printers?\b|online service"),
    ("agriculture-garden", r"tractor|new holland|krishi|\bfertili[sz]er|\bseeds?\b|nurs[ae]ry$|beej"),
    ("vehicle-showrooms", r"motocorp|\bmaruti suzuki|\bhyundai\b|tata motors|royal enfield|\btvs\b|\bbajaj$|\bbajaj auto|ola electric|e-?rickshaw|honda two|jawa yezdi|mahindra first"),
    ("hardware-building", r"cement|\btiles|marble|plywood|hardware|paints?\b|sanitary|\bsteel\b|bricks|\bacc$"),
    ("furniture-home", r"furniture|sleepwell|mattress|modular kitchen|prestige xclusive"),
    ("footwear", r"footwear|\bshoes?\b|\bbata\b"),
    ("clothing", r"garment|saree|साड़ी|गारमेंट|textile|\bdresses\b|\bfashion\b|boutique|collection$|lungi|jeans|synthetic|nakab"),
    ("mobiles", r"\bmobiles?\b|smartphone"),
    ("electronics", r"electronic|electric(al)?s?$|computers?$|batter(y|ies)|\bexide\b|inverter|service cent(er|re)"),
    ("beauty", r"beauty|parlou?r|\bsalon\b|makeup|makeover"),
    ("sweets-bakery", r"sweets?\b|bakery|bakers|\bcakes?\b|mishtan"),
    ("restaurants", r"restaurant|\bdhaba\b|\bcafe\b(?!.*cyber)|biryani|pizza"),
    ("books-stationery", r"book (store|depot|shop|stall|cent)|stationer|pustak"),
    ("grocery", r"kirana|general stores?\b|grocery|super ?mar(t|ket)|provision|dry fruit|smart bazaar|milk parlour|sabji"),
    ("events-photo", r"\bstudio\b|photograph|\btent\b|\bdj\b"),
    ("professional", r"advocate|chartered|consultancy|& associates|\bca\b"),
    ("gym-sports", r"\bgym\b|fitness|physical academy|फिजिकल|fencing"),
    ("places", r"\bpark$|cinema|udh?yan"),
]
NAME = [(c, re.compile(p, re.I)) for c, p in NAME]
# Places on the map that are not somewhere to visit or call, and social pages that are not businesses.
JUNK = re.compile(
    r"vidhan sabha|constituency|sub-district|उप-जिला|\bjila$|\bsahar$|\bcity$|\bward n|वार्ड|पंचायत|"
    r"\bjail\b|\bmafia\b|constituen|\bnews\b|relationship cent|overbridge|ओवरब्रिज|^www\.|hamari|हमारी|"
    r"\bofficial$|roti bank|valmiki|ज्योतिष|\bfans?\b|\bfan club\b|\bboys\b", re.I)
# A page that is only a person's name is private, not a listing (doctors and lawyers excepted).
PERSON = re.compile(
    r"^(md|mohd)?\.? ?\w+ (kumar|kumari|yadav|singh|babu|gupta|sah|prasad|khan|alam|ansari|pandey|mishra|jha|verma|sharma|tiwari|akash)( \w+)?$", re.I)
PLACE_WORDS = re.compile(
    r"\b(bettiah?|betiah|motihari|bapudham|bapu|dham|cham?a?paran|bihar|india|east|west|north|south|new|old|district|town|purbi|paschimi?)\b"
    r"|बेतिया|मोतिहारी|बिहार|चम्पारण|चंपारण|जिला|बापू|धाम|सरकार|पूर्वी|पश्चिमी?", re.I)
OTHER_CITY = re.compile(r"arrah|araria|purnia|bhagalpur|koderma|siwan|gopalganj|patna|muzaffarpur|sitamarhi|raxaul|birgunj|darbhanga", re.I)
CHOWK_ONLY = re.compile(r"\b(chowk|bagh|road|tola|ghat|nagar|kothi|bazaa?r|चौक)$", re.I)


def km(lat, lng, c):
    return 111.2 * math.hypot(lat - c[0], (lng - c[1]) * math.cos(math.radians(lat)))


def clean(s):
    s = re.sub(r"(\\n|\s)+", " ", s or "").strip(" ,.;-|")
    return s or None


def phone(ps):
    """First valid Indian number as +91XXXXXXXXXX, else None."""
    for p in ps or []:
        d = re.sub(r"\D", "", p)
        d = d[2:] if len(d) == 12 and d.startswith("91") else d[1:] if len(d) == 11 and d[0] == "0" else d
        if len(d) == 10 and d[0] in "6789" and len(set(d)) > 3:
            return "+91" + d
    return None


def category(name, tax):
    for c, rx in NAME:
        if rx.search(name):
            return c
    if tax in ("gas_station",) and re.search(r"gas\b", name, re.I):
        return "gas-agencies"
    return BY_TAX.get(tax)


def norm(name, city):
    n = re.sub(r"[^\w\u0900-\u097f]+", " ", name.lower())
    n = re.sub(r"\b(bettiah|motihari|bihar|champaran|east|west|the|pvt|ltd|limited|private)\b", " ", n)
    return " ".join(n.split())


def fetch(release):
    # Behind a TLS-inspecting proxy, point SSL_CERT_FILE at its CA bundle.
    opts = {}
    if os.environ.get("SSL_CERT_FILE"):
        opts["tls_ca_file_path"] = os.environ["SSL_CERT_FILE"]
    if os.environ.get("HTTPS_PROXY"):
        opts["proxy_options"] = os.environ["HTTPS_PROXY"]
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **opts)
    d = ds.dataset(f"overturemaps-us-west-2/release/{release}/theme=places/type=place/", filesystem=s3, format="parquet")
    lats, lngs = zip(*CITIES.values())
    f = lambda k: pc.field("bbox", k)
    return d.to_table(
        columns=["id", "names", "taxonomy", "confidence", "addresses", "phones", "websites", "sources", "operating_status", "bbox"],
        filter=(f("xmin") > min(lngs) - 0.12) & (f("xmax") < max(lngs) + 0.12)
        & (f("ymin") > min(lats) - 0.12) & (f("ymax") < max(lats) + 0.12),
    ).to_pylist()


def build(rows, city, center, areas, stats):
    out = []
    for x in rows:
        lat, lng = x["bbox"]["ymin"], x["bbox"]["xmin"]
        if km(lat, lng, center) > RADIUS_KM:
            continue
        stats["in radius"] += 1
        name = clean(x["names"]["primary"])
        a = (x["addresses"] or [{}])[0]
        pin = re.sub(r"\D", "", a.get("postcode") or "")
        pin = pin if len(pin) == 6 else None
        if x["confidence"] < KEEP_AT:
            stats["dropped: too uncertain"] += 1; continue
        if (x["operating_status"] or "open") != "open":
            stats["dropped: closed"] += 1; continue
        if (pin and not pin.startswith("845")) or OTHER_CITY.search(a.get("locality") or ""):
            stats["dropped: address in another city"] += 1; continue
        tax = (x["taxonomy"] or {}).get("primary")
        if not name or len(name) < 3 or len(name) > 120 or JUNK.search(name) and not re.search(r"railway|bus stand", name, re.I):
            stats["dropped: not a business or service"] += 1; continue
        bare = re.sub(r"[\W_]+", " ", PLACE_WORDS.sub(" ", name)) if name.isascii() else PLACE_WORDS.sub(" ", name).strip(" ,.")
        station = re.search(r"station|bus sta|स्टेशन", name, re.I)
        other = next(c for c in CITIES if c != city)
        if not station and (not bare.strip() or CHOWK_ONLY.search(bare.strip())) or (
            other in name.lower() and city not in name.lower()):
            stats["dropped: only a place name, or the other city's"] += 1; continue
        cat = category(name, tax)
        if cat not in ("doctors", "professional") and PERSON.match(name):
            stats["dropped: a person, not a business"] += 1; continue
        if tax == "train_station" and (cat != "transport" or not re.search("station|court|jiwdhara|स्टेशन", name, re.I)):
            cat = None
        if not cat:
            stats["dropped: no clear category"] += 1; continue
        addr = clean(a.get("freeform"))
        text = f"{addr or ''} {name}"
        area = next(([en, hi] for en, hi, rx in areas if re.search(rx, text, re.I)), [None, None])
        src = next((s for s in x["sources"] if s["dataset"] != "Overture"), x["sources"][0])
        web = next((w for w in x["websites"] or [] if re.match(r"https?://[^\s]+$", w) and len(w) <= 300), None)
        out.append({
            "sourceId": x["id"], "name": name, "category": cat, "address": addr[:250] if addr else None,
            "areaEn": area[0], "areaHi": area[1], "pincode": pin, "phone": phone(x["phones"]), "website": web,
            "lat": round(lat, 6), "lng": round(lng, 6), "confidence": round(min(x["confidence"], 1), 2),
            "provider": src["dataset"], "license": src["license"], "sourceUpdatedAt": (src["update_time"] or "")[:10] or None,
        })
    # Same place listed twice: same name close by, or same name and phone. Keep the fuller record.
    out.sort(key=lambda r: (-sum(bool(r[k]) for k in ("phone", "address", "website")), -r["confidence"], r["sourceId"]))
    kept, seen = [], collections.defaultdict(list)
    for r in out:
        n = norm(r["name"], city) or r["name"].lower()
        if any((r["phone"] and r["phone"] == o["phone"]) or km(r["lat"], r["lng"], (o["lat"], o["lng"])) < 0.5 for o in seen[n]):
            stats["dropped: duplicate"] += 1; continue
        seen[n].append(r); kept.append(r)
    for r in kept:
        r["status"] = "published" if r["confidence"] >= PUBLISH_AT else "review"
    return sorted(kept, key=lambda r: (r["category"], r["name"].lower(), r["sourceId"]))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--release", default="2026-12-16.0")
    p.add_argument("--raw", help="use a saved parquet file instead of downloading")
    a = p.parse_args()
    if a.raw:
        import pyarrow.parquet as pq
        rows = pq.read_table(a.raw).to_pylist()
    else:
        rows = fetch(a.release)
    areas = json.loads((Path(__file__).parent / "areas.json").read_text("utf-8"))
    for city, c in CITIES.items():
        stats = collections.Counter()
        recs = build(rows, city, c, areas[city], stats)
        head = {"city": city, "source": "overture", "release": a.release, "radiusKm": RADIUS_KM}
        body = ",\n".join("    " + json.dumps(r, ensure_ascii=False) for r in recs)
        (OUT / f"{city}.json").write_text(json.dumps(head, indent=2)[:-2] + ',\n  "listings": [\n' + body + "\n  ]\n}\n", "utf-8")
        pub = [r for r in recs if r["status"] == "published"]
        print(f"\n{city}: {len(pub)} published, {len(recs) - len(pub)} held for review", dict(stats))
        for k in ("phone", "address", "areaEn"):
            print(f"  with {k}: {sum(bool(r[k]) for r in pub)}")
        for cat, n in collections.Counter(r["category"] for r in pub).most_common():
            print(f"  {cat}: {n}")


if __name__ == "__main__":
    main()
