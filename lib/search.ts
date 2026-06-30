import { ExtractedEvidence, SearchQuery, SearchResult, Coordinates } from './types';
import { GeographicHypothesis } from './reasoning';

interface NominatimResult {
  place_id: number;
  licence: string;
  osm_type: string;
  osm_id: number;
  lat: string;
  lon: string;
  display_name: string;
  type: string;
  importance: number;
}

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
}

function buildSearchQueries(evidence: ExtractedEvidence, countryHint: string, geoHypotheses: GeographicHypothesis[] = []): SearchQuery[] {
  const queries: SearchQuery[] = [];
  const country = countryHint ? ` ${countryHint}` : '';

  // Geographic hypotheses — highest priority, most targeted queries
  for (const h of geoHypotheses.slice(0, 3)) {
    const loc = h.city || h.region;
    if (loc && h.country) {
      queries.push({ query: `${loc} ${h.country}`, source: 'geographic', priority: 5 });
      // Also search for the specific place name if we have one
      if (h.city) {
        queries.push({ query: h.city, source: 'geographic', priority: 5 });
      }
    }
  }

  // OCR text - highest priority
  for (const ocr of evidence.ocr) {
    if (ocr.confidence > 0.5 && ocr.text.length > 2) {
      queries.push({ query: ocr.text, source: 'ocr', priority: 5 });
      if (countryHint) {
        queries.push({ query: `${ocr.text} ${countryHint}`, source: 'ocr', priority: 5 });
      }
    }
  }

  // Business names
  for (const biz of evidence.businessNames) {
    if (biz.confidence > 0.5) {
      queries.push({ query: biz.name, source: 'business', priority: 5 });
      if (countryHint) {
        queries.push({ query: `${biz.name} ${countryHint}`, source: 'business', priority: 5 });
      }
    }
  }

  // Road numbers
  for (const road of evidence.roadNumbers) {
    if (road.confidence > 0.5) {
      queries.push({ query: `highway ${road.number}`, source: 'road', priority: 4 });
      if (countryHint) {
        queries.push({ query: `highway ${road.number} ${countryHint}`, source: 'road', priority: 4 });
      }
    }
  }

  // Road signs
  for (const sign of evidence.roadSigns) {
    if (sign.confidence > 0.5 && sign.text.length > 1) {
      queries.push({ query: `road sign ${sign.text}`, source: 'sign', priority: 4 });
      if (countryHint) {
        queries.push({ query: `road sign ${sign.text} ${countryHint}`, source: 'sign', priority: 4 });
      }
    }
  }

  // Landmarks
  for (const landmark of evidence.landmarks) {
    if (landmark.confidence > 0.5) {
      queries.push({ query: landmark.name, source: 'landmark', priority: 5 });
      queries.push({ query: `${landmark.name} coordinates`, source: 'landmark', priority: 5 });
    }
  }

  // Vehicles can hint at country/region
  // Aggregate vehicle evidence first, then build queries from the aggregate
  const vehicleTypes = new Set<string>();
  const vehicleBrands = new Set<string>();
  let hasAutoRickshaw = false;
  let hasIndianPlate = false;

  for (const vehicle of evidence.vehicles) {
    if (vehicle.confidence > 0.6) {
      if (vehicle.type && vehicle.type !== 'unknown' && vehicle.type.length > 1) {
        vehicleTypes.add(vehicle.type);
      }
      if (vehicle.brand && vehicle.brand !== 'unknown' && vehicle.brand !== 'not visible' && vehicle.brand.length > 1) {
        vehicleBrands.add(vehicle.brand);
      }
      if (vehicle.type === 'tuk-tuk' || vehicle.type === 'auto-rickshaw' || vehicle.type === 'auto rickshaw') {
        hasAutoRickshaw = true;
      }
      if (vehicle.plateStyle && vehicle.plateStyle.toLowerCase().includes('india')) {
        hasIndianPlate = true;
      }
    }
  }

  // Build meaningful queries from aggregated vehicle evidence
  if (hasAutoRickshaw) {
    queries.push({ query: `auto rickshaw ${countryHint || 'India'}`, source: 'vehicle', priority: 5 });
  }
  if (vehicleTypes.size > 0) {
    const typeList = Array.from(vehicleTypes).join(' ');
    if (countryHint) {
      queries.push({ query: `${typeList} ${countryHint}`, source: 'vehicle', priority: 3 });
    }
  }
  if (vehicleBrands.size > 0) {
    const brandList = Array.from(vehicleBrands).join(' ');
    if (countryHint) {
      queries.push({ query: `${brandList} ${countryHint}`, source: 'vehicle', priority: 3 });
    }
  }

  // License plates can hint at country/region
  for (const plate of evidence.licensePlates) {
    if (plate.confidence > 0.6) {
      queries.push({ query: `license plate ${plate.style} ${plate.colors}`, source: 'plate', priority: 3 });
    }
  }

  // Architecture style can narrow region
  if (evidence.architecture.confidence > 0.6 && evidence.architecture.style) {
    queries.push({ query: `${evidence.architecture.style} architecture ${countryHint || ''}`, source: 'architecture', priority: 2 });
  }

  // Vegetation/terrain for region narrowing
  if (evidence.vegetation.confidence > 0.5 && evidence.vegetation.trees.length > 0) {
    queries.push({ query: `${evidence.vegetation.trees.join(' ')} forest ${evidence.terrain.type || ''}`, source: 'vegetation', priority: 1 });
  }

  // Description-based queries — extract key scene elements and build searchable queries
  if (evidence.description && evidence.description.length > 20) {
    const desc = evidence.description.toLowerCase();

    // Extract distinctive scene elements
    const sceneElements: string[] = [];
    if (desc.includes('apartment') || desc.includes('residential')) sceneElements.push('apartment complex');
    if (desc.includes('hill') || desc.includes('hilly')) sceneElements.push('hilly terrain');
    if (desc.includes('palm') || desc.includes('coconut')) sceneElements.push('coconut palm');
    if (desc.includes('parking')) sceneElements.push('parking lot');
    if (desc.includes('forest')) sceneElements.push('forest');
    if (desc.includes('road')) sceneElements.push('road');
    if (desc.includes('building')) sceneElements.push('building');
    if (desc.includes('cloud') || desc.includes('monsoon')) sceneElements.push('monsoon climate');

    // Build description-based queries
    if (sceneElements.length > 0) {
      const baseQuery = sceneElements.slice(0, 4).join(' ');
      if (countryHint) {
        queries.push({ query: `${baseQuery} ${countryHint}`, source: 'description', priority: 3 });
      }
      // Also try Nominatim-style search with just scene + country
      if (countryHint) {
        queries.push({ query: `${sceneElements[0]} ${countryHint}`, source: 'description', priority: 2 });
      }
    }

    // Extract potential place-like words from description
    // Look for capitalized words that might be names (after the first word)
    const words = evidence.description.split(/\s+/);
    const capitalizedWords = words.filter(w => /^[A-Z][a-z]{3,}/.test(w) && !['The', 'This', 'These', 'Those', 'With', 'From', 'Into', 'Over', 'Under', 'Between'].includes(w));
    if (capitalizedWords.length > 0 && countryHint) {
      queries.push({ query: `${capitalizedWords.slice(0, 3).join(' ')} ${countryHint}`, source: 'description', priority: 2 });
    }
  }

  // Sort by priority
  queries.sort((a, b) => b.priority - a.priority);

  // If no queries generated, try using the description as a last resort
  if (queries.length === 0 && evidence.description && evidence.description.length > 5) {
    const descWords = evidence.description.split(/\s+/).slice(0, 8).join(' ');
    queries.push({ query: descWords, source: 'description', priority: 1 });
    if (countryHint) {
      queries.push({ query: `${descWords} ${countryHint}`, source: 'description', priority: 2 });
    }
  }

  // Limit to top queries to avoid too many API calls
  return queries.slice(0, 20);
}

