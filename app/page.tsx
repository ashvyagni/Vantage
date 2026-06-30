'use client';

import { useState, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import InvestigationTimeline from './components/InvestigationTimeline';
import EvidenceFeed from './components/EvidenceFeed';
import CaseReport from './components/CaseReport';
import ConfidenceLadder from './components/ConfidenceLadder';
import { PipelineResult, PipelineStage, LocationGuess, ThinkingStep } from '@/lib/types';

const Map = dynamic(() => import('./components/Map'), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-surface-light">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <div className="font-mono text-xs text-text-secondary">Loading map...</div>
      </div>
    </div>
  ),
});

const initialStages: PipelineStage[] = [
  { id: 'exif', name: 'EXIF METADATA', status: 'pending' },
  { id: 'landmark', name: 'LANDMARK DETECTION', status: 'pending' },
  { id: 'vision', name: 'EVIDENCE EXTRACTION', status: 'pending' },
  { id: 'geographic', name: 'GEOGRAPHIC NARROWING', status: 'pending' },
  { id: 'search', name: 'EXTERNAL SEARCH', status: 'pending' },
  { id: 'verification', name: 'CANDIDATE VERIFICATION', status: 'pending' },
  { id: 'reasoning', name: 'FINAL ANALYSIS', status: 'pending' },
];

type Tab = 'evidence' | 'thinking' | 'results';

