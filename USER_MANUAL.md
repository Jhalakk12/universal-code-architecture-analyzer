# PolyCode — End-User Operating Manual
### Universal Multi-Language Code Architecture Analyzer & AI Refactoring Platform
**Course Code:** PRJ4904 (Major Project-IV, 5 Credits) | **Academic Year:** 2026–2027  
**Platform Version:** 2.4.0 (Enterprise Release)

---

## Table of Contents
1. [Overview & Capabilities](#1-overview--capabilities)
2. [Supported Languages & Formats](#2-supported-languages--formats)
3. [User Interface Layout](#3-user-interface-layout)
4. [Step-by-Step Operating Workflows](#4-step-by-step-operating-workflows)
   - [Workflow A: Analyzing Local Source Files](#workflow-a-analyzing-local-source-files)
   - [Workflow B: Auditing a Public GitHub Repository](#workflow-b-auditing-a-public-github-repository)
   - [Workflow C: Auditing a Private Enterprise Repository (PAT Authentication)](#workflow-c-auditing-a-private-enterprise-repository-pat-authentication)
5. [Understanding Architectural Health Metrics](#5-understanding-architectural-health-metrics)
6. [Interactive Dependency Graph Operations](#6-interactive-dependency-graph-operations)
   - [Symbol Search & Canvas Navigation](#symbol-search--canvas-navigation)
   - [Isolating Circular Dependency Cycles](#isolating-circular-dependency-cycles)
   - [Architectural Blast Radius & Risk HUD](#architectural-blast-radius--risk-hud)
   - [Bidirectional Golden Pulse Spotlight](#bidirectional-golden-pulse-spotlight)
7. [Automated Program Repair (APR) & Refactoring](#7-automated-program-repair-apr--refactoring)
   - [Unified Git Diff Inspection](#unified-git-diff-inspection)
   - [1-Click Patch Bundle Download (`git apply`)](#1-click-patch-bundle-download-git-apply)
   - [Resolution Audit Tracking](#resolution-audit-tracking)
8. [GraphRAG Architectural Chatbot](#8-graphrag-architectural-chatbot)
9. [Repository Audit History Database Ledger (CO2 Compliance)](#9-repository-audit-history-database-ledger-co2-compliance)
   - [Instant Snapshot Loading](#instant-snapshot-loading)
   - [Structured JSON Database Export](#structured-json-database-export)
10. [Troubleshooting & Frequently Asked Questions (FAQ)](#10-troubleshooting--frequently-asked-questions-faq)

---

## 1. Overview & Capabilities

**PolyCode** is an end-to-end, systems-grade static analysis and automated refactoring engine designed to solve architectural decay and technical debt in modern multi-language (polyglot) codebases.

Unlike conventional language-specific linters, PolyCode normalizes source code from heterogeneous languages into a single, unified **Intermediate Representation (IR)** graph. This enables cross-language dependency tracking, circular coupling detection, dead code identification, AI-powered automated code repair, and conversational code intelligence through a unified browser interface.

### Key Features:
* **Polyglot IR Graph:** Unified abstract syntax tree (AST), call graphs, inheritance, and member links across C, Python, Go, Rust, Java, and Ruby.
* **Algorithmic Graph Theory:** Tarjan’s Strongly Connected Components for circular dependency detection and Breadth-First blast-radius risk modeling.
* **Automated Program Repair (APR):** AI-generated unified git diffs with 1-click bundle downloads formatted for standard `git apply`.
* **Zero-Trust Enterprise Authentication:** Secure GitHub Personal Access Token (PAT) authentication for closed-source corporate repositories.
* **Persistent Audit Ledger:** Client-side audit database storing complete architectural snapshots with instant sub-50ms reloading and JSON export.
* **GraphRAG Conversational Assistant:** LLM chat interface grounded in the real-time IR graph with bidirectional visual spotlighting.

---

## 2. Supported Languages & Formats

PolyCode parses source code via high-performance Tree-sitter Concrete Syntax Tree (CST) parsers. The following file extensions are automatically recognized, indexed, and linked across folders:

| Language | Recognized File Extensions | Extracted Symbols |
| :--- | :--- | :--- |
| **Python** | `.py` | Modules, Classes, Functions, Async Routines, Callers, Member hierarchies |
| **C / C++** | `.c`, `.h` | Translation Units, Functions, Structs, Function Calls, Header Inclusions |
| **Go** | `.go` | Packages, Functions, Methods, Structs, Cross-package invocations |
| **Rust** | `.rs` | Modules, Structs, Enums, Impl Blocks, Functions, Crate-level calls |
| **Java** | `.java` | Packages, Classes, Interfaces, Methods, Inheritance links |
| **Ruby** | `.rb` | Modules, Classes, Methods, Routine calls |

*Note: Build artifacts, third-party packages, and vendor directories (`.git/`, `node_modules/`, `target/`, `vendor/`) are automatically detected and excluded from analysis to eliminate noise.*

---

## 3. User Interface Layout

The PolyCode interface uses a cyber-dark, glassmorphic layout organized into two primary regions:

```text
┌───────────────────────────────────────┬────────────────────────────────────────────────────────┐
│ SIDEBAR (Left 380px)                  │ MAIN CONTENT AREA (Scrollable)                         │
│                                       │                                                        │
│ ┌───────────────────────────────────┐ │ ┌────────────────────────────────────────────────────┐ │
│ │ CODE INPUT PANEL                  │ │ │ 1. HEALTH DASHBOARD                                │ │
│ │ [ Upload Files ] [ GitHub Repo ]  │ │ │    Maintainability | Cycles | Dead Code | APR     │ │
│ │ • 🕒 Audits (N) Button             │ │ └────────────────────────────────────────────────────┘ │
│ │ • Repository URL Field            │ │ ┌────────────────────────────────────────────────────┐ │
│ │ • 🔒 Personal Access Token Field  │ │ │ 2. CODE SUMMARY BAR                                │ │
│ │ • [ ANALYZE ] Action Button       │ │ │    Modules | Classes | Functions | Graph Summary   │ │
│ └───────────────────────────────────┘ │ └────────────────────────────────────────────────────┘ │
│                                       │ ┌────────────────────────────────────────────────────┐ │
│ ┌───────────────────────────────────┐ │ │ 3. UNIVERSAL DEPENDENCY GRAPH                      │ │
│ │ GRAPHRAG INTELLIGENCE (Chatbot)   │ │ │    Cytoscape.js Canvas | Search | Cycles (N)       │ │
│ │ • Message stream & suggestions    │ │ │    Blast Radius Risk HUD | Reset View | PNG Export │ │
│ │ • Interactive code badges         │ │ └────────────────────────────────────────────────────┘ │
│ │ • Real-time context grounding     │ │ ┌────────────────────────────────────────────────────┐ │
│ │ • Input prompt bar                │ │ │ 4. AUTOMATED PROGRAM REPAIR (APR) & FIX SUGGESTER  │ │
│ └───────────────────────────────────┘ │ │    [📦 Download All Patches] | Unified Git Diffs   │ │
│                                       │ │    Resolution Audit Checkboxes & Timestamps        │ │
│                                       │ └────────────────────────────────────────────────────┘ │
└───────────────────────────────────────┴────────────────────────────────────────────────────────┘
```

---

## 4. Step-by-Step Operating Workflows

### Workflow A: Analyzing Local Source Files
1. Open the PolyCode web application (`http://localhost:5173`).
2. In the left **Code Input** panel, ensure **Upload Files** mode is selected.
3. Click the file selector and choose one or more source code files (`.c`, `.py`, `.rs`, `.go`, `.java`).
4. Click the blue **Analyze** button.
5. In 2–5 seconds, the pipeline parses the files, builds the IR graph, runs static analysis, and populates the dashboard.

---

### Workflow B: Auditing a Public GitHub Repository
1. In the **Code Input** panel, click the **GitHub Repo** radio option.
2. In the **Repository URL** field, enter the full public clone URL:
   ```text
   https://github.com/owner/repository.git
   ```
3. Leave the **Personal Access Token** field **BLANK**.
4. Click **Analyze**.
5. PolyCode clones the repository to an isolated sandbox, traverses all directories up to 20 levels deep, filters supported languages, and renders the complete architecture.

---

### Workflow C: Auditing a Private Enterprise Repository (PAT Authentication)
1. Select **GitHub Repo** mode in the **Code Input** panel.
2. Enter the clone URL of your closed-source / private repository:
   ```text
   https://github.com/company/proprietary-repo.git
   ```
3. In the **🔒 Personal Access Token** box:
   - Paste your GitHub Personal Access Token (starts with `ghp_...` or `github_pat_...`).
   - *(Optional: Click the `👁️ Show` / `🙈 Hide` button to verify your token string without exposing it to shoulder-surfers)*.
4. Click **Analyze**.
5. PolyCode authenticates securely with GitHub via transient HTTPS token headers (`x-access-token`), clones the private repository, and builds the architectural map.
6. **Security Guarantee:** The token is never logged, never stored on disk, and never saved in the audit ledger.

---

## 5. Understanding Architectural Health Metrics

The top **Health Dashboard** calculates four core metrics reflecting architectural integrity:

### 1. Maintainability Index (0–100 & Letter Grade)
* **Score Formula:** Derived from cyclomatic complexity, circular coupling density, and dead-code ratio:
  $$\text{Score} = \max\left(55, \min\left(98, 96 - (\text{Cycles} \times 1.5) - (\text{DeadCodeRatio} \times 12)\right)\right)$$
* **Grade A (85–100):** High-health, loosely coupled, modular codebase.
* **Grade B (70–84):** Moderate coupling or localized circular dependency risks.
* **Grade C (< 70):** Severe structural rot, recursive cross-file loops, and extensive dead code.

### 2. Cyclic Coupling (Circular Loops)
* Identifies recursive calling chains (e.g., $A \rightarrow B \rightarrow C \rightarrow A$) where modules cannot be compiled or tested in isolation.
* Indicates both total detected circular loops and how many cross-file boundaries are breached.

### 3. Dead Code Hygiene
* Computes functions and procedures with **zero in-degree callers** across the entire repository.
* Differentiates between entry-point routines (e.g. `main`, API routes) and unreferenced code that can be safely eliminated to reduce binary size.

### 4. Automated Program Repair (APR) Readiness
* Indicates the number of verified unified git patches generated by the AI engine, ready for instant review and 1-click application.

---

## 6. Interactive Dependency Graph Operations

The Universal Dependency Graph visually maps the repository architecture using **Cytoscape.js** with physical force-directed layout algorithms (`fcose`).

```text
Legend:
  ⬚ File (Module Node)     ■ Class Node (Blue)     ● Function Node (Pink)
  - - Member Hierarchy     → Cross-File Calls (Yellow Directed Edge)
```

### Symbol Search & Canvas Navigation
* **Search:** Type any symbol name into the **🔍 Search symbol...** input at the top right of the canvas. Selecting a search result auto-centers and zooms directly to that node.
* **Pan & Zoom:** Click and drag on empty canvas to pan. Use mouse wheel or pinch gestures to zoom smoothly between 0.1x and 4.0x.
* **↺ Reset View:** Resets the camera viewport and re-runs physics relaxation to center the complete architecture.
* **📷 PNG Export:** Downloads a high-resolution 2x supersampled PNG graphic of the canvas for reports and presentations.
* **⛶ Expand:** Toggles fullscreen view for presentations and deep architectural exploration.

---

### Isolating Circular Dependency Cycles
1. Click the **`🔄 Cycles (N)`** button in the graph header.
2. Unrelated code is automatically dimmed to 12% opacity.
3. Every node participating in a circular dependency loop is highlighted with an **intense dashed red border**.
4. The cyclic dependency edges are formatted as **pulsing red arrows**, making structural tangles instantly identifiable.
5. Click **`🔄 Cycles (N)`** again to restore standard lighting.

---

### Architectural Blast Radius & Risk HUD
Clicking any function or class node immediately opens the floating **Risk HUD & Blast Radius Inspector**:

* **Architectural Blast Risk Meter:** Rates the blast radius as `LOW`, `MODERATE`, `HIGH`, or `CRITICAL` (0–100) based on transitive dependencies.
* **🚨 Callers At Risk (Upstream):** Shows exactly which functions will break if the selected symbol is modified or deleted. Displayed on the canvas in **orange**.
* **🔗 Dependencies (Downstream):** Shows all routines and libraries called by this symbol. Displayed on the canvas in **green**.
* **📁 Files Impacted:** Total count of external files affected by changes to this node.
* **💬 Ask Chatbot:** Auto-generates a focused GraphRAG prompt asking the assistant to analyze this symbol’s blast radius.

---

### Bidirectional Golden Pulse Spotlight
PolyCode connects all UI subsystems together:
* **From APR to Graph:** Clicking any function name in the Fix Suggester (e.g. `metric_urgency`) automatically scrolls the page to the canvas, centers the camera, and triggers a **golden glowing ring (`#fbbf24`)** around that symbol.
* **From Chatbot to Graph:** Clicking any code-formatted symbol or filename badge in an LLM chat response immediately spotlights and centers that node on the graph canvas.

---

## 7. Automated Program Repair (APR) & Refactoring

Located below the graph, the **Automated Program Repair & Fix Suggester** provides validated remediations for detected architectural defects:

### Unified Git Diff Inspection
* Each card highlights the target symbol, line number, and parent file.
* Expanding a card displays the refactoring explanation alongside a standard unified git diff:
  ```diff
  --- a/analyzer.c
  +++ b/analyzer.c
  @@ -19,4 +19,0 @@
  -int metric_urgency(Task* t) {
  -    return t->priority * 2;
  -}
  ```

### 1-Click Patch Bundle Download (`git apply`)
1. Click the **`📦 Download All Patches (N)`** button in the APR header.
2. A single unified file named `polycode_all_fixes.patch` will download to your machine.
3. Open your terminal in the target repository and apply the entire bundle with standard Git tooling:
   ```bash
   git apply polycode_all_fixes.patch
   ```
4. Commit and push the clean refactored code:
   ```bash
   git commit -am "refactor: apply PolyCode architectural dead-code fixes"
   git push origin main
   ```

### Resolution Audit Tracking
* When you resolve or review a suggested fix, click the **`Mark as Resolved`** checkbox on that patch card.
* PolyCode records the resolution with an immutable timestamp:  
  `✔ Resolved Oct 17, 2026 at 4:32 PM`
* Checkbox states are persisted in local browser storage (`polycode_audit_{source}`) isolated per repository, surviving page reloads.

---

## 8. GraphRAG Architectural Chatbot

Located in the bottom-left sidebar, the **GraphRAG Intelligence** chatbot enables conversational inquiries grounded strictly in the codebase's real-time AST and Intermediate Representation.

### Sample Questions You Can Ask:
* *"Explain the overall architecture and key modules of this project."*
* *"Which functions participate in the 8 circular dependency loops?"*
* *"What is the blast radius impact if I refactor analyzer.c?"*
* *"Show all dead code functions and explain why they have zero callers."*

### Key Features:
* **Hallucination Shield:** The chatbot is anchored to the extracted IR graph; it will never invent non-existent file names or imaginary classes.
* **Interactive Code Badges:** Whenever the LLM mentions a file or function name in backticks, it renders as a clickable blue badge with a `🔍` indicator. Clicking it spotlights that symbol on the Cytoscape graph.
* **Auto-Context Switch:** When you load an audit snapshot of a different repository, the chatbot automatically resets its conversation and adopts the new codebase context.

---

## 9. Repository Audit History Database Ledger (CO2 Compliance)

To satisfy **Course Outcome 2 (CO2: Database & System Implementation)**, PolyCode incorporates an embedded persistent audit database ledger (`polycode_audits_db`).

### Accessing the Ledger
* Click the **`🕒 Audits (N)`** button in the top Code Input header row.
* An interactive cyber-HUD modal opens displaying all historical scans.
* Each card shows:
  * Repository name / source.
  * Health Grade Pill (e.g. `85/100 Grade A` or `73/100 Grade B`).
  * Audit timestamp (`Oct 17, 2026 at 4:58 PM`).
  * Stat counters: `Files`, `Findings`, `Cycles`, `APR Patches`.
  * `● CURRENTLY ACTIVE` badge indicating the repository currently displayed.

---

### Instant Snapshot Loading
* Click **`⚡ Load Audit Snapshot`** on any audit card.
* In **< 50 milliseconds**, PolyCode rehydrates React's master state from local memory.
* The entire Cytoscape canvas, Health Dashboard, APR patches, and Chatbot memory switch to that saved codebase **without contacting GitHub, Tree-sitter, or Groq**.
* **Works 100% offline with zero internet access.**

---

### Structured JSON Database Export
* Click **`📥 Export DB (.json)`** in the audit ledger toolbar.
* Downloads `polycode_audits_database.json` containing the complete IR AST graph, findings, and patch diffs.
* Suitable for compliance archiving, project submissions, and evaluation verification.

---

## 10. Troubleshooting & Frequently Asked Questions (FAQ)

#### Q: Cloning a private repository fails with `exit code Some(128)`.
* **Cause:** The repository is private and no Personal Access Token was supplied, or the token lacks read scope.
* **Solution:** Generate a GitHub Personal Access Token with the `repo` scope (or fine-grained `contents:read`) at [github.com/settings/tokens](https://github.com/settings/tokens). Paste it into the **🔒 Personal Access Token** box and retry.

#### Q: Why are APR patches capped at 10 recommendations?
* **Answer:** Repositories with hundreds of dead-code routines are capped at the top 10 highest-severity patches in the web interface to prevent LLM API rate limits and keep analysis under 15 seconds. In the CLI (`module4_fixer`), developers can specify `--max-fixes 50`.

#### Q: How do I clear the persistent audit history?
* **Answer:** Open the **Audits** modal and click **`🗑️ Clear All`**. You will be prompted with a confirmation safeguard before the database is wiped.

#### Q: Is my code or Personal Access Token stored on external cloud servers?
* **Answer:** No. PolyCode processes code in an ephemeral local directory. Tokens are held strictly in memory for the single clone command and are never saved to disk, database, or logs.

---

*PolyCode is developed for PRJ4904 (Major Project-IV) at BML Munjal University. For developer documentation and build instructions, refer to `README.md`.*