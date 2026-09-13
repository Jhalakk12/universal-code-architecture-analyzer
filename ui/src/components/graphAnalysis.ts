import type { IRNode } from "../types";

export interface CycleDetectionResult {
  cycles: string[][];
  cycleNodeIds: Set<string>;
  cycleEdgeKeys: Set<string>;
}

export interface BlastRadiusResult {
  selectedNode: IRNode;
  upstreamCallers: IRNode[];
  downstreamCallees: IRNode[];
  upstreamEdgeKeys: Set<string>;
  downstreamEdgeKeys: Set<string>;
  affectedFiles: string[];
  riskScore: number;
  riskLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
  isInCycle: boolean;
}

/**
 * Detect circular dependency cycles in directed call graph using DFS.
 */
export function findCycles(
  nodeIds: string[],
  outgoingCalls: Map<string, string[]>
): CycleDetectionResult {
  const visited = new Set<string>();
  const inStack = new Set<string>();
  const path: string[] = [];
  const cycleNodeIds = new Set<string>();
  const cycleEdgeKeys = new Set<string>();
  const cycles: string[][] = [];

  function dfs(u: string) {
    visited.add(u);
    inStack.add(u);
    path.push(u);

    const neighbors = outgoingCalls.get(u) || [];
    for (const v of neighbors) {
      if (!visited.has(v)) {
        dfs(v);
      } else if (inStack.has(v)) {
        // Cycle detected: extract subpath from v to current u
        const cycleStartIndex = path.indexOf(v);
        if (cycleStartIndex !== -1) {
          const cycle = path.slice(cycleStartIndex);
          cycles.push([...cycle, v]);
          for (let i = 0; i < cycle.length; i++) {
            const from = cycle[i];
            const to = i === cycle.length - 1 ? v : cycle[i + 1];
            cycleNodeIds.add(from);
            cycleEdgeKeys.add(`${from}→${to}`);
          }
        }
      }
    }

    path.pop();
    inStack.delete(u);
  }

  for (const id of nodeIds) {
    if (!visited.has(id)) {
      dfs(id);
    }
  }

  return { cycles, cycleNodeIds, cycleEdgeKeys };
}

/**
 * Compute transitive blast radius and architectural risk score for a target symbol.
 */
export function computeBlastRadius(
  selectedId: string,
  nodeById: Map<string, IRNode>,
  outgoingCalls: Map<string, string[]>,
  incomingCalls: Map<string, string[]>,
  cycleNodeIds: Set<string>
): BlastRadiusResult | null {
  const selectedNode = nodeById.get(selectedId);
  if (!selectedNode) return null;

  // 1. Upstream BFS (callers who break if selectedId changes)
  const upstreamCallers: IRNode[] = [];
  const upstreamEdgeKeys = new Set<string>();
  const visitedUpstream = new Set<string>([selectedId]);
  const upQueue: string[] = [selectedId];

  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    const callers = incomingCalls.get(curr) || [];
    for (const caller of callers) {
      upstreamEdgeKeys.add(`${caller}→${curr}`);
      if (!visitedUpstream.has(caller)) {
        visitedUpstream.add(caller);
        const callerNode = nodeById.get(caller);
        if (callerNode) upstreamCallers.push(callerNode);
        upQueue.push(caller);
      }
    }
  }

  // 2. Downstream BFS (callees that selectedId invokes directly/indirectly)
  const downstreamCallees: IRNode[] = [];
  const downstreamEdgeKeys = new Set<string>();
  const visitedDownstream = new Set<string>([selectedId]);
  const downQueue: string[] = [selectedId];

  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    const callees = outgoingCalls.get(curr) || [];
    for (const callee of callees) {
      downstreamEdgeKeys.add(`${curr}→${callee}`);
      if (!visitedDownstream.has(callee)) {
        visitedDownstream.add(callee);
        const calleeNode = nodeById.get(callee);
        if (calleeNode) downstreamCallees.push(calleeNode);
        downQueue.push(callee);
      }
    }
  }

  // 3. Unique files affected in blast zone
  const affectedFilesSet = new Set<string>();
  if (selectedNode.metadata.file_path) {
    affectedFilesSet.add(selectedNode.metadata.file_path);
  }
  for (const n of upstreamCallers) {
    if (n.metadata.file_path) affectedFilesSet.add(n.metadata.file_path);
  }
  for (const n of downstreamCallees) {
    if (n.metadata.file_path) affectedFilesSet.add(n.metadata.file_path);
  }
  const affectedFiles = Array.from(affectedFilesSet);

  // 4. Quantitative Risk Score (0 - 100)
  const upstreamCount = upstreamCallers.length;
  const downstreamCount = downstreamCallees.length;
  // External files beyond the symbol's own file
  const externalFiles = Math.max(0, affectedFiles.length - 1);
  const isInCycle = cycleNodeIds.has(selectedId);

  // Coupling formula: Afferent (callers) weighed highest (14pts), Efferent (callees: 4pts),
  // Cross-file boundary crossing (12pts), Circular dependency penalty (25pts)
  const rawScore = (upstreamCount * 14) + (downstreamCount * 4) + (externalFiles * 12) + (isInCycle ? 25 : 0);
  const riskScore = Math.min(100, Math.max(5, rawScore));

  let riskLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL" = "LOW";
  if (riskScore >= 80) riskLevel = "CRITICAL";
  else if (riskScore >= 55) riskLevel = "HIGH";
  else if (riskScore >= 25) riskLevel = "MODERATE";

  return {
    selectedNode,
    upstreamCallers,
    downstreamCallees,
    upstreamEdgeKeys,
    downstreamEdgeKeys,
    affectedFiles,
    riskScore,
    riskLevel,
    isInCycle,
  };
}
