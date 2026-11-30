import React, { useState } from 'react';
import { parseUploadedFile, type ParsedDocument } from '../services/documentParser';
import { Plus, Loader2, X, Upload } from 'lucide-react';

export interface SourceDocument {
  id: string;
  name: string;
  fileType: 'pdf' | 'text' | 'markdown' | 'image';
  sizeBytes: number;
  content: string;
  imageFile?: File;
  status: {
    parsed: boolean;
    redactedLocally: boolean;
    graphIndexed: boolean;
  };
  metrics?: {
    nodesExtracted: number;
    redactionsBlocked: number;
  };
  timestamp: number;
}

export const SAMPLE_HELIOS_CASE_STUDY: SourceDocument[] = [
  {
    id: 'doc_helios_1',
    name: 'Field_Log_Helios_Test_4B.txt',
    fileType: 'text',
    sizeBytes: 1240,
    content: `Project Helios Battery Thermal Incident: Field Engineering Log #4B.
Lead Test Engineer: Marcus Vance (SSN: 000-88-2194, Email: mvance@helios-energy.internal, Cell: 555-0149).
Facility: Mesa Desert Proving Grounds, Battery Pack Bay 4.
Escrow Account Billing: JPMorgan Chase Card #4111-9012-3382-7714.

INCIDENT TELEMETRY LOG:
- At 14:22 UTC, Pack #4B cell thermal telemetry spiked to 88°C under 3C rapid discharge stress testing.
- Internal pressure transducer logged 38.2 PSI immediately prior to emergency safety vent rupture.
- Battery Management IC #BMIC-891 failed to throttle bus voltage or execute automated contactor disconnect.
- Engineer Marcus Vance manually initiated emergency nitrogen quench protocol at 14:25 UTC.
- Hardware status: Pack #4B core module sustained severe thermal blistering. Immediate forensic teardown required.`,
    status: {
      parsed: true,
      redactedLocally: false,
      graphIndexed: false,
    },
    timestamp: Date.now() - 3600000,
  },
  {
    id: 'doc_helios_2',
    name: 'Vendor_Cell_SpecSheet_TitaniumIon.txt',
    fileType: 'text',
    sizeBytes: 890,
    content: `NexaCell UltraMax-21700 Lithium-Titanate Specification Sheet v3.1.
Vendor Technical Liaison: Dr. Elena Rostova (Phone: 555-0182, Email: erostova@nexacell.tech).
Corporate Vendor Token: Secret-Key #NEXA-TOK-99218-SEC.

OPERATING LIMITS & SAFETY RATINGS:
1. Maximum continuous operating thermal limit is strictly rated for 65°C.
2. CRITICAL CONSTRAINT: Any continuous thermal exposure exceeding 75°C invalidates manufacturer warranty and induces rapid polymer separator thermal decomposition.
3. Maximum permissible discharge rate is 2C. Discharging at 3C without active liquid chillers triggers exothermic cascade risk.
4. Thermal runaway threshold is rated at 92°C with toxic gas evolution.`,
    status: {
      parsed: true,
      redactedLocally: false,
      graphIndexed: false,
    },
    timestamp: Date.now() - 7200000,
  },
  {
    id: 'doc_helios_3',
    name: 'Quality_Audit_Memo_Firmware2.4.txt',
    fileType: 'text',
    sizeBytes: 940,
    content: `Quality Assurance Compliance Memo: Firmware Revision 2.4.0 Certification.
Audit Officer: Jonathan Hayes (Auditor Badge ID: #AUD-9912, Phone: 555-0199).
Internal Reference: QA-SIGNOFF-2026-Q4.

AUDIT SUMMARY & REGULATORY CERTIFICATION:
- Quality assurance certifies Battery Management IC #BMIC-891 firmware revision 2.4.0 operated with flawless automated throttle response at 60°C.
- [CONTRADICTION CLAIM]: Audit affirms zero thermal limit excursions above 65°C occurred during November 2026 stress validation cycles.
- Concludes Pack #4B battery pack architecture is 100% compliant with standard ISO-26262 automotive safety integrity level (ASIL-D).
- Authorization granted for mass production release. Signed: Jonathan Hayes.`,
    status: {
      parsed: true,
      redactedLocally: false,
      graphIndexed: false,
    },
    timestamp: Date.now() - 10800000,
  },
];

