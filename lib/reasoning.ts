import OpenAI from 'openai';
import {
  ExtractedEvidence,
  SearchResult,
  CandidateLocation,
  EvidenceScore,
  LocationGuess,
  ThinkingStep,
  ExifResult,
  LandmarkResult,
} from './types';

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.KIMI_API_KEY,
      baseURL: 'https://integrate.api.nvidia.com/v1',
    });
  }
  return client;
}

function cleanAndParseJson<T>(text: string, fallback: T): T {
  let cleaned = text.replace(/```json\n?/g, '').replace(/```/g, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch { /* continue */ }

  const objectStart = cleaned.indexOf('{');
  const arrayStart = cleaned.indexOf('[');

  if (arrayStart !== -1 && (objectStart === -1 || arrayStart < objectStart)) {
    let depth = 0;
    let end = -1;
    for (let i = arrayStart; i < cleaned.length; i++) {
      if (cleaned[i] === '[') depth++;
      if (cleaned[i] === ']') depth--;
      if (depth === 0) { end = i; break; }
    }
    if (end !== -1) {
      try { return JSON.parse(cleaned.slice(arrayStart, end + 1)) as T; } catch { /* */ }
    }
  }

  if (objectStart !== -1) {
    let depth = 0;
    let end = -1;
    for (let i = objectStart; i < cleaned.length; i++) {
      if (cleaned[i] === '{') depth++;
      if (cleaned[i] === '}') depth--;
      if (depth === 0) { end = i; break; }
    }
    if (end !== -1) {
      try { return JSON.parse(cleaned.slice(objectStart, end + 1)) as T; } catch { /* */ }
    }
  }

  return fallback;
}

function buildFullContext(
  exif: ExifResult,
  landmark: LandmarkResult,
  evidence: ExtractedEvidence,
  searchResults: SearchResult[],
  candidates: CandidateLocation[],
  scores: EvidenceScore[],
  countryHint: string
): string {
  let ctx = '';

  // EXIF
  if (exif.found && exif.coordinates) {
    ctx += `GPS COORDINATES (EXACT): ${exif.coordinates.lat}, ${exif.coordinates.lng}\n\n`;
  }

  // Landmark
  if (landmark.found) {
    ctx += `LANDMARK DETECTED: ${landmark.name}\n`;
    if (landmark.location) {
      ctx += `Landmark coordinates: ${landmark.location.lat}, ${landmark.location.lng}\n`;
    }
    ctx += '\n';
  }

  // Country hint
  if (countryHint) {
    ctx += `USER COUNTRY HINT: ${countryHint}\n\n`;
  }

  // Extracted evidence
  ctx += '=== EXTRACTED EVIDENCE ===\n';
  ctx += `Description: ${evidence.description}\n\n`;

  if (evidence.ocr.length > 0) {
    ctx += `OCR/Text:\n${evidence.ocr.map(o => `- "${o.text}" (${o.category}, ${(o.confidence * 100).toFixed(0)}%)`).join('\n')}\n\n`;
  }

  if (evidence.businessNames.length > 0) {
    ctx += `Businesses:\n${evidence.businessNames.map(b => `- ${b.name} (${b.type}, ${(b.confidence * 100).toFixed(0)}%)`).join('\n')}\n\n`;
  }

  if (evidence.roadNumbers.length > 0) {
    ctx += `Road Numbers:\n${evidence.roadNumbers.map(r => `- ${r.number} (${(r.confidence * 100).toFixed(0)}%)`).join('\n')}\n\n`;
  }

  if (evidence.roadSigns.length > 0) {
    ctx += `Road Signs:\n${evidence.roadSigns.map(s => `- ${s.text} (${s.type}, ${(s.confidence * 100).toFixed(0)}%)`).join('\n')}\n\n`;
  }

  if (evidence.landmarks.length > 0) {
    ctx += `Landmarks:\n${evidence.landmarks.map(l => `- ${l.name} (${(l.confidence * 100).toFixed(0)}%)`).join('\n')}\n\n`;
  }

  if (evidence.licensePlates.length > 0) {
    ctx += `License Plates:\n${evidence.licensePlates.map(p => `- ${p.style} (${p.colors}, ${(p.confidence * 100).toFixed(0)}%)`).join('\n')}\n\n`;
  }

  ctx += `Architecture: ${evidence.architecture.style} (${evidence.architecture.materials})\n`;
  ctx += `Road: ${evidence.roadAnalysis.surface}, driving side: ${evidence.roadAnalysis.drivingSide}\n`;
  ctx += `Vehicles: ${evidence.vehicles.map(v => `${v.type}${v.brand ? ` (${v.brand})` : ''}`).join(', ')}\n`;
  ctx += `Vegetation: ${evidence.vegetation.type}, trees: ${evidence.vegetation.trees.join(', ')}\n`;
  ctx += `Terrain: ${evidence.terrain.type}, elevation: ${evidence.terrain.elevation}\n`;
  ctx += `Climate: ${evidence.climate.type}, season: ${evidence.climate.season}\n`;
  ctx += `Languages: ${evidence.languages.map(l => l.language).join(', ')}\n`;
  ctx += `Geographic: ${evidence.geographicHints.hemisphere} hemisphere, ${evidence.geographicHints.latitudeRange}, ${evidence.geographicHints.coastalInland}\n\n`;

  // Search results
  ctx += '=== SEARCH RESULTS ===\n';
  const topResults = searchResults.filter(r => r.results.length > 0).slice(0, 10);
  if (topResults.length === 0) {
    ctx += 'No external search results found. Use the visual evidence and geographic narrowing hypotheses below to reason about location.\n\n';
  } else {
    for (const r of topResults) {
      for (const match of r.results.slice(0, 2)) {
        ctx += `- "${r.query}" → ${match.name} (${match.coordinates?.lat.toFixed(4)}, ${match.coordinates?.lng.toFixed(4)}) [${match.address || 'no address'}]\n`;
      }
    }
  }
  ctx += '\n';

  // Candidates
  ctx += '=== CANDIDATE LOCATIONS ===\n';
  for (const c of candidates.slice(0, 10)) {
    ctx += `- ${c.name || 'Unknown'} (${c.coordinates.lat.toFixed(4)}, ${c.coordinates.lng.toFixed(4)}) — ${c.country}, ${c.city || 'unknown city'} — Score: ${c.score.toFixed(0)} — Source: ${c.source}${c.verificationDetails ? ` — ${c.verificationDetails}` : ''}\n`;
  }
  ctx += '\n';

  // Evidence scores
  ctx += '=== EVIDENCE STRENGTH ===\n';
  const topScores = scores.sort((a, b) => (b.weight * b.confidence) - (a.weight * a.confidence)).slice(0, 10);
  for (const s of topScores) {
    ctx += `- ${s.evidenceType} (weight: ${s.weight}, confidence: ${(s.confidence * 100).toFixed(0)}%): ${s.supports.join('; ')}\n`;
  }

  return ctx;
}

export async function generateFinalReport(
  exif: ExifResult,
  landmark: LandmarkResult,
  evidence: ExtractedEvidence,
  searchResults: SearchResult[],
  candidates: CandidateLocation[],
  scores: EvidenceScore[],
  countryHint: string,
  addThinking: (step: ThinkingStep) => void
): Promise<LocationGuess[]> {
  const context = buildFullContext(exif, landmark, evidence, searchResults, candidates, scores, countryHint);

  addThinking({
    id: `reasoning-context-${Date.now()}`,
    stage: 'Final Analysis',
    content: `Compiled evidence context (${context.length} chars). Reasoning over all collected evidence...`,
    timestamp: Date.now(),
  });

  const response = await getClient().chat.completions.create({
    model: 'moonshotai/kimi-k2.6',
    messages: [
      {
        role: 'system',
        content: `You are a geolocation analyst producing a final investigation report.

You have been given:
1. Extracted visual evidence from the image
2. External search results from multiple sources (may be empty)
3. Candidate locations with verification scores (may be empty)
4. Evidence strength scores

Your job: Produce the FINAL ranked hypotheses.

RULES:
- If GPS coordinates were found in EXIF, that is your #1 answer with confidence "exact"
- If a famous landmark was identified with coordinates, use those with confidence "high"
- For search results, heavily weight locations that appear in MULTIPLE searches
- For candidate locations, favor those with higher verification scores
- NEVER claim more confidence than the evidence supports
- If evidence is weak, return broader regions with lower confidence
- Always explain your reasoning step by step
- Always list supporting AND conflicting evidence

CRITICAL: When search results are empty, you MUST use the visual evidence directly:
- Vegetation type + tree species → narrows latitude and climate zone
- Architecture style + materials → narrows region (e.g., concrete apartments + flat roofs = South/Southeast Asia)
- Terrain (hilly, coastal, flat) → narrows geography
- Vehicle types → can indicate country (auto-rickshaw = India/Sri Lanka/etc.)
- Driving side → narrows to left-hand or right-hand driving countries
- Climate + season → narrows latitude and time of year
- Infrastructure style → narrows development level and region

Combine multiple weak signals: e.g., "coconut palms + hilly + concrete apartments + monsoon clouds + left-hand driving" → coastal South India (Karnataka/Kerala)

If you have geographic narrowing hypotheses from the pipeline, use those as starting points and refine them.

Return ONLY valid JSON array:
[
  {
    "coordinates": { "lat": 12.3456, "lng": 78.9012 },
    "confidence": "exact"|"high"|"medium"|"low"|"unknown",
    "confidenceScore": 75,
    "placeName": "specific place name",
    "region": "state/province",
    "country": "country",
    "reasoning": "detailed step-by-step reasoning",
    "supportingEvidence": ["evidence 1", "evidence 2"],
    "conflictingEvidence": ["any contradictory evidence"],
    "searchSources": ["sources that confirmed this location"]
  }
]

Generate 3-5 hypotheses ranked by likelihood.
Always be honest about uncertainty.
Return ONLY JSON, no markdown.`,
      },
      {
        role: 'user',
        content: context,
      },
    ],
    temperature: 0.3,
    max_tokens: 4096,
  });

  const text = response.choices[0]?.message?.content || '[]';

  addThinking({
    id: `reasoning-result-${Date.now()}`,
    stage: 'Final Analysis',
    content: text,
    timestamp: Date.now(),
  });

  let parsed = cleanAndParseJson<unknown>(text, []);

  // Handle wrapped responses like {"guesses": [...]} or {"locations": [...]} or {"hypotheses": [...]}
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    const guessesArr = obj.guesses || obj.locations || obj.hypotheses || obj.results || obj.data;
    if (Array.isArray(guessesArr)) {
      parsed = guessesArr;
    } else {
      // Try to find any array value in the object
      for (const val of Object.values(obj)) {
        if (Array.isArray(val) && val.length > 0 && val[0]?.coordinates) {
          parsed = val;
          break;
        }
      }
    }
  }

  if (!Array.isArray(parsed)) {
    parsed = [];
  }

  return (parsed as LocationGuess[]).filter(g =>
    g.coordinates &&
    typeof g.coordinates.lat === 'number' &&
    typeof g.coordinates.lng === 'number' &&
    g.confidence &&
    typeof g.confidenceScore === 'number'
  );
}

