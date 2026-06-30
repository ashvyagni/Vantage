'use client';

import { EvidenceLog as EvidenceLogType, PipelineStage } from '@/lib/types';

interface EvidenceLogProps {
  stages: PipelineStage[];
  evidence?: EvidenceLogType | null;
}

export default function EvidenceLog({ stages, evidence }: EvidenceLogProps) {
  return (
    <div className="flex flex-col gap-4">
      <h3 className="font-display text-sm font-semibold text-text-secondary uppercase tracking-wider">
        Investigation Log
      </h3>

      <div className="flex flex-col gap-1.5">
        {stages.map((stage) => (
          <div
            key={stage.id}
            className={`log-entry py-2 ${
              stage.status === 'running' ? 'active' : ''
            } ${stage.status === 'complete' ? 'complete' : ''}`}
          >
            <div className="flex items-center gap-2">
              {stage.status === 'pending' && (
                <div className="w-2 h-2 rounded-full bg-surface-lighter" />
              )}
              {stage.status === 'running' && (
                <div className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              )}
              {stage.status === 'complete' && (
                <div className="w-2 h-2 rounded-full bg-accent-teal" />
              )}
              {stage.status === 'error' && (
                <div className="w-2 h-2 rounded-full bg-red-500" />
              )}
              <span className="font-mono text-xs text-text-secondary">
                {stage.name}
              </span>
            </div>
            {stage.message && (
              <div className="mt-1 ml-4 font-mono text-[11px] text-text-primary">
                {stage.message}
              </div>
            )}
          </div>
        ))}
      </div>

      {evidence && (
        <div className="flex flex-col gap-4 mt-4">
          <h4 className="font-display text-xs font-semibold text-text-secondary uppercase tracking-wider">
            Extracted Evidence
          </h4>

          {evidence.exif.found && (
            <div className="evidence-card rounded-lg p-3">
              <div className="font-mono text-xs text-accent mb-1">EXIF GPS</div>
              <div className="font-mono text-xs text-text-primary">
                {evidence.exif.coordinates?.lat.toFixed(6)}, {evidence.exif.coordinates?.lng.toFixed(6)}
              </div>
            </div>
          )}

          {evidence.landmark.found && (
            <div className="evidence-card rounded-lg p-3">
              <div className="font-mono text-xs text-accent mb-1">Landmark</div>
              <div className="font-mono text-xs text-text-primary">{evidence.landmark.name}</div>
            </div>
          )}

          {evidence.vision && (
            <>
              {evidence.vision.ocr && evidence.vision.ocr.length > 0 && (
                <div className="evidence-card rounded-lg p-3">
                  <div className="font-mono text-xs text-accent mb-2">OCR / Text Detected</div>
                  <div className="flex flex-col gap-1">
                    {evidence.vision.ocr.map((o, i) => (
                      <div key={i} className="font-mono text-xs text-text-primary">
                        "{o.text}" <span className="text-text-secondary">({o.category})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {evidence.vision.businessNames && evidence.vision.businessNames.length > 0 && (
                <div className="evidence-card rounded-lg p-3">
                  <div className="font-mono text-xs text-accent mb-2">Businesses</div>
                  <div className="flex flex-col gap-1">
                    {evidence.vision.businessNames.map((b, i) => (
                      <div key={i} className="font-mono text-xs text-text-primary">
                        {b.name} <span className="text-text-secondary">({b.type})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {evidence.vision.roadNumbers && evidence.vision.roadNumbers.length > 0 && (
                <div className="evidence-card rounded-lg p-3">
                  <div className="font-mono text-xs text-accent mb-2">Road Numbers</div>
                  <div className="flex flex-wrap gap-1">
                    {evidence.vision.roadNumbers.map((r, i) => (
                      <span key={i} className="px-2 py-0.5 bg-surface-lighter rounded text-xs text-text-primary">
                        {r.number}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {evidence.vision.vehicles && evidence.vision.vehicles.length > 0 && (
                <div className="evidence-card rounded-lg p-3">
                  <div className="font-mono text-xs text-accent mb-2">Vehicles</div>
                  <div className="flex flex-col gap-1">
                    {evidence.vision.vehicles.map((v, i) => (
                      <div key={i} className="font-mono text-xs text-text-primary">
                        {v.type}{v.brand ? ` (${v.brand})` : ''}{v.plateStyle ? ` — ${v.plateStyle}` : ''}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="evidence-card rounded-lg p-3">
                <div className="font-mono text-xs text-accent mb-2">Environment</div>
                <div className="text-xs text-text-primary leading-relaxed">
                  Architecture: {evidence.vision.architecture.style}<br />
                  Road: {evidence.vision.roadAnalysis.surface}, {evidence.vision.roadAnalysis.drivingSide}-hand<br />
                  Vegetation: {evidence.vision.vegetation.type}<br />
                  Terrain: {evidence.vision.terrain.type}<br />
                  Climate: {evidence.vision.climate.type}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