const FILE_TYPE_BADGE: Record<SourceDocument['fileType'], string> = {
  pdf: 'PDF',
  markdown: 'MD',
  image: 'IMG',
  text: 'TXT',
};

interface SourceVaultProps {
  documents: SourceDocument[];
  activeDocumentId: string | null;
  onSelectDocument: (doc: SourceDocument) => void;
  onLoadSampleInvestigation: () => void;
  onUploadDocument: (doc: SourceDocument) => void;
  onDeleteDocument: (docId: string) => void;
  onProcessVault: () => void;
  processingVault: boolean;
  savedWorkspacesCount: number;
  onOpenSavedWorkspaces: () => void;
}

export const SourceVault: React.FC<SourceVaultProps> = ({
  documents,
  activeDocumentId,
  onSelectDocument,
  onLoadSampleInvestigation,
  onUploadDocument,
  onDeleteDocument,
  onProcessVault,
  processingVault,
  savedWorkspacesCount,
  onOpenSavedWorkspaces,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [ingestionError, setIngestionError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setParsing(true);
    setIngestionError(null);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const parsed: ParsedDocument = await parseUploadedFile(file);
        onUploadDocument({
          id: parsed.id,
          name: parsed.fileName,
          fileType: parsed.fileType,
          sizeBytes: parsed.sizeBytes,
          content: parsed.fullText,
          imageFile: parsed.imageFile,
          status: {
            parsed: true,
            redactedLocally: false,
            graphIndexed: false,
          },
          timestamp: Date.now(),
        });
      } catch (err) {
        console.error('[SourceVault] Upload error:', err);
        setIngestionError(
          `Could not parse ${file.name}: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
      }
    }
    setParsing(false);
  };

  const hasPendingDocs = documents.some((d) => !d.status.redactedLocally || !d.status.graphIndexed);

  return (
    <aside
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDragging(false);
        await handleFiles(e.dataTransfer.files);
      }}
      className={`h-full w-[252px] shrink-0 bg-[var(--sv-sidebar)] border-r border-[var(--sv-border)] flex flex-col transition-colors duration-150 ${
        isDragging ? 'bg-[var(--sv-tint)]' : ''
      }`}
    >
      {/* Sidebar Header */}
      <div className="px-4 py-3 border-b border-[var(--sv-border)] flex items-center justify-between">
        <span className="text-[12px] font-medium text-[var(--sv-secondary)]">Sources</span>
        {documents.length > 0 && (
          <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[var(--sv-surface)] border border-[var(--sv-border)] text-[var(--sv-secondary)]">
            {documents.length}
          </span>
        )}
      </div>

      {/* Vertical Source File List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-1">
        {documents.length === 0 ? (
          <div className="px-2 py-6 space-y-3 text-[13px] text-[var(--sv-secondary)]">
            <p className="leading-relaxed">No documents staged in vault yet.</p>
            <button
              type="button"
              onClick={onLoadSampleInvestigation}
              className="text-[12px] font-medium text-[var(--sv-ink)] underline underline-offset-4 hover:opacity-80 cursor-pointer"
            >
              Load Project Helios sample
            </button>
          </div>
        ) : (
          documents.map((doc) => {
            const isSelected = activeDocumentId === doc.id;
            const nodeCount = doc.metrics?.nodesExtracted;
            const piiCount = doc.metrics?.redactionsBlocked;

            return (
              <div
                key={doc.id}
                onClick={() => onSelectDocument(doc)}
                className={`group px-2.5 py-2 rounded-lg border transition duration-150 cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--sv-surface)] text-[var(--sv-ink)] border-[var(--sv-border)] shadow-xs'
                    : 'border-transparent text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] hover:bg-[var(--sv-surface)]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[var(--sv-tint)] border border-[var(--sv-border)] text-[var(--sv-secondary)] shrink-0">
                      {FILE_TYPE_BADGE[doc.fileType] || 'DOC'}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[12.5px] font-medium truncate leading-snug text-[var(--sv-ink)]">
                        {doc.name}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[var(--sv-tertiary)]">
                        {nodeCount !== undefined ? (
                          <span>{nodeCount} nodes</span>
                        ) : (
                          <span>{Math.max(1, Math.round(doc.sizeBytes / 1024))} KB</span>
                        )}
                        {piiCount !== undefined && piiCount > 0 && (
                          <span style={{ color: 'var(--sv-local)' }}>{piiCount} PII blocked</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 pt-0.5">
                    {processingVault && (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin text-[var(--sv-secondary)]"
                        aria-label="Processing"
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteDocument(doc.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 text-[var(--sv-tertiary)] hover:text-[var(--sv-risk)] p-0.5 transition duration-150 cursor-pointer"
                      title="Remove document"
                      aria-label={`Remove ${doc.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {ingestionError && (
          <div
            className="mt-2 px-2.5 py-2 text-[12px] border-l-2 bg-[var(--sv-surface)] rounded-r-md"
            style={{ color: 'var(--sv-risk)', borderColor: 'var(--sv-risk)' }}
          >
            {ingestionError}
          </div>
        )}
      </div>

      {/* Bottom Controls: Process pending docs + Refined Dropzone + Saved vaults */}
      <div className="p-3 border-t border-[var(--sv-border)] space-y-2.5">
        {documents.length > 0 && hasPendingDocs && (
          <button
            type="button"
            onClick={onProcessVault}
            disabled={processingVault}
            className="w-full h-8 px-3 rounded-md bg-[var(--sv-cta-bg)] hover:bg-[var(--sv-cta-bg-hover)] text-[var(--sv-cta-text)] text-[12.5px] font-medium transition duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {processingVault ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <span>Extract &amp; redact</span>
            )}
          </button>
        )}

        <label
          className={`w-full rounded-lg border border-dashed transition duration-150 cursor-pointer px-3 py-2.5 flex flex-col items-center justify-center gap-1 text-center ${
            isDragging
              ? 'border-[var(--sv-ink)] bg-[var(--sv-surface)]'
              : 'border-[var(--sv-border-hover)] hover:border-[var(--sv-ink)] bg-[var(--sv-surface)]/70 hover:bg-[var(--sv-surface)]'
          }`}
        >
          {parsing ? (
            <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--sv-ink)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--sv-secondary)]" />
              <span>Parsing document...</span>
            </div>
          ) : (
            <>
              <div className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--sv-ink)]">
                {isDragging ? (
                  <Upload className="w-3.5 h-3.5 text-[var(--sv-secondary)]" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-[var(--sv-secondary)]" />
                )}
                <span>{isDragging ? 'Drop files to ingest' : 'Add documents'}</span>
              </div>
              <span className="text-[11px] text-[var(--sv-tertiary)]">
                PDF, Markdown, TXT, or Image
              </span>
            </>
          )}
          <input
            type="file"
            multiple
            accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </label>

        {savedWorkspacesCount > 0 && (
          <button
            type="button"
            onClick={onOpenSavedWorkspaces}
            className="w-full py-1 text-[12px] text-[var(--sv-secondary)] hover:text-[var(--sv-ink)] text-center transition duration-150 cursor-pointer"
          >
            Saved vaults ({savedWorkspacesCount})
          </button>
        )}
      </div>
    </aside>
  );
};