async function searchNominatim(query: string): Promise<SearchResult> {
  try {
    const encoded = encodeURIComponent(query);
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=5&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'Vantage/1.0 (geolocation-investigator)',
        },
      }
    );

    if (!response.ok) return { query, source: 'nominatim', results: [] };

    const data: NominatimResult[] = await response.json();

    return {
      query,
      source: 'nominatim',
      results: data.map(r => ({
        name: r.display_name.split(',')[0],
        coordinates: { lat: parseFloat(r.lat), lng: parseFloat(r.lon) },
        address: r.display_name,
        type: r.type,
        score: r.importance,
      })),
    };
  } catch {
    return { query, source: 'nominatim', results: [] };
  }
}

async function searchOverpass(query: string): Promise<SearchResult> {
  try {
    // Search for features matching the query
    const overpassQuery = `
      [out:json][timeout:10];
      (
        node["name"~"${query}",i](0,-180,180,180);
        way["name"~"${query}",i](0,-180,180,180);
      );
      out center 5;
    `;

    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      body: `data=${encodeURIComponent(overpassQuery)}`,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    if (!response.ok) return { query, source: 'overpass', results: [] };

    const data = await response.json();
    const elements: OverpassElement[] = data.elements || [];

    return {
      query,
      source: 'overpass',
      results: elements
        .filter(e => e.lat && e.lon)
        .map(e => ({
          name: e.tags?.name || query,
          coordinates: { lat: e.lat!, lng: e.lon! },
          address: e.tags?.['addr:full'] || e.tags?.['addr:street'] || '',
          type: e.tags?.building ? 'building' : e.tags?.amenity || 'feature',
          description: e.tags?.description || '',
          score: 0.5,
        })),
    };
  } catch {
    return { query, source: 'overpass', results: [] };
  }
}

