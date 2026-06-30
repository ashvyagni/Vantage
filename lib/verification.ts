import { CandidateLocation, SearchResult, ExtractedEvidence, Coordinates } from './types';

function calculateDistance(a: Coordinates, b: Coordinates): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const h = sinHalfLat * sinHalfLat + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinHalfLng * sinHalfLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function findNearbyCandidates(
  candidates: CandidateLocation[],
  threshold: number
): CandidateLocation[][] {
  const groups: CandidateLocation[][] = [];
  const used = new Set<number>();

  for (let i = 0; i < candidates.length; i++) {
    if (used.has(i)) continue;

    const group = [candidates[i]];
    used.add(i);

    for (let j = i + 1; j < candidates.length; j++) {
      if (used.has(j)) continue;
      const dist = calculateDistance(candidates[i].coordinates, candidates[j].coordinates);
      if (dist < threshold) {
        group.push(candidates[j]);
        used.add(j);
      }
    }

    groups.push(group);
  }

  return groups;
}

function scoreCandidate(
  candidate: CandidateLocation,
  evidence: ExtractedEvidence
): number {
  let score = 0;

  // Boost score based on evidence match
  for (const evidenceText of candidate.evidence) {
    const lower = evidenceText.toLowerCase();

    // Check OCR matches
    for (const ocr of evidence.ocr) {
      if (lower.includes(ocr.text.toLowerCase())) {
        score += 5 * ocr.confidence;
      }
    }

    // Check business name matches
    for (const biz of evidence.businessNames) {
      if (lower.includes(biz.name.toLowerCase())) {
        score += 5 * biz.confidence;
      }
    }

    // Check road number matches
    for (const road of evidence.roadNumbers) {
      if (lower.includes(road.number.toLowerCase())) {
        score += 4 * road.confidence;
      }
    }

    // Check landmark matches
    for (const landmark of evidence.landmarks) {
      if (lower.includes(landmark.name.toLowerCase())) {
        score += 5 * landmark.confidence;
      }
    }
  }

  // Boost based on source type
  if (candidate.source === 'landmark') score += 3;
  if (candidate.source === 'business') score += 3;
  if (candidate.source === 'road') score += 2;

  // Normalize to 0-100
  return Math.min(100, score);
}

export async function verifyCandidates(
  candidates: CandidateLocation[],
  searchResults: SearchResult[],
  evidence: ExtractedEvidence,
  addThinking: (step: { id: string; stage: string; content: string; timestamp: number }) => void
): Promise<CandidateLocation[]> {
  addThinking({
    id: `verify-start-${Date.now()}`,
    stage: 'Verification',
    content: `Verifying ${candidates.length} candidate locations...`,
    timestamp: Date.now(),
  });

  // Score each candidate based on evidence match
  const scored = candidates.map(c => ({
    ...c,
    score: scoreCandidate(c, evidence),
    verified: c.score > 0,
  }));

  // Find clusters of nearby candidates (within 50km)
  const clusters = findNearbyCandidates(scored, 50);

  // Boost candidates in clusters (multiple sources agree)
  for (const cluster of clusters) {
    if (cluster.length > 1) {
      const bonus = Math.min(20, cluster.length * 5);
      for (const c of cluster) {
        c.score = Math.min(100, c.score + bonus);
        c.verificationDetails = `Corroborated by ${cluster.length - 1} nearby candidate(s)`;
      }
    }
  }

  // Sort by score
  scored.sort((a, b) => b.score - a.score);

  const verifiedCount = scored.filter(c => c.verified).length;
  addThinking({
    id: `verify-results-${Date.now()}`,
    stage: 'Verification',
    content: `Verification complete.\n${verifiedCount} of ${candidates.length} candidates verified with supporting evidence.\n\nTop candidates:\n${scored.slice(0, 5).map(c => `- ${c.name || c.city || 'Unknown'} (${c.coordinates.lat.toFixed(4)}, ${c.coordinates.lng.toFixed(4)}) — Score: ${c.score.toFixed(0)} — ${c.verificationDetails || 'No corroboration'}`).join('\n')}`,
    timestamp: Date.now(),
  });

  return scored;
}

export function generateCandidates(
  searchResults: SearchResult[],
  countryHint: string
): CandidateLocation[] {
  const candidates: CandidateLocation[] = [];
  const seen = new Set<string>();

  for (const result of searchResults) {
    for (const r of result.results) {
      if (!r.coordinates) continue;

      const key = `${r.coordinates.lat.toFixed(4)},${r.coordinates.lng.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Extract country from address if available
      let country = '';
      let city = '';
      if (r.address) {
        const parts = r.address.split(',').map(p => p.trim());
        // Try to extract country (usually last part)
        for (const part of parts.reverse()) {
          if (part.length > 2 && !/^\d/.test(part)) {
            if (!country) country = part;
            else if (!city) city = part;
          }
        }
      }

      // If country hint provided, filter or prioritize
      if (countryHint && country) {
        const hintLower = countryHint.toLowerCase();
        const countryLower = country.toLowerCase();
        if (!countryLower.includes(hintLower) && !hintLower.includes(countryLower)) {
          continue; // Skip candidates not in the hinted country
        }
      }

      candidates.push({
        coordinates: r.coordinates,
        country: country || countryHint || 'Unknown',
        city: city || undefined,
        name: r.name,
        source: result.source,
        evidence: [`${result.query} → ${r.name}`],
        score: (r.score || 0.5) * 100,
        verified: false,
      });
    }
  }

  return candidates;
}
