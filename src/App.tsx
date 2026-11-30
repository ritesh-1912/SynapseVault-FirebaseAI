import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  auth,
  signInAnonymouslyUser,
  signInWithGoogle,
  signOutUser,
  getDefaultInferenceMode,
  firebaseInitDiagnostic,
} from './lib/firebase';
import {
  checkChromePromptAPIAvailability,
  redactAndExtractLocal,
  queryLocalWorkspace,
  synthesizeCloudBriefing,
  generateAudioBriefing,
  applyClientPiiFirewall,
  type TelemetryResult,
  type PromptAPIAvailabilityStatus,
  type GraphNode,
  type GraphEdge,
  type RedactionItem,
  type CloudBriefing,
} from './services/hybridAI';
import { parseUploadedFile } from './services/documentParser';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  TelemetryHeader,
  type InferenceModeSetting,
  type StudioView,
  type WalkthroughStepItem,
} from './components/TelemetryHeader';
import {
  SourceVault,
  type SourceDocument,
  SAMPLE_HELIOS_CASE_STUDY,
} from './components/SourceVault';
import { GraphCanvas, type LocalQAResponse } from './components/GraphCanvas';
import { IntelligencePanel } from './components/IntelligencePanel';
import { WorkspacesHistory } from './components/WorkspacesHistory';
import { BenchmarkModal } from './components/BenchmarkModal';
import {
  createWorkspace,
  saveWorkspace,
  subscribeToWorkspaces,
  type WorkspaceRecord,
} from './services/workspaceStore';
import { useTheme } from './hooks/useTheme';
import { X, Loader2, ArrowRight, Upload } from 'lucide-react';

