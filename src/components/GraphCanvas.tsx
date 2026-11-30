import React, { useState, useMemo, useCallback } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { GraphNode, GraphEdge } from '../services/hybridAI';
import type { SourceDocument } from './SourceVault';
import { X, Loader2, ArrowUp, ArrowRight } from 'lucide-react';
import { ErrorBoundary } from './ErrorBoundary';

export interface LocalQAResponse {
  answer: string;
  executionSource: 'on-device' | 'cloud';
  latencyMs: number;
}

interface GraphCanvasProps {
  isDark: boolean;
  nodes: GraphNode[];
  edges: GraphEdge[];
  documents: SourceDocument[];
  activeDocumentId: string | null;
  selectedNode: GraphNode | null;
  onSelectNode: (node: GraphNode | null) => void;
  onRunLocalQA: (question: string) => Promise<LocalQAResponse>;
  processingVault: boolean;
  onProcessVault: () => void;
  onNavigateToRedactions: () => void;
}

const CATEGORY_ORDER = ['Entity', 'Concept', 'Claim', 'Risk', 'Evidence'] as const;

function getCategoryColor(category: string, isDark: boolean): string {
  switch (category) {
    case 'Entity':
      return isDark ? '#34D399' : '#15803D';
    case 'Concept':
      return isDark ? '#60A5FA' : '#1D4ED8';
    case 'Claim':
      return isDark ? '#A1A1AA' : '#575650';
    case 'Risk':
      return isDark ? '#F87171' : '#B91C1C';
    case 'Evidence':
      return isDark ? '#FBBF24' : '#B45309';
    default:
      return isDark ? '#A1A1AA' : '#575650';
  }
}

interface EditorialNodeData extends Record<string, unknown> {
  label: string;
  category: string;
  accentColor: string;
  belongsToActiveFile: boolean;
  isSelected: boolean;
}

const EditorialGraphNode: React.FC<NodeProps<Node<EditorialNodeData>>> = ({ data }) => {
  return (
    <div
      className={`relative rounded-lg bg-[var(--sv-surface)] border transition duration-150 overflow-hidden select-none min-w-[148px] max-w-[208px] ${
        data.isSelected
          ? 'border-[var(--sv-ink)] ring-2 ring-[var(--sv-ink)]/20 shadow-md'
          : data.belongsToActiveFile
          ? 'border-[var(--sv-border-hover)] shadow-sm'
          : 'border-[var(--sv-border)] hover:border-[var(--sv-border-hover)]'
      }`}
      style={{
        boxShadow: data.isSelected ? 'var(--sv-shadow-popover)' : 'var(--sv-shadow-card)',
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-1.5 !h-1.5 !bg-transparent !border-0 !opacity-0 pointer-events-none"
      />
      {/* 3px Left Semantic Accent Bar */}
      <div
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ backgroundColor: data.accentColor }}
      />
      <div className="pl-3.5 pr-3 py-2.5 space-y-1 text-left">
        <div
          className="text-[10px] font-medium uppercase tracking-wider leading-none"
          style={{ color: data.accentColor }}
        >
          {data.category}
        </div>
        <div className="text-[13px] font-medium text-[var(--sv-ink)] leading-snug line-clamp-2">
          {data.label}
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-1.5 !h-1.5 !bg-transparent !border-0 !opacity-0 pointer-events-none"
      />
    </div>
  );
};

const NODE_TYPES = {
  editorial: EditorialGraphNode,
};