async function searchWikipedia(query: string): Promise<SearchResult> {
  try {
    const encoded = encodeURIComponent(query);
    const response = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`
    );

    if (!response.ok) return { query, source: 'wikipedia', results: [] };

    const data = await response.json();

    if (data.type === 'standard' && data.coordinates) {
      return {
        query,
        source: 'wikipedia',
        results: [{
          name: data.title,
          coordinates: { lat: data.coordinates.lat, lng: data.coordinates.lon },
          address: data.extract?.substring(0, 200) || '',
          type: 'landmark',
          description: data.extract || '',
          score: 0.8,
        }],
      };
    }

    return { query, source: 'wikipedia', results: [] };
  } catch {
    return { query, source: 'wikipedia', results: [] };
  }
}

export async function searchForEvidence(
  evidence: ExtractedEvidence,
  countryHint: string,
  addThinking: (step: { id: string; stage: string; content: string; timestamp: number }) => void,
  geoHypotheses: GeographicHypothesis[] = []
): Promise<SearchResult[]> {
  const queries = buildSearchQueries(evidence, countryHint, geoHypotheses);

  addThinking({
    id: `search-start-${Date.now()}`,
    stage: 'External Search',
    content: `Generated ${queries.length} search queries from evidence:\n${queries.map(q => `- "${q.query}" (${q.source}, priority: ${q.priority})`).join('\n')}`,
    timestamp: Date.now(),
  });

  const results: SearchResult[] = [];

  // Execute searches in batches to avoid rate limiting
  const batchSize = 3;
  for (let i = 0; i < queries.length; i += batchSize) {
    const batch = queries.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (q) => {
        // Try multiple search sources
        const [nominatim, overpass, wikipedia] = await Promise.all([
          searchNominatim(q.query),
          searchOverpass(q.query),
          searchWikipedia(q.query),
        ]);

        // Combine results, prioritizing more specific sources
        const combined = {
          query: q.query,
          source: q.source,
          results: [
            ...nominatim.results,
            ...overpass.results,
            ...wikipedia.results,
          ],
        };

        return combined;
      })
    );

    results.push(...batchResults);
  }

  const totalResults = results.reduce((sum, r) => sum + r.results.length, 0);
  addThinking({
    id: `search-results-${Date.now()}`,
    stage: 'External Search',
    content: `Search complete. Found ${totalResults} potential matches across ${results.length} queries.\n\nTop results:\n${results
      .filter(r => r.results.length > 0)
      .slice(0, 5)
      .map(r => `- "${r.query}" → ${r.results[0]?.name} (${r.results[0]?.coordinates?.lat.toFixed(4)}, ${r.results[0]?.coordinates?.lng.toFixed(4)})`)
      .join('\n') || 'No matches found'}`,
    timestamp: Date.now(),
  });

  return results;
}
