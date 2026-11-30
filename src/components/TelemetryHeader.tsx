import React, { useState, useRef, useEffect } from 'react';
import type { PromptAPIAvailabilityStatus, TelemetryResult } from '../services/hybridAI';
import type { Theme } from '../hooks/useTheme';
import {
  PanelLeft,
  ChevronDown,
  Sun,
  Moon,
  Check,
  Compass,
  X,
  ArrowRight,
} from 'lucide-react';
import type { User } from 'firebase/auth';

export type InferenceModeSetting = 'prefer_on_device' | 'only_on_device' | 'only_in_cloud';
export type StudioView = 'canvas' | 'redactions' | 'briefing';

export interface WalkthroughStepItem {
  id: string;
  number: number;
  title: string;
  description: string;
  completed: boolean;
  onSelect: () => void;
}

interface TelemetryHeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  activeView: StudioView;
  onSelectView: (view: StudioView) => void;
  documentsCount: number;
  nodesCount: number;
  redactionsCount: number;
  contradictionsCount: number;
  walkthroughSteps: WalkthroughStepItem[];
  promptApiStatus: PromptAPIAvailabilityStatus;
  downloadProgress: number;
  activeMode: InferenceModeSetting;
  remoteConfigMode: InferenceModeSetting;
  manualOverride: boolean;
  onSetMode: (mode: InferenceModeSetting, isManual: boolean) => void;
  onResetToRemoteConfig: () => void;
  onOpenBenchmark: () => void;
  lastTelemetry: TelemetryResult | null;
  cumulativeSavings: {
    totalLocalRuns: number;
    totalTokensSaved: number;
    totalCostSavedUsd: number;
  };
  isOnline: boolean;
  firestoreSyncState: 'Synced' | 'Offline Cache Active';
  firebaseDiagnostic: string | null;
  user: User | null;
  authLoading: boolean;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
}

