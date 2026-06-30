'use client';

import { useEffect, useRef } from 'react';
import { PipelineStage } from '@/lib/types';

interface InvestigationTimelineProps {
  stages: PipelineStage[];
  currentStageIndex: number;
}

const stageIcons: Record<string, string> = {
  'EXIF': '📡',
  'LANDMARK': '🏛️',
  'VISION': '👁️',
  'SEARCH': '🔍',
  'VERIFICATION': '✅',
  'REASONING': '🧠',
};

export default function InvestigationTimeline({ stages, currentStageIndex }: InvestigationTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      const activeEl = containerRef.current.querySelector('.stage-active');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [currentStageIndex]);

  return (
    <div ref={containerRef} className="flex flex-col">
      {stages.map((stage, index) => {
        const isActive = index === currentStageIndex;
        const isComplete = stage.status === 'complete';
        const isRunning = stage.status === 'running';
        const isError = stage.status === 'error';

        return (
          <div
            key={stage.id}
            className={`stage-item relative flex items-start gap-3 py-3 ${
              isActive ? 'stage-active' : ''
            }`}
          >
            {index < stages.length - 1 && (
              <div
                className={`absolute left-[11px] top-[32px] w-[2px] h-[calc(100%-20px)] transition-colors duration-500 ${
                  isComplete ? 'bg-accent-teal' : 'bg-surface-lighter'
                }`}
              />
            )}

            <div className="relative z-10 shrink-0">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs transition-all duration-500 ${
                  isComplete
                    ? 'bg-accent-teal/20 border border-accent-teal'
                    : isRunning
                    ? 'bg-accent/20 border border-accent animate-pulse'
                    : isError
                    ? 'bg-red-500/20 border border-red-500'
                    : 'bg-surface-lighter border border-surface-lighter'
                }`}
              >
                {isComplete ? (
                  <svg className="w-3 h-3 text-accent-teal" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                ) : isRunning ? (
                  <div className="w-2 h-2 rounded-full bg-accent animate-ping" />
                ) : isError ? (
                  <svg className="w-3 h-3 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <span className="text-text-secondary text-[10px]">{index + 1}</span>
                )}
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm">{stageIcons[stage.id.split('_')[0]] || '📍'}</span>
                <span
                  className={`font-mono text-xs font-medium tracking-wide ${
                    isActive ? 'text-accent' : isComplete ? 'text-text-primary' : 'text-text-secondary'
                  }`}
                >
                  {stage.name}
                </span>
              </div>

              {stage.message && (
                <div className={`mt-1 font-mono text-[11px] leading-relaxed ${isError ? 'text-red-400' : 'text-text-secondary'}`}>
                  {stage.message}
                </div>
              )}

              {isRunning && !stage.message && (
                <div className="mt-1 flex items-center gap-1">
                  <div className="flex gap-0.5">
                    {[0, 1, 2].map(i => (
                      <div
                        key={i}
                        className="w-1 h-1 rounded-full bg-accent animate-bounce"
                        style={{ animationDelay: `${i * 150}ms` }}
                      />
                    ))}
                  </div>
                  <span className="font-mono text-[11px] text-accent/60 ml-1">Processing</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
