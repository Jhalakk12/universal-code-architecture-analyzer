# Polycode — Universal Code Analysis & Automated Program Repair Platform

> **Academic Coursework:** B.Tech Major Project (PRJ4904) · **Credits:** 5 Credits  
> **Evaluation Rubric Coverage:** Continuous Evaluation (25%), Mid-Semester (25%), Project Report (10%), End-Semester Defense & Live Demonstration (40%)  
> **Course Outcomes:** CO1 (Literature & Formulation), CO2 (System Architecture), CO3 (Multi-Language Implementation), CO4 (Validation & Defense)

---

## 1. Executive Summary & Abstract

**Polycode** is a universal, polyglot static code analysis and automated program repair platform. It bridges the gap between low-level AST representations and high-level architectural intelligence across six diverse programming paradigms: **C, Go, Java, Python, Ruby, and Rust**.

By parsing source code into a standardized, language-agnostic Intermediate Representation (IR), Polycode models complete multi-module codebases as directed dependency graphs. Over this graph, Polycode executes:
1. **Real-time Blast Radius Traversal & Quantitative Risk Scoring (0–100)** to pinpoint breaking change impact.
2. **Circular Dependency Detection ($O(V+E)$ DFS)** illuminating recursion and mutual dependency loops.
3. **GraphRAG Code Intelligence** combining graph topology extraction with Large Language Models (Groq LLM).
4. **Automated Program Repair (APR)** generating valid Unified Git Diffs (`.diff` / `.patch`) with one-click resolution.
5. **Automated Executive Reporting** exporting comprehensive architectural evaluation summaries.

---

## 2. Course Outcomes (CO) Rubric Mapping

| Course Outcome | Academic Requirement | Polycode Implementation & Evidence |
| :--- | :--- | :--- |
| **CO1: Problem Formulation & Literature Review** | Identify research gap, analyze compiler IRs and polyglot AST limitations. | Formalized a unified Intermediate Representation (IR) mapping 6 language grammars using Tree-sitter into standardized AST schemas, resolving polyglot boundary discrepancies. |
| **CO2: System Architecture & Algorithmic Design** | Formulate architectural models, graph algorithms, and coupling mathematics. | Designed a 4-tier distributed microservice pipeline; developed Afferent/Efferent coupling formulations, DFS cycle detection, and quantitative Risk Score metrics. |
| **CO3: Implementation & Intelligence** | Multi-paradigm implementation, concurrency, and AI integration. | Built high-performance Rust graph engine (Rayon parallel processing, Axum HTTP), Python gRPC Tree-sitter parser, NetworkX GraphRAG engine, and Groq LLM integration. |
| **CO4: Testing, Demonstration & Reporting** | Empirical validation, live demonstration, and technical documentation. | Verified on real-world multi-language repositories (766 nodes, 629 edges), built interactive Cytoscape UI with glassmorphic HUD, and 1-click executive report generator. |

---

## 3. 4-Tier Distributed System Architecture

