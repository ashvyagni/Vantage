import OpenAI from 'openai';
import { ExtractedEvidence } from './types';

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.NVIDIA_API_KEY,
      baseURL: 'https://integrate.api.nvidia.com/v1',
    });
  }
  return client;
}

async function callVisionWithRetry(
  base64Image: string,
  prompt: string,
  maxTokens: number,
  retries = 2
): Promise<string> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await getClient().chat.completions.create({
        model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: `data:image/jpeg;base64,${base64Image}`,
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
        max_tokens: maxTokens,
        temperature: 0.1,
      });

      const text = response.choices[0]?.message?.content || '';
      if (text.trim().length > 0) {
        return text;
      }
    } catch (error) {
      console.error(`Vision attempt ${attempt + 1} failed:`, error);
      if (attempt === retries) throw error;
    }
  }
  return '';
}

function cleanAndParseJson<T>(text: string, fallback: T): T {
  let cleaned = text.replace(/```json\n?/g, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch { /* continue */ }

  const arrayStart = cleaned.indexOf('[');
  const objectStart = cleaned.indexOf('{');

  if (objectStart !== -1) {
    let depth = 0;
    let end = -1;
    for (let i = objectStart; i < cleaned.length; i++) {
      if (cleaned[i] === '{') depth++;
      if (cleaned[i] === '}') depth--;
      if (depth === 0) { end = i; break; }
    }
    if (end !== -1) {
      try {
        return JSON.parse(cleaned.slice(objectStart, end + 1)) as T;
      } catch { /* continue */ }
    }
  }

  if (arrayStart !== -1) {
    let depth = 0;
    let end = -1;
    for (let i = arrayStart; i < cleaned.length; i++) {
      if (cleaned[i] === '[') depth++;
      if (cleaned[i] === ']') depth--;
      if (depth === 0) { end = i; break; }
    }
    if (end !== -1) {
      try {
        return JSON.parse(cleaned.slice(arrayStart, end + 1)) as T;
      } catch { /* continue */ }
    }
  }

  return fallback;
}

const EVIDENCE_PROMPT = `You are a forensic geospatial analyst. Your ONLY job is to extract observable evidence from this image.

DO NOT guess a location.
DO NOT name a city or country.
DO NOT estimate coordinates.

ONLY extract what you can literally see.

Return STRICT JSON with these exact fields:

{
  "description": "detailed description of the entire scene",
  "ocr": [{"text": "readable text", "confidence": 0.95, "category": "sign/name/plate/graffiti/other"}],
  "landmarks": [{"name": "landmark name if famous", "confidence": 0.9}],
  "roadSigns": [{"text": "sign text", "type": "highway/direction/speed/warning/information", "confidence": 0.9}],
  "roadNumbers": [{"number": "A12/Route 66/etc", "confidence": 0.9}],
  "businessNames": [{"name": "business name", "type": "hotel/restaurant/shop/cafe/other", "confidence": 0.9}],
  "architecture": {"style": "building style", "materials": "concrete/brick/wood/etc", "confidence": 0.85},
  "roadAnalysis": {"surface": "asphalt/concrete/gravel/dirt", "markings": "description of lane markings", "drivingSide": "left/right/unknown", "confidence": 0.85},
  "vehicles": [{"type": "car/truck/bus/motorcycle/tuk-tuk/bicycle", "brand": "if visible", "plateStyle": "description of license plate", "confidence": 0.8}],
  "infrastructure": {"powerPoles": "wood/concrete/metal description", "streetLights": "style description", "confidence": 0.8},
  "vegetation": {"type": "tropical/temperate/arid/etc", "trees": ["palm", "pine", "oak", etc], "confidence": 0.8},
  "terrain": {"type": "mountainous/hilly/flat/coastal", "elevation": "high/medium/low/unknown", "confidence": 0.8},
  "climate": {"type": "tropical/subtropical/temperate/arid/cold", "season": "spring/summer/autumn/winter/unknown", "confidence": 0.7},
  "waterBodies": [{"type": "river/lake/ocean/none", "confidence": 0.8}],
  "geographicHints": {"hemisphere": "northern/southern/unknown", "latitudeRange": "tropical/temperate/polar/unknown", "coastalInland": "coastal/inland/unknown", "confidence": 0.6},
  "languages": [{"language": "detected language", "confidence": 0.9}],
  "licensePlates": [{"style": "plate description", "colors": "colors observed", "confidence": 0.8}]
}

Be extremely thorough. Extract every piece of readable text. Identify every vehicle. Describe every sign. Every detail matters for geolocation.

Return ONLY valid JSON. No markdown. No explanations.`;

export async function extractEvidence(buffer: Buffer): Promise<ExtractedEvidence> {
  const base64Image = buffer.toString('base64');

  const text = await callVisionWithRetry(base64Image, EVIDENCE_PROMPT, 4096);

  if (!text) {
    return {
      ocr: [],
      landmarks: [],
      roadSigns: [],
      roadNumbers: [],
      businessNames: [],
      architecture: { style: '', materials: '', confidence: 0 },
      roadAnalysis: { surface: '', markings: '', drivingSide: 'unknown', confidence: 0 },
      vehicles: [],
      infrastructure: { powerPoles: '', streetLights: '', confidence: 0 },
      vegetation: { type: '', trees: [], confidence: 0 },
      terrain: { type: '', elevation: '', confidence: 0 },
      climate: { type: '', season: '', confidence: 0 },
      waterBodies: [],
      geographicHints: { hemisphere: 'unknown', latitudeRange: 'unknown', coastalInland: 'unknown', confidence: 0 },
      languages: [],
      licensePlates: [],
      description: 'Vision analysis failed',
      summary: '',
    };
  }

  const parsed = cleanAndParseJson<Partial<ExtractedEvidence>>(text, {});

  return {
    ocr: parsed.ocr || [],
    landmarks: parsed.landmarks || [],
    roadSigns: parsed.roadSigns || [],
    roadNumbers: parsed.roadNumbers || [],
    businessNames: parsed.businessNames || [],
    architecture: parsed.architecture || { style: '', materials: '', confidence: 0 },
    roadAnalysis: parsed.roadAnalysis || { surface: '', markings: '', drivingSide: 'unknown', confidence: 0 },
    vehicles: parsed.vehicles || [],
    infrastructure: parsed.infrastructure || { powerPoles: '', streetLights: '', confidence: 0 },
    vegetation: parsed.vegetation || { type: '', trees: [], confidence: 0 },
    terrain: parsed.terrain || { type: '', elevation: '', confidence: 0 },
    climate: parsed.climate || { type: '', season: '', confidence: 0 },
    waterBodies: parsed.waterBodies || [],
    geographicHints: parsed.geographicHints || { hemisphere: 'unknown', latitudeRange: 'unknown', coastalInland: 'unknown', confidence: 0 },
    languages: parsed.languages || [],
    licensePlates: parsed.licensePlates || [],
    description: parsed.description || text.substring(0, 500),
    summary: parsed.description || text.substring(0, 500),
  } as ExtractedEvidence;
}

const OCR_PROMPT = `You are an OCR specialist. Your ONLY job is to find and read ALL text visible in this image.

Look very carefully at:
- Any signs (road signs, shop signs, building signs, name plates)
- Any text on buildings or walls
- Any license plates on vehicles (even partial)
- Any text on banners, posters, or advertisements
- Any street name signs or address plates
- Any text on vehicles (company names, route numbers)
- Any graffiti or written markings
- Any numbers visible anywhere

For EACH piece of text found, return:
{
  "text": "the exact text you can read",
  "confidence": 0.9,
  "category": "sign/name/plate/graffiti/street/building/other"
}

Be extremely liberal — if you can see ANY text at all, even partially, include it.
Even if text is blurry, small, or at an angle, try to read it and note the confidence.

Return a JSON object:
{
  "ocr": [{"text": "...", "confidence": 0.9, "category": "sign"}],
  "businessNames": [{"name": "...", "type": "shop/restaurant/hotel/other", "confidence": 0.9}],
  "roadSigns": [{"text": "...", "type": "highway/direction/speed/warning/information", "confidence": 0.9}],
  "roadNumbers": [{"number": "...", "confidence": 0.9}],
  "licensePlates": [{"text": "...", "style": "description", "colors": "colors", "confidence": 0.8}]
}

Return ONLY valid JSON. No markdown. No explanations.`;

export async function extractTextDetails(buffer: Buffer): Promise<ExtractedEvidence> {
  const base64Image = buffer.toString('base64');

  const text = await callVisionWithRetry(base64Image, OCR_PROMPT, 2048);

  if (!text) {
    return {
      ocr: [],
      landmarks: [],
      roadSigns: [],
      roadNumbers: [],
      businessNames: [],
      architecture: { style: '', materials: '', confidence: 0 },
      roadAnalysis: { surface: '', markings: '', drivingSide: 'unknown', confidence: 0 },
      vehicles: [],
      infrastructure: { powerPoles: '', streetLights: '', confidence: 0 },
      vegetation: { type: '', trees: [], confidence: 0 },
      terrain: { type: '', elevation: '', confidence: 0 },
      climate: { type: '', season: '', confidence: 0 },
      waterBodies: [],
      geographicHints: { hemisphere: 'unknown', latitudeRange: 'unknown', coastalInland: 'unknown', confidence: 0 },
      languages: [],
      licensePlates: [],
      description: '',
      summary: '',
    };
  }

  const parsed = cleanAndParseJson<Record<string, unknown>>(text, {});

  return {
    ocr: Array.isArray(parsed.ocr) ? parsed.ocr : [],
    landmarks: [],
    roadSigns: Array.isArray(parsed.roadSigns) ? parsed.roadSigns : [],
    roadNumbers: Array.isArray(parsed.roadNumbers) ? parsed.roadNumbers : [],
    businessNames: Array.isArray(parsed.businessNames) ? parsed.businessNames : [],
    architecture: { style: '', materials: '', confidence: 0 },
    roadAnalysis: { surface: '', markings: '', drivingSide: 'unknown', confidence: 0 },
    vehicles: [],
    infrastructure: { powerPoles: '', streetLights: '', confidence: 0 },
    vegetation: { type: '', trees: [], confidence: 0 },
    terrain: { type: '', elevation: '', confidence: 0 },
    climate: { type: '', season: '', confidence: 0 },
    waterBodies: [],
    geographicHints: { hemisphere: 'unknown', latitudeRange: 'unknown', coastalInland: 'unknown', confidence: 0 },
    languages: [],
    licensePlates: Array.isArray(parsed.licensePlates) ? parsed.licensePlates : [],
    description: '',
    summary: '',
  } as ExtractedEvidence;
}