const countries = [
  '', 'Afghanistan', 'Albania', 'Algeria', 'Argentina', 'Armenia', 'Australia', 'Austria',
  'Azerbaijan', 'Bahrain', 'Bangladesh', 'Belarus', 'Belgium', 'Bolivia', 'Bosnia and Herzegovina',
  'Brazil', 'Bulgaria', 'Cambodia', 'Cameroon', 'Canada', 'Chile', 'China', 'Colombia',
  'Costa Rica', 'Croatia', 'Cuba', 'Czech Republic', 'Denmark', 'Dominican Republic', 'Ecuador',
  'Egypt', 'Estonia', 'Ethiopia', 'Finland', 'France', 'Georgia', 'Germany', 'Ghana',
  'Greece', 'Guatemala', 'Honduras', 'Hong Kong', 'Hungary', 'Iceland', 'India', 'Indonesia',
  'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan',
  'Kenya', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lithuania', 'Luxembourg',
  'Malaysia', 'Mexico', 'Mongolia', 'Morocco', 'Myanmar', 'Nepal', 'Netherlands', 'New Zealand',
  'Nigeria', 'North Korea', 'Norway', 'Oman', 'Pakistan', 'Palestine', 'Panama', 'Paraguay',
  'Peru', 'Philippines', 'Poland', 'Portugal', 'Qatar', 'Romania', 'Russia', 'Saudi Arabia',
  'Senegal', 'Serbia', 'Singapore', 'Slovakia', 'Slovenia', 'Somalia', 'South Africa',
  'South Korea', 'Spain', 'Sri Lanka', 'Sudan', 'Sweden', 'Switzerland', 'Syria', 'Taiwan',
  'Tajikistan', 'Tanzania', 'Thailand', 'Tunisia', 'Turkey', 'Turkmenistan', 'UAE', 'Uganda',
  'Ukraine', 'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan', 'Venezuela', 'Vietnam',
  'Yemen', 'Zambia', 'Zimbabwe',
];

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [stages, setStages] = useState<PipelineStage[]>(initialStages);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [selectedGuess, setSelectedGuess] = useState<LocationGuess | null>(null);
  const [thinkingSteps, setThinkingSteps] = useState<ThinkingStep[]>([]);
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [countryHint, setCountryHint] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('evidence');
  const [uploaded, setUploaded] = useState(false);

  const handleFile = useCallback((f: File) => {
    setFile(f);
    const url = URL.createObjectURL(f);
    setPreview(url);
    setUploaded(true);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('image/')) {
      handleFile(f);
    }
  }, [handleFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const runInvestigation = async () => {
    if (!file) return;

    setLoading(true);
    setResult(null);
    setStages(initialStages);
    setThinkingSteps([]);
    setCurrentStageIndex(0);
    setActiveTab('thinking');

    try {
      const formData = new FormData();
      formData.append('image', file);
      if (countryHint) {
        formData.append('countryHint', countryHint);
      }

      const response = await fetch('/api/locate', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) throw new Error('Investigation failed');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error('No response stream');

      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;

          const jsonStr = trimmed.slice(6);
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const data = JSON.parse(jsonStr);

            if (data.type === 'stage') {
              setStages(prev => {
                const updated = prev.map(s =>
                  s.id === data.id
                    ? { ...s, status: data.status, message: data.message }
                    : s
                );
                const runningIdx = updated.findIndex(s => s.status === 'running');
                if (runningIdx !== -1) setCurrentStageIndex(runningIdx);
                const lastComplete = updated.map((s, i) => ({ s, i })).filter(x => x.s.status === 'complete').pop();
                if (lastComplete && lastComplete.i + 1 < updated.length) {
                  setCurrentStageIndex(lastComplete.i + 1);
                }
                return updated;
              });
            }

            if (data.type === 'thinking') {
              setThinkingSteps(prev => [...prev, data.step]);
            }

            if (data.type === 'result') {
              console.log('Received result:', data.result);
              const r = data.result as PipelineResult;
              setResult(r);
              if (r.guesses && r.guesses.length > 0) {
                setSelectedGuess(r.guesses[0]);
              }
              setActiveTab('results');
            }

            if (data.type === 'error') {
              console.error('Pipeline error:', data.error);
              setStages(prev => prev.map(s =>
                s.status === 'running'
                  ? { ...s, status: 'error', message: data.error }
                  : s
              ));
            }
          } catch (e) {
            console.error('Parse error:', e);
          }
        }
      }
    } catch (error) {
      console.error('Investigation failed:', error);
      setStages(prev => prev.map(s =>
        s.status === 'running'
          ? { ...s, status: 'error', message: 'Failed' }
          : s
      ));
    } finally {
      setLoading(false);
    }
  };

  const resetInvestigation = () => {
    setUploaded(false);
    setFile(null);
    setPreview(null);
    setResult(null);
    setSelectedGuess(null);
    setThinkingSteps([]);
    setStages(initialStages);
    setCurrentStageIndex(0);
    setActiveTab('evidence');
  };

  return (
    <main className="min-h-screen bg-surface">
      <div className="flex flex-col lg:flex-row h-screen">
        {/* Left Panel - Upload & Timeline */}
        <div className="w-full lg:w-[340px] h-auto lg:h-full flex flex-col border-r border-surface-lighter overflow-hidden">
          {/* Header */}
          <div className="p-4 border-b border-surface-lighter flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center">
                <span className="text-sm">🔍</span>
              </div>
              <div>
                <h1 className="font-display text-sm font-bold text-text-primary">VANTAGE</h1>
                <p className="font-mono text-[10px] text-text-secondary">
                  {!uploaded ? 'Ready' : loading ? 'Investigating...' : result ? 'Complete' : 'Image loaded'}
                </p>
              </div>
            </div>
            {uploaded && (
              <button
                onClick={resetInvestigation}
                className="font-mono text-[10px] text-accent hover:text-accent/80 transition-colors"
              >
                {result ? 'NEW CASE' : 'RESET'}
              </button>
            )}
          </div>

          {/* Upload Zone (when no image) */}
          {!uploaded && (
            <div className="p-4">
              <div
                className={`upload-zone rounded-xl p-8 text-center cursor-pointer transition-all duration-300 ${
                  dragOver ? 'drag-over border-accent bg-accent/5 scale-[1.02]' : ''
                }`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => document.getElementById('file-input')?.click()}
              >
                <input
                  id="file-input"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
                />
                <div className="flex flex-col items-center gap-3">
                  <div className="text-3xl opacity-40">📷</div>
                  <div>
                    <p className="font-mono text-sm text-text-primary">Drop or click to upload</p>
                    <p className="font-mono text-[10px] text-text-secondary/60 mt-1">JPG, PNG, WEBP</p>
                  </div>
                </div>
              </div>

              {/* Country Hint */}
              <div className="mt-4">
                <label className="font-mono text-[10px] text-text-secondary uppercase tracking-wider">
                  Country hint (optional)
                </label>
                <select
                  value={countryHint}
                  onChange={(e) => setCountryHint(e.target.value)}
                  className="w-full mt-1 px-3 py-2 bg-surface-light border border-surface-lighter rounded-lg font-mono text-xs text-text-primary appearance-none cursor-pointer focus:outline-none focus:border-accent/50"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238a8580' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'right 12px center',
                  }}
                >
                  <option value="">Auto-detect</option>
                  {countries.filter(Boolean).map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Features */}
              <div className="mt-6 grid grid-cols-3 gap-3">
                {[
                  { icon: '🔎', label: 'Search' },
                  { icon: '✅', label: 'Verify' },
                  { icon: '🧠', label: 'Reason' },
                ].map((f, i) => (
                  <div key={i} className="text-center py-2 bg-surface-light rounded-lg">
                    <div className="text-sm">{f.icon}</div>
                    <div className="font-mono text-[9px] text-text-secondary mt-1">{f.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Image Preview (when loaded) */}
          {uploaded && preview && (
            <div className="p-4 border-b border-surface-lighter">
              <div className="relative rounded-lg overflow-hidden">
                <img src={preview} alt="Investigating" className="w-full h-28 object-cover" />
                <div className="absolute top-2 right-2">
                  <div className="px-2 py-1 bg-surface/80 backdrop-blur-sm rounded font-mono text-[9px] text-text-secondary">
                    {file?.name}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Country Hint (when image loaded, before investigation) */}
          {uploaded && !result && !loading && (
            <div className="p-4 border-b border-surface-lighter">
              <label className="font-mono text-[10px] text-text-secondary uppercase tracking-wider">
                Country hint (optional)
              </label>
              <select
                value={countryHint}
                onChange={(e) => setCountryHint(e.target.value)}
                className="w-full mt-1 px-3 py-2 bg-surface-light border border-surface-lighter rounded-lg font-mono text-xs text-text-primary appearance-none cursor-pointer focus:outline-none focus:border-accent/50"
                style={{
                  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238a8580' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: 'right 12px center',
                }}
              >
                <option value="">Auto-detect</option>
                {countries.filter(Boolean).map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}

          {/* Timeline */}
          <div className="flex-1 overflow-y-auto scrollbar-thin p-4">
            <InvestigationTimeline stages={stages} currentStageIndex={currentStageIndex} />
          </div>

          {/* Start Button */}
          {uploaded && !loading && !result && (
            <div className="p-4 border-t border-surface-lighter">
              <button
                onClick={runInvestigation}
                className="w-full py-3 bg-accent hover:bg-accent/90 text-surface font-mono text-sm font-semibold rounded-lg transition-all"
              >
                START INVESTIGATION
              </button>
            </div>
          )}
        </div>

        {/* Center Panel - Tabs */}
        <div className="w-full lg:flex-1 h-[45vh] lg:h-full flex flex-col overflow-hidden">
          {/* Tab Bar */}
          <div className="flex border-b border-surface-lighter">
            {(['evidence', 'thinking', 'results'] as Tab[]).map(tab => (
              <button
                key={tab}
                className={`flex-1 py-3 font-mono text-xs transition-colors ${
                  activeTab === tab
                    ? 'text-accent border-b-2 border-accent'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
                onClick={() => setActiveTab(tab)}
              >
                {tab === 'results' ? `RESULTS${result ? ` (${result.guesses?.length || 0})` : ''}` : tab.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {activeTab === 'evidence' && (
              <div className="p-4">
                {thinkingSteps.length === 0 && !result && (
                  <div className="text-center py-12">
                    <div className="text-3xl mb-3 opacity-30">🔍</div>
                    <div className="font-mono text-xs text-text-secondary/60">
                      Upload an image and start the investigation
                    </div>
                  </div>
                )}
                {thinkingSteps.filter(s => s.stage === 'Evidence Extraction' || s.stage === 'Evidence Assembly').map(step => (
                  <div key={step.id} className="mb-4">
                    <div className="font-mono text-[10px] text-accent uppercase tracking-wider mb-2">{step.stage}</div>
                    <pre className="font-mono text-[11px] text-text-primary whitespace-pre-wrap leading-relaxed">{step.content}</pre>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'thinking' && (
              <div className="p-4">
                <EvidenceFeed thinkingSteps={thinkingSteps} isComplete={!!result} />
              </div>
            )}

            {activeTab === 'results' && (
              <div className="p-4">
                {!result ? (
                  <div className="text-center py-12">
                    <div className="text-3xl mb-3 opacity-30">📋</div>
                    <div className="font-mono text-xs text-text-secondary/60">
                      Results will appear after investigation
                    </div>
                  </div>
                ) : result.guesses.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="text-3xl mb-3 opacity-30">🤷</div>
                    <div className="font-mono text-xs text-text-secondary/60">
                      No locations could be determined from the evidence
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Case Report Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-surface-lighter">
                      <div>
                        <h2 className="font-display text-base font-bold text-text-primary">Investigation Report</h2>
                        <p className="font-mono text-[10px] text-text-secondary mt-0.5">
                          {result.guesses.length} hypotheses generated
                        </p>
                      </div>
                      <ConfidenceLadder
                        tier={result.guesses[0].confidence}
                        score={result.guesses[0].confidenceScore}
                      />
                    </div>

                    {/* All Hypotheses */}
                    {result.guesses.map((guess, index) => (
                      <div
                        key={index}
                        className={`rounded-lg p-4 cursor-pointer transition-all border ${
                          selectedGuess?.coordinates.lat === guess.coordinates.lat &&
                          selectedGuess?.coordinates.lng === guess.coordinates.lng
                            ? 'bg-accent/5 border-accent/30'
                            : 'bg-surface-light border-surface-lighter hover:border-text-secondary/30'
                        }`}
                        onClick={() => setSelectedGuess(guess)}
                      >
                        {/* Header */}
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] text-text-secondary">#{index + 1}</span>
                              <span className="font-display text-sm font-semibold text-text-primary">
                                {guess.placeName || 'Unknown Location'}
                              </span>
                            </div>
                            <div className="font-mono text-xs text-accent mt-1">
                              {guess.coordinates.lat.toFixed(6)}, {guess.coordinates.lng.toFixed(6)}
                            </div>
                            {(guess.region || guess.country) && (
                              <div className="font-mono text-[11px] text-text-secondary mt-0.5">
                                {[guess.region, guess.country].filter(Boolean).join(', ')}
                              </div>
                            )}
                          </div>
                          <div className="text-right">
                            <ConfidenceLadder tier={guess.confidence} score={guess.confidenceScore} compact />
                          </div>
                        </div>

                        {/* Reasoning */}
                        <div className="text-xs text-text-primary/80 leading-relaxed whitespace-pre-wrap mb-3">
                          {guess.reasoning}
                        </div>

                        {/* Evidence Tags */}
                        {guess.supportingEvidence && guess.supportingEvidence.length > 0 && (
                          <div className="mb-2">
                            <div className="font-mono text-[9px] text-accent-teal uppercase tracking-wider mb-1">Supporting</div>
                            <div className="flex flex-wrap gap-1">
                              {guess.supportingEvidence.map((e, i) => (
                                <span key={i} className="px-2 py-0.5 bg-accent-teal/10 border border-accent-teal/20 rounded text-[10px] text-accent-teal">
                                  {e}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {guess.conflictingEvidence && guess.conflictingEvidence.length > 0 && (
                          <div className="mb-2">
                            <div className="font-mono text-[9px] text-red-400 uppercase tracking-wider mb-1">Conflicting</div>
                            <div className="flex flex-wrap gap-1">
                              {guess.conflictingEvidence.map((e, i) => (
                                <span key={i} className="px-2 py-0.5 bg-red-500/10 border border-red-500/20 rounded text-[10px] text-red-400">
                                  {e}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {guess.searchSources && guess.searchSources.length > 0 && (
                          <div>
                            <div className="font-mono text-[9px] text-text-secondary uppercase tracking-wider mb-1">Sources</div>
                            <div className="flex flex-wrap gap-1">
                              {guess.searchSources.map((s, i) => (
                                <span key={i} className="px-2 py-0.5 bg-surface-lighter rounded text-[10px] text-text-secondary">
                                  {s}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Confidence Distribution */}
                    <div className="pt-3 border-t border-surface-lighter">
                      <div className="font-mono text-[10px] text-text-secondary uppercase tracking-wider mb-2">
                        Confidence Distribution
                      </div>
                      <div className="flex gap-1 h-3">
                        {result.guesses.map((guess, i) => (
                          <div
                            key={i}
                            className="flex-1 rounded-full transition-all duration-700"
                            style={{
                              backgroundColor: guess.confidenceScore >= 75
                                ? '#d97b3f'
                                : guess.confidenceScore >= 50
                                ? '#c9a227'
                                : guess.confidenceScore >= 25
                                ? '#5b8c85'
                                : '#9a9590',
                              opacity: 0.4 + (guess.confidenceScore / 100) * 0.6,
                            }}
                          />
                        ))}
                      </div>
                      <div className="flex justify-between mt-1">
                        <span className="font-mono text-[9px] text-text-secondary">#1</span>
                        <span className="font-mono text-[9px] text-text-secondary">#{result.guesses.length}</span>
                      </div>
                    </div>

                    {/* Disclaimer */}
                    <div className="text-center pt-3 border-t border-surface-lighter">
                      <p className="font-mono text-[10px] text-text-secondary/50">
                        AI-generated analysis. Verify critical information independently.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel - Map */}
        <div className="w-full lg:w-[400px] h-[40vh] lg:h-full relative border-t lg:border-t-0 lg:border-l border-surface-lighter">
          <Map
            guesses={result?.guesses || []}
            selectedGuess={selectedGuess}
            onSelectGuess={setSelectedGuess}
          />

          {/* Map Legend */}
          {result && result.guesses.length > 0 && (
            <div className="absolute top-3 right-3 bg-surface/90 backdrop-blur-sm rounded-lg p-2 border border-surface-lighter">
              <div className="flex flex-col gap-1">
                {[
                  { label: 'EXACT', color: '#d97b3f' },
                  { label: 'HIGH', color: '#d97b3f' },
                  { label: 'MEDIUM', color: '#c9a227' },
                  { label: 'LOW', color: '#5b8c85' },
                ].map(({ label, color }) => (
                  <div key={label} className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                    <span className="font-mono text-[9px] text-text-secondary">{label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Selected Guess Info on Map */}
          {selectedGuess && (
            <div className="absolute bottom-0 left-0 right-0 bg-surface/95 backdrop-blur-sm border-t border-surface-lighter p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-display text-xs font-semibold text-text-primary truncate">
                    {selectedGuess.placeName || 'Unknown'}
                  </div>
                  <div className="font-mono text-[10px] text-accent mt-0.5">
                    {selectedGuess.coordinates.lat.toFixed(4)}, {selectedGuess.coordinates.lng.toFixed(4)}
                  </div>
                  <div className="font-mono text-[10px] text-text-secondary mt-0.5">
                    {[selectedGuess.region, selectedGuess.country].filter(Boolean).join(', ')}
                  </div>
                </div>
                <ConfidenceLadder tier={selectedGuess.confidence} score={selectedGuess.confidenceScore} compact />
              </div>
            </div>
          )}

          {/* Empty State */}
          {!result && !loading && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center">
                <div className="text-3xl mb-2 opacity-20">🗺️</div>
                <div className="font-mono text-[10px] text-text-secondary/40">
                  Map loads during investigation
                </div>
              </div>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-surface/60 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                <div className="font-mono text-xs text-text-primary">Investigating...</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
