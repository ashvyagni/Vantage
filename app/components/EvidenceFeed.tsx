'use client';

import { useEffect, useRef, useState } from 'react';
import { ThinkingStep } from '@/lib/types';

interface EvidenceFeedProps {
  thinkingSteps: ThinkingStep[];
  isComplete: boolean;
}

export default function EvidenceFeed({ thinkingSteps, isComplete }: EvidenceFeedProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [visibleSteps, setVisibleSteps] = useState<ThinkingStep[]>([]);

  useEffect(() => {
    // Animate steps appearing one by one
    if (thinkingSteps.length > visibleSteps.length) {
      const timer = setTimeout(() => {
        setVisibleSteps(prev => [...prev, thinkingSteps[prev.length]]);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [thinkingSteps, visibleSteps.length]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [visibleSteps]);

  const getStageColor = (stage: string) => {
    if (stage.includes('Evidence')) return 'text-accent';
    if (stage.includes('Region')) return 'text-yellow-500';
    if (stage.includes('Hypothesis')) return 'text-accent-teal';
    if (stage.includes('Refinement')) return 'text-purple-400';
    if (stage.includes('Visual')) return 'text-blue-400';
    return 'text-text-secondary';
  };

  const getStageIcon = (stage: string) => {
    if (stage.includes('Evidence')) return '📋';
    if (stage.includes('Region')) return '🌍';
    if (stage.includes('Hypothesis')) return '🎯';
    if (stage.includes('Refinement')) return '🔍';
    if (stage.includes('Visual')) return '👁️';
    return '📍';
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display text-xs font-semibold text-text-secondary uppercase tracking-wider">
          Live Evidence Feed
        </h3>
        {!isComplete && (
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="font-mono text-[10px] text-accent">LIVE</span>
          </div>
        )}
        {isComplete && (
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-accent-teal" />
            <span className="font-mono text-[10px] text-accent-teal">COMPLETE</span>
          </div>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin space-y-3">
        {visibleSteps.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="text-2xl mb-2">🔍</div>
            <span className="font-mono text-xs text-text-secondary">
              Waiting for investigation to begin...
            </span>
          </div>
        )}

        {visibleSteps.map((step, index) => (
          <div
            key={step.id}
            className="animate-fadeIn"
            style={{ animationDelay: `${index * 50}ms` }}
          >
            <div className="flex items-start gap-2">
              <span className="text-sm shrink-0 mt-0.5">{getStageIcon(step.stage)}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${getStageColor(step.stage)}`}>
                    {step.stage}
                  </span>
                </div>
                <pre className="font-mono text-[11px] text-text-primary/80 whitespace-pre-wrap break-words leading-relaxed">
                  {step.content}
                </pre>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
