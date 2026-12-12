import sys
import json
import re
import tkinter as tk
from tkinter import filedialog
from typing import List, Optional

import requests
from ollama import chat
from pydantic import BaseModel, Field

# Optional: pip install pillow for EXIF (basic metadata)
try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    Image = None
    HAS_PIL = False


#previous model used: "gemma4:31b-cloud" , minimax-m3:cloud
MODEL_NAME = "gemma4:31b-cloud"

# ==========================================
# 1. SCHEMA (now includes estimated coordinates)
# ==========================================
class LocationEstimate(BaseModel):
    rank: int
    city: str = Field(..., description="Best-guess specific city or nearest named town/locality, e.g., 'Portland'. Use 'Unknown' only if there is genuinely no city-level cue.")
    admin_area: str = Field("", description="State/Province/Region/Canton/Prefecture or equivalent administrative subdivision, using the term appropriate for that country (e.g., 'Oregon' for USA, 'Piedmont' for Italy, 'Zürich' for Switzerland). Leave as an empty string if not applicable or indeterminable — do not guess just to fill it in.")
    country: str
    lat: float = Field(..., description="Best-guess latitude in decimal degrees for this estimate")
    lon: float = Field(..., description="Best-guess longitude in decimal degrees for this estimate")
    probability: float = Field(..., description="Confidence 0.0-1.0")
    reasoning: str = Field(..., description="Key visual cues (foliage, biome, architecture, signage, landmarks, etc.)")

class GeolocationResult(BaseModel):
    top_5: List[LocationEstimate]
    overall_reasoning: str
    most_likely_biome: str
    confidence_note: str

class RefinedPinpoint(BaseModel):
    best_city: str = Field(..., description="Best-guess specific city or nearest named town/locality for the winning candidate")
    best_admin_area: str = Field("", description="State/Province/Region/Canton/Prefecture or equivalent for the winning candidate, using the term appropriate for that country. Leave empty if not applicable.")
    best_country: str
    best_lat: float
    best_lon: float
    confidence: float = Field(..., description="Confidence 0.0-1.0 after cross-checking real plant data")
    supporting_evidence: str = Field(..., description="Why this candidate is best, referencing matched species")


# ==========================================
# 2. LIVE GLOBAL BIODIVERSITY TOOL
# ==========================================
def get_local_foliage_and_plants(lat: float, lon: float, radius_km: float = 10.0) -> str:
    """
    Queries the live global iNaturalist database for verified plant species
    observed within a specific radius of a GPS coordinate.
    """
    url = "https://api.inaturalist.org/v1/observations/species_counts"
    params = {
        "taxon_id": 47126,           # Plantae
        "lat": lat,
        "lng": lon,
        "radius": radius_km,
        "quality_grade": "research",
        "per_page": 10
    }

    try:
        response = requests.get(url, params=params, timeout=10)
        response.raise_for_status()
        data = response.json()

        if not data.get("results"):
            return json.dumps({
                "message": f"No verified plant species found within {radius_km}km of coordinates [{lat}, {lon}]."
            })

        plant_list = []
        for item in data["results"]:
            taxon = item.get("taxon", {})
            plant_list.append({
                "common_name": taxon.get("preferred_common_name", "Unknown Common Name"),
                "scientific_name": taxon.get("name", "Unknown"),
                "rank": taxon.get("rank", "unknown"),
                "observation_count": item.get("count", 0),
            })

        return json.dumps({
            "location": {"latitude": lat, "longitude": lon},
            "search_radius_km": radius_km,
            "most_common_plants": plant_list
        }, indent=2)

    except requests.exceptions.RequestException as e:
        return json.dumps({"error": f"Failed to fetch biodiversity data: {str(e)}"})
    except Exception as e:
        return json.dumps({"error": f"Unexpected error while processing biodiversity data: {str(e)}"})


# ==========================================
# 3. HELPERS
# ==========================================
def select_image() -> str:
    root = tk.Tk()
    root.withdraw()
    file_path = filedialog.askopenfilename(
        title="Select Image for Geolocation",
        filetypes=[("Image files", "*.jpg *.jpeg *.png *.webp *.heic")]
    )
    root.destroy()
    return file_path


