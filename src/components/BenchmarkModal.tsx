import React, { useState } from 'react';
import {
  runSideBySideBenchmark,
  type BenchmarkSideBySideResult,
} from '../services/hybridAI';
import { X, Loader2 } from 'lucide-react';

interface BenchmarkModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeDocumentText?: string;
  isOnline: boolean;
  onBenchmarkComplete?: () => void;
}

const DEFAULT_BENCHMARK_SAMPLE = `Project Helios Battery Thermal Incident: Field Engineering Log #4B.
Lead Test Engineer: Marcus Vance (SSN: 000-88-2194, Email: mvance@helios-energy.internal, Cell: 555-0149).
Facility: Mesa Desert Proving Grounds, Battery Pack Bay 4.
Escrow Account Billing: JPMorgan Chase Card #4111-9012-3382-7714.

INCIDENT TELEMETRY LOG:
- At 14:22 UTC, Pack #4B cell thermal telemetry spiked to 88°C under 3C rapid discharge stress testing.
- Internal pressure transducer logged 38.2 PSI immediately prior to emergency safety vent rupture.
- Battery Management IC #BMIC-891 failed to throttle bus voltage or execute automated contactor disconnect.`;

export const BenchmarkModal: React.FC<BenchmarkModalProps> = ({
  isOpen,
  onClose,
  activeDocumentText,
  isOnline,
  onBenchmarkComplete,
}) => {
  const [inputText, setInputText] = useState<string>(
    activeDocumentText || DEFAULT_BENCHMARK_SAMPLE
  );
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [result, setResult] = useState<BenchmarkSideBySideResult | null>(null);

  if (!isOpen) return null;

  const handleRunComparison = async () => {
    setIsRunning(true);
    setResult(null);
    try {
      const benchmarkData = await runSideBySideBenchmark(inputText, isOnline);
      setResult(benchmarkData);
      onBenchmarkComplete?.();
    } catch (err) {
      console.error('[BenchmarkModal] Benchmark error:', err);
    } finally {
      setIsRunning(false);
    }
  };

  const payloadBytes = new Blob([inputText]).size;

  const speedupDisplay = (() => {
    if (!result) return '—';
    if (result.local.success && result.cloud.success && result.local.latencyMs > 0) {
      const ratio = result.cloud.latencyMs / result.local.latencyMs;
      return `${ratio.toFixed(1)}×`;
    }
    if (result.local.success && !result.cloud.success) {
      return 'Offline Ready';
    }
    if (!result.local.success && result.cloud.success) {
      return 'Cloud Fallback';
    }
    return 'N/A';
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--sv-backdrop)' }}
    >
      <div className="max-w-2xl w-full sv-popover rounded-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto text-[var(--sv-ink)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--sv-border)] pb-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-medium text-[var(--sv-ink)]">
              On-Device vs. Cloud Benchmark
            </h2>
            <p className="text-[13px] text-[var(--sv-secondary)]">
              Identical extraction prompt across Chrome Prompt API (Gemini Nano) and Gemini 3.8
              Flash.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--sv-tertiary)] hover:text-[var(--sv-ink)] p-1 transition duration-150 cursor-pointer"
            aria-label="Close benchmark modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Input Payload */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[12px] text-[var(--sv-secondary)]">
            <span>Benchmark input payload</span>
            <span className="font-mono tabular-nums">{payloadBytes} B</span>
          </div>
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            rows={4}
            className="w-full bg-[var(--sv-canvas)] border border-[var(--sv-border)] rounded-lg p-3 text-[12px] font-mono text-[var(--sv-ink)] focus:outline-none focus:border-[var(--sv-border-hover)] resize-none"
          />
        </div>

        {/* Primary Action */}
        <div className="flex items-center justify-between gap-3">
          {activeDocumentText && (
            <button
              type="button"
              onClick={() => setInputText(activeDocumentText)}
              className="text-[12px] text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] underline underline-offset-4 cursor-pointer"
            >
              Use active document
            </button>
          )}
          <button
            type="button"
            onClick={handleRunComparison}
            disabled={isRunning || !inputText.trim()}
            className="ml-auto h-9 px-4 rounded-md bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[13px] font-medium inline-flex items-center gap-2 transition duration-150 cursor-pointer disabled:opacity-50"
          >
            {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isRunning ? 'Running comparison...' : 'Run comparison'}</span>
          </button>
        </div>

        {/* 3-Stat Highlight Strip + Comparison Table */}
        {result && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--sv-border)] rounded-lg border border-[var(--sv-border)] bg-[var(--sv-tint)]">
              <div className="px-4 py-3 space-y-0.5">
                <div className="text-[11px] font-medium text-[var(--sv-secondary)]">
                  Speedup Factor
                </div>
                <div className="font-mono tabular-nums text-[18px] font-medium text-[var(--sv-ink)]">
                  {speedupDisplay}
                </div>
              </div>
              <div className="px-4 py-3 space-y-0.5">
                <div className="text-[11px] font-medium text-[var(--sv-secondary)]">
                  Local Egress
                </div>
                <div
                  className="font-mono tabular-nums text-[18px] font-medium"
                  style={{ color: 'var(--sv-local)' }}
                >
                  0 B
                </div>
              </div>
              <div className="px-4 py-3 space-y-0.5">
                <div className="text-[11px] font-medium text-[var(--sv-secondary)]">Local Cost</div>
                <div
                  className="font-mono tabular-nums text-[18px] font-medium"
                  style={{ color: 'var(--sv-local)' }}
                >
                  $0.00
                </div>
              </div>
            </div>

            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[var(--sv-border)] text-left text-[12px] text-[var(--sv-secondary)]">
                  <th className="py-2.5 pr-3 font-medium">Metric</th>
                  <th className="py-2.5 px-3 font-medium" style={{ color: 'var(--sv-local)' }}>
                    On-Device
                  </th>
                  <th className="py-2.5 pl-3 font-medium" style={{ color: 'var(--sv-cloud)' }}>
                    Cloud
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sv-border)]">
                <tr>
                  <td className="py-2.5 pr-3 text-[var(--sv-secondary)]">Latency (ms)</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--sv-ink)]">
                    {result.local.success
                      ? `${result.local.latencyMs} ms`
                      : result.local.error || 'Unavailable'}
                  </td>
                  <td className="py-2.5 pl-3 font-mono tabular-nums text-[var(--sv-ink)]">
                    {result.cloud.success
                      ? `${result.cloud.latencyMs} ms`
                      : result.cloud.error || 'Offline'}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 text-[var(--sv-secondary)]">Network Egress</td>
                  <td
                    className="py-2.5 px-3 font-mono tabular-nums"
                    style={{ color: 'var(--sv-local)' }}
                  >
                    0 B
                  </td>
                  <td className="py-2.5 pl-3 font-mono tabular-nums text-[var(--sv-ink)]">
                    {result.cloud.networkBytesSent} B
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 text-[var(--sv-secondary)]">Privacy Exposure</td>
                  <td className="py-2.5 px-3" style={{ color: 'var(--sv-local)' }}>
                    None
                  </td>
                  <td className="py-2.5 pl-3 text-[var(--sv-secondary)]">
                    {result.cloud.privacyExposure}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 text-[var(--sv-secondary)]">Cost</td>
                  <td
                    className="py-2.5 px-3 font-mono tabular-nums"
                    style={{ color: 'var(--sv-local)' }}
                  >
                    $0.000000
                  </td>
                  <td className="py-2.5 pl-3 font-mono tabular-nums text-[var(--sv-ink)]">
                    ${result.cloud.estimatedCostUsd.toFixed(6)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-3 text-[var(--sv-secondary)]">Extracted Nodes</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--sv-ink)]">
                    {result.local.nodesExtracted}
                  </td>
                  <td className="py-2.5 pl-3 font-mono tabular-nums text-[var(--sv-ink)]">
                    {result.cloud.nodesExtracted}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
