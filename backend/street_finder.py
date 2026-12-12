import sys
import json
import re
from typing import List, Optional

import requests
from ollama import chat
from pydantic import BaseModel, Field

# Same model as the region finder for now — swap independently if needed.
MODEL_NAME = "gemma4:31b-cloud"

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
SEARCH_RADIUS_METERS = 1500


# ==========================================
# SCHEMA
# ==========================================
class StreetPinpoint(BaseModel):
    street_name: str = Field(..., description="Best-matching REAL street name from the provided list, or 'Uncertain' if none plausibly match. Never invent a name not in the list.")
    matched_known_street: bool = Field(..., description="True only if street_name was taken from the provided real street list with real confidence. False if no street in the list plausibly matches.")
    confidence: float = Field(..., description="Confidence 0.0-1.0")
    reasoning: str = Field(..., description="Visual cues used: signage text, architecture style, building numbers, storefronts, road markings, etc.")


def extract_json(text: str) -> str:
    """Strip markdown code fences (```json ... ```) some models add around JSON output."""
    text = text.strip()
    match = re.search(r"```(?:json)?\s*(.*?)\s*```", text, re.DOTALL)
    if match:
        return match.group(1).strip()
    return text


# ==========================================
# LIVE OSM STREET DATA (ground truth, same pattern as the flora check)
# ==========================================
def get_real_streets_near(lat: float, lon: float, radius_m: int = SEARCH_RADIUS_METERS) -> List[str]:
    """
    Query OpenStreetMap's Overpass API for real named streets (highway ways)
    within radius_m meters of the given coordinate. Returns a deduplicated,
    sorted list of street names that actually exist at that location.
    """
    query = f"""
    [out:json][timeout:25];
    way["highway"]["name"](around:{radius_m},{lat},{lon});
    out tags;
    """
    try:
        response = requests.post(
            OVERPASS_URL,
            data={"data": query},
            headers={
                "User-Agent": "Oculus-GeoFindr/1.0 (street lookup tool)",
                "Accept": "application/json"
            },
            timeout=30
        )
        response.raise_for_status()
        data = response.json()

        names = set()
        for el in data.get("elements", []):
            name = el.get("tags", {}).get("name")
            if name:
                names.add(name)

        return sorted(names)

    except requests.exceptions.RequestException as e:
        print(f"[street_finder] Overpass query failed: {e}", file=sys.stderr)
        return []
    except Exception as e:
        print(f"[street_finder] Unexpected error parsing Overpass response: {e}", file=sys.stderr)
        return []


# ==========================================
# VISION MATCH AGAINST REAL STREETS
# ==========================================
def find_street(image_path: str, city: str, country: str, lat: float, lon: float) -> Optional[StreetPinpoint]:
    print(f"[street_finder] Querying real streets near ({lat}, {lon})...", file=sys.stderr)
    real_streets = get_real_streets_near(lat, lon)
    print(f"[street_finder] Found {len(real_streets)} real streets nearby.", file=sys.stderr)

    if real_streets:
        streets_block = (
            "Here is a list of REAL street names confirmed to exist near this location "
            "(from OpenStreetMap):\n" + "\n".join(f"- {s}" for s in real_streets)
        )
    else:
        streets_block = (
            "No real street data could be retrieved for this area — set matched_known_street "
            "to false and street_name to 'Uncertain' unless you have extremely strong visual "
            "evidence (e.g. a fully legible street sign)."
        )

    prompt = f"""You are an expert OSINT street-level geolocator.

The photo was already narrowed down to: {city}, {country} (approx. coordinates {lat}, {lon}).

Your job now is to pinpoint the EXACT street the photo was taken on, using:
- Street signage text (even partial or blurry)
- Building numbers/addresses visible
- Storefront/business names
- Architecture style, building materials, window/door style typical of this area
- Road markings, curb style, sidewalk width, lamppost/utility pole style
- Any other hyper-local visual cue

{streets_block}

Compare the visual cues in the image against the real street list above. If one clearly matches,
name it exactly as it appears in the list and set matched_known_street to true. If none plausibly
match, set street_name to "Uncertain" and matched_known_street to false — do NOT invent a
fictional or unlisted street name.

Respond with the street_name, matched_known_street, confidence, and reasoning fields directly —
do not nest your answer under a "properties" key or restate the schema itself.
"""

    print(f"[street_finder] Starting street vision analysis with model '{MODEL_NAME}'...", file=sys.stderr)

    try:
        response = chat(
            model=MODEL_NAME,
            messages=[{"role": "user", "content": prompt, "images": [image_path]}],
            format=StreetPinpoint.model_json_schema(),
            options={"temperature": 0.2}
        )
    except Exception as e:
        print(f"[street_finder] Error calling Ollama: {e}", file=sys.stderr)
        return None

    raw_content = response["message"]["content"]
    try:
        cleaned = extract_json(raw_content)
        parsed = json.loads(cleaned)

        # DEFENSIVE: some models occasionally echo the JSON *schema* shape
        # instead of a flat answer — i.e. {"properties": {...actual
        # answer...}, "required": [...], "title": "...", "type": "object"}.
        # If we see that shape, unwrap "properties" before validating.
        if isinstance(parsed, dict) and "properties" in parsed and "title" in parsed and "type" in parsed:
            print("[street_finder] Model echoed schema shape — unwrapping 'properties'.", file=sys.stderr)
            parsed = parsed["properties"]

        result = StreetPinpoint.model_validate(parsed)
        print(f"[street_finder] Result: {result.street_name} (matched_known_street={result.matched_known_street})", file=sys.stderr)
        return result
    except Exception as e:
        print(f"[street_finder] JSON parsing error: {e}", file=sys.stderr)
        print(f"[street_finder] Raw response: {raw_content}", file=sys.stderr)
        return None


# ==========================================
# MAIN (Electron integration)
# ==========================================
if __name__ == "__main__":
    # Expected args: image_path, lat, lon, city, country
    if len(sys.argv) < 6:
        print(json.dumps({"error": "Usage: street_finder.py <image_path> <lat> <lon> <city> <country>"}))
        sys.exit(1)

    image_path = sys.argv[1]

    try:
        lat = float(sys.argv[2])
        lon = float(sys.argv[3])
    except ValueError:
        print(json.dumps({"error": "Invalid lat/lon arguments."}))
        sys.exit(1)

    city = sys.argv[4]
    country = sys.argv[5]

    result = find_street(image_path, city, country, lat, lon)

    if not result:
        print(json.dumps({"error": "Street analysis failed."}))
        sys.exit(1)

    final_output = {
        "street_name": result.street_name,
        "matched_known_street": result.matched_known_street,
        "confidence": result.confidence,
        "reasoning": result.reasoning
    }

    # Print ONLY this JSON output so JS can easily parse it
    print(json.dumps(final_output))
    sys.stdout.flush()