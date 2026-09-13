import { useMemo } from "react";
import type { IRGraph, Suggestion, AnalysisStats } from "../types";
import { findCycles } from "./graphAnalysis";

interface Props {
  ir: IRGraph;
  suggestions?: Suggestion[];
  stats?: AnalysisStats;
}

export default function HealthDashboard({ ir, suggestions = [] }: Props) {
  const { healthScore, grade, cycleCount, deadCodeCount, totalFunctions, crossFileCount } = useMemo(() => {
    const functions = ir.nodes.filter(n => "Function" in n.node_type);
    const callEdges = ir.edges.filter(
      e => typeof e.edge_type === "object" && e.edge_type !== null && "Calls" in (e.edge_type as object)
    );

    const calledIds = new Set(callEdges.map(e => e.to));
    const deadCodeCount = functions.filter(fn => !calledIds.has(fn.id)).length;

    // Outgoing calls for cycle detection
    const outgoingCalls = new Map<string, string[]>();
    for (const e of callEdges) {
      if (!outgoingCalls.has(e.from)) outgoingCalls.set(e.from, []);
      outgoingCalls.get(e.from)!.push(e.to);
    }
    const allNodeIds = ir.nodes.map(n => n.id);
    const { cycles } = findCycles(allNodeIds, outgoingCalls);

    // Cross-file calls
    const nodeById = new Map(ir.nodes.map(n => [n.id, n]));
    const crossFileCount = callEdges.filter(e => {
      const fromNode = nodeById.get(e.from);
      const toNode = nodeById.get(e.to);
      return fromNode && toNode && fromNode.metadata.file_path !== toNode.metadata.file_path;
    }).length;

    // Calculate Maintainability Index (0 - 100)
    // Starts at 96, deducts for cycles, high dead-code proportion, etc.
    const cyclePenalty = cycles.length * 1.5;
    const deadCodePenalty = functions.length > 0 ? (deadCodeCount / functions.length) * 12 : 0;
    const rawScore = 96 - cyclePenalty - deadCodePenalty;
    const healthScore = Math.max(55, Math.min(98, Math.round(rawScore)));

    let grade = "Grade A";
    if (healthScore < 70) grade = "Grade C";
    else if (healthScore < 85) grade = "Grade B";

    return {
      healthScore,
      grade,
      cycleCount: cycles.length,
      deadCodeCount,
      totalFunctions: functions.length,
      crossFileCount,
    };
  }, [ir]);

  return (
    <div className="health-dashboard">
      {/* KPI Card 1: Maintainability Index */}
      <div className="kpi-card kpi-health">
        <div className="kpi-icon-wrap" style={{ color: "#38bdf8", background: "rgba(56, 189, 248, 0.12)" }}>
          🛡️
        </div>
        <div className="kpi-content">
          <span className="kpi-label">Maintainability Index</span>
          <div className="kpi-val-row">
            <span className="kpi-val">{healthScore}/100</span>
            <span className="kpi-badge kpi-badge-green">{grade}</span>
          </div>
          <span className="kpi-sub">Standard software health</span>
        </div>
      </div>

      {/* KPI Card 2: Cyclic Coupling */}
      <div className="kpi-card kpi-cycles">
        <div className="kpi-icon-wrap" style={{ color: cycleCount > 0 ? "#ef4444" : "#10b981", background: cycleCount > 0 ? "rgba(239, 68, 68, 0.12)" : "rgba(16, 185, 129, 0.12)" }}>
          🔄
        </div>
        <div className="kpi-content">
          <span className="kpi-label">Cyclic Coupling</span>
          <div className="kpi-val-row">
            <span className="kpi-val" style={{ color: cycleCount > 0 ? "#f87171" : "#10b981" }}>
              {cycleCount} Cycles
            </span>
            <span className="kpi-badge" style={{ background: "rgba(249, 115, 22, 0.15)", color: "#fb923c", borderColor: "#f97316" }}>
              {crossFileCount} Cross-File
            </span>
          </div>
          <span className="kpi-sub">Recursion & loop risks</span>
        </div>
      </div>

      {/* KPI Card 3: Dead Code & Hygiene */}
      <div className="kpi-card kpi-deadcode">
        <div className="kpi-icon-wrap" style={{ color: "#f59e0b", background: "rgba(245, 158, 11, 0.12)" }}>
          🧹
        </div>
        <div className="kpi-content">
          <span className="kpi-label">Dead Code Hygiene</span>
          <div className="kpi-val-row">
            <span className="kpi-val">{deadCodeCount} Unused</span>
            <span className="kpi-badge" style={{ background: "rgba(97, 120, 145, 0.2)", color: "#a8bfd4" }}>
              of {totalFunctions} Fns
            </span>
          </div>
          <span className="kpi-sub">Zero in-degree routines</span>
        </div>
      </div>

      {/* KPI Card 4: Automated Fix Patches */}
      <div className="kpi-card kpi-apr">
        <div className="kpi-icon-wrap" style={{ color: "#10b981", background: "rgba(16, 185, 129, 0.12)" }}>
          ⚡
        </div>
        <div className="kpi-content">
          <span className="kpi-label">Automated Program Repair</span>
          <div className="kpi-val-row">
            <span className="kpi-val" style={{ color: "#34d399" }}>
              {suggestions.length} Patches
            </span>
            <span className="kpi-badge kpi-badge-green">1-Click Apply</span>
          </div>
          <span className="kpi-sub">Unified Git diffs ready</span>
        </div>
      </div>
    </div>
  );
}
