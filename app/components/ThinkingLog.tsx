'use client';

import { useEffect, useRef } from 'react';
import { ThinkingStep, PipelineStage } from '@/lib/types';

interface ThinkingLogProps {
  stages: PipelineStage[];
  thinkingSteps: ThinkingStep[];
}

const stageColors: Record<string, string> = {
  'Evidence Assembly': '#d97b3f',
  'Region Analysis': '#c9a227',
  'Hypothesis Generation': '#5b8c85',
  'Refinement & Ranking': '#d97b3f',
  'Visual Analysis': '#8b5cf6',
};

export default function ThinkingLog({ stages, thinkingSteps }: ThinkingLogProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thinkingSteps]);

  return (
    <div className="flex flex-col gap-4 h-full">
      <h3 className="font-display text-sm font-semibold text-text-secondary uppercase tracking-wider">
        AI Thinking Process
      </h3>

      {/* Pipeline Status */}
      <div className="flex flex-col gap-1.5">
        {stages.map((stage) => (
          <div
            key={stage.id}
            className="flex items-center gap-2 py-1"
          >
            <div className="flex items-center gap-1.5">
              {stage.status === 'pending' && (
                <div className="w-1.5 h-1.5 rounded-full bg-surface-lighter" />
              )}
              {stage.status === 'running' && (
                <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              )}
              {stage.status === 'complete' && (
                <div className="w-1.5 h-1.5 rounded-full bg-accent-teal" />
              )}
              {stage.status === 'error' && (
                <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
              )}
              <span className="font-mono text-xs text-text-secondary">
                {stage.name}
              </span>
            </div>
            {stage.message && (
              <span className="font-mono text-xs text-text-primary flex-1">
                {stage.message}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Divider */}
      <div className="h-px bg-surface-lighter" />

      {/* Thinking Steps */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin space-y-4">
        {thinkingSteps.length === 0 ? (
          <div className="text-center py-8">
            <div className="font-mono text-xs text-text-secondary">
              Waiting for analysis to begin...
            </div>
          </div>
        ) : (
          thinkingSteps.map((step) => (
            <div
              key={step.id}
              className="flex flex-col gap-2"
            >
              {/* Stage Header */}
              <div className="flex items-center gap-2">
                <div
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: stageColors[step.stage] || '#9a9590' }}
                />
                <span className="font-mono text-xs font-semibold" style={{ color: stageColors[step.stage] || '#9a9590' }}>
                  {step.stage}
                </span>
              </div>

              {/* Content */}
              <div className="ml-4 pl-3 border-l border-surface-lighter">
                <pre className="font-mono text-xs text-text-primary whitespace-pre-wrap break-words leading-relaxed">
                  {step.content}
                </pre>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
