"""Downloads real US labels from Open Food Facts for tests/labels.test.ts. Run: python eval/fetch.py
Data: Open Food Facts contributors, Open Database License."""
import json, os, re, time, urllib.parse, urllib.request

KINDS = ["breadcrumbs", "worcestershire-sauces", "chocolate-chips", "pestos", "margarines", "broths", "salad-dressings", "barbecue-sauces", "crackers"]
FIELDS = "code,product_name,ingredients_text_en,allergens_tags"
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "labels.json")
labels = json.load(open(path, encoding="utf8")) if os.path.exists(path) else []
seen = {re.sub(r"\W+", " ", l["text"].lower()) for l in labels}
# The service is often busy. Run it again to fetch only the kinds still missing.
for kind in [k for k in KINDS if k not in {l["kind"] for l in labels}]:
    url = "https://world.openfoodfacts.org/api/v2/search?" + urllib.parse.urlencode(
        dict(categories_tags=kind, countries_tags_en="united-states", page_size=100, fields=FIELDS, sort_by="unique_scans_n"))
    found = 0
    try:
        products = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Placecard/1.0"}), timeout=20))["products"]
    except Exception as error:
        print(kind, error, flush=True)
        products = []
    for p in products:
        text = (p.get("ingredients_text_en") or "").strip()
        key = re.sub(r"\W+", " ", text.lower())
        if len(key) > 10 and key not in seen:
            seen.add(key)
            found += 1
            labels.append(dict(kind=kind, code=p["code"], name=p.get("product_name") or "", text=text, allergens=sorted(p.get("allergens_tags") or [])))
    print(kind, len(products), found, flush=True)
    json.dump(labels, open(path, "w", encoding="utf8", newline="\n"), ensure_ascii=False, indent=0)
    # Open Food Facts asks for no more than 10 searches a minute.
    time.sleep(6)