export const GraphCanvas: React.FC<GraphCanvasProps> = ({
  isDark,
  nodes,
  edges,
  documents,
  activeDocumentId,
  selectedNode,
  onSelectNode,
  onRunLocalQA,
  processingVault,
  onProcessVault,
  onNavigateToRedactions,
}) => {
  const [questionInput, setQuestionInput] = useState('');
  const [qaAnswer, setQaAnswer] = useState<{
    q: string;
    a: string;
    executionSource?: 'on-device' | 'cloud';
    latencyMs?: number;
  } | null>(null);
  const [qaLoading, setQaLoading] = useState(false);

  const activeDocIndex = useMemo(
    () => documents.findIndex((d) => d.id === activeDocumentId),
    [documents, activeDocumentId]
  );

  // Clean multi-ring node layout
  const flowNodes: Node<EditorialNodeData>[] = useMemo(() => {
    if (!nodes || nodes.length === 0) return [];

    const total = nodes.length;
    const activePrefix = activeDocIndex >= 0 ? `d${activeDocIndex}_` : '';

    return nodes.map((n, i) => {
      const useTwoRings = total > 10;
      const ringIndex = useTwoRings ? i % 2 : 0;
      const ringNodesCount = useTwoRings
        ? ringIndex === 0
          ? Math.ceil(total / 2)
          : Math.floor(total / 2)
        : total;
      const posInRing = useTwoRings ? Math.floor(i / 2) : i;
      const radius = useTwoRings
        ? ringIndex === 0
          ? 220
          : 410
        : Math.max(200, total * 30);
      const angleOffset = ringIndex === 1 ? Math.PI / Math.max(1, ringNodesCount) : 0;
      const angle = (posInRing / Math.max(1, ringNodesCount)) * 2 * Math.PI + angleOffset;

      const x = 440 + radius * Math.cos(angle);
      const y = 320 + radius * Math.sin(angle);

      const accentColor = getCategoryColor(n.category, isDark);
      const isSelected = selectedNode?.id === n.id;
      const belongsToActiveFile = activePrefix ? n.id.startsWith(activePrefix) : false;

      return {
        id: n.id,
        type: 'editorial',
        position: { x, y },
        data: {
          label: n.label,
          category: n.category,
          accentColor,
          belongsToActiveFile,
          isSelected,
        },
        style: {
          background: 'transparent',
          border: 'none',
          padding: 0,
        },
      };
    });
  }, [nodes, selectedNode, activeDocIndex, isDark]);

  // Theme-calibrated bezier curves; CONTRADICTS in dashed red
  const flowEdges: Edge[] = useMemo(() => {
    if (!edges || edges.length === 0) return [];

    const defaultStroke = isDark ? '#3F3F4A' : '#C4C0B4';
    const riskStroke = isDark ? '#F87171' : '#B91C1C';
    const labelBgFill = isDark ? '#16161A' : '#FFFFFF';
    const labelBgBorder = isDark ? '#27272E' : '#E2E0D8';

    return edges.map((e, idx) => {
      const isContradiction = e.relation === 'CONTRADICTS';
      const strokeColor = isContradiction ? riskStroke : defaultStroke;

      return {
        id: `e_${e.source}_${e.target}_${idx}`,
        source: e.source,
        target: e.target,
        type: 'default',
        label: isContradiction ? 'CONTRADICTS' : undefined,
        style: {
          stroke: strokeColor,
          strokeWidth: isContradiction ? 1.75 : 1.15,
          strokeDasharray: isContradiction ? '5 4' : undefined,
          cursor: 'pointer',
        },
        labelStyle: isContradiction
          ? {
              fill: riskStroke,
              fontWeight: 500,
              fontSize: 10,
              fontFamily: 'JetBrains Mono, monospace',
            }
          : undefined,
        labelBgStyle: isContradiction
          ? {
              fill: labelBgFill,
              fillOpacity: 1,
              stroke: labelBgBorder,
              strokeWidth: 1,
            }
          : undefined,
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 4,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
          width: 12,
          height: 12,
        },
      };
    });
  }, [edges, isDark]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, rfNode: Node) => {
      const matched = nodes.find((n) => n.id === rfNode.id);
      if (matched) onSelectNode(matched);
    },
    [nodes, onSelectNode]
  );

  const handleEdgeClick = useCallback(
    (_: React.MouseEvent, rfEdge: Edge) => {
      const targetNode =
        nodes.find((n) => n.id === rfEdge.source) || nodes.find((n) => n.id === rfEdge.target);
      if (targetNode) onSelectNode(targetNode);
    },
    [nodes, onSelectNode]
  );

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim()) return;

    setQaLoading(true);
    try {
      const res = await onRunLocalQA(questionInput);
      setQaAnswer({
        q: questionInput,
        a: res.answer,
        executionSource: res.executionSource,
        latencyMs: res.latencyMs,
      });
    } catch (err: any) {
      setQaAnswer({ q: questionInput, a: `Query error: ${err.message}` });
    } finally {
      setQaLoading(false);
    }
  };

  // Resolve linked source document and relationships for the slide-over inspector
  const linkedSourceDoc = useMemo(() => {
    if (!selectedNode) return null;
    const match = selectedNode.id.match(/^d(\d+)_/);
    if (match) {
      const idx = Number(match[1]);
      return documents[idx] || null;
    }
    return documents[0] || null;
  }, [selectedNode, documents]);

  const connectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return edges
      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
      .map((e) => {
        const otherId = e.source === selectedNode.id ? e.target : e.source;
        const otherNode = nodes.find((n) => n.id === otherId);
        return {
          relation: e.relation,
          direction: e.source === selectedNode.id ? 'outgoing' : 'incoming',
          otherLabel: otherNode?.label || otherId,
          otherNode: otherNode || null,
        };
      });
  }, [selectedNode, edges, nodes]);

  const canvasBg = isDark ? '#0B0B0D' : '#F8F7F4';
  const dotColor = isDark ? '#27272E' : '#D4D1C7';
  const contradictionColor = isDark ? '#F87171' : '#B91C1C';

  return (
    <div className="h-full min-h-0 w-full flex bg-[var(--sv-canvas)] relative overflow-hidden">
      {/* Main Architectural Canvas */}
      <div className="flex-1 min-h-0 min-w-0 h-full relative">
        {/* Top-Right Directional Next-Step CTA when documents are loaded */}
        {documents.length > 0 && (
          <div className="absolute top-3.5 right-4 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={onNavigateToRedactions}
              className="h-8 px-3 rounded-lg sv-card hover:border-[var(--sv-border-hover)] text-[12px] font-medium text-[var(--sv-ink)] inline-flex items-center gap-1.5 transition duration-150 cursor-pointer"
            >
              <span>Review Redactions</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--sv-secondary)]" />
            </button>
          </div>
        )}

        {/* Top-Left Floating Canvas Legend & Hint Bar */}
        {nodes.length > 0 && (
          <div className="hidden sm:flex absolute top-3.5 left-4 z-20 sv-popover rounded-lg px-3 py-2 items-center gap-3.5 text-[11px] text-[var(--sv-secondary)] max-w-[calc(100%-220px)] flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              {CATEGORY_ORDER.map((cat) => (
                <span key={cat} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: getCategoryColor(cat, isDark) }}
                  />
                  <span>{cat}</span>
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 pl-1 border-l border-[var(--sv-border)]">
                <span
                  className="w-4 border-t-2 border-dashed inline-block"
                  style={{ borderColor: contradictionColor }}
                />
                <span style={{ color: contradictionColor }} className="font-medium">
                  Contradiction
                </span>
              </span>
            </div>
            <span className="hidden lg:inline text-[var(--sv-tertiary)] border-l border-[var(--sv-border)] pl-3">
              Click any node to inspect evidence.
            </span>
          </div>
        )}

        {nodes.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center relative">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundImage: `radial-gradient(${dotColor} 1px, transparent 1px)`,
                backgroundSize: '20px 20px',
              }}
            />
            <div className="relative z-10 max-w-sm sv-card rounded-xl p-6 space-y-4">
              {processingVault ? (
                <div className="inline-flex items-center gap-2 text-[13px] text-[var(--sv-secondary)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--sv-ink)]" />
                  <span>Extracting entities and redacting locally...</span>
                </div>
              ) : (
                <>
                  <p className="text-[13.5px] text-[var(--sv-secondary)] leading-relaxed">
                    {documents.length} source{documents.length === 1 ? '' : 's'} staged. Extract
                    knowledge graph entities and redact PII locally.
                  </p>
                  <button
                    type="button"
                    onClick={onProcessVault}
                    className="h-9 px-4 rounded-md bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[13px] font-medium transition duration-150 cursor-pointer"
                  >
                    Extract &amp; redact
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <ErrorBoundary
            fallbackTitle="Graph Render Error"
            fallbackMessage="An error occurred while displaying the knowledge graph."
          >
            <ReactFlowProvider>
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={NODE_TYPES}
                className={isDark ? 'dark' : 'light'}
                style={{
                  backgroundColor: canvasBg,
                  colorScheme: isDark ? 'dark' : 'light',
                }}
                fitView
                minZoom={0.25}
                maxZoom={1.8}
                proOptions={{ hideAttribution: true }}
                onNodeClick={handleNodeClick}
                onEdgeClick={handleEdgeClick}
                onPaneClick={() => onSelectNode(null)}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  bgColor={canvasBg}
                  color={dotColor}
                  gap={20}
                  size={1}
                />
                <Controls showInteractive={false} position="bottom-left" />
              </ReactFlow>
            </ReactFlowProvider>
          </ErrorBoundary>
        )}

        {/* Bottom Spotlight Ask Bar & Floating Answer Popover */}
        <div className="absolute bottom-6 left-4 right-4 z-20 flex flex-col items-center pointer-events-none">
          {qaAnswer && (
            <div className="pointer-events-auto mb-3 w-full max-w-[480px] sv-popover rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <span className="inline-flex items-center gap-1.5 text-[var(--sv-secondary)]">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        qaAnswer.executionSource === 'cloud'
                          ? 'var(--sv-cloud)'
                          : 'var(--sv-local)',
                    }}
                  />
                  <span>{qaAnswer.executionSource === 'cloud' ? 'Cloud' : 'Local'}</span>
                  {qaAnswer.latencyMs !== undefined && (
                    <span className="font-mono tabular-nums text-[var(--sv-tertiary)]">
                      · {qaAnswer.latencyMs}ms
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setQaAnswer(null)}
                  className="text-[var(--sv-tertiary)] hover:text-[var(--sv-ink)] cursor-pointer"
                  aria-label="Close answer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[13px] font-medium text-[var(--sv-ink)]">{qaAnswer.q}</p>
              <p className="text-[13px] text-[var(--sv-secondary)] leading-relaxed">{qaAnswer.a}</p>
            </div>
          )}

          <form
            onSubmit={handleAskSubmit}
            className="pointer-events-auto w-full max-w-[480px] sv-card focus-within:border-[var(--sv-border-hover)] rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-2 transition duration-150"
          >
            <input
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Ask your local vault..."
              className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--sv-ink)] placeholder-[var(--sv-tertiary)] focus:outline-none"
            />
            {questionInput && (
              <button
                type="button"
                onClick={() => {
                  setQuestionInput('');
                  setQaAnswer(null);
                }}
                className="text-[var(--sv-tertiary)] hover:text-[var(--sv-ink)] p-1 cursor-pointer"
                aria-label="Clear query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={qaLoading || !questionInput.trim()}
              className="w-7 h-7 rounded-full bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] flex items-center justify-center transition duration-150 cursor-pointer disabled:opacity-30 shrink-0"
              aria-label="Submit question"
            >
              {qaLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowUp className="w-3.5 h-3.5" />
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Contextual Slide-Over Node Inspector (340px, opens only when a node is selected) */}
      {selectedNode && (
        <aside className="w-[340px] shrink-0 h-full bg-[var(--sv-surface)] border-l border-[var(--sv-border)] z-30 flex flex-col">
          <div className="px-6 py-5 border-b border-[var(--sv-border)] flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--sv-secondary)]">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: getCategoryColor(selectedNode.category, isDark),
                  }}
                />
                <span>{selectedNode.category}</span>
              </div>
              <h2 className="font-serif text-[20px] font-medium text-[var(--sv-ink)] leading-snug">
                {selectedNode.label}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onSelectNode(null)}
              className="text-[var(--sv-tertiary)] hover:text-[var(--sv-ink)] p-1 transition duration-150 cursor-pointer"
              aria-label="Close inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            <div className="space-y-1.5">
              <div className="text-[12px] font-medium text-[var(--sv-secondary)]">Summary</div>
              <p className="text-[13px] text-[var(--sv-ink)] leading-relaxed">
                {selectedNode.summary}
              </p>
            </div>

            <div className="border-t border-[var(--sv-border)] pt-5 space-y-1.5">
              <div className="text-[12px] font-medium text-[var(--sv-secondary)]">
                Linked source
              </div>
              <div className="text-[13px] font-mono text-[var(--sv-ink)]">
                {linkedSourceDoc ? linkedSourceDoc.name : 'Active workspace'}
              </div>
            </div>

            {connectedEdges.length > 0 && (
              <div className="border-t border-[var(--sv-border)] pt-5 space-y-2.5">
                <div className="text-[12px] font-medium text-[var(--sv-secondary)]">
                  Connections ({connectedEdges.length})
                </div>
                <div className="divide-y divide-[var(--sv-border)]">
                  {connectedEdges.map((edge, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => edge.otherNode && onSelectNode(edge.otherNode)}
                      className="w-full text-left py-2.5 px-1.5 rounded-md flex flex-col gap-0.5 hover:bg-[var(--sv-tint)] transition duration-150 cursor-pointer"
                    >
                      <span
                        className="text-[11px] font-mono"
                        style={{
                          color:
                            edge.relation === 'CONTRADICTS'
                              ? 'var(--sv-risk)'
                              : 'var(--sv-tertiary)',
                        }}
                      >
                        {edge.direction === 'incoming'
                          ? `← ${edge.relation}`
                          : `${edge.relation} →`}
                      </span>
                      <span className="text-[13px] text-[var(--sv-ink)]">{edge.otherLabel}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