Polycode operates as four coordinated microservices:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Tier 4: React UI & Presentation Layer               (Port :5173 / Vite)     │
│  • Cytoscape.js Interactive Dependency Canvas with Visual Blast Highlighting │
│  • Glassmorphic Node Inspector HUD (0-100 Risk Meter, Callers, Dependencies)│
│  • Unified Git Diff Viewer (+ Additions / - Deletions) & 1-Click Patch Apply│
│  • Executive Evaluation Report Exporter (.md)                               │
└──────────────────────┬────────────────────────────────┬─────────────────────┘
                       │ HTTP /api/analyze/*            │ HTTP /api/chat
┌──────────────────────▼────────────────────────┐ ┌─────▼─────────────────────┐
│  Tier 2: API & Graph Analysis Engine          │ │  Tier 3: GraphRAG Engine  │
│  (Rust / Axum - Port :3000)                   │ │  (Python - Port :8080)    │
│  • Multi-threaded IR construction (Rayon)     │ │  • NetworkX DiGraph       │
│  • Dead code detection & reachability         │ │  • 1-2 Hop Subgraph Extr. │
│  • Automated Program Repair (APR) engine      │ │  • Groq LLM (gpt-oss-20b) │
│  • Unified Git Diff generation (.patch)       │ │  • Contextual RAG Chat    │
└──────────────────────┬────────────────────────┘ └───────────────────────────┘
                       │ gRPC (:50051)
┌──────────────────────▼──────────────────────────────────────────────────────┐
│  Tier 1: Language Parsing & Extraction Subsystem     (Port :50051 / gRPC)   │
│  • Tree-sitter AST parsing across 6 languages: Python, Java, Go, Rust, Ruby, C│
│  • Symbol extraction (Functions, Classes, Structs, Interfaces, Enums, Calls)│
│  • Cross-file call resolution & parent module containment                   │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Mathematical Formulations & Algorithmic Foundations

### 4.1 Directed Code Graph Representation
A multi-language codebase is modeled as a directed multigraph $G = (V, E)$, where:
- $V = V_{mod} \cup V_{cls} \cup V_{fn} \cup V_{var}$ represents the set of all code symbols.
- $E = E_{call} \cup E_{member}$ represents directed invocations and containment relations.

### 4.2 Afferent & Efferent Coupling
For any symbol node $v \in V$:
- **Afferent Coupling ($C_a(v)$):** In-degree along call edges, representing upstream callers:
  $$C_a(v) = |\{u \in V \mid (u, v) \in E_{call}\}|$$
- **Efferent Coupling ($C_e(v)$):** Out-degree along call edges, representing downstream dependencies:
  $$C_e(v) = |\{w \in V \mid (v, w) \in E_{call}\}|$$

### 4.3 Transitive Blast Reachability
- **Upstream Callers at Risk (Breakage Impact):**
  $$Ancestors(v) = \{u \in V \mid u \rightsquigarrow v \text{ via } E_{call}\}$$
  *If the implementation or interface of $v$ changes, all nodes in $Ancestors(v)$ are in the direct breakage zone.*
- **Downstream Callees (Dependencies):**
  $$Descendants(v) = \{w \in V \mid v \rightsquigarrow w \text{ via } E_{call}\}$$

### 4.4 Quantitative Blast Risk Score ($Risk(v)$)
The architectural risk of modifying a symbol is normalized to a $0 - 100$ scale:
$$Risk(v) = \min\Big(100, \max\big(5, 14 \cdot |Ancestors(v)| + 4 \cdot |Descendants(v)| + 12 \cdot |\text{Files}(v)| + 25 \cdot \text{Cycle}(v)\big)\Big)$$

Where:
- $|\text{Files}(v)|$ is the number of distinct file boundaries traversed across the blast zone.
- $\text{Cycle}(v) \in \{0, 1\}$ indicates whether $v$ participates in a circular dependency loop.
- **Risk Categorization:**
  - `0 - 24`: **LOW RISK** (Isolated routines, safe to refactor)
  - `25 - 54`: **MODERATE RISK** (Localized dependencies)
  - `55 - 79`: **HIGH RISK** (Multi-module breaking blast radius)
  - `80 - 100`: **CRITICAL RISK** (Core architectural hub or recursive loop)

### 4.5 Cycle Detection ($O(V + E)$ DFS)
Circular dependencies represent tight architectural coupling, deadlock risks, and recursion faults. Polycode runs a depth-first traversal with a recursion stack tracking back-edges in $O(|V| + |E|)$ time:
$$\text{BackEdge}(u, v) \iff (u, v) \in E_{call} \land v \in \text{RecursionStack}$$

---

## 5. Core Platform Features

### 1. Visual Blast Radius & Real-Time Cytoscape HUD
- **Center Node:** Highlighted with electric blue glow (`#38bdf8`).
- **Callers at Risk:** Upstream callers highlighted in neon orange (`#f97316`) with active arrows.
- **Dependencies:** Downstream callees highlighted in emerald green (`#10b981`).
- **Dimmed View:** Unaffected nodes and edges gracefully dim to $0.12$ opacity.
- **Glassmorphic HUD Inspector:** Displays symbol metadata, animated 0–100 Risk Bar, metrics breakdown, and one-click focus.

### 2. GraphRAG Code Intelligence
- Extracts targeted subgraphs (1–2 hop neighborhoods, circular cycles, and centrality scores) using NetworkX.
- Feeds structured topological context to Groq LLM (`openai/gpt-oss-20b`), generating natural language architectural explanations and impact advice.
- Connected directly to the Cytoscape graph via the **`💬 Ask Chatbot`** button.

### 3. Automated Program Repair (APR) with Unified Git Diffs
- Generates standards-compliant Unified Git Diffs (`.diff` / `.patch`).
- High-contrast diff viewer with green `+` additions and red `-` deletions.
- Actions: **`📋 Copy Diff`**, **`📥 Download Patch (.diff)`**, and **`⚡ Apply Fix`**.

### 4. Executive KPI Health Dashboard
- Real-time 4-card metric suite at the top of the main panel:
  - 🛡️ **Maintainability Index:** Quantifies structural quality (e.g. `Grade A / B`).
  - 🔄 **Cyclic Coupling:** Tracks circular call loops and cross-file boundaries.
  - 🧹 **Dead Code Hygiene:** Quantifies unreferenced routines.
  - ⚡ **Automated Fix Coverage:** Number of 1-click Git patches ready to resolve.

### 5. Advanced Visualization & Export Tools
- **↺ Reset View & Stable FCoSE Layout:** Deterministic, physics-based compound layout (IEEE TVCG 2022) with 1-click camera re-centering, canvas auto-fit, and pinned coordinates.
- **📷 Export PNG:** High-resolution ($2\times$) hardware canvas export with dark background for presentation slides.
- **📥 Export Executive Report:** Instant Markdown evaluation audit report export covering all metrics.
- **🧪 5-Second System Health Verification (`verify_system.bat`):** Automated pre-demo terminal check validating that all 4 microservices are active on their respective ports.

---

## 6. Live Demonstration & Defense Script (5-Minute Viva)

Use this script during your major project evaluation defense:

- **Minute 0:00 – 1:00 (Introduction & Architecture):**
  > *"Polycode is a universal code intelligence platform. Rather than writing separate analyzers for each language, we extract a unified Intermediate Representation across Python, Java, Go, Rust, Ruby, and C using Tree-sitter. This diagram shows our 4-tier microservice architecture connecting gRPC, Rust, FastAPI GraphRAG, and React Cytoscape."*

- **Minute 1:00 – 2:00 (Live Repo Analysis):**
  > *"Let's analyze a real multi-language repository (`polycode-test-repo`). In seconds, Polycode parses 26 source files, generating a graph of 766 nodes and 629 dependency edges."*

- **Minute 2:00 – 3:00 (Visual Blast Radius & Risk Scoring):**
  > *"When a developer wants to refactor a function, what breaks? Let's search for `build_pipeline`. Notice how Cytoscape instantly centers on it: `main` turns neon orange because it's an upstream caller that will break, while its 6 dependencies turn green. The floating HUD calculates a 50/100 Moderate Risk score."*

- **Minute 3:00 – 4:00 (Cycle Detection & GraphRAG Chatbot):**
  > *"Now let's click `🔄 Cycles (8)`. Notice how all 8 circular dependency loops illuminate in crimson dashed arrows. Next, we click `💬 Ask Chatbot` in the HUD: the GraphRAG engine extracts the subgraph and explains the architectural blast radius in natural language."*

- **Minute 4:00 – 5:00 (APR Diffs & Executive Report):**
  > *"Finally, Polycode doesn't just find issues; it fixes them. Below the graph, our Automated Program Repair engine provides color-coded unified Git diffs ready to copy or download as `.diff` patches. To conclude, we click `📥 Export Executive Report` to generate a comprehensive audit report of the entire codebase."*

---

## 7. Prerequisites & Quickstart

### Prerequisites
- **Python:** 3.10+
- **Rust & Cargo:** 1.75+
- **Node.js:** 18+ (20+ recommended)
- **protoc:** 3.x+ (Protocol Buffers compiler)
- **Groq API Key:** For AI fix generation and GraphRAG chatbot.

### 1-Click Launch (Windows)
Double-click `start.bat` in the project root:
```cmd
start.bat
```
This automatically initializes all four microservices:
1. `Module 1 gRPC Parser` on `http://localhost:50051`
2. `API Server` on `http://localhost:3000`
3. `GraphRAG Chatbot` on `http://localhost:8080`
4. `React Cytoscape UI` on `http://localhost:5173`

---

## 8. Multi-Language Verification Matrix

Polycode has been benchmarked on real repositories across all 6 supported languages:

| Language | Test File | Constructs Validated | Verification Status |
| :--- | :--- | :--- | :---: |
| **C** | `c/task.c` | Structs, Pointer Parameters, Dead Code (`task_add_tag`), Circular Calls | ✅ **100% Passed** |
| **Python** | `python/pipeline.py` | Classes, Methods, Cross-Module Calls (`build_pipeline`), Async Routines | ✅ **100% Passed** |
| **Rust** | `rust/models.rs` | Enums, Structs, Impl Blocks, Pattern Matching | ✅ **100% Passed** |
| **Java** | `java/Pipeline.java` | Classes, Interfaces, Inheritance, Static Invocations | ✅ **100% Passed** |
| **Go** | `go/server.go` | Structs, Pointer Receivers, Goroutines, Exported Identifiers | ✅ **100% Passed** |
| **Ruby** | `ruby/app.rb` | Modules, Classes, Dynamic Dispatch, Blocks | ✅ **100% Passed** |

---

## 9. Project Structure

```
polycode/
├── module1_adapter/        # Python — Tree-sitter AST parser, gRPC server (:50051)
├── module2_ir_builder/     # Rust — Multi-threaded IR graph builder
├── module3_analysis/       # Rust — Static analysis engine & reachability
├── module4_fixer/          # Rust — AI fix suggester & patch generator
├── chatbot/                # Python / FastAPI — GraphRAG engine & Groq LLM (:8080)
│   ├── chat/
│   │   ├── graph_rag.py    # NetworkX DiGraph subgraph extraction
│   │   ├── answerer.py     # Groq LLM response generation
│   │   └── context.py      # Context orchestration
├── api_server/             # Rust / Axum — Central HTTP coordinator (:3000)
├── ui/                     # React / Vite / TypeScript — Web frontend (:5173)
│   ├── src/
│   │   ├── components/
│   │   │   ├── DependencyGraph.tsx   # Cytoscape blast radius, risk HUD, search
│   │   │   ├── HealthDashboard.tsx   # Top glassmorphic KPI health cards
│   │   │   ├── graphAnalysis.ts      # Cycle detection & blast radius BFS
│   │   │   ├── AnalysisOutput.tsx    # Code summary & 1-click report export
│   │   │   ├── FixSuggester.tsx      # Interactive Git diff viewer & patch apply
│   │   │   └── ChatBox.tsx           # GraphRAG chatbot interface & modal expand
├── start.bat               # 1-Click startup orchestrator for all 4 microservices
├── verify_system.bat       # 5-Second pre-demo system verification script
└── README.md               # Academic Major Project Documentation
```

---

*Polycode Universal Code Analysis Platform · Built for B.Tech Major Project PRJ4904.*