export const TelemetryHeader: React.FC<TelemetryHeaderProps> = ({
  theme,
  onToggleTheme,
  sidebarOpen,
  onToggleSidebar,
  activeView,
  onSelectView,
  documentsCount,
  nodesCount,
  redactionsCount,
  contradictionsCount,
  walkthroughSteps,
  promptApiStatus,
  downloadProgress,
  activeMode,
  remoteConfigMode,
  manualOverride,
  onSetMode,
  onResetToRemoteConfig,
  onOpenBenchmark,
  lastTelemetry,
  cumulativeSavings,
  isOnline,
  firestoreSyncState,
  firebaseDiagnostic,
  user,
  authLoading,
  onGoogleSignIn,
  onSignOut,
}) => {
  const [guideOpen, setGuideOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const guideRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (guideRef.current && !guideRef.current.contains(e.target as Node)) {
        setGuideOpen(false);
      }
      if (engineRef.current && !engineRef.current.contains(e.target as Node)) {
        setEngineOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGuideOpen(false);
        setEngineOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const completedWalkthroughCount = walkthroughSteps.filter((s) => s.completed).length;

  // Theme-calibrated engine status indicator
  const engineIndicator = (() => {
    if (lastTelemetry) {
      if (lastTelemetry.executionSource === 'on-device') {
        return {
          dotColor: 'var(--sv-local)',
          label: `Local · ${lastTelemetry.latencyMs}ms`,
        };
      }
      return {
        dotColor: 'var(--sv-cloud)',
        label: `Cloud · ${lastTelemetry.latencyMs}ms`,
      };
    }
    if (activeMode === 'only_in_cloud') {
      return { dotColor: 'var(--sv-cloud)', label: 'Cloud' };
    }
    if (promptApiStatus === 'available') {
      return { dotColor: 'var(--sv-local)', label: 'Local' };
    }
    return { dotColor: 'var(--sv-cloud)', label: 'Cloud' };
  })();

  const userInitial = user
    ? user.isAnonymous
      ? 'J'
      : (user.displayName || user.email || 'U').charAt(0).toUpperCase()
    : '';

  const navTabs: Array<{ id: StudioView; label: string; count?: number; isRisk?: boolean }> = [
    {
      id: 'canvas',
      label: 'Canvas',
      count: documentsCount > 0 && nodesCount > 0 ? nodesCount : undefined,
    },
    {
      id: 'redactions',
      label: 'Redactions',
      count: redactionsCount > 0 ? redactionsCount : undefined,
    },
    {
      id: 'briefing',
      label: 'Briefing',
      count: contradictionsCount > 0 ? contradictionsCount : undefined,
      isRisk: contradictionsCount > 0,
    },
  ];

  return (
    <header className="h-[52px] shrink-0 sticky top-0 z-50 bg-[var(--sv-surface)] border-b border-[var(--sv-border)] px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-4 select-none transition-colors duration-150">
      {/* Left: Sidebar toggle + Geometric Brand Mark + Newsreader Wordmark */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-1.5 rounded-md text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] hover:bg-[var(--sv-tint)] transition duration-150 cursor-pointer"
          title={sidebarOpen ? 'Hide sources sidebar' : 'Show sources sidebar'}
          aria-label="Toggle sources sidebar"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onSelectView('canvas')}
          className="flex items-center gap-2 min-w-0 group cursor-pointer"
        >
          {/* Minimal architectural vault mark */}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-[var(--sv-ink)]"
          >
            <rect
              x="3.25"
              y="3.25"
              width="17.5"
              height="17.5"
              rx="4"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="M8.5 15.5L12 8.5L15.5 15.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="8.5" r="1.5" fill="var(--sv-local)" />
            <circle cx="8.5" cy="15.5" r="1.5" fill="currentColor" />
            <circle cx="15.5" cy="15.5" r="1.5" fill="var(--sv-cloud)" />
          </svg>
          <span className="font-serif font-medium text-[17px] tracking-tight text-[var(--sv-ink)] truncate">
            SynapseVault
          </span>
        </button>
      </div>

      {/* Center: Segmented/Underlined Tabs with Document/Redaction/Contradiction Counts */}
      <nav aria-label="Workspace sections" className="h-full flex items-stretch gap-4 sm:gap-6 text-[13px]">
        {navTabs.map((tab) => {
          const isActive = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectView(tab.id)}
              className={`h-full px-1 inline-flex items-center gap-1.5 font-medium border-b-2 transition duration-150 cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-[var(--sv-ink)] text-[var(--sv-ink)]'
                  : 'border-transparent text-[var(--sv-secondary)] hover:text-[var(--sv-ink)]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[var(--sv-tint)] border border-[var(--sv-border)]"
                  style={{
                    color: tab.isRisk ? 'var(--sv-risk)' : 'var(--sv-secondary)',
                  }}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Guide Walkthrough, Engine Pill, Theme Toggle, Account */}
      <div className="flex items-center gap-2 shrink-0">
        {/* 1. Judge Walkthrough Guide Trigger & Popover */}
        <div className="relative" ref={guideRef}>
          <button
            type="button"
            onClick={() => {
              setGuideOpen((prev) => !prev);
              setEngineOpen(false);
              setAccountOpen(false);
            }}
            aria-expanded={guideOpen}
            className={`h-8 px-2.5 rounded-md border text-[12px] font-medium inline-flex items-center gap-1.5 transition duration-150 cursor-pointer ${
              guideOpen
                ? 'border-[var(--sv-border-hover)] bg-[var(--sv-tint)] text-[var(--sv-ink)]'
                : 'border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)] text-[var(--sv-ink)]'
            }`}
            title="Evaluator step-by-step walkthrough"
          >
            <Compass className="w-3.5 h-3.5 text-[var(--sv-secondary)] shrink-0" />
            <span className="hidden sm:inline">Guide</span>
            <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[var(--sv-tint)] text-[var(--sv-secondary)] border border-[var(--sv-border)]">
              {completedWalkthroughCount}/{walkthroughSteps.length}
            </span>
          </button>

          {guideOpen && (
            <div className="absolute right-0 mt-2 w-[340px] sm:w-[376px] sv-popover rounded-xl p-4 z-50 space-y-3.5 text-[13px] text-[var(--sv-ink)]">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--sv-border)] pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-[16px] font-medium text-[var(--sv-ink)]">
                      Evaluator Walkthrough
                    </span>
                    <span className="font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded bg-[var(--sv-tint)] border border-[var(--sv-border)] text-[var(--sv-secondary)]">
                      {completedWalkthroughCount}/{walkthroughSteps.length}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--sv-secondary)]">
                    Click any step to jump straight to that stage of the hybrid pipeline.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="text-[var(--sv-tertiary)] hover:text-[var(--sv-ink)] p-1 transition duration-150 cursor-pointer"
                  aria-label="Dismiss walkthrough"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Subtle progress track */}
              <div className="h-1.5 w-full rounded-full bg-[var(--sv-tint)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${
                      walkthroughSteps.length > 0
                        ? (completedWalkthroughCount / walkthroughSteps.length) * 100
                        : 0
                    }%`,
                    backgroundColor: 'var(--sv-local)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                {walkthroughSteps.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => {
                      step.onSelect();
                      setGuideOpen(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition duration-150 flex items-start gap-2.5 cursor-pointer group ${
                      step.completed
                        ? 'border-[var(--sv-border)] bg-[var(--sv-tint)]/60'
                        : 'border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)] hover:bg-[var(--sv-tint)]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[11px] font-mono tabular-nums border transition duration-150 ${
                        step.completed
                          ? 'border-transparent text-white'
                          : 'border-[var(--sv-border-hover)] text-[var(--sv-secondary)] bg-[var(--sv-surface)]'
                      }`}
                      style={
                        step.completed
                          ? { backgroundColor: 'var(--sv-local)', color: '#FFFFFF' }
                          : undefined
                      }
                    >
                      {step.completed ? <Check className="w-3 h-3 stroke-[2.5]" /> : step.number}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div
                        className={`text-[13px] font-medium leading-snug ${
                          step.completed
                            ? 'text-[var(--sv-secondary)] line-through decoration-[var(--sv-tertiary)]'
                            : 'text-[var(--sv-ink)]'
                        }`}
                      >
                        {step.title}
                      </div>
                      <div className="text-[11px] text-[var(--sv-secondary)] leading-snug">
                        {step.description}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 mt-1 shrink-0 text-[var(--sv-tertiary)] group-hover:text-[var(--sv-ink)] transition duration-150" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 2. Engine Status Trigger & Popover */}
        <div className="relative" ref={engineRef}>
          <button
            type="button"
            onClick={() => {
              setEngineOpen((prev) => !prev);
              setGuideOpen(false);
              setAccountOpen(false);
            }}
            className="h-8 px-2.5 rounded-md border border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)] flex items-center gap-2 text-[12px] text-[var(--sv-ink)] transition duration-150 cursor-pointer"
            title="Inference routing and diagnostics"
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: engineIndicator.dotColor }}
            />
            <span className="font-mono tabular-nums text-[12px] text-[var(--sv-ink)]">
              {engineIndicator.label}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--sv-tertiary)]" />
          </button>

          {engineOpen && (
            <div className="absolute right-0 mt-2 w-80 sv-popover rounded-xl p-4 z-50 space-y-4 text-[13px] text-[var(--sv-ink)]">
              {/* Routing Mode Radio Options */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[var(--sv-ink)]">Routing Mode</span>
                  {manualOverride ? (
                    <button
                      type="button"
                      onClick={onResetToRemoteConfig}
                      className="text-[12px] text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] underline cursor-pointer"
                    >
                      Reset ({remoteConfigMode})
                    </button>
                  ) : (
                    <span className="text-[12px] text-[var(--sv-tertiary)]">Remote Config</span>
                  )}
                </div>

                <div className="space-y-1.5">
                  {(
                    [
                      {
                        id: 'prefer_on_device',
                        label: 'Auto Hybrid',
                        desc: 'Prefer Gemini Nano, cloud fallback',
                      },
                      {
                        id: 'only_on_device',
                        label: 'Strict Local',
                        desc: 'On-device only',
                      },
                      {
                        id: 'only_in_cloud',
                        label: 'Cloud Only',
                        desc: 'Gemini 3.8 Flash',
                      },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-start gap-2.5 py-1 cursor-pointer group"
                    >
                      <input
                        type="radio"
                        name="routing-mode"
                        checked={activeMode === opt.id}
                        onChange={() => onSetMode(opt.id, true)}
                        className="mt-0.5 accent-[var(--sv-cta-bg)] cursor-pointer"
                      />
                      <div className="leading-tight">
                        <div className="text-[13px] font-medium text-[var(--sv-ink)]">
                          {opt.label}
                        </div>
                        <div className="text-[12px] text-[var(--sv-secondary)]">{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="border-t border-[var(--sv-border)] pt-3 space-y-1.5 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--sv-secondary)]">Gemini Nano</span>
                  <span className="font-mono tabular-nums text-[var(--sv-ink)]">
                    {promptApiStatus === 'available' && 'Ready'}
                    {promptApiStatus === 'downloading' && `Downloading ${downloadProgress}%`}
                    {promptApiStatus === 'downloadable' && 'Downloadable'}
                    {promptApiStatus === 'unavailable' && 'Unavailable'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[var(--sv-secondary)]">Connection</span>
                  <span className="font-mono text-[var(--sv-ink)]">
                    {isOnline ? 'Online' : 'Offline'} · {firestoreSyncState}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[var(--sv-secondary)]">Local Runs / Saved</span>
                  <span className="font-mono tabular-nums text-[var(--sv-ink)]">
                    {cumulativeSavings.totalLocalRuns} · ${cumulativeSavings.totalCostSavedUsd.toFixed(4)}
                  </span>
                </div>
              </div>

              {promptApiStatus === 'unavailable' && (
                <p className="text-[12px] text-[var(--sv-secondary)] leading-relaxed border-t border-[var(--sv-border)] pt-3">
                  Chrome Prompt API is inactive in this browser; requests fall back to cloud
                  inference. Enable{' '}
                  <code className="font-mono text-[11px] text-[var(--sv-ink)]">
                    #prompt-api-for-gemini-nano
                  </code>{' '}
                  in Chrome 139+ for local execution.
                </p>
              )}

              {firebaseDiagnostic && (
                <p
                  className="text-[12px] leading-relaxed border-t border-[var(--sv-border)] pt-3"
                  style={{ color: 'var(--sv-risk)' }}
                >
                  {firebaseDiagnostic}
                </p>
              )}

              <div className="border-t border-[var(--sv-border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setEngineOpen(false);
                    onOpenBenchmark();
                  }}
                  className="w-full py-1.5 px-3 rounded-md border border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-tint)] text-[12px] font-medium text-[var(--sv-ink)] text-center transition duration-150 cursor-pointer"
                >
                  Run local vs. cloud benchmark
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 3. Light / Dark Mode Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to Warm Archival (Light)' : 'Switch to Obsidian Studio (Dark)'}
          className="w-8 h-8 rounded-md border border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)] text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] flex items-center justify-center transition duration-150 cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 transition-transform duration-150 rotate-0" />
          ) : (
            <Moon className="w-4 h-4 transition-transform duration-150 rotate-0" />
          )}
        </button>

        {/* 4. Account Control */}
        <div className="relative" ref={accountRef}>
          {authLoading ? (
            <span className="text-[12px] text-[var(--sv-tertiary)]">...</span>
          ) : user ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen((prev) => !prev);
                  setGuideOpen(false);
                  setEngineOpen(false);
                }}
                className="w-8 h-8 rounded-full border border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-tint)] text-[12px] font-medium text-[var(--sv-ink)] flex items-center justify-center transition duration-150 cursor-pointer"
                title={user.isAnonymous ? 'Judge session (Anonymous)' : user.displayName || user.email || 'Account'}
              >
                {userInitial}
              </button>

              {accountOpen && (
                <div className="absolute right-0 mt-2 w-56 sv-popover rounded-xl p-3 z-50 space-y-2.5 text-[12px]">
                  <div className="border-b border-[var(--sv-border)] pb-2">
                    <div className="font-medium text-[var(--sv-ink)] truncate">
                      {user.isAnonymous ? 'Guest Judge' : user.displayName || 'Signed in'}
                    </div>
                    {user.email && (
                      <div className="text-[var(--sv-secondary)] truncate">{user.email}</div>
                    )}
                  </div>

                  {user.isAnonymous && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        onGoogleSignIn();
                      }}
                      className="w-full text-left py-1 text-[var(--sv-ink)] hover:underline cursor-pointer"
                    >
                      Sign in with Google
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onSignOut();
                    }}
                    className="w-full text-left py-1 text-[var(--sv-secondary)] hover:text-[var(--sv-risk)] cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="h-8 px-2.5 rounded-md border border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)] text-[12px] font-medium text-[var(--sv-ink)] transition duration-150 cursor-pointer"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