def get_exif_info(image_path: str) -> str:
    if not HAS_PIL or Image is None:
        return ""
    try:
        with Image.open(image_path) as img:
            exif = img.getexif()
            if exif:
                return f"EXIF metadata: {str(dict(exif))[:500]}..."
    except Exception:
        pass
    return ""


def extract_json(text: str) -> str:
    """Strip markdown code fences (```json ... ```) some models add around JSON output."""
    text = text.strip()
    match = re.search(r"```(?:json)?\s*(.*?)\s*```", text, re.DOTALL)
    if match:
        return match.group(1).strip()
    return text


# ==========================================
# 4. STEP 1 — VISION-BASED CANDIDATE GENERATION
# ==========================================
def analyze_image(image_path: str) -> Optional[GeolocationResult]:
    exif_info = get_exif_info(image_path)
    exif_block = f"EXIF info: {exif_info}" if exif_info else ""

    prompt = f"""You are an expert OSINT geolocator and botanist specializing in biome/foliage identification.

Analyze the image in detail:
- Identify dominant vegetation, foliage types, tree shapes, leaf characteristics, ground cover.
- Infer biome/climate (tropical rainforest, temperate deciduous, Mediterranean scrub, boreal, desert, etc.).
- Note architecture, infrastructure, terrain, lighting, any text/signs, vehicles, clothing styles.
- Look specifically for city-identifying cues: street signage language/script, license plate style
  and color, storefront/brand names, distinctive landmarks or skyline, road markings, utility pole
  style, building materials/architecture typical of a specific city or country, transit signage.
- Consider seasonal cues.
- For each of your top 5 guesses, name the most specific city or named locality you can justify
  (not just a broad region) — only fall back to "Unknown" if there is truly no city-level cue.
- Also give the state/province/region/canton (whichever term is correct for that country) when it
  adds useful specificity beyond the city — e.g. state for the USA, region for Italy, canton for
  Switzerland — but leave it empty if it wouldn't add real information.
- Give your best-estimate latitude/longitude (decimal degrees) for each guess, even if approximate —
  this will be used to cross-check real plant observation data.

{exif_block}

Return ONLY valid JSON matching this schema (no extra text, no markdown code fences):

{json.dumps(GeolocationResult.model_json_schema(), indent=2)}
"""

    # DEBUG: confirms this step actually started, and with which file/model
    print(f"[geofindrr] Starting vision analysis on '{image_path}' with model '{MODEL_NAME}'...", file=sys.stderr)

    try:
        response = chat(
            model=MODEL_NAME,
            messages=[{"role": "user", "content": prompt, "images": [image_path]}],
            format=GeolocationResult.model_json_schema(),
            options={"temperature": 0.3}
        )
    except Exception as e:
        # FIX: was print(...) -> polluted stdout, breaking the final JSON.parse in main.js
        print("Error calling Ollama (vision step):", e, file=sys.stderr)
        return None

    raw_content = response["message"]["content"]
    try:
        cleaned = extract_json(raw_content)
        result = GeolocationResult.model_validate_json(cleaned)
        print(f"[geofindrr] Vision step OK — got {len(result.top_5)} candidates.", file=sys.stderr)
        return result
    except Exception as e:
        # FIX: routed to stderr, same reason as above
        print("JSON parsing error (vision step):", e, file=sys.stderr)
        print("Raw response:", raw_content, file=sys.stderr)
        return None


