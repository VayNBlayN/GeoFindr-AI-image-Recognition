# GeoFindr-AI-image-Recognition
# GeoFindr — AI Image Geolocation

**GeoFindr** is a desktop app that guesses **where in the world a photo was taken**.
It combines a vision AI model with **real-world data** (plant observations and street maps) to check the AI's guesses against reality, instead of trusting the model blindly.

<!-- TODO: add a screenshot or GIF of the app here -->
<!-- ![GeoFindr screenshot](docs/screenshot.png) -->

## Features

- **Image upload** via a native file dialog
- **AI vision analysis**: the model studies vegetation, biome, architecture, signs, road markings and more, and proposes the **top 5 candidate locations** with coordinates, probability and reasoning
- **Biodiversity cross-check**: for each candidate, GeoFindr downloads the plant species actually observed nearby from **iNaturalist** and asks the model to pick the location whose real flora best matches the photo
- **Interactive map**: candidates are shown as cards, and clicking one flies the map to that location (Leaflet + OpenStreetMap)
- **Search history** saved locally, with the option to restore past searches
- **Street pinpointing** : matches the photo against the **real street names** around a candidate, fetched from OpenStreetMap, so the model cannot invent streets that don't exist

## How it works

```
 Photo
   │
   ▼
 1. Vision model ──► top 5 candidate locations (city, region, country, lat/lon)
   │
   ▼
 2. iNaturalist API ──► real plant species observed near each candidate
   │
   ▼
 3. Vision model ──► compares visual cues with real flora, picks the best match
   │
   ▼
 Results on the map
```

The key idea is **grounding**: language models can "hallucinate" confident but wrong answers, so every guess is checked against real data sources before being shown to the user.

## Tech stack

| Part | Technologies |
|---|---|
| Desktop app | Electron (secure setup: `contextIsolation`, no `nodeIntegration`, preload bridge) |
| Frontend | HTML, CSS, JavaScript (ES modules), Leaflet |
| Backend | Python, Pydantic (structured AI output validation), Requests |
| AI | [Ollama](https://ollama.com) with the `gemma4:31b-cloud` vision model |
| Data sources | iNaturalist API, OpenStreetMap Overpass API |

Electron and Python communicate through **IPC**: the Electron main process launches the Python script and reads its JSON output.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) (LTS)
- [Python](https://www.python.org) 3.10+
- [Ollama](https://ollama.com), signed in to an account that can use cloud models

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/VayNBlayN/GeoFindr-AI-image-Recognition.git
cd GeoFindr-AI-image-Recognition

# 2. Install the Electron dependencies
npm install

# 3. Install the Python dependencies
pip install -r requirements.txt

# 4. Sign in to Ollama (needed for cloud models)
ollama signin

# 5. Start the app
npm start
```

## 📁 Project structure

```
├── main.js              # Electron main process: window, file dialog, launches Python
├── index.html           # App layout
├── backend/
│   ├── geofindrr.py     # Vision analysis + iNaturalist cross-check
│   └── street_finder.py # Street matching with OpenStreetMap data
└── frontend/
    ├── css/             # Styles
    ├── js/              # UI logic (cards, map, history, mode selector)
    └── assets/          # Icons and logos
```

##  Roadmap

- [ ] Finish the street pinpointing mode
- [ ] Show the iNaturalist evidence and the refined result in the UI
- [ ] Store history in a file or database instead of `localStorage`
- [ ] Package the app as an installer

##  Disclaimer

Results are **approximate estimates** produced by an AI model and can be wrong. Use the app only on photos you have the right to analyze, and respect other people's privacy.

##  License

Released under the [MIT License](LICENSE).
