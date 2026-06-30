import { ExtractedEvidence, EvidenceScore } from './types';

const EVIDENCE_WEIGHTS: Record<string, number> = {
  landmark: 5,
  ocr_business: 5,
  road_number: 4,
  road_sign: 4,
  license_plate: 4,
  architecture: 3,
  road_markings: 3,
  vegetation: 2,
  climate: 2,
  terrain: 2,
  infrastructure: 1,
  sky: 1,
  trees: 1,
  vehicles: 2,
  water_bodies: 2,
  geographic_hints: 1,
};

export function scoreEvidence(evidence: ExtractedEvidence): EvidenceScore[] {
  const scores: EvidenceScore[] = [];

  // Landmarks - highest value
  for (const landmark of evidence.landmarks) {
    scores.push({
      evidenceType: 'landmark',
      weight: EVIDENCE_WEIGHTS.landmark,
      confidence: landmark.confidence,
      supports: [`Landmark: ${landmark.name}`],
      contradicts: [],
    });
  }

  // OCR / Business names
  for (const ocr of evidence.ocr) {
    if (ocr.confidence > 0.7) {
      scores.push({
        evidenceType: 'ocr_business',
        weight: EVIDENCE_WEIGHTS.ocr_business,
        confidence: ocr.confidence,
        supports: [`Text visible: "${ocr.text}" (${ocr.category})`],
        contradicts: [],
      });
    }
  }

  for (const biz of evidence.businessNames) {
    if (biz.confidence > 0.7) {
      scores.push({
        evidenceType: 'ocr_business',
        weight: EVIDENCE_WEIGHTS.ocr_business,
        confidence: biz.confidence,
        supports: [`Business: ${biz.name} (${biz.type})`],
        contradicts: [],
      });
    }
  }

  // Road numbers
  for (const road of evidence.roadNumbers) {
    if (road.confidence > 0.7) {
      scores.push({
        evidenceType: 'road_number',
        weight: EVIDENCE_WEIGHTS.road_number,
        confidence: road.confidence,
        supports: [`Road number: ${road.number}`],
        contradicts: [],
      });
    }
  }

  // Road signs
  for (const sign of evidence.roadSigns) {
    if (sign.confidence > 0.7) {
      scores.push({
        evidenceType: 'road_sign',
        weight: EVIDENCE_WEIGHTS.road_sign,
        confidence: sign.confidence,
        supports: [`Road sign: ${sign.text} (${sign.type})`],
        contradicts: [],
      });
    }
  }

  // License plates
  for (const plate of evidence.licensePlates) {
    if (plate.confidence > 0.6) {
      scores.push({
        evidenceType: 'license_plate',
        weight: EVIDENCE_WEIGHTS.license_plate,
        confidence: plate.confidence,
        supports: [`License plate: ${plate.style} (${plate.colors})`],
        contradicts: [],
      });
    }
  }

  // Architecture
  if (evidence.architecture.confidence > 0.6 && evidence.architecture.style) {
    scores.push({
      evidenceType: 'architecture',
      weight: EVIDENCE_WEIGHTS.architecture,
      confidence: evidence.architecture.confidence,
      supports: [`Architecture: ${evidence.architecture.style} (${evidence.architecture.materials})`],
      contradicts: [],
    });
  }

  // Road analysis
  if (evidence.roadAnalysis.confidence > 0.6) {
    scores.push({
      evidenceType: 'road_markings',
      weight: EVIDENCE_WEIGHTS.road_markings,
      confidence: evidence.roadAnalysis.confidence,
      supports: [
        `Road surface: ${evidence.roadAnalysis.surface}`,
        `Driving side: ${evidence.roadAnalysis.drivingSide}`,
      ],
      contradicts: [],
    });
  }

  // Vehicles
  for (const vehicle of evidence.vehicles) {
    if (vehicle.confidence > 0.6) {
      const support = [`Vehicle: ${vehicle.type}`];
      if (vehicle.brand) support.push(`Brand: ${vehicle.brand}`);
      if (vehicle.plateStyle) support.push(`Plate: ${vehicle.plateStyle}`);
      scores.push({
        evidenceType: 'vehicles',
        weight: EVIDENCE_WEIGHTS.vehicles,
        confidence: vehicle.confidence,
        supports: support,
        contradicts: [],
      });
    }
  }

  // Vegetation
  if (evidence.vegetation.confidence > 0.5) {
    scores.push({
      evidenceType: 'vegetation',
      weight: EVIDENCE_WEIGHTS.vegetation,
      confidence: evidence.vegetation.confidence,
      supports: [
        `Vegetation: ${evidence.vegetation.type}`,
        `Trees: ${evidence.vegetation.trees.join(', ')}`,
      ],
      contradicts: [],
    });
  }

  // Terrain
  if (evidence.terrain.confidence > 0.5) {
    scores.push({
      evidenceType: 'terrain',
      weight: EVIDENCE_WEIGHTS.terrain,
      confidence: evidence.terrain.confidence,
      supports: [`Terrain: ${evidence.terrain.type}, elevation: ${evidence.terrain.elevation}`],
      contradicts: [],
    });
  }

  // Climate
  if (evidence.climate.confidence > 0.5) {
    scores.push({
      evidenceType: 'climate',
      weight: EVIDENCE_WEIGHTS.climate,
      confidence: evidence.climate.confidence,
      supports: [`Climate: ${evidence.climate.type}, season: ${evidence.climate.season}`],
      contradicts: [],
    });
  }

  // Geographic hints
  if (evidence.geographicHints.confidence > 0.5) {
    const hints = [
      `Hemisphere: ${evidence.geographicHints.hemisphere}`,
      `Latitude: ${evidence.geographicHints.latitudeRange}`,
      `Location: ${evidence.geographicHints.coastalInland}`,
    ];
    scores.push({
      evidenceType: 'geographic_hints',
      weight: EVIDENCE_WEIGHTS.geographic_hints,
      confidence: evidence.geographicHints.confidence,
      supports: hints,
      contradicts: [],
    });
  }

  return scores;
}

export function calculateTotalEvidenceScore(scores: EvidenceScore[]): number {
  if (scores.length === 0) return 0;
  
  const totalWeight = scores.reduce((sum, s) => sum + s.weight * s.confidence, 0);
  const maxPossible = scores.reduce((sum, s) => sum + s.weight, 0);
  
  return maxPossible > 0 ? (totalWeight / maxPossible) * 100 : 0;
}

export function getStrongestEvidence(scores: EvidenceScore[]): string[] {
  return scores
    .sort((a, b) => (b.weight * b.confidence) - (a.weight * a.confidence))
    .slice(0, 5)
    .flatMap(s => s.supports);
}