export interface GeographicHypothesis {
  country: string;
  region: string;
  city?: string;
  lat: number;
  lng: number;
  reasoning: string;
  confidence: number;
}

export async function narrowGeographicRegion(
  evidence: ExtractedEvidence,
  countryHint: string,
  addThinking: (step: ThinkingStep) => void
): Promise<GeographicHypothesis[]> {
  // Build a focused context from visual clues only
  let context = '';
  context += `Description: ${evidence.description}\n`;
  context += `Vegetation: ${evidence.vegetation.type}, trees: ${evidence.vegetation.trees.join(', ')}\n`;
  context += `Terrain: ${evidence.terrain.type}, elevation: ${evidence.terrain.elevation}\n`;
  context += `Climate: ${evidence.climate.type}, season: ${evidence.climate.season}\n`;
  context += `Architecture: ${evidence.architecture.style}, materials: ${evidence.architecture.materials}\n`;
  context += `Road: ${evidence.roadAnalysis.surface}, driving side: ${evidence.roadAnalysis.drivingSide}\n`;
  context += `Vehicles: ${evidence.vehicles.map(v => v.type).filter(t => t && t !== 'unknown').join(', ')}\n`;
  context += `Languages: ${evidence.languages.map(l => l.language).join(', ')}\n`;
  context += `Geographic: ${evidence.geographicHints.hemisphere} hemisphere, ${evidence.geographicHints.latitudeRange}, ${evidence.geographicHints.coastalInland}\n`;
  if (countryHint) {
    context += `\nUser country hint: ${countryHint}`;
  }

  addThinking({
    id: `geo-narrow-${Date.now()}`,
    stage: 'Geographic Narrowing',
    content: `Analyzing visual evidence to identify likely regions...\n\n${context}`,
    timestamp: Date.now(),
  });

  try {
    const response = await getClient().chat.completions.create({
      model: 'moonshotai/kimi-k2.6',
      messages: [
        {
          role: 'system',
          content: `You are a geographic profiling expert. Analyze the visual evidence from an image and identify the 3-5 most likely specific regions where the photo was taken.

You will receive visual evidence (vegetation, terrain, architecture, climate, vehicles, etc.) and possibly a user country hint.

RULES:
- Use ALL available evidence: vegetation type, tree species, architecture style, road analysis, climate, terrain, vehicle types
- Consider combinations: e.g., "coconut palms + hilly + concrete apartments + monsoon clouds" → coastal South India
- If a country hint is provided, focus on specific regions/cities within that country
- Consider elevation clues: hilly terrain + tropical vegetation suggests foothills or coastal highlands
- Architecture style matters: flat-roof concrete apartments are common in South Asia, Southeast Asia, Latin America
- Be specific with coordinates (city-level, not country-level)
- If evidence is truly ambiguous, provide multiple hypotheses across different regions

Return ONLY valid JSON array:
[
  {
    "country": "country name",
    "region": "specific region or state",
    "city": "specific city if identifiable",
    "lat": 12.3456,
    "lng": 78.9012,
    "reasoning": "why this region matches the evidence",
    "confidence": 0.8
  }
]

Return ONLY JSON, no markdown.`,
        },
        {
          role: 'user',
          content: context,
        },
      ],
      temperature: 0.2,
      max_tokens: 2048,
    });

    const text = response.choices[0]?.message?.content || '[]';
    let parsed = cleanAndParseJson<unknown>(text, []);

    // Handle wrapped responses
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      const arr = obj.hypotheses || obj.regions || obj.locations || obj.results;
      if (Array.isArray(arr)) {
        parsed = arr;
      }
    }

    if (!Array.isArray(parsed)) {
      parsed = [];
    }

    const hypotheses = (parsed as GeographicHypothesis[]).filter(h =>
      h.country && typeof h.lat === 'number' && typeof h.lng === 'number'
    );

    addThinking({
      id: `geo-narrow-result-${Date.now()}`,
      stage: 'Geographic Narrowing',
      content: `Geographic narrowing complete. Identified ${hypotheses.length} likely regions:\n${hypotheses.map(h => `- ${h.city || h.region}, ${h.country} (${h.lat.toFixed(2)}, ${h.lng.toFixed(2)}) — ${(h.confidence * 100).toFixed(0)}%\n  ${h.reasoning}`).join('\n')}`,
      timestamp: Date.now(),
    });

    return hypotheses;
  } catch (error) {
    console.error('Geographic narrowing failed:', error);
    addThinking({
      id: `geo-narrow-error-${Date.now()}`,
      stage: 'Geographic Narrowing',
      content: `Geographic narrowing failed: ${error instanceof Error ? error.message : 'Unknown error'}. Proceeding with search.`,
      timestamp: Date.now(),
    });
    return [];
  }
}
