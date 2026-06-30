export type ConfidenceTier = 'exact' | 'high' | 'medium' | 'low' | 'unknown';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface ExifResult {
  found: boolean;
  coordinates?: Coordinates;
  raw?: Record<string, unknown>;
}

export interface LandmarkResult {
  found: boolean;
  name?: string;
  description?: string;
  score?: number;
  location?: Coordinates;
}

export interface ExtractedEvidence {
  ocr: Array<{ text: string; confidence: number; category: string }>;
  landmarks: Array<{ name: string; confidence: number }>;
  roadSigns: Array<{ text: string; type: string; confidence: number }>;
  roadNumbers: Array<{ number: string; confidence: number }>;
  businessNames: Array<{ name: string; type: string; confidence: number }>;
  architecture: { style: string; materials: string; confidence: number };
  roadAnalysis: { surface: string; markings: string; drivingSide: string; confidence: number };
  vehicles: Array<{ type: string; brand?: string; plateStyle?: string; confidence: number }>;
  infrastructure: { powerPoles: string; streetLights: string; confidence: number };
  vegetation: { type: string; trees: string[]; confidence: number };
  terrain: { type: string; elevation: string; confidence: number };
  climate: { type: string; season: string; confidence: number };
  waterBodies: Array<{ type: string; confidence: number }>;
  geographicHints: { hemisphere: string; latitudeRange: string; coastalInland: string; confidence: number };
  languages: Array<{ language: string; confidence: number }>;
  licensePlates: Array<{ style: string; colors: string; confidence: number }>;
  description: string;
  summary: string;
}

export interface SearchQuery {
  query: string;
  source: string;
  priority: number;
}

export interface SearchResult {
  query: string;
  source: string;
  results: Array<{
    name: string;
    coordinates?: Coordinates;
    address?: string;
    type?: string;
    description?: string;
    score?: number;
  }>;
}

export interface CandidateLocation {
  coordinates: Coordinates;
  country: string;
  city?: string;
  region?: string;
  name?: string;
  source: string;
  evidence: string[];
  score: number;
  verified: boolean;
  verificationDetails?: string;
}

export interface EvidenceScore {
  evidenceType: string;
  weight: number;
  confidence: number;
  supports: string[];
  contradicts: string[];
}

export interface LocationGuess {
  coordinates: Coordinates;
  confidence: ConfidenceTier;
  confidenceScore: number;
  placeName?: string;
  region?: string;
  country?: string;
  reasoning: string;
  supportingEvidence: string[];
  conflictingEvidence: string[];
  searchSources: string[];
}

export interface EvidenceLog {
  exif: ExifResult;
  landmark: LandmarkResult;
  vision: ExtractedEvidence;
  searchResults: SearchResult[];
  candidates: CandidateLocation[];
  scores: EvidenceScore[];
  reasoning?: string;
}

export interface PipelineResult {
  success: boolean;
  guesses: LocationGuess[];
  evidence: EvidenceLog;
  thinking?: ThinkingStep[];
  error?: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'complete' | 'error';
  message?: string;
}

export interface ThinkingStep {
  id: string;
  stage: string;
  content: string;
  timestamp: number;
}
