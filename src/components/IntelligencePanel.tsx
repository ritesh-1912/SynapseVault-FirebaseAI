import React, { useState, useRef, useEffect, useMemo } from 'react';
import type {
  RedactionItem,
  GraphNode,
  GraphEdge,
  CloudBriefing,
  TelemetryResult,
} from '../services/hybridAI';
import type { SourceDocument } from './SourceVault';
import {
  Play,
  Pause,
  Download,
  ChevronDown,
  ChevronUp,
  Loader2,
  ArrowRight,
} from 'lucide-react';

interface IntelligencePanelProps {
  view: 'redactions' | 'briefing';
  documents: SourceDocument[];
  activeDocumentId: string | null;
  onSelectDocument: (doc: SourceDocument) => void;
  redactedText: string;
  redactions: RedactionItem[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  cloudBriefing: CloudBriefing | null;
  isSynthesizing: boolean;
  onTriggerCloudSynthesis: () => Promise<void>;
  audioUrl?: string;
  audioUsedFallback?: boolean;
  isGeneratingAudio: boolean;
  onGenerateAudio: () => Promise<void>;
  onAudioPlayed?: () => void;
  isOnline: boolean;
  onProcessVault: () => void;
  processingVault: boolean;
  lastTelemetry: TelemetryResult | null;
  onNavigateToBriefing: () => void;
  onOpenBenchmark: () => void;
}

export const IntelligencePanel: React.FC<IntelligencePanelProps> = ({
  view,
  documents,
  activeDocumentId,
  onSelectDocument,
  redactedText,
  redactions,
  nodes,
  edges,
  cloudBriefing,
  isSynthesizing,
  onTriggerCloudSynthesis,
  audioUrl,
  audioUsedFallback = false,
  isGeneratingAudio,
  onGenerateAudio,
  onAudioPlayed,
  isOnline,
  onProcessVault,
  processingVault,
  lastTelemetry,
  onNavigateToBriefing,
  onOpenBenchmark,
}) => {
  const [showPayload, setShowPayload] = useState(false);

  // Audio player state
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeDoc = documents.find((d) => d.id === activeDocumentId) || documents[0];

  // Match active document's section from combined sanitized text
  const displayedSanitizedText = useMemo(() => {
    if (!redactedText) return '';
    if (!activeDoc) return redactedText;

    const marker = `--- [DOCUMENT: ${activeDoc.name}] ---`;
    const idx = redactedText.indexOf(marker);
    if (idx === -1) return redactedText;

    const afterMarker = redactedText.slice(idx + marker.length).replace(/^\n+/, '');
    const nextIdx = afterMarker.indexOf('\n--- [DOCUMENT:');
    return nextIdx === -1 ? afterMarker.trim() : afterMarker.slice(0, nextIdx).trim();
  }, [redactedText, activeDoc]);

  const sanitizedWirePayload = useMemo(
    () => ({
      documentName: activeDoc?.name || 'Workspace Session',
      sanitizedTextSample: redactedText.slice(0, 500) + (redactedText.length > 500 ? '...' : ''),
      piiInterceptionsCount: redactions.length,
      graphTopology: {
        nodesCount: nodes.length,
        edgesCount: edges.length,
        nodesSample: nodes.slice(0, 6).map((n) => ({
          id: n.id,
          label: n.label,
          category: n.category,
        })),
        edgesSample: edges.slice(0, 6).map((e) => ({
          source: e.source,
          target: e.target,
          relation: e.relation,
        })),
      },
    }),
    [activeDoc?.name, redactedText, redactions.length, nodes, edges]
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setAudioCurrentTime(audio.currentTime || 0);
      if (audio.duration) {
        setAudioProgress((audio.currentTime / audio.duration) * 100);
      }
    };
    const onLoadedMetadata = () => setAudioDuration(audio.duration || 0);
    const onEnded = () => {
      setIsPlayingAudio(false);
      setAudioProgress(0);
      setAudioCurrentTime(0);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
    };
  }, [audioUrl]);

  const toggleAudioPlay = () => {
    if (!audioRef.current) return;
    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioRef.current.play().catch((err) => console.warn('Audio playback notice:', err));
      setIsPlayingAudio(true);
      onAudioPlayed?.();
    }
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pct = Number(e.target.value);
    setAudioProgress(pct);
    if (audioRef.current && audioRef.current.duration) {
      audioRef.current.currentTime = (pct / 100) * audioRef.current.duration;
      setAudioCurrentTime(audioRef.current.currentTime);
    }
  };

  const formatSec = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const renderSanitizedProse = (text: string) => {
    if (!text) {
      return (
        <span className="text-[var(--sv-tertiary)] italic">
          Run extraction first to generate sanitized text.
        </span>
      );
    }

    const tokenRegex = /(\[REDACTED_(?:PERSON|CONTACT|FINANCIAL|ID)\])/g;
    const parts = text.split(tokenRegex);

    return parts.map((part, idx) => {
      if (part.startsWith('[REDACTED_') && part.endsWith(']')) {
        return (
          <span
            key={idx}
            className="inline-block font-mono text-[12px] px-1.5 py-0.5 mx-0.5 rounded-[3px] align-baseline border"
            style={{
              backgroundColor: 'var(--sv-redaction-bg)',
              color: 'var(--sv-redaction-text)',
              borderColor: 'var(--sv-redaction-border)',
            }}
          >
            {part}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const processingEngineLabel = lastTelemetry
    ? lastTelemetry.executionSource === 'on-device'
      ? 'On-Device (Gemini Nano)'
      : 'Cloud (Gemini 3.8 Flash)'
    : 'Client-Side Firewall';

  // =========================================================
  // VIEW 1: REDACTIONS TAB
  // =========================================================
  if (view === 'redactions') {
    return (
      <div className="flex-1 h-full overflow-y-auto bg-[var(--sv-canvas)]">
        <div className="max-w-5xl mx-auto px-6 sm:px-8 py-8 space-y-6">
          {/* Top Privacy Firewall Summary Strip */}
          <div className="sv-card rounded-xl overflow-hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between divide-y lg:divide-y-0 lg:divide-x divide-[var(--sv-border)]">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sv-border)]">
                <div className="px-5 py-4 space-y-1">
                  <div className="text-[11px] font-medium text-[var(--sv-secondary)]">
                    PII Items Blocked Locally
                  </div>
                  <div className="font-mono tabular-nums text-[20px] font-medium text-[var(--sv-ink)]">
                    {redactions.length}
                  </div>
                </div>

                <div className="px-5 py-4 space-y-1">
                  <div className="text-[11px] font-medium text-[var(--sv-secondary)]">
                    Cloud Data Exposure
                  </div>
                  <div
                    className="font-mono tabular-nums text-[20px] font-medium"
                    style={{ color: 'var(--sv-local)' }}
                  >
                    0 Raw Bytes
                  </div>
                </div>

                <div className="px-5 py-4 space-y-1">
                  <div className="text-[11px] font-medium text-[var(--sv-secondary)]">
                    Processing Engine
                  </div>
                  <div className="text-[13.5px] font-medium text-[var(--sv-ink)] pt-1">
                    {processingEngineLabel}
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 flex items-center justify-end gap-3 shrink-0 bg-[var(--sv-tint)]/50">
                <button
                  type="button"
                  onClick={onNavigateToBriefing}
                  className="h-9 px-3.5 rounded-md bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition duration-150 cursor-pointer"
                >
                  <span>Proceed to Cloud Briefing</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Document Selector Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--sv-border)] pb-4">
            <div className="space-y-0.5">
              <h1 className="font-serif text-2xl font-medium text-[var(--sv-ink)]">
                Local Privacy Redactions
              </h1>
              <p className="text-[13px] text-[var(--sv-secondary)]">
                Compare unredacted on-device text against the sanitized payload permitted for cloud
                synthesis.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {documents.length > 1 && (
                <select
                  value={activeDoc?.id || ''}
                  onChange={(e) => {
                    const chosen = documents.find((d) => d.id === e.target.value);
                    if (chosen) onSelectDocument(chosen);
                  }}
                  aria-label="Select document to inspect"
                  className="h-8 px-2.5 rounded-md border border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)] text-[13px] text-[var(--sv-ink)] focus:outline-none cursor-pointer"
                >
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </select>
              )}

              {!redactedText && documents.length > 0 && (
                <button
                  type="button"
                  onClick={onProcessVault}
                  disabled={processingVault}
                  className="h-8 px-3.5 rounded-md bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[13px] font-medium inline-flex items-center gap-2 transition duration-150 cursor-pointer disabled:opacity-50"
                >
                  {processingVault && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{processingVault ? 'Processing...' : 'Extract & redact'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Two-Column Reading Layout separated by 1px hairline divider */}
          <div className="sv-card rounded-xl p-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--sv-border)]">
              <div className="pb-6 lg:pb-0 lg:pr-8 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[var(--sv-secondary)]">
                    Original on Device
                  </span>
                  <span className="text-[11px] font-mono text-[var(--sv-tertiary)]">
                    Never leaves browser
                  </span>
                </div>
                <div className="text-[13px] leading-relaxed text-[var(--sv-secondary)] whitespace-pre-wrap font-mono select-text">
                  {activeDoc?.content || 'No document selected.'}
                </div>
              </div>

              <div className="pt-6 lg:pt-0 lg:pl-8 space-y-3">
                <div className="flex items-center justify-between">
                  <span
                    className="text-[12px] font-medium"
                    style={{ color: 'var(--sv-local)' }}
                  >
                    Sanitized for Cloud
                  </span>
                  <span className="text-[11px] font-mono text-[var(--sv-tertiary)]">
                    PII scrubbed
                  </span>
                </div>
                <div className="text-[13px] leading-relaxed text-[var(--sv-ink)] whitespace-pre-wrap font-mono select-text">
                  {renderSanitizedProse(displayedSanitizedText)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // VIEW 2: BRIEFING TAB
  // =========================================================
  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--sv-canvas)]">
      <div className="max-w-3xl mx-auto px-6 sm:px-8 py-10 space-y-8">
        {!cloudBriefing ? (
          <div className="sv-card rounded-xl p-7 sm:p-8 space-y-6">
            <div className="space-y-2.5">
              <div
                className="text-[11px] font-mono font-medium uppercase tracking-wider"
                style={{ color: 'var(--sv-cloud)' }}
              >
                Step 03 · Sanitized Cloud Escalation
              </div>
              <h1 className="font-serif text-3xl font-medium text-[var(--sv-ink)]">
                Sanitized Executive Briefing
              </h1>
              <p className="text-[14px] text-[var(--sv-secondary)] leading-relaxed">
                Only redacted text and graph topology will be sent to Gemini 3.8 Flash. All names,
                identifiers, financials, and credentials remain scrubbed on-device before any cloud
                request leaves the browser.
              </p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[var(--sv-border)] rounded-lg border border-[var(--sv-border)] bg-[var(--sv-tint)] text-center sm:text-left">
              <div className="px-4 py-2.5">
                <div className="text-[11px] text-[var(--sv-secondary)]">Graph Entities</div>
                <div className="font-mono tabular-nums text-[15px] font-medium text-[var(--sv-ink)]">
                  {nodes.length}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[11px] text-[var(--sv-secondary)]">Relations Mapped</div>
                <div className="font-mono tabular-nums text-[15px] font-medium text-[var(--sv-ink)]">
                  {edges.length}
                </div>
              </div>
              <div className="px-4 py-2.5">
                <div className="text-[11px] text-[var(--sv-secondary)]">PII Redacted</div>
                <div
                  className="font-mono tabular-nums text-[15px] font-medium"
                  style={{ color: 'var(--sv-local)' }}
                >
                  {redactions.length}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onTriggerCloudSynthesis}
                disabled={isSynthesizing || !redactedText}
                className="h-9 px-4 rounded-md bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[13px] font-medium inline-flex items-center gap-2 transition duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isSynthesizing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSynthesizing ? 'Synthesizing...' : 'Generate Cloud Briefing'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPayload((prev) => !prev)}
                className="text-[13px] text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] inline-flex items-center gap-1 transition duration-150 cursor-pointer"
              >
                <span>Inspect Sanitized Payload</span>
                {showPayload ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {!redactedText && (
              <p className="text-[13px] text-[var(--sv-tertiary)]">
                Extract and redact your staged sources first before generating a cloud briefing.
              </p>
            )}

            {showPayload && (
              <pre className="p-4 bg-[var(--sv-canvas)] border border-[var(--sv-border)] rounded-lg text-[12px] font-mono text-[var(--sv-secondary)] overflow-x-auto max-h-64 leading-relaxed">
                {JSON.stringify(sanitizedWirePayload, null, 2)}
              </pre>
            )}
          </div>
        ) : (
          <article className="space-y-8">
            {/* Serif Memo Header */}
            <header className="space-y-3 border-b border-[var(--sv-border)] pb-6">
              <div
                className="text-[11px] font-mono font-medium uppercase tracking-wider"
                style={{ color: 'var(--sv-cloud)' }}
              >
                Executive Intelligence Report · Sanitized Inputs Only
              </div>
              <h1 className="font-serif text-3xl font-medium tracking-tight text-[var(--sv-ink)]">
                Investigation Synthesis Memorandum
              </h1>
              <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] text-[var(--sv-secondary)]">
                <span>Synthesized via Gemini 3.8 Flash · Zero raw PII transmitted</span>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setShowPayload((prev) => !prev)}
                    className="hover:text-[var(--sv-ink)] underline underline-offset-4 cursor-pointer"
                  >
                    {showPayload ? 'Hide sanitized payload' : 'Inspect sanitized payload'}
                  </button>
                  <button
                    type="button"
                    onClick={onTriggerCloudSynthesis}
                    disabled={isSynthesizing}
                    className="hover:text-[var(--sv-ink)] underline underline-offset-4 cursor-pointer disabled:opacity-50"
                  >
                    {isSynthesizing ? 'Refreshing...' : 'Regenerate'}
                  </button>
                </div>
              </div>

              {showPayload && (
                <pre className="mt-3 p-4 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-lg text-[12px] font-mono text-[var(--sv-secondary)] overflow-x-auto max-h-56 leading-relaxed">
                  {JSON.stringify(sanitizedWirePayload, null, 2)}
                </pre>
              )}
            </header>

            {/* Elevated Audio Briefing Player Card */}
            <div className="sv-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              {audioUrl && <audio ref={audioRef} src={audioUrl} preload="metadata" />}

              <div className="flex items-center gap-3 min-w-0">
                {audioUrl ? (
                  <button
                    type="button"
                    onClick={toggleAudioPlay}
                    className="w-9 h-9 rounded-full bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] flex items-center justify-center shrink-0 transition duration-150 cursor-pointer"
                    aria-label={isPlayingAudio ? 'Pause briefing' : 'Play briefing'}
                  >
                    {isPlayingAudio ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGenerateAudio}
                    disabled={isGeneratingAudio}
                    className="h-9 px-3.5 rounded-md bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition duration-150 cursor-pointer disabled:opacity-50"
                  >
                    {isGeneratingAudio && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {isGeneratingAudio ? 'Generating audio...' : 'Play Audio Briefing'}
                    </span>
                  </button>
                )}

                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-[var(--sv-ink)]">
                    Audio Narration
                  </div>
                  <div className="text-[11px] text-[var(--sv-secondary)] font-mono">
                    {audioUsedFallback || !isOnline
                      ? 'Web Speech API fallback'
                      : 'gemini-3.1-flash-tts-preview'}
                  </div>
                </div>
              </div>

              {audioUrl && (
                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <span className="text-[11px] font-mono tabular-nums text-[var(--sv-secondary)]">
                    {formatSec(audioCurrentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={audioProgress}
                    onChange={handleScrub}
                    aria-label="Audio scrubber"
                    className="flex-1 h-1 bg-[var(--sv-border)] rounded-full appearance-none cursor-pointer accent-[var(--sv-cta-bg)]"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-[var(--sv-secondary)]">
                    {audioDuration ? formatSec(audioDuration) : '--:--'}
                  </span>
                  <a
                    href={audioUrl}
                    download="synapsevault-briefing.wav"
                    className="text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] p-1 transition duration-150"
                    title="Download WAV"
                    aria-label="Download audio briefing"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>

            {/* Section 1: Executive Summary */}
            <section className="space-y-3">
              <h2 className="font-serif text-xl font-medium text-[var(--sv-ink)]">
                Executive Summary
              </h2>
              <p className="text-[14.5px] text-[var(--sv-ink)] leading-relaxed">
                {cloudBriefing.executiveSummary}
              </p>
            </section>

            {/* Section 2: Detected Contradictions (left-bordered callouts) */}
            {cloudBriefing.contradictions && cloudBriefing.contradictions.length > 0 && (
              <section className="border-t border-[var(--sv-border)] pt-8 space-y-5">
                <h2 className="font-serif text-xl font-medium text-[var(--sv-ink)]">
                  Detected Contradictions
                </h2>
                <div className="space-y-4">
                  {cloudBriefing.contradictions.map((c, i) => (
                    <div
                      key={i}
                      className="rounded-r-lg border border-[var(--sv-border)] border-l-[3px] p-4 space-y-3"
                      style={{
                        borderLeftColor: 'var(--sv-risk)',
                        backgroundColor: 'var(--sv-risk-soft)',
                      }}
                    >
                      <p className="text-[14px] font-medium text-[var(--sv-ink)] leading-snug">
                        {c.conflictReason}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px] text-[var(--sv-secondary)]">
                        <div>
                          <span className="block text-[11px] font-mono text-[var(--sv-tertiary)] mb-1">
                            Claim A
                          </span>
                          <span className="leading-relaxed text-[var(--sv-ink)]">{c.claimA}</span>
                        </div>
                        <div>
                          <span className="block text-[11px] font-mono text-[var(--sv-tertiary)] mb-1">
                            Claim B
                          </span>
                          <span className="leading-relaxed text-[var(--sv-ink)]">{c.claimB}</span>
                        </div>
                      </div>
                      {c.citation && (
                        <div className="text-[12px] font-mono text-[var(--sv-tertiary)]">
                          Source: {c.citation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Section 3: Knowledge Gaps */}
            {cloudBriefing.knowledgeGaps && cloudBriefing.knowledgeGaps.length > 0 && (
              <section className="border-t border-[var(--sv-border)] pt-8 space-y-3">
                <h2 className="font-serif text-xl font-medium text-[var(--sv-ink)]">
                  Knowledge Gaps
                </h2>
                <ul className="list-disc pl-5 space-y-2 text-[14px] text-[var(--sv-ink)] leading-relaxed">
                  {cloudBriefing.knowledgeGaps.map((gap, i) => (
                    <li key={i}>{gap}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* Section 4: Recommended Actions */}
            {cloudBriefing.recommendedActions && cloudBriefing.recommendedActions.length > 0 && (
              <section className="border-t border-[var(--sv-border)] pt-8 space-y-3">
                <h2 className="font-serif text-xl font-medium text-[var(--sv-ink)]">
                  Recommended Actions
                </h2>
                <ol className="list-decimal pl-5 space-y-2 text-[14px] text-[var(--sv-ink)] leading-relaxed">
                  {cloudBriefing.recommendedActions.map((action, i) => (
                    <li key={i}>{action}</li>
                  ))}
                </ol>
              </section>
            )}

            {/* Bottom Step Action: Benchmark Comparison */}
            <div className="border-t border-[var(--sv-border)] pt-6 flex items-center justify-end">
              <button
                type="button"
                onClick={onOpenBenchmark}
                className="h-9 px-4 rounded-md border border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)] text-[13px] font-medium text-[var(--sv-ink)] inline-flex items-center gap-2 transition duration-150 cursor-pointer"
              >
                <span>Compare Local vs. Cloud Benchmark</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--sv-secondary)]" />
              </button>
            </div>
          </article>
        )}
      </div>
    </div>
  );
};
