'use client';

import { ConfidenceTier } from '@/lib/types';

interface ConfidenceLadderProps {
  tier: ConfidenceTier;
  score: number;
  compact?: boolean;
}

const tierConfig: Record<ConfidenceTier, { color: string; bars: number; label: string }> = {
  exact: { color: '#d97b3f', bars: 5, label: 'EXACT' },
  high: { color: '#d97b3f', bars: 4, label: 'HIGH' },
  medium: { color: '#c9a227', bars: 3, label: 'MEDIUM' },
  low: { color: '#5b8c85', bars: 2, label: 'LOW' },
  unknown: { color: '#9a9590', bars: 1, label: 'UNKNOWN' },
};

export default function ConfidenceLadder({ tier, score, compact = false }: ConfidenceLadderProps) {
  const config = tierConfig[tier];

  if (compact) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((level) => (
            <div
              key={level}
              className="w-1 transition-all duration-300"
              style={{
                height: `${level * 3 + 4}px`,
                backgroundColor: level <= config.bars ? config.color : '#252629',
              }}
            />
          ))}
        </div>
        <span className="font-mono text-xs" style={{ color: config.color }}>
          {config.label}
        </span>
        <span className="font-mono text-xs text-text-secondary">
          {score}%
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="flex gap-1 items-end">
          {[1, 2, 3, 4, 5].map((level) => (
            <div
              key={level}
              className="w-2 transition-all duration-300"
              style={{
                height: `${level * 4 + 4}px`,
                backgroundColor: level <= config.bars ? config.color : '#252629',
              }}
            />
          ))}
        </div>
        <div className="flex flex-col">
          <span className="font-mono text-sm font-semibold" style={{ color: config.color }}>
            {config.label}
          </span>
          <span className="font-mono text-xs text-text-secondary">
            {score}%
          </span>
        </div>
      </div>
    </div>
  );
}
