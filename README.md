# Vantage

**AI-Powered Photo Geolocation Investigator**

Vantage estimates where a photograph was taken using a multi-stage evidence pipeline. Instead of a single black-box API call, it collects independent evidence from multiple sources and reasons over them to produce ranked location guesses with confidence tiers and explanations.

## Architecture

```
Image Upload
  │
  ├─ Stage 1: EXIF GPS Extraction         (free, instant, no API)
  ├─ Stage 2: Landmark Detection           (catches famous places)
  ├─ Stage 3: Vision Evidence Extraction   (structural + OCR dual pass)
  ├─ Stage 4: Geographic Narrowing         (identifies likely regions)
  ├─ Stage 5: External Search              (Nominatim, Overpass, Wikipedia)
  ├─ Stage 6: Candidate Verification       (clustering + scoring)
  │
  └─ Stage 7: Final Analysis               (ranked hypotheses + reasoning)
```

## How It Works

1. **EXIF Extraction**: Reads GPS coordinates from image metadata (if present)
2. **Landmark Detection**: Queries for famous landmarks via vision API
3. **Vision Evidence Extraction**: Dual-pass analysis — general evidence + focused OCR/text extraction for signs, plates, building names
4. **Geographic Narrowing**: AI analyzes visual clues (vegetation, terrain, architecture, vehicles) to identify likely regions *before* searching
5. **External Search**: Targeted queries across Nominatim, Overpass, and Wikipedia using evidence + geographic hypotheses
6. **Candidate Verification**: Clusters nearby candidates, scores against evidence, boosts corroborated locations
7. **Final Analysis**: Reasoning model produces ranked hypotheses with supporting/conflicting evidence

## Tech Stack

- **Framework**: Next.js 14 (App Router), TypeScript
- **Styling**: Tailwind CSS
- **Map**: Leaflet via react-leaflet
- **EXIF Parsing**: exifr
- **Vision LLM**: NVIDIA Nemotron 3 Nano Omni (evidence extraction + OCR)
- **Reasoning LLM**: Moonshot Kimi K2.6 (geographic narrowing + final analysis)
- **Search APIs**: Nominatim, Overpass, Wikipedia (all free, no API keys needed)

## Setup

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and add your API keys:
   ```bash
   cp .env.example .env.local
   ```
4. Run the development server:
   ```bash
   npm run dev
   ```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `NVIDIA_API_KEY` | Yes | NVIDIA API key for Nemotron 3 Nano Omni (vision model) |
| `KIMI_API_KEY` | Yes | NVIDIA API key for Moonshot Kimi K2.6 (reasoning model) |

Both keys are available through the [NVIDIA API catalog](https://build.nvidia.com/).

## Confidence Tiers

| Tier | Source | Meaning |
|------|--------|---------|
| `exact` | EXIF GPS found | Ground truth, ~99% |
| `high` | Landmark API match | 75-95% |
| `medium` | LLM names specific place | 40-75% |
| `low` | LLM narrows to region | 10-40% |
| `unknown` | No usable signal | N/A |

## Pipeline Features

- **Dual-pass vision analysis** — First pass extracts general evidence, second pass focuses specifically on OCR/text extraction
- **Geographic narrowing** — Identifies likely regions before searching, improving query relevance
- **Evidence weighting** — Landmarks (5x) and OCR (5x) weighted highest, architecture (3x), vegetation (2x)
- **Candidate clustering** — Nearby candidates within 50km are grouped and boosted for corroboration
- **Real-time streaming** — SSE streaming shows investigation progress live
- **Country hint** — Optional filter to narrow search to specific countries

## Deployment

Deploy to Vercel:

```bash
vercel deploy
```

Note: Vercel Hobby tier has a 10s function timeout. The pipeline may require Vercel Pro for full functionality.

## License

MIT