export default function App() {
  const { theme, isDark, toggleTheme } = useTheme();

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Network state
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Chrome Prompt API State
  const [promptApiStatus, setPromptApiStatus] =
    useState<PromptAPIAvailabilityStatus>('unavailable');
  const [downloadProgress, setDownloadProgress] = useState<number>(0);

  // Inference Mode Configuration
  const [remoteConfigMode, setRemoteConfigMode] =
    useState<InferenceModeSetting>('prefer_on_device');
  const [activeMode, setActiveMode] = useState<InferenceModeSetting>('prefer_on_device');
  const [manualOverride, setManualOverride] = useState<boolean>(false);

  // Live Telemetry & Cumulative Savings
  const [lastTelemetry, setLastTelemetry] = useState<TelemetryResult | null>(null);
  const [cumulativeSavings, setCumulativeSavings] = useState({
    totalLocalRuns: 0,
    totalTokensSaved: 0,
    totalCostSavedUsd: 0,
  });

  // Firestore Sync & Workspaces State
  const [firestoreSyncState, setFirestoreSyncState] = useState<'Synced' | 'Offline Cache Active'>(
    'Synced'
  );
  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [showBenchmarkModal, setShowBenchmarkModal] = useState<boolean>(false);

  // Navigation & Collapsible Sidebar (collapsed by default only on mobile < 768px)
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [activeView, setActiveView] = useState<StudioView>('canvas');

  // Vault & Extraction State
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [processingVault, setProcessingVault] = useState<boolean>(false);
  const [emptyStateUploading, setEmptyStateUploading] = useState<boolean>(false);
  const [emptyStateDragging, setEmptyStateDragging] = useState<boolean>(false);

  // Graph & Intelligence State
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [redactedText, setRedactedText] = useState<string>('');
  const [redactions, setRedactions] = useState<RedactionItem[]>([]);
  const [cloudBriefing, setCloudBriefing] = useState<CloudBriefing | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [audioUrl, setAudioUrl] = useState<string | undefined>(undefined);
  const [audioUsedFallback, setAudioUsedFallback] = useState<boolean>(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState<boolean>(false);
  const [pipelineNotice, setPipelineNotice] = useState<string | null>(null);

  // Judge Walkthrough Progress Trackers
  const [visitedRedactions, setVisitedRedactions] = useState<boolean>(false);
  const [inspectedCanvasNode, setInspectedCanvasNode] = useState<boolean>(false);
  const [triggeredAudioBriefing, setTriggeredAudioBriefing] = useState<boolean>(false);
  const [ranBenchmark, setRanBenchmark] = useState<boolean>(false);

  // 1. Auto-authenticate judges via Anonymous Auth on first load
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setAuthLoading(false);
      } else {
        try {
          setAuthLoading(true);
          const cred = await signInAnonymouslyUser();
          setUser(cred.user);
        } catch (err) {
          console.warn('[Auth] Anonymous auto-auth error:', err);
        } finally {
          setAuthLoading(false);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // 2. Network connectivity listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setFirestoreSyncState('Synced');
    };
    const handleOffline = () => {
      setIsOnline(false);
      setFirestoreSyncState('Offline Cache Active');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 3. Check Chrome Prompt API availability & fetch Remote Config parameter
  useEffect(() => {
    checkChromePromptAPIAvailability((pct) => setDownloadProgress(pct))
      .then((res) => {
        setPromptApiStatus(res.status);
        if (res.downloadProgressPercentage) {
          setDownloadProgress(res.downloadProgressPercentage);
        }
      })
      .catch((err) => {
        console.warn('[App] Prompt API availability check warning:', err);
      });

    getDefaultInferenceMode().then((mode) => {
      setRemoteConfigMode(mode);
      if (!manualOverride) {
        setActiveMode(mode);
      }
    });
  }, [manualOverride]);

  // 4. Real-time Firestore workspaces listener with offline persistence
  useEffect(() => {
    if (!user) {
      setWorkspaces([]);
      return;
    }

    const unsubscribe = subscribeToWorkspaces(
      user.uid,
      (list) => {
        setWorkspaces(list);
        if (list.length > 0 && !activeWorkspaceId) {
          setActiveWorkspaceId(list[0].id);
        }
      },
      (err) => {
        console.warn('[App] Realtime workspaces subscription warning:', err);
        setFirestoreSyncState('Offline Cache Active');
      }
    );

    return () => unsubscribe();
  }, [user, activeWorkspaceId]);

  const handleSelectView = useCallback(
    (view: StudioView) => {
      setActiveView(view);
      if (view === 'redactions' && (redactions.length > 0 || documents.length > 0)) {
        setVisitedRedactions(true);
      }
    },
    [redactions.length, documents.length]
  );

  const handleSelectNode = useCallback((node: GraphNode | null) => {
    setSelectedNode(node);
    if (node) {
      setInspectedCanvasNode(true);
    }
  }, []);

  const handleSetMode = (mode: InferenceModeSetting, isManual: boolean) => {
    setActiveMode(mode);
    setManualOverride(isManual);
  };

  const handleResetToRemoteConfig = () => {
    setManualOverride(false);
    setActiveMode(remoteConfigMode);
  };

  // Persist current session to Firestore
  const persistSession = useCallback(
    async (
      currentDocs: SourceDocument[],
      currentNodes: GraphNode[],
      currentEdges: GraphEdge[],
      currentRedacted: string,
      currentRedactionsCount: number,
      briefing: CloudBriefing | null,
      telemetry: TelemetryResult | null,
      audio?: string
    ) => {
      if (!user) return;

      try {
        let wsId = activeWorkspaceId;
        if (!wsId) {
          wsId = await createWorkspace(
            user.uid,
            'Project Helios Battery Incident Investigation',
            'Multi-source forensic investigation with local PII redaction and cross-document contradiction synthesis'
          );
          setActiveWorkspaceId(wsId);
        }

        const wsRecord: WorkspaceRecord = {
          id: wsId,
          name: 'Project Helios Battery Incident Investigation',
          description:
            'Multi-source forensic investigation with local PII redaction and cross-document contradiction synthesis',
          sources: currentDocs.map((d) => ({
            id: d.id,
            fileName: d.name,
            fileType: d.fileType,
            sizeBytes: d.sizeBytes,
            uploadedAt: d.timestamp,
            chunkCount: 1,
          })),
          redactedText: currentRedacted,
          redactionsCount: currentRedactionsCount,
          nodes: currentNodes,
          edges: currentEdges,
          cloudBriefing: briefing || undefined,
          lastTelemetry: telemetry || undefined,
          audioGenerated: Boolean(audio),
          audioUrl: audio,
          isOfflineCreated: !navigator.onLine,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        await saveWorkspace(user.uid, wsRecord);
        setFirestoreSyncState(!navigator.onLine ? 'Offline Cache Active' : 'Synced');
      } catch (err) {
        console.warn('[App] Firestore session persist notice:', err);
        setFirestoreSyncState('Offline Cache Active');
      }
    },
    [user, activeWorkspaceId]
  );

  // Core vault processor
  const processDocuments = async (targetDocs: SourceDocument[]) => {
    if (targetDocs.length === 0 || processingVault) return;
    setProcessingVault(true);
    setPipelineNotice(null);

    const aggregatedNodes: GraphNode[] = [];
    const aggregatedEdges: GraphEdge[] = [];
    const aggregatedRedactions: RedactionItem[] = [];
    let combinedRedactedText = '';
    let lastTel: TelemetryResult | null = null;

    try {
      const updatedDocs = [...targetDocs];

      for (let i = 0; i < updatedDocs.length; i++) {
        const doc = updatedDocs[i];
        const res = await redactAndExtractLocal(doc.content, doc.imageFile, activeMode);

        lastTel = res;

        if (res.executionSource === 'on-device') {
          setCumulativeSavings((prev) => ({
            totalLocalRuns: prev.totalLocalRuns + 1,
            totalTokensSaved: prev.totalTokensSaved + res.estimatedTokensSaved,
            totalCostSavedUsd: prev.totalCostSavedUsd + res.estimatedCostSavedUsd,
          }));
        }

        const docPrefix = `d${i}_`;
        let docNodeCount = 0;
        res.extraction.nodes.forEach((n) => {
          const namespacedId = `${docPrefix}${n.id}`;
          if (!aggregatedNodes.some((existing) => existing.id === namespacedId)) {
            aggregatedNodes.push({ ...n, id: namespacedId });
            docNodeCount += 1;
          }
        });

        res.extraction.edges.forEach((e) => {
          const src = `${docPrefix}${e.source}`;
          const tgt = `${docPrefix}${e.target}`;
          if (
            !aggregatedEdges.some((existing) => existing.source === src && existing.target === tgt)
          ) {
            aggregatedEdges.push({ ...e, source: src, target: tgt });
          }
        });

        aggregatedRedactions.push(...res.extraction.redactions);
        combinedRedactedText += `\n--- [DOCUMENT: ${doc.name}] ---\n` + res.extraction.redactedText;

        updatedDocs[i] = {
          ...doc,
          status: {
            parsed: true,
            redactedLocally: true,
            graphIndexed: true,
          },
          metrics: {
            nodesExtracted: docNodeCount,
            redactionsBlocked: res.extraction.redactions.length,
          },
        };
      }

      setDocuments(updatedDocs);
      setNodes(aggregatedNodes);
      setEdges(aggregatedEdges);
      setRedactions(aggregatedRedactions);
      setRedactedText(combinedRedactedText);

      if (lastTel) {
        setLastTelemetry(lastTel);
      }

      await persistSession(
        updatedDocs,
        aggregatedNodes,
        aggregatedEdges,
        combinedRedactedText,
        aggregatedRedactions.length,
        cloudBriefing,
        lastTel,
        audioUrl
      );
    } catch (err) {
      console.error('[App] Process Vault error:', err);
      const fallbackSanitized = targetDocs.map((d) => {
        const fw = applyClientPiiFirewall(d.content);
        return {
          doc: {
            ...d,
            status: { ...d.status, redactedLocally: true },
            metrics: {
              nodesExtracted: d.metrics?.nodesExtracted || 0,
              redactionsBlocked: fw.extraRedactions.length,
            },
          },
          text: `\n--- [DOCUMENT: ${d.name}] ---\n${fw.sanitized}`,
          redactions: fw.extraRedactions,
        };
      });
      setDocuments(fallbackSanitized.map((x) => x.doc));
      setRedactedText(fallbackSanitized.map((x) => x.text).join(''));
      setRedactions(fallbackSanitized.flatMap((x) => x.redactions));
      setPipelineNotice(
        `AI extraction unavailable (${err instanceof Error ? err.message : String(err)}). Local PII redaction still completed.`
      );
    } finally {
      setProcessingVault(false);
    }
  };

  // Single-turn Q&A in the canvas Ask bar
  const handleRunLocalQA = async (question: string): Promise<LocalQAResponse> => {
    const activeDoc = documents.find((d) => d.id === activeDocumentId);
    const rawContext = redactedText || activeDoc?.content || 'No context indexed.';
    const safeContext = redactedText
      ? rawContext
      : applyClientPiiFirewall(rawContext).sanitized;

    const res = await queryLocalWorkspace(question, safeContext, activeMode);
    setLastTelemetry(res);

    if (res.executionSource === 'on-device') {
      setCumulativeSavings((prev) => ({
        totalLocalRuns: prev.totalLocalRuns + 1,
        totalTokensSaved: prev.totalTokensSaved + res.estimatedTokensSaved,
        totalCostSavedUsd: prev.totalCostSavedUsd + res.estimatedCostSavedUsd,
      }));
    }

    return {
      answer: res.text,
      executionSource: res.executionSource,
      latencyMs: res.latencyMs,
    };
  };

  // Cloud synthesis escalation
  const handleTriggerCloudSynthesis = async () => {
    if (!redactedText || isSynthesizing) return;
    setIsSynthesizing(true);
    setPipelineNotice(null);

    try {
      const res = await synthesizeCloudBriefing({
        redactedText,
        nodes,
        edges,
      });

      setCloudBriefing(res.briefing);
      setLastTelemetry(res);

      await persistSession(
        documents,
        nodes,
        edges,
        redactedText,
        redactions.length,
        res.briefing,
        res,
        audioUrl
      );
    } catch (err) {
      console.error('[App] Cloud Synthesis error:', err);
      setPipelineNotice(
        `Cloud briefing failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsSynthesizing(false);
    }
  };

  // Audio briefing generation
  const handleGenerateAudio = async () => {
    const textToSpeak =
      cloudBriefing?.executiveSummary ||
      redactedText.slice(0, 400) ||
      'SynapseVault Executive Intelligence Briefing ready.';

    setIsGeneratingAudio(true);
    setPipelineNotice(null);
    try {
      const res = await generateAudioBriefing(textToSpeak);
      setAudioUsedFallback(res.usedFallback);
      setTriggeredAudioBriefing(true);
      if (res.audioUrl) {
        setAudioUrl(res.audioUrl);
      }

      await persistSession(
        documents,
        nodes,
        edges,
        redactedText,
        redactions.length,
        cloudBriefing,
        lastTelemetry,
        res.audioUrl
      );
    } catch (err) {
      console.error('[App] Audio Generation error:', err);
      setPipelineNotice(
        `Audio briefing failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  // 1-Click Sample Case Study loader
  const handleLoadSampleInvestigation = useCallback(() => {
    const freshDocs = SAMPLE_HELIOS_CASE_STUDY.map((d) => ({
      ...d,
      status: { parsed: true, redactedLocally: false, graphIndexed: false },
    }));
    setPipelineNotice(null);
    setDocuments(freshDocs);
    setActiveDocumentId(freshDocs[0].id);
    setNodes([]);
    setEdges([]);
    setSelectedNode(null);
    setRedactedText('');
    setRedactions([]);
    setCloudBriefing(null);
    setAudioUrl(undefined);
    setAudioUsedFallback(false);
    setActiveView('canvas');
    setSidebarOpen(true);
    void processDocuments(freshDocs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMode]);

  // Empty-state file upload handler
  const handleEmptyStateFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setEmptyStateUploading(true);
    setPipelineNotice(null);
    const parsedDocs: SourceDocument[] = [];
    for (let i = 0; i < files.length; i++) {
      try {
        const parsed = await parseUploadedFile(files[i]);
        parsedDocs.push({
          id: parsed.id,
          name: parsed.fileName,
          fileType: parsed.fileType,
          sizeBytes: parsed.sizeBytes,
          content: parsed.fullText,
          imageFile: parsed.imageFile,
          status: { parsed: true, redactedLocally: false, graphIndexed: false },
          timestamp: Date.now(),
        });
      } catch (err) {
        setPipelineNotice(
          `Could not parse ${files[i].name}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
    setEmptyStateUploading(false);
    if (parsedDocs.length > 0) {
      setDocuments(parsedDocs);
      setActiveDocumentId(parsedDocs[0].id);
      setSidebarOpen(true);
      void processDocuments(parsedDocs);
    }
  };

  const activeDocument = documents.find((d) => d.id === activeDocumentId) || documents[0];
  const contradictionsCount = useMemo(() => {
    if (cloudBriefing?.contradictions?.length) {
      return cloudBriefing.contradictions.length;
    }
    return edges.filter((e) => e.relation === 'CONTRADICTS').length;
  }, [cloudBriefing, edges]);

  // 5-Step Judge Walkthrough Checklist (auto-checked by real user actions)
  const walkthroughSteps: WalkthroughStepItem[] = useMemo(
    () => [
      {
        id: 'load-sources',
        number: 1,
        title: 'Load Project Helios sample case study',
        description: 'Or upload PDF, Markdown, or Image files directly into the local vault.',
        completed: documents.length > 0,
        onSelect: () => {
          setActiveView('canvas');
          if (documents.length === 0) {
            handleLoadSampleInvestigation();
          }
        },
      },
      {
        id: 'inspect-redactions',
        number: 2,
        title: 'Inspect local PII redactions blocked on-device',
        description: 'Verify zero raw bytes leave the browser before cloud synthesis.',
        completed: visitedRedactions && documents.length > 0,
        onSelect: () => handleSelectView('redactions'),
      },
      {
        id: 'inspect-canvas',
        number: 3,
        title: 'Click a graph node or red contradiction edge',
        description: 'Inspect extracted evidence and cross-document links on the Canvas.',
        completed: inspectedCanvasNode,
        onSelect: () => setActiveView('canvas'),
      },
      {
        id: 'cloud-briefing-audio',
        number: 4,
        title: 'Generate Cloud Briefing & play Audio Briefing',
        description: 'Escalate sanitized topology to Gemini 3.8 Flash & TTS narration.',
        completed: Boolean(cloudBriefing) && (triggeredAudioBriefing || Boolean(audioUrl)),
        onSelect: () => handleSelectView('briefing'),
      },
      {
        id: 'run-benchmark',
        number: 5,
        title: 'Run the On-Device vs. Cloud Benchmark comparison',
        description: 'Compare live latency, network egress (0 B local), and cost side-by-side.',
        completed: ranBenchmark,
        onSelect: () => setShowBenchmarkModal(true),
      },
    ],
    [
      documents.length,
      visitedRedactions,
      inspectedCanvasNode,
      cloudBriefing,
      triggeredAudioBriefing,
      audioUrl,
      ranBenchmark,
      handleLoadSampleInvestigation,
      handleSelectView,
    ]
  );

  return (
    <div className="h-screen w-screen bg-[var(--sv-canvas)] text-[var(--sv-ink)] flex flex-col font-sans overflow-hidden transition-colors duration-150">
      {/* 52px Editorial Header */}
      <TelemetryHeader
        theme={theme}
        onToggleTheme={toggleTheme}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        activeView={activeView}
        onSelectView={handleSelectView}
        documentsCount={documents.length}
        nodesCount={nodes.length}
        redactionsCount={redactions.length}
        contradictionsCount={contradictionsCount}
        walkthroughSteps={walkthroughSteps}
        promptApiStatus={promptApiStatus}
        downloadProgress={downloadProgress}
        activeMode={activeMode}
        remoteConfigMode={remoteConfigMode}
        manualOverride={manualOverride}
        onSetMode={handleSetMode}
        onResetToRemoteConfig={handleResetToRemoteConfig}
        onOpenBenchmark={() => setShowBenchmarkModal(true)}
        lastTelemetry={lastTelemetry}
        cumulativeSavings={cumulativeSavings}
        isOnline={isOnline}
        firestoreSyncState={firestoreSyncState}
        firebaseDiagnostic={firebaseInitDiagnostic}
        user={user}
        authLoading={authLoading}
        onGoogleSignIn={async () => {
          try {
            await signInWithGoogle();
          } catch (err) {
            console.warn('[Auth] Google Sign-In notice:', err);
            setPipelineNotice(
              `Sign-in cancelled or failed: ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }}
        onSignOut={async () => {
          try {
            await signOutUser();
          } catch (err) {
            console.warn('[Auth] Sign-out notice:', err);
          }
        }}
      />

      {/* Workspace Body */}
      <main className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Slim 252px Collapsible Source Sidebar */}
        {sidebarOpen && (
          <div className="fixed inset-y-[52px] left-0 z-40 md:static md:inset-auto h-[calc(100vh-52px)] md:h-full">
            <SourceVault
              documents={documents}
              activeDocumentId={activeDocumentId}
              onSelectDocument={(doc) => setActiveDocumentId(doc.id)}
              onLoadSampleInvestigation={handleLoadSampleInvestigation}
              onUploadDocument={(newDoc) => {
                setDocuments((prev) => [newDoc, ...prev]);
                setActiveDocumentId(newDoc.id);
              }}
              onDeleteDocument={(docId) => {
                setDocuments((prev) => {
                  const next = prev.filter((d) => d.id !== docId);
                  if (activeDocumentId === docId) {
                    setActiveDocumentId(next[0]?.id || null);
                  }
                  return next;
                });
              }}
              onProcessVault={() => processDocuments(documents)}
              processingVault={processingVault}
              savedWorkspacesCount={workspaces.length}
              onOpenSavedWorkspaces={() => setShowHistoryModal(true)}
            />
          </div>
        )}

        {/* Main Workspace Canvas / Editorial Views */}
        <section className="flex-1 min-h-0 min-w-0 h-full flex flex-col relative overflow-hidden bg-[var(--sv-canvas)]">
          {activeView === 'canvas' && documents.length === 0 ? (
            /* Guided Editorial Onboarding Canvas */
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setEmptyStateDragging(true);
              }}
              onDragLeave={() => setEmptyStateDragging(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setEmptyStateDragging(false);
                await handleEmptyStateFiles(e.dataTransfer.files);
              }}
              className={`flex-1 h-full overflow-y-auto flex items-center justify-center transition-colors duration-150 ${
                emptyStateDragging ? 'bg-[var(--sv-tint)]' : ''
              }`}
            >
              <div className="max-w-3xl w-full mx-auto px-6 py-12 space-y-10">
                {/* Centered Hero Block */}
                <div className="text-center space-y-5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--sv-border)] bg-[var(--sv-surface)] text-[12px] font-medium text-[var(--sv-secondary)] shadow-2xs">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          promptApiStatus === 'available'
                            ? 'var(--sv-local)'
                            : 'var(--sv-cloud)',
                      }}
                    />
                    <span>Hybrid Inference Workspace · On-Device + Cloud</span>
                  </div>

                  <h1 className="font-serif text-4xl font-normal tracking-tight text-[var(--sv-ink)] leading-[1.15]">
                    Private research, mapped locally and synthesized cleanly.
                  </h1>

                  <p className="max-w-xl mx-auto text-[15px] text-[var(--sv-secondary)] leading-relaxed">
                    Scrub sensitive PII and build your evidence graph directly in-browser before
                    escalating sanitized topology to Gemini 3.8 Flash.
                  </p>

                  {/* Primary CTA Row */}
                  <div className="pt-2 flex flex-col items-center gap-3">
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleLoadSampleInvestigation}
                        className="h-10 px-5 rounded-lg bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[13.5px] font-medium inline-flex items-center gap-2 transition duration-150 cursor-pointer shadow-xs"
                      >
                        <span>Load Sample Investigation (Project Helios)</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <label
                        className={`h-10 px-4 rounded-lg border text-[13.5px] font-medium inline-flex items-center gap-2 transition duration-150 cursor-pointer ${
                          emptyStateDragging
                            ? 'border-[var(--sv-ink)] bg-[var(--sv-surface)]'
                            : 'border-[var(--sv-border)] hover:border-[var(--sv-border-hover)] bg-[var(--sv-surface)]'
                        } text-[var(--sv-ink)]`}
                      >
                        {emptyStateUploading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Upload className="w-4 h-4 text-[var(--sv-secondary)]" />
                        )}
                        <span>
                          {emptyStateUploading
                            ? 'Parsing files...'
                            : 'Upload PDF, Markdown, or Image'}
                        </span>
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            void handleEmptyStateFiles(e.target.files);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <p className="text-[12px] font-mono text-[var(--sv-tertiary)]">
                      3 documents · embedded PII · hidden engineering contradiction · drag &amp; drop
                      supported
                    </p>
                  </div>
                </div>

                {/* 3-Step Horizontal Pipeline Overview */}
                <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-3">
                  <div className="sv-card rounded-xl p-4.5 space-y-2">
                    <div
                      className="text-[11px] font-mono font-medium tracking-wider"
                      style={{ color: 'var(--sv-local)' }}
                    >
                      01 · On-Device Privacy Firewall
                    </div>
                    <p className="text-[12.5px] text-[var(--sv-secondary)] leading-relaxed">
                      Parses files in-browser and redacts PII locally via Gemini Nano with 0 B cloud
                      egress.
                    </p>
                  </div>

                  <div className="hidden md:flex items-center justify-center text-[var(--sv-tertiary)]">
                    <ArrowRight className="w-4 h-4" />
                  </div>

                  <div className="sv-card rounded-xl p-4.5 space-y-2">
                    <div className="text-[11px] font-mono font-medium tracking-wider text-[var(--sv-ink)]">
                      02 · Local Knowledge Graph
                    </div>
                    <p className="text-[12.5px] text-[var(--sv-secondary)] leading-relaxed">
                      Extracts structured entities, risks, and cross-document contradictions
                      offline.
                    </p>
                  </div>

                  <div className="hidden md:flex items-center justify-center text-[var(--sv-tertiary)]">
                    <ArrowRight className="w-4 h-4" />
                  </div>

                  <div className="sv-card rounded-xl p-4.5 space-y-2">
                    <div
                      className="text-[11px] font-mono font-medium tracking-wider"
                      style={{ color: 'var(--sv-cloud)' }}
                    >
                      03 · Sanitized Cloud Synthesis
                    </div>
                    <p className="text-[12.5px] text-[var(--sv-secondary)] leading-relaxed">
                      Escalates only redacted topology to Gemini 3.8 Flash for executive briefings
                      and audio narration.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : activeView === 'canvas' ? (
            <GraphCanvas
              isDark={isDark}
              nodes={nodes}
              edges={edges}
              documents={documents}
              activeDocumentId={activeDocumentId}
              selectedNode={selectedNode}
              onSelectNode={handleSelectNode}
              onRunLocalQA={handleRunLocalQA}
              processingVault={processingVault}
              onProcessVault={() => processDocuments(documents)}
              onNavigateToRedactions={() => handleSelectView('redactions')}
            />
          ) : (
            <IntelligencePanel
              view={activeView}
              documents={documents}
              activeDocumentId={activeDocumentId}
              onSelectDocument={(doc) => setActiveDocumentId(doc.id)}
              redactedText={redactedText}
              redactions={redactions}
              nodes={nodes}
              edges={edges}
              cloudBriefing={cloudBriefing}
              isSynthesizing={isSynthesizing}
              onTriggerCloudSynthesis={handleTriggerCloudSynthesis}
              audioUrl={audioUrl}
              audioUsedFallback={audioUsedFallback}
              isGeneratingAudio={isGeneratingAudio}
              onGenerateAudio={handleGenerateAudio}
              onAudioPlayed={() => setTriggeredAudioBriefing(true)}
              isOnline={isOnline}
              onProcessVault={() => processDocuments(documents)}
              processingVault={processingVault}
              lastTelemetry={lastTelemetry}
              onNavigateToBriefing={() => handleSelectView('briefing')}
              onOpenBenchmark={() => setShowBenchmarkModal(true)}
            />
          )}

          {/* Non-intrusive notice on failure */}
          {pipelineNotice && (
            <div
              className="fixed top-16 right-4 z-50 max-w-md sv-popover rounded-lg border-l-2 p-3.5 flex items-start gap-3 text-[13px] text-[var(--sv-ink)]"
              style={{ borderLeftColor: 'var(--sv-risk)' }}
            >
              <span className="flex-1 leading-relaxed">{pipelineNotice}</span>
              <button
                type="button"
                onClick={() => setPipelineNotice(null)}
                className="text-[var(--sv-tertiary)] hover:text-[var(--sv-ink)] p-0.5 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Saved Vaults Modal */}
      {showHistoryModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--sv-backdrop)' }}
        >
          <div className="sv-popover rounded-xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--sv-border)]">
              <h3 className="font-serif text-xl font-medium text-[var(--sv-ink)]">Saved Vaults</h3>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="text-[var(--sv-tertiary)] hover:text-[var(--sv-ink)] p-1 cursor-pointer"
                aria-label="Close saved vaults"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              {user ? (
                <WorkspacesHistory
                  workspaces={workspaces}
                  selectedWorkspaceId={activeWorkspaceId}
                  onSelectWorkspace={(ws) => {
                    setActiveWorkspaceId(ws.id);
                    setRedactedText(ws.redactedText);
                    setNodes(ws.nodes);
                    setEdges(ws.edges);
                    if (ws.sources?.length && documents.length === 0) {
                      setDocuments(
                        ws.sources.map((s) => ({
                          id: s.id,
                          name: s.fileName,
                          fileType: s.fileType,
                          sizeBytes: s.sizeBytes,
                          content: ws.redactedText,
                          status: { parsed: true, redactedLocally: true, graphIndexed: true },
                          timestamp: s.uploadedAt,
                        }))
                      );
                      setActiveDocumentId(ws.sources[0].id);
                    }
                    if (ws.cloudBriefing) setCloudBriefing(ws.cloudBriefing);
                    if (ws.audioUrl) setAudioUrl(ws.audioUrl);
                    if (ws.lastTelemetry) setLastTelemetry(ws.lastTelemetry);
                    setShowHistoryModal(false);
                  }}
                  uid={user.uid}
                />
              ) : (
                <p className="text-[13px] text-[var(--sv-secondary)]">
                  Sign in to view saved vaults.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Benchmark Modal */}
      <BenchmarkModal
        isOpen={showBenchmarkModal}
        onClose={() => setShowBenchmarkModal(false)}
        activeDocumentText={activeDocument?.content}
        isOnline={isOnline}
        onBenchmarkComplete={() => setRanBenchmark(true)}
      />
    </div>
  );
}
