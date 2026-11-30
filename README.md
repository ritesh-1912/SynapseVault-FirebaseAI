# SynapseVault 🧠🔐
> **Local-First Multimodal Knowledge Graph & Private Research OS**  
> Built for the **#BuildHybridAI 2026** Hackathon with **Firebase AI Logic** (`gemini-3.8-flash`, `gemini-3.1-flash-tts-preview`) and **Chrome Prompt API** (`Gemini Nano`).

- **Live Demo**: [https://synapsevault-38f14.web.app](https://synapsevault-38f14.web.app) *(Note: Firebase App Check uses a debug token for hackathon evaluation so judges can test across environments without reCAPTCHA friction.)*
- **Repository**: [https://github.com/ritesh-1912/SynapseVault-FirebaseAI](https://github.com/ritesh-1912/SynapseVault-FirebaseAI)
- **Demo Video**: [Watch Demo Video](https://youtu.be/nhnYztxYwCA)

[![Firebase](https://img.shields.io/badge/Firebase-v11.4+-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Gemini 3.8 Flash](https://img.shields.io/badge/Gemini-3.8--flash-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)
[![Gemini TTS Preview](https://img.shields.io/badge/Gemini_TTS-3.1--flash--tts-green?logo=google&logoColor=white)](https://ai.google.dev/)
[![Chrome AI](https://img.shields.io/badge/Chrome_Prompt_API-Gemini_Nano-34A853?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/ai/built-in)
[![Firebase App Check](https://img.shields.io/badge/App_Check-Enterprise_%2F_Debug-00ACC1?logo=google&logoColor=white)](https://firebase.google.com/docs/app-check)
[![PWA Ready](https://img.shields.io/badge/PWA-Offline_First-8A2BE2?logo=pwa&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

---

## 1. Problem Statement & Why Hybrid AI Is Required

Modern researchers, forensic engineers, intelligence analysts, and corporate auditors analyze confidential multi-source evidence: internal incident logs, vendor proprietary spec sheets, customer reports, and compliance audits.

They face five critical engineering bottlenecks that pure cloud or pure on-device AI architectures fail to solve independently:

1. **The Cloud Privacy Dilemma**: Unfiltered customer PII, corporate credentials, bank account numbers, and personal identifiers cannot legally or ethically be sent to public cloud LLMs over the open web.
2. **The Air-Gapped / Offline Reality**: Field inspections, flight testing, and military/industrial research take place in secure facilities or remote regions where Internet access is intermittent, degraded, or strictly forbidden.
3. **Latency & Micro-Task Costs**: Running hundreds of micro-extractions (entity recognition, token redaction, atomic relation parsing) in the cloud incurs round-trip network delays (1,000–3,000ms per call) and massive API token costs.
4. **The On-Device Reasoning Limit**: Small local models (e.g. Gemini Nano) are exceptional at deterministic, structured, low-latency extraction, but lack the global attention context required for multi-document contradiction reasoning, cross-source forensic synthesis, and studio-grade voice generation.
5. **The Solution — Hybrid AI**: SynapseVault combines **on-device Gemini Nano 4** (running locally in the browser with 0 bytes network egress and $0 cost for PII redaction and graph parsing) with **Cloud Gemini 3.8 Flash & Gemini 3.1 Flash TTS** (via Firebase AI Logic with App Check protection) for sanitized, cross-document reasoning.

---

## 2. System Architecture Diagram

```mermaid
flowchart TD
    User["Researcher / Evaluator / Judge"] --> UI["SynapseVault Dual-Theme Editorial UI"]
    
    subgraph Ingestion["1. Client-Side Multimodal Ingestion Layer"]
        UI --> Parser["Document Parser (pdfjs-dist / Text / Images)"]
        Parser --> IngestData["Page-Indexed Chunks & Multimodal Payloads"]
    end

    subgraph LocalEdge["2. Local-First On-Device Edge (Gemini Nano)"]
        IngestData --> Router["Hybrid AI Service (hybridAI.ts)"]
        Router -->|"only_on_device / prefer_on_device"| PromptAPI["Chrome Prompt API (Gemini Nano)"]
        PromptAPI -->|"PII Interception"| Firewall["Client PII Firewall (PERSON, CONTACT, FINANCIAL, ID)"]
        PromptAPI -->|"Structured JSON Extraction"| GraphPayload["Local Knowledge Graph (Entity, Concept, Claim, Risk, Evidence)"]
        
        Router -->|"Local Offline Q&A"| OfflineQA["Instant Local Workspace Q&A (<100ms)"]
        
        GraphPayload --> GraphView["Interactive Visual Canvas (@xyflow/react)"]
        GraphPayload --> LocalCache["Firestore Persistent Cache (IndexedDB Multi-Tab)"]
    end

    subgraph Cloud["3. Cloud Backend & Reasoning Tier (Governed by App Check & Remote Config)"]
        AppCheckGuard["Firebase App Check (ReCaptchaEnterpriseProvider / Debug Token)"] --> AIBackend["GoogleAIBackend (Firebase AI Logic)"]
        RemoteConfig["Remote Config (default_inference_mode, auto_pii_firewall)"] -.-> Router
        
        Firewall -.->|"Sanitized Graph Topology Only (Zero Raw PII)"| CloudFlash["Gemini 3.8 Flash (Cross-Document Contradiction & Synthesis)"]
        CloudFlash --> CloudBriefing["Structured Executive Briefing (Contradictions, Gaps, Actions)"]
        CloudBriefing --> AudioTTS["Gemini 3.1 Flash TTS Preview (Multimodal Audio Briefing)"]
        
        LocalCache -.->|"Auto-Sync when Online"| CloudFirestore["Cloud Firestore (users/{userId}/workspaces/{id})"]
        CloudBriefing --> CloudFirestore
    end
```

---

## 3. Dual-Theme Editorial Workspace (Warm Archival & Obsidian Studio)

SynapseVault pairs a disciplined editorial layout with a **Light / Dark theme toggle** (`src/hooks/useTheme.ts`, persisted under `synapsevault-theme`): **Warm Archival** (`#F8F7F4` canvas, `#FFFFFF` cards) and **Obsidian Studio** (`#0B0B0D` canvas, `#16161A` cards).

### 1. Upgraded 52px Top Bar, Evaluator Walkthrough & Theme Toggle (`src/components/TelemetryHeader.tsx`)
- **Left**: Collapsible sidebar toggle + architectural inline SVG geometric brand mark + `SynapseVault` wordmark in `Newsreader`.
- **Center**: Underline navigation tabs (`Canvas`, `Redactions`, `Briefing`) displaying live entity, PII redaction, and contradiction counts once sources are processed.
- **Right**:
  - **Guide (Evaluator Walkthrough)**: Dismissible 5-step interactive checklist with completion progress (`0/5` → `5/5`) that auto-checks actions as you explore and lets judges jump directly to any stage.
  - **Engine Status Trigger**: Compact dot (`#15803D`/`#34D399` Local, `#1D4ED8`/`#60A5FA` Cloud) + latency pill (`Local · 142ms` or `Cloud`). Clicking opens the routing popover (`Auto Hybrid`, `Strict Local`, `Cloud Only`), Gemini Nano status/download progress, non-Chrome fallback notes, local run savings, and **`Run local vs. cloud benchmark`**.
  - **Light / Dark Toggle & Account Control**: Sun/Moon theme switcher + Anonymous Judge auto-auth with optional Google Sign-In.

### 2. Guided Editorial Onboarding & 252px Source Sidebar (`src/App.tsx`, `src/components/SourceVault.tsx`)
- **Guided Onboarding Canvas**: Centered `max-w-3xl` empty state featuring the hybrid inference eyebrow pill, `Newsreader` headline, **`Load Sample Investigation (Project Helios)`** CTA, drag-and-drop **`Upload PDF, Markdown, or Image`**, and a **3-Step Horizontal Pipeline Overview** (`01 · On-Device Privacy Firewall` → `02 · Local Knowledge Graph` → `03 · Sanitized Cloud Synthesis`).
- **Collapsible `252px` Sidebar**: Clean file list with `PDF`/`MD`/`IMG`/`TXT` type badges, per-file extracted node & blocked PII counts, refined dropzone, and `Saved vaults` access.

### 3. Architectural Knowledge Graph Canvas (`src/components/GraphCanvas.tsx`)
- Theme-adaptive dot-grid canvas with `<Controls />`, a top-left floating **Canvas Legend & Hint Bar**, and a top-right **`Review Redactions →`** directional CTA.
- **Editorial Node Cards**: Elevated cards featuring a `3px` left semantic color bar, uppercase `10px` category label, `13px` title, hover lift, and selected focus ring; `CONTRADICTS` relations render as clickable dashed crimson/coral edges.
- **Bottom Ask Bar & `340px` Node Inspector**: Spotlight `"Ask your local vault..."` Q&A bar plus slide-over drawer showing node summary, linked source file, and clickable graph connections.

### 4. Privacy Redactions, Cloud Briefing & Benchmark (`src/components/IntelligencePanel.tsx`, `src/components/BenchmarkModal.tsx`)
- **`Redactions` Tab**: Top **Privacy Firewall Summary Strip** (`PII Items Blocked Locally`, `Cloud Data Exposure: 0 Raw Bytes`, `Processing Engine`) with **`Proceed to Cloud Briefing →`**, document selector, and side-by-side `Original on Device` vs. `Sanitized for Cloud` diff using crisp `[REDACTED_*]` ink bars.
- **`Briefing` Tab**: Pre-synthesis confirmation card with `Inspect Sanitized Payload` preview and `Generate Cloud Briefing`, followed by an elevated **Audio Briefing Player** (`gemini-3.1-flash-tts-preview` / Web Speech API fallback), `Executive Summary`, left-bordered `Detected Contradictions` callouts, `Knowledge Gaps`, `Recommended Actions`, and **`Compare Local vs. Cloud Benchmark →`**.
- **Benchmark Modal**: 3-stat highlight strip (`Speedup Factor`, `Local Egress: 0 B`, `Local Cost: $0.00`) above the `tabular-nums` side-by-side comparison table.

---

## 4. Security & Compliance Foundation

- **Firebase App Check**:
  - `initializeAppCheck` is configured using `ReCaptchaEnterpriseProvider` with `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN` support so hackathon evaluators can test without reCAPTCHA friction.
  - Configured strictly prior to any `getAI()` call in [`src/lib/firebase.ts`](src/lib/firebase.ts) and wrapped in `try/catch` diagnostics.
- **Cloud Firestore Security Rules (`firestore.rules`)**:
  - Strict user-isolation rule enforced across all paths:
    ```javascript
    rules_version = '2';
    service cloud.firestore {
      match /databases/{database}/documents {
        function isAuthenticated() {
          return request.auth != null;
        }
        function isOwner(userId) {
          return isAuthenticated() && request.auth.uid == userId;
        }
        match /{document=**} {
          allow read, write: if false;
        }
        match /users/{userId} {
          allow read, write: if isOwner(userId);
          match /workspaces/{workspaceId} {
            allow read, write: if isOwner(userId);
            match /{allSubcollections=**} {
              allow read, write: if isOwner(userId);
            }
          }
          match /records/{recordId} {
            allow read, write: if isOwner(userId);
            match /{allSubcollections=**} {
              allow read, write: if isOwner(userId);
            }
          }
        }
      }
    }
    ```
- **Error Boundaries**:
  - React Error Boundaries wrap the Knowledge Graph Canvas and document parsing pipeline in [`src/components/ErrorBoundary.tsx`](src/components/ErrorBoundary.tsx) and [`src/services/documentParser.ts`](src/services/documentParser.ts).
  - Malformed or corrupt PDFs are intercepted with plain-text fallback recovery; the application never crashes.
- **Zero Hardcoded Credentials**:
  - Zero API keys, secrets, or service account credentials exist in source code. All configuration is loaded from environment variables (`VITE_FIREBASE_*`).
- **Apache 2.0 License**:
  - Open-source compliant [LICENSE](LICENSE) in repository root.

---

## 5. Local Setup Instructions

### Prerequisites
- **Node.js**: v20+ or v24+
- **npm**: v10+
- **Browser**: Google Chrome 139+ (for on-device Gemini Nano testing) or any modern browser (for graceful cloud fallback)

### Installation
```bash
# 1. Clone the repository
git clone https://github.com/ritesh-1912/SynapseVault-FirebaseAI.git
cd SynapseVault-FirebaseAI

# 2. Install dependencies
npm install

# 3. Create your local environment configuration
cp .env.example .env

# 4. Start the local Vite development server
npm run dev

# 5. Run the automated verification suite (15/15 Vitest assertions)
npm test

# 6. Build for production
npm run build
```

---

## 6. Chrome v139+ Gemini Nano Setup Guide

To test browser-native on-device inference using Gemini Nano in Google Chrome:

1. **Open Google Chrome 139+** (Chrome Canary, Dev, or Chrome 139+ with experimental AI flags enabled).
2. Navigate to `chrome://flags` and configure the following flags:
   - `#prompt-api-for-gemini-nano`: Set to **Enabled**.
   - `#prompt-api-for-gemini-nano-multimodal-input`: Set to **Enabled**.
   - `#optimization-guide-on-device-model`: Set to **Enabled BypassPerfRequirement**.
3. Relaunch Chrome.
4. Verify on-device model installation:
   - Open `chrome://components`
   - Locate **Optimization Guide On Device Model**
   - Click **Check for update** until status indicates *Up-to-date*.
5. Open SynapseVault (`http://localhost:5173`). The engine indicator in the top bar will show **`Local`** (and clicking it opens the popover showing `Gemini Nano: Ready`).

> [!NOTE]
> **Graceful Degradation:** If tested in Safari, Firefox, or Chrome without flags, SynapseVault gracefully degrades to Cloud `gemini-3.8-flash` (with transient fallback) via Firebase AI Logic and surfaces the fallback note cleanly inside the engine popover.

---

## 7. App Check Debug Token Configuration

For evaluators running locally:
1. In development mode (`npm run dev`), the app automatically registers a debug token in your browser console:
   ```
   [Firebase App Check] App Check debug token: 'XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX'
   ```
2. To whitelist your debug token in Firebase:
   - Navigate to **Firebase Console -> App Check -> Apps -> Manage debug tokens**.
   - Add your debug token to allow local API access.
3. Alternatively, configure `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN` in `.env`:
   - Set `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=true` to auto-generate a console debug token.
   - Or supply a pre-registered UUID token string directly from **Firebase Console -> App Check -> Apps -> Manage debug tokens**:
   ```bash
   # Auto-generate debug token in browser console:
   VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=true

   # Or use a pre-registered UUID token string from Firebase Console:
   # VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   ```

---

## 8. Firebase Remote Config Parameters

| Parameter | Type | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `default_inference_mode` | String | `"prefer_on_device"` | Sets global inference routing (`prefer_on_device`, `only_on_device`, `only_in_cloud`). |
| `auto_pii_firewall` | Boolean | `true` | Enforces client-side PII sanitization before writing to Firestore or forwarding data to cloud tiers. |

---

## 9. Tech Stack

- **Client Runtime**: React 19, TypeScript 5, Vite 6, Tailwind CSS 4
- **Local On-Device AI**: Chrome Prompt API (`LanguageModel.availability()`, Gemini Nano)
- **Cloud Multimodal AI**: Firebase AI Logic (`getAI()`, `getGenerativeModel()`, `GoogleAIBackend`, `gemini-3.8-flash`, `gemini-3.1-flash-tts-preview`)
- **Security & Infrastructure**: Firebase App Check (`ReCaptchaEnterpriseProvider` + Debug Token), Firebase Auth (Anonymous & Google), Cloud Firestore (Offline Multi-Tab Persistence), Firebase Remote Config
- **Visuals & Graphs**: `@xyflow/react` (interactive canvas, editorial node cards, zoom controls, dashed contradiction edges)
- **Document & Multimodal Parser**: `pdfjs-dist` (browser-native worker)
- **Automated Testing**: `vitest` + `jsdom` (`15` tests covering document parsing, hybrid routing/fallback, PII firewall & Firestore guards, benchmark telemetry, compliance, and theme persistence)
- **PWA / Offline**: `vite-plugin-pwa` (Workbox precaching and service worker)

---

## 10. License

This project is licensed under the **Apache 2.0 License** — see the [LICENSE](LICENSE) file for details.
