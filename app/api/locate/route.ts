import { NextRequest } from 'next/server';
import { extractExifGps } from '@/lib/exif';
import { detectLandmark } from '@/lib/landmark';
import { extractEvidence, extractTextDetails } from '@/lib/vision';
import { searchForEvidence } from '@/lib/search';
import { generateCandidates, verifyCandidates } from '@/lib/verification';
import { scoreEvidence } from '@/lib/scoring';
import { generateFinalReport, narrowGeographicRegion } from '@/lib/reasoning';
import { PipelineResult, ThinkingStep } from '@/lib/types';

export const maxDuration = 60;

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const formData = await request.formData();
    const file = formData.get('image') as File | null;

    if (!file) {
      return new Response(
        JSON.stringify({ success: false, guesses: [], evidence: { exif: { found: false }, landmark: { found: false }, vision: { description: '', clues: [] }, searchResults: [], candidates: [], scores: [] }, error: 'No image provided' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const countryHint = formData.get('countryHint') as string || '';

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (data: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        };

        const sendStep = (step: ThinkingStep) => {
          send({ type: 'thinking', step });
        };

        const sendStage = (id: string, status: string, message?: string) => {
          send({ type: 'stage', id, status, message });
        };

        try {
          // Stage 1: EXIF
          sendStage('exif', 'running');
          sendStep({
            id: `exif-${Date.now()}`,
            stage: 'Evidence Extraction',
            content: 'Reading EXIF metadata...',
            timestamp: Date.now(),
          });

          const exif = await extractExifGps(buffer);
          sendStage('exif', 'complete', exif.found ? `GPS: ${exif.coordinates?.lat}, ${exif.coordinates?.lng}` : 'No GPS');
          sendStep({
            id: `exif-result-${Date.now()}`,
            stage: 'Evidence Extraction',
            content: exif.found
              ? `EXACT GPS coordinates found: ${exif.coordinates?.lat}, ${exif.coordinates?.lng}`
              : 'No GPS metadata found.',
            timestamp: Date.now(),
          });

          // Stage 2: Landmark
          sendStage('landmark', 'running');
          const landmark = await detectLandmark(buffer);
          sendStage('landmark', 'complete', landmark.found ? `${landmark.name}` : 'None');

          // Stage 3: Vision Evidence Extraction
          sendStage('vision', 'running');
          sendStep({
            id: `vision-${Date.now()}`,
            stage: 'Evidence Extraction',
            content: 'Analyzing image for geolocation evidence...',
            timestamp: Date.now(),
          });

          const vision = await extractEvidence(buffer);

          // Stage 3b: Focused OCR/text extraction pass
          sendStep({
            id: `vision-ocr-${Date.now()}`,
            stage: 'Evidence Extraction',
            content: 'Running focused text extraction pass...',
            timestamp: Date.now(),
          });

          const textDetails = await extractTextDetails(buffer);
          // Merge text findings into vision results
          if (textDetails.ocr.length > 0) {
            vision.ocr = [...vision.ocr, ...textDetails.ocr];
          }
          if (textDetails.businessNames.length > 0) {
            vision.businessNames = [...vision.businessNames, ...textDetails.businessNames];
          }
          if (textDetails.roadSigns.length > 0) {
            vision.roadSigns = [...vision.roadSigns, ...textDetails.roadSigns];
          }
          if (textDetails.roadNumbers.length > 0) {
            vision.roadNumbers = [...vision.roadNumbers, ...textDetails.roadNumbers];
          }
          if (textDetails.licensePlates.length > 0) {
            vision.licensePlates = [...vision.licensePlates, ...textDetails.licensePlates];
          }

          const evidenceSummary = [
            vision.ocr.length > 0 ? `${vision.ocr.length} text items` : null,
            vision.businessNames.length > 0 ? `${vision.businessNames.length} businesses` : null,
            vision.roadNumbers.length > 0 ? `${vision.roadNumbers.length} road numbers` : null,
            vision.landmarks.length > 0 ? `${vision.landmarks.length} landmarks` : null,
            vision.vehicles.length > 0 ? `${vision.vehicles.length} vehicles` : null,
          ].filter(Boolean).join(', ') || 'basic observations';

          sendStage('vision', 'complete', evidenceSummary);
          sendStep({
            id: `vision-result-${Date.now()}`,
            stage: 'Evidence Extraction',
            content: `Extracted evidence:\n${vision.description}\n\nKey findings:\n- OCR: ${vision.ocr.length} text items\n- Businesses: ${vision.businessNames.length}\n- Road numbers: ${vision.roadNumbers.length}\n- Road signs: ${vision.roadSigns.length}\n- Landmarks: ${vision.landmarks.length}\n- Vehicles: ${vision.vehicles.length}\n- Architecture: ${vision.architecture.style}\n- Vegetation: ${vision.vegetation.type}\n- Terrain: ${vision.terrain.type}`,
            timestamp: Date.now(),
          });

          // Stage 3c: Geographic Narrowing — identify likely regions before searching
          sendStage('geographic', 'running');
          const geoHypotheses = await narrowGeographicRegion(vision, countryHint, sendStep);
          sendStage('geographic', 'complete', `${geoHypotheses.length} regions identified`);

          // Stage 4: External Search — enriched with geographic narrowing results
          sendStage('search', 'running');
          const searchResults = await searchForEvidence(vision, countryHint, sendStep, geoHypotheses);
          const totalSearchResults = searchResults.reduce((sum, r) => sum + r.results.length, 0);
          sendStage('search', 'complete', `${totalSearchResults} results from ${searchResults.filter(r => r.results.length > 0).length} queries`);

          // Stage 5: Generate Candidates
          sendStep({
            id: `candidates-${Date.now()}`,
            stage: 'Candidate Generation',
            content: 'Generating candidate locations from search results...',
            timestamp: Date.now(),
          });

          const candidates = generateCandidates(searchResults, countryHint);
          sendStep({
            id: `candidates-result-${Date.now()}`,
            stage: 'Candidate Generation',
            content: `Generated ${candidates.length} candidate locations.\n\nTop candidates:\n${candidates.slice(0, 5).map(c => `- ${c.name || 'Unknown'} (${c.coordinates.lat.toFixed(4)}, ${c.coordinates.lng.toFixed(4)}) — ${c.country}`).join('\n')}`,
            timestamp: Date.now(),
          });

          // Stage 6: Verify Candidates
          sendStage('verification', 'running');
          const verified = await verifyCandidates(candidates, searchResults, vision, sendStep);
          sendStage('verification', 'complete', `${verified.filter(c => c.verified).length} verified`);

          // Stage 7: Score Evidence
          sendStep({
            id: `scoring-${Date.now()}`,
            stage: 'Evidence Scoring',
            content: 'Calculating evidence weights...',
            timestamp: Date.now(),
          });

          const scores = scoreEvidence(vision);
          const totalScore = scores.reduce((sum, s) => sum + s.weight * s.confidence, 0) / scores.reduce((sum, s) => sum + s.weight, 0) * 100;
          sendStep({
            id: `scoring-result-${Date.now()}`,
            stage: 'Evidence Scoring',
            content: `Evidence score: ${totalScore.toFixed(0)}%\n\nStrongest evidence:\n${scores.sort((a, b) => (b.weight * b.confidence) - (a.weight * a.confidence)).slice(0, 5).map(s => `- ${s.evidenceType}: ${s.supports[0]}`).join('\n')}`,
            timestamp: Date.now(),
          });

          // Stage 8: Final Reasoning
          sendStage('reasoning', 'running');
          const rawGuesses = await generateFinalReport(
            exif, landmark, vision, searchResults, verified, scores, countryHint, sendStep
          );
          const guesses = Array.isArray(rawGuesses) ? rawGuesses : [];
          sendStage('reasoning', 'complete', `${guesses.length} hypotheses`);

          const result: PipelineResult = {
            success: true,
            guesses,
            evidence: { exif, landmark, vision, searchResults, candidates: verified, scores },
          };

          send({ type: 'result', result });
        } catch (error) {
          console.error('Pipeline error:', error);
          send({ type: 'error', error: error instanceof Error ? error.message : 'Pipeline failed' });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Request error:', error);
    return new Response(
      JSON.stringify({ success: false, guesses: [], evidence: { exif: { found: false }, landmark: { found: false }, vision: { description: '', clues: [] }, searchResults: [], candidates: [], scores: [] }, error: 'Request failed' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
