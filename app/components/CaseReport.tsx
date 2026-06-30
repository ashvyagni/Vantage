'use client';

import ConfidenceLadder from './ConfidenceLadder';
import { LocationGuess } from '@/lib/types';

interface CaseReportProps {
  guesses: LocationGuess[];
  imagePreview: string | null;
  fileName: string | null;
}

export default function CaseReport({ guesses, imagePreview, fileName }: CaseReportProps) {
  const topGuess = guesses[0];

  const getConfidenceColor = (score: number) => {
    if (score >= 75) return 'text-accent';
    if (score >= 50) return 'text-yellow-500';
    if (score >= 25) return 'text-accent-teal';
    return 'text-text-secondary';
  };

  const getConfidenceLabel = (score: number) => {
    if (score >= 75) return 'HIGH CONFIDENCE';
    if (score >= 50) return 'MODERATE CONFIDENCE';
    if (score >= 25) return 'LOW CONFIDENCE';
    return 'INSUFFICIENT DATA';
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Case Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-text-primary">
            Case Report
          </h2>
          <p className="font-mono text-xs text-text-secondary mt-1">
            Investigation #{Math.floor(Math.random() * 9000 + 1000)}
          </p>
        </div>
        <div className="text-right">
          <div className="font-mono text-[10px] text-text-secondary uppercase">Hypotheses</div>
          <div className="font-mono text-lg font-bold text-accent">{guesses.length}</div>
        </div>
      </div>

      {/* Image Preview */}
      {imagePreview && (
        <div className="relative rounded-lg overflow-hidden border border-surface-lighter">
          <img src={imagePreview} alt="Investigated" className="w-full h-32 object-cover" />
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-surface/90 to-transparent p-3">
            <div className="font-mono text-xs text-text-secondary">{fileName}</div>
          </div>
        </div>
      )}

      {/* Top Hypothesis */}
      {topGuess && (
        <div className="evidence-card rounded-lg p-4 border border-accent/20">
          <div className="flex items-center gap-2 mb-3">
            <span className="font-mono text-[10px] text-accent uppercase tracking-wider font-semibold">
              Primary Hypothesis
            </span>
          </div>

          <div className="flex items-start justify-between gap-4 mb-3">
            <div>
              <div className="font-display text-base font-bold text-text-primary">
                {topGuess.placeName || 'Unknown Location'}
              </div>
              <div className="font-mono text-xs text-text-secondary mt-1">
                {[topGuess.region, topGuess.country].filter(Boolean).join(', ')}
              </div>
              <div className="font-mono text-xs text-accent mt-1">
                {topGuess.coordinates.lat.toFixed(6)}, {topGuess.coordinates.lng.toFixed(6)}
              </div>
            </div>
            <ConfidenceLadder
              tier={topGuess.confidence}
              score={topGuess.confidenceScore}
            />
          </div>

          <div className="text-xs text-text-primary leading-relaxed whitespace-pre-wrap">
            {topGuess.reasoning}
          </div>

          {topGuess.supportingEvidence && topGuess.supportingEvidence.length > 0 && (
            <div className="mt-4 pt-3 border-t border-surface-lighter">
              <div className="font-mono text-[10px] text-text-secondary uppercase tracking-wider mb-2">
                Supporting Evidence
              </div>
              <div className="flex flex-col gap-1">
                {topGuess.supportingEvidence.map((evidence, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="text-accent-teal text-xs mt-0.5">✓</span>
                    <span className="font-mono text-[11px] text-text-primary/80">{evidence}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Alternative Hypotheses */}
      {guesses.length > 1 && (
        <div>
          <div className="font-mono text-[10px] text-text-secondary uppercase tracking-wider mb-3">
            Alternative Hypotheses
          </div>
          <div className="flex flex-col gap-2">
            {guesses.slice(1).map((guess, index) => (
              <div key={index} className="evidence-card rounded-lg p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-text-secondary">#{index + 2}</span>
                      <span className="font-mono text-xs font-medium text-text-primary">
                        {guess.placeName || 'Unknown'}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-text-secondary mt-0.5">
                      {[guess.region, guess.country].filter(Boolean).join(', ')}
                    </div>
                    <div className="font-mono text-[11px] text-accent/70 mt-0.5">
                      {guess.coordinates.lat.toFixed(4)}, {guess.coordinates.lng.toFixed(4)}
                    </div>
                  </div>
                  <ConfidenceLadder
                    tier={guess.confidence}
                    score={guess.confidenceScore}
                    compact
                  />
                </div>
                {guess.reasoning && (
                  <div className="mt-2 text-[11px] text-text-secondary leading-relaxed">
                    {guess.reasoning.substring(0, 200)}{guess.reasoning.length > 200 ? '...' : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confidence Distribution */}
      <div>
        <div className="font-mono text-[10px] text-text-secondary uppercase tracking-wider mb-3">
          Confidence Distribution
        </div>
        <div className="flex gap-1 h-2">
          {guesses.map((guess, i) => (
            <div
              key={i}
              className="flex-1 rounded-full transition-all duration-500"
              style={{
                backgroundColor: guess.confidenceScore >= 75
                  ? '#d97b3f'
                  : guess.confidenceScore >= 50
                  ? '#c9a227'
                  : guess.confidenceScore >= 25
                  ? '#5b8c85'
                  : '#9a9590',
                opacity: 0.3 + (guess.confidenceScore / 100) * 0.7,
              }}
            />
          ))}
        </div>
        <div className="flex justify-between mt-1">
          <span className="font-mono text-[9px] text-text-secondary">Low</span>
          <span className="font-mono text-[9px] text-text-secondary">High</span>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="text-center py-2 border-t border-surface-lighter">
        <p className="font-mono text-[10px] text-text-secondary/60">
          Analysis generated by AI. Verify critical information independently.
        </p>
      </div>
    </div>
  );
}
