import { useState } from "react";
import type { IRGraph, IRNode, Suggestion, AnalysisStats } from "../types";
import { findCycles } from "./graphAnalysis";

const getModuleData = (n: IRNode) => "Module"   in n.node_type ? (n.node_type as any).Module   : null;
const getClassData  = (n: IRNode) => "Class"    in n.node_type ? (n.node_type as any).Class    : null;
const getFnData     = (n: IRNode) => "Function" in n.node_type ? (n.node_type as any).Function : null;

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="collapsible-section">
      <button className="collapsible-header" onClick={() => setOpen(o => !o)}>
        <span className="collapsible-title">{title}</span>
        <span className="collapsible-meta">
          <span className="collapsible-count">{count}</span>
          <span className="collapsible-chevron">{open ? "▲" : "▼"}</span>
        </span>
      </button>
      {open && <div className="collapsible-body">{children}</div>}
    </div>
  );
}

interface Props {
  ir: IRGraph;
  suggestions?: Suggestion[];
  stats?: AnalysisStats;
}

export default function AnalysisOutput({ ir, suggestions = [], stats }: Props) {
  const [exportToast, setExportToast] = useState<string | null>(null);

  const modules   = ir.nodes.filter(n => "Module"   in n.node_type);
  const classes   = ir.nodes.filter(n => "Class"    in n.node_type);
  const functions = ir.nodes.filter(n => "Function" in n.node_type);

  const callEdges   = ir.edges.filter(e => typeof e.edge_type === "object" && e.edge_type !== null && "Calls" in (e.edge_type as object));
  const memberEdges = ir.edges.filter(e => e.edge_type === "HasMember");

  const calledIds       = new Set(callEdges.map(e => e.to));
  const unusedFunctions = functions.filter(fn => !calledIds.has(fn.id));

  const nodeById = new Map(ir.nodes.map(n => [n.id, n]));

  const crossFileCalls = callEdges
    .map(e => ({ from: nodeById.get(e.from), to: nodeById.get(e.to) }))
    .filter(({ from, to }) =>
      from && to && from.metadata.file_path !== to.metadata.file_path
    ) as { from: IRNode; to: IRNode }[];

  const handleExportReport = () => {
    // 1. Build adjacency maps for cycle detection and coupling
    const outgoingCalls = new Map<string, string[]>();
    const incomingCalls = new Map<string, string[]>();
    for (const e of callEdges) {
      if (!outgoingCalls.has(e.from)) outgoingCalls.set(e.from, []);
      outgoingCalls.get(e.from)!.push(e.to);
      if (!incomingCalls.has(e.to)) incomingCalls.set(e.to, []);
      incomingCalls.get(e.to)!.push(e.from);
    }

    const allNodeIds = ir.nodes.map(n => n.id);
    const { cycles } = findCycles(allNodeIds, outgoingCalls);

    // 2. Language distribution
    const langCounts: Record<string, number> = {};
    modules.forEach(m => {
      const data = getModuleData(m);
      const lang = data?.language || "unknown";
      langCounts[lang] = (langCounts[lang] || 0) + 1;
    });

    // 3. Top Coupled Functions (by incoming + outgoing calls)
    const coupledFns = functions.map(fn => {
      const inDeg = (incomingCalls.get(fn.id) || []).length;
      const outDeg = (outgoingCalls.get(fn.id) || []).length;
      const name = getFnData(fn)?.name || fn.id;
      const file = fn.metadata.file_path.split(/[/\\]/).pop() || "";
      return { name, file, inDeg, outDeg, total: inDeg + outDeg };
    }).sort((a, b) => b.total - a.total).slice(0, 10);

    const now = new Date().toLocaleString();
    const sourceName = stats?.source || "Polycode Multi-Language Analysis";

    let md = `# Polycode — Universal Code Analysis & Executive Architecture Report\n\n`;
    md += `**Generated:** ${now}  \n`;
    md += `**Target Repository / Source:** \`${sourceName}\`  \n`;
    md += `**Files Parsed:** ${stats?.files_parsed ?? modules.length}  \n`;
    md += `**Academic Project:** B.Tech Major Project PRJ4904 (5 Credits)\n\n`;
    md += `---\n\n`;

    md += `## 1. Executive Summary & Health Metrics\n\n`;
    md += `| Metric | Count | Architectural Significance |\n`;
    md += `| :--- | :---: | :--- |\n`;
    md += `| **Source Modules** | ${modules.length} | Independent compilation & module units |\n`;
    md += `| **Classes / Types** | ${classes.length} | Object-oriented and struct abstractions |\n`;
    md += `| **Functions / Methods** | ${functions.length} | Executable call routines |\n`;
    md += `| **Total Call Edges** | ${callEdges.length} | Directed invocation dependencies |\n`;
    md += `| **Cross-File Calls** | ${crossFileCalls.length} | Inter-module coupling boundaries |\n`;
    md += `| **Circular Dependency Cycles** | ${cycles.length} | Recursion & circular coupling loops |\n`;
    md += `| **Dead Code Functions** | ${unusedFunctions.length} | Candidate unreferenced subroutines |\n`;
    md += `| **APR Patches Available** | ${suggestions.length} | AI-generated unified refactoring diffs |\n\n`;
    md += `---\n\n`;

    md += `## 2. Polyglot Language Distribution\n\n`;
    md += `| Language | Files Parsed | Percentage |\n`;
    md += `| :--- | :---: | :---: |\n`;
    Object.entries(langCounts).forEach(([lang, cnt]) => {
      const pct = ((cnt / (modules.length || 1)) * 100).toFixed(1);
      md += `| **${lang.toUpperCase()}** | ${cnt} | ${pct}% |\n`;
    });
    md += `\n---\n\n`;

    md += `## 3. Circular Dependency (Cycle) Analysis\n\n`;
    if (cycles.length === 0) {
      md += `*No circular call dependencies detected in the dependency graph. Call DAG is strictly acyclic.*\n\n`;
    } else {
      md += `Detected **${cycles.length} circular call loop(s)** requiring architectural refactoring:\n\n`;
      cycles.slice(0, 10).forEach((c, idx) => {
        const pathStr = c.map(id => {
          const node = nodeById.get(id);
          const name = node ? (getFnData(node)?.name || getClassData(node)?.name || id) : id;
          return `\`${name}\``;
        }).join(" ➔ ");
        md += `${idx + 1}. ${pathStr}\n`;
      });
      md += `\n`;
    }
    md += `---\n\n`;

    md += `## 4. Highest-Coupled Architectural Symbols (Blast Risk)\n\n`;
    md += `Symbols with the highest fan-in (callers) and fan-out (dependencies) represent the highest blast radius:\n\n`;
    md += `| Symbol | File | Callers (Afferent) | Dependencies (Efferent) | Total Coupling |\n`;
    md += `| :--- | :--- | :---: | :---: | :---: |\n`;
    coupledFns.forEach(fn => {
      md += `| \`${fn.name}\` | \`${fn.file}\` | ${fn.inDeg} | ${fn.outDeg} | **${fn.total}** |\n`;
    });
    md += `\n---\n\n`;

    md += `## 5. Dead Code & Unreferenced Functions\n\n`;
    if (unusedFunctions.length === 0) {
      md += `*No uncalled functions identified.*\n\n`;
    } else {
      md += `Found **${unusedFunctions.length} function(s)** with zero in-degree call invocations:\n\n`;
      unusedFunctions.slice(0, 15).forEach((fn) => {
        const fnName = getFnData(fn)?.name || fn.id;
        const file = fn.metadata.file_path.split(/[/\\]/).pop();
        md += `- **${fnName}** (\`${file}:${fn.metadata.line_number}\`)\n`;
      });
      if (unusedFunctions.length > 15) {
        md += `*(and ${unusedFunctions.length - 15} more uncalled functions)*\n`;
      }
      md += `\n`;
    }
    md += `---\n\n`;

    md += `## 6. Automated Program Repair (APR) Recommendations\n\n`;
    if (suggestions.length === 0) {
      md += `*No automated repair recommendations generated.*\n\n`;
    } else {
      suggestions.forEach((sug, i) => {
        md += `### ${i + 1}. Refactor \`${sug.function}\` in \`${sug.file}:${sug.line}\`\n`;
        md += `${sug.suggestion}\n\n`;
        if (sug.diff) {
          md += "```diff\n" + sug.diff + "\n```\n\n";
        }
      });
    }
    md += `---\n\n`;

    md += `## 7. Course Outcomes & Rubric Alignment (PRJ4904)\n\n`;
    md += `- **CO1 (Formulation & Literature Review):** Cross-language universal AST extraction and language-agnostic Intermediate Representation (IR).\n`;
    md += `- **CO2 (System Architecture & Algorithm Design):** Rayon multi-threaded IR graph construction, Afferent/Efferent coupling formulation, and Tarjan/DFS cycle detection $O(V+E)$.\n`;
    md += `- **CO3 (Implementation & Intelligence):** NetworkX GraphRAG retrieval engine and Groq LLM conversational code intelligence.\n`;
    md += `- **CO4 (Demonstration & Reporting):** Interactive Cytoscape graph, visual blast radius with risk scoring (0–100), unified Git diffs, and automated executive report generation.\n\n`;
    md += `---\n*Report generated by Polycode Universal Code Analysis Platform.*\n`;

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `polycode_project_report_${Date.now()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setExportToast("Executive Project Report exported successfully!");
    setTimeout(() => setExportToast(null), 3500);
  };

  return (
    <section className="analysis-output">
      <div className="analysis-header-row">
        <h2>Code Summary</h2>
        <button className="export-report-btn" onClick={handleExportReport} title="Export Comprehensive Evaluation Report">
          📥 Export Executive Report (.md)
        </button>
      </div>

      {exportToast && (
        <div className="export-toast">
          ✓ {exportToast}
        </div>
      )}

      <Section title="Modules" count={modules.length}>
        <ul>
          {modules.map(n => {
            const m = getModuleData(n);
            if (!m) return null;
            return (
              <li key={n.id}>
                {m.file_path}
                <span className="module">{m.language} · line {n.metadata.line_number}</span>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Classes" count={classes.length}>
        <ul>
          {classes.map(n => {
            const c = getClassData(n);
            if (!c) return null;
            return (
              <li key={n.id}>
                {c.name}
                <span className="module">line {n.metadata.line_number}</span>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Functions" count={functions.length}>
        <ul>
          {functions.map(n => {
            const fn = getFnData(n);
            if (!fn) return null;
            return (
              <li key={n.id}>
                {fn.name}
                <span className="module">
                  {fn.parent_scope ? `${fn.parent_scope} · ` : ""}
                  {fn.param_count} params · line {n.metadata.line_number}
                </span>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Unused Functions" count={unusedFunctions.length}>
        {unusedFunctions.length === 0 ? (
          <p className="no-unused">None found</p>
        ) : (
          <ul>
            {unusedFunctions.map(n => {
              const fn = getFnData(n);
              if (!fn) return null;
              return (
                <li key={n.id}>
                  {fn.name}
                  <span className="module">line {n.metadata.line_number}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Cross-file Calls" count={crossFileCalls.length}>
        {crossFileCalls.length === 0 ? (
          <p className="no-unused">None detected</p>
        ) : (
          <ul className="cross-file-list">
            {crossFileCalls.map(({ from, to }, i) => {
              const fromFn = getFnData(from);
              const toFn   = getFnData(to);
              const fromFile = from.metadata.file_path.split(/[/\\]/).pop();
              const toFile   = to.metadata.file_path.split(/[/\\]/).pop();
              return (
                <li key={i}>
                  <span className="module">{fromFile}</span>
                  {" "}{fromFn?.name ?? from.id}
                  {" → "}
                  <span className="module">{toFile}</span>
                  {" "}{toFn?.name ?? to.id}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Graph Summary" count={ir.nodes.length}>
        <p className="graph-summary">
          Nodes: <strong>{ir.nodes.length}</strong> |{" "}
          Edges: <strong>{ir.edges.length}</strong> |{" "}
          Calls: <strong>{callEdges.length}</strong> |{" "}
          Members: <strong>{memberEdges.length}</strong>
        </p>
      </Section>
    </section>
  );
}