# ==========================================
# 5. STEP 2 — CROSS-CHECK CANDIDATES AGAINST REAL FLORA DATA
# ==========================================
def refine_with_biodiversity_data(geo_result: GeolocationResult) -> Optional[RefinedPinpoint]:
    evidence_blocks = []
    for est in geo_result.top_5:
        flora_json = get_local_foliage_and_plants(est.lat, est.lon)
        evidence_blocks.append({
            "candidate_rank": est.rank,
            "city": est.city,
            "admin_area": est.admin_area,
            "country": est.country,
            "lat": est.lat,
            "lon": est.lon,
            "model_probability": est.probability,
            "model_reasoning": est.reasoning,
            "actual_local_flora": json.loads(flora_json)
        })

    synthesis_prompt = f"""You previously estimated 5 possible locations for a photo based on visual cues.
Here is real, verified plant-observation data (from iNaturalist) for each candidate coordinate:

{json.dumps(evidence_blocks, indent=2)}

Compare your original visual reasoning (foliage/biome description) against the ACTUAL locally-observed
plant species at each candidate location. Pick the single best-supported location — the one where the
described foliage most plausibly matches real recorded species/biome for that area — and explain why,
citing specific species names where they support your conclusion. Include your best specific city guess
(best_city) and, if useful, the state/province/region/canton (best_admin_area) for the winning candidate.

Return ONLY valid JSON matching this schema (no extra text, no markdown code fences):

{json.dumps(RefinedPinpoint.model_json_schema(), indent=2)}
"""

    print("[geofindrr] Starting biodiversity refinement step...", file=sys.stderr)

    try:
        response = chat(
            model=MODEL_NAME,
            messages=[{"role": "user", "content": synthesis_prompt}],
            format=RefinedPinpoint.model_json_schema(),
            options={"temperature": 0.2}
        )
    except Exception as e:
        # FIX: was print(...) -> polluted stdout
        print("Error calling Ollama (refinement step):", e, file=sys.stderr)
        return None

    raw_content = response["message"]["content"]
    try:
        cleaned = extract_json(raw_content)
        result = RefinedPinpoint.model_validate_json(cleaned)
        print(f"[geofindrr] Refinement OK — best guess: {result.best_city}, {result.best_country}.", file=sys.stderr)
        return result
    except Exception as e:
        # FIX: routed to stderr, same reason as above
        print("JSON parsing error (refinement step):", e, file=sys.stderr)
        print("Raw response:", raw_content, file=sys.stderr)
        return None


# ==========================================
# 6. MAIN (Updated for Electron Integration)
# ==========================================
if __name__ == "__main__":
    # If a filepath is passed as a command line argument, use it. 
    # Otherwise, fallback to the tkinter selector as a backup.
    if len(sys.argv) > 1:
        filename = sys.argv[1]
    else:
        filename = select_image()

    if not filename:
        print(json.dumps({"error": "No file selected."}))
        sys.exit(1)

    # 1. Run Vision Step
    geo_result = analyze_image(filename)
    if not geo_result:
        print(json.dumps({"error": "Initial vision analysis failed."}))
        sys.exit(1)

    # 2. Run Biodiversity Refinement Step
    refined = refine_with_biodiversity_data(geo_result)

    # 3. Bundle EVERYTHING together into a single JSON object for Electron JS
    final_output = {
        "image_path": filename,
        "initial_estimates": {
            "overall_reasoning": geo_result.overall_reasoning,
            "most_likely_biome": geo_result.most_likely_biome,
            "confidence_note": geo_result.confidence_note,
            "candidates": [
                {
                    "rank": est.rank,
                    "city": est.city,
                    "admin_area": est.admin_area,
                    "country": est.country,
                    "lat": est.lat,
                    "lon": est.lon,
                    "probability": est.probability,
                    "reasoning": est.reasoning
                } for est in geo_result.top_5
            ]
        },
        "refined": {
            "best_city": refined.best_city if refined else "N/A",
            "best_admin_area": refined.best_admin_area if refined else "",
            "best_country": refined.best_country if refined else "N/A",
            "best_lat": refined.best_lat if refined else 0.0,
            "best_lon": refined.best_lon if refined else 0.0,
            "confidence": refined.confidence if refined else 0.0,
            "supporting_evidence": refined.supporting_evidence if refined else "Refinement failed."
        }
    }

    # Print ONLY this JSON output so JS can easily parse it
    print(json.dumps(final_output))
    sys.stdout.flush()