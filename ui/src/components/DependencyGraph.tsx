import { useState, useRef, useEffect, useMemo } from "react";
import CytoscapeComponent from "react-cytoscapejs";
import cytoscape from "cytoscape";
// @ts-ignore — no bundled types for fcose
import fcose from "cytoscape-fcose";
import type { IRGraph, IRNode } from "../types";
import {
  findCycles,
  computeBlastRadius,
  type BlastRadiusResult,
  type CycleDetectionResult,
} from "./graphAnalysis";

if (!(cytoscape as any)._fcoseRegistered) {
  cytoscape.use(fcose);
  (cytoscape as any)._fcoseRegistered = true;
}

const SOURCE_EXTS = /\.(py|java|go|rs|rb|c|h|ts|js|cpp|cs)$/i;

const isSourceModule = (n: IRNode): boolean => {
  const nt = n.node_type as any;
  if (!("Module" in nt)) return true;
  return SOURCE_EXTS.test(nt.Module?.file_path ?? "");
};

const basename = (p: string) => p.split(/[/\\]/).pop() ?? p;

const getLabel = (n: IRNode): string => {
  const nt = n.node_type as any;
  if ("Module"      in nt) return basename(nt.Module?.file_path ?? "");
  if ("Class"       in nt) return nt.Class?.name       || "(unnamed)";
  if ("Function"    in nt) return nt.Function?.name    || "(unnamed)";
  if ("Interface"   in nt) return nt.Interface?.name   || "(unnamed)";
  if ("Enum"        in nt) return nt.Enum?.name        || "(unnamed)";
  if ("Variable"    in nt) return nt.Variable?.name    || "(var)";
  if ("Lambda"      in nt) return "λ";
  if ("ControlFlow" in nt) return nt.ControlFlow?.control_type || "flow";
  return "?";
};

const getKind = (n: IRNode): string => {
  if ("Module"    in n.node_type) return "Module";
  if ("Class"     in n.node_type) return "Class";
  if ("Function"  in n.node_type) return "Function";
  if ("Interface" in n.node_type) return "Interface";
  if ("Enum"      in n.node_type) return "Enum";
  return "Unknown"; // Variable, Lambda, ControlFlow → base small dot, no label
};

export default function DependencyGraph({ ir }: { ir: IRGraph }) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showCycles, setShowCycles] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [chatToast, setChatToast] = useState<string | null>(null);

  const cyRef = useRef<cytoscape.Core | null>(null);
  const [cyInstance, setCyInstance] = useState<cytoscape.Core | null>(null);

  const moduleNodes = useMemo(() => ir.nodes.filter(isSourceModule).filter(n => "Module" in n.node_type), [ir.nodes]);
  const otherNodes  = useMemo(() => ir.nodes.filter(n => !("Module" in n.node_type)), [ir.nodes]);

  // file_path → module node id
  const fileToModuleId = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of moduleNodes) {
      const fp = (m.node_type as any).Module?.file_path ?? "";
      map.set(fp, m.id);
    }
    return map;
  }, [moduleNodes]);

  const nodeById = useMemo(() => new Map([...moduleNodes, ...otherNodes].map(n => [n.id, n])), [moduleNodes, otherNodes]);
  const allNodeIds = useMemo(() => new Set([...moduleNodes, ...otherNodes].map(n => n.id)), [moduleNodes, otherNodes]);

  // Build call adjacency maps for analysis
  const { outgoingCalls, incomingCalls } = useMemo(() => {
    const outMap = new Map<string, string[]>();
    const inMap = new Map<string, string[]>();

    for (const e of ir.edges) {
      if (allNodeIds.has(e.from) && allNodeIds.has(e.to)) {
        const isCall = typeof e.edge_type === "object" && e.edge_type !== null && "Calls" in (e.edge_type as object);
        if (isCall) {
          if (!outMap.has(e.from)) outMap.set(e.from, []);
          outMap.get(e.from)!.push(e.to);

          if (!inMap.has(e.to)) inMap.set(e.to, []);
          inMap.get(e.to)!.push(e.from);
        }
      }
    }
    return { outgoingCalls: outMap, incomingCalls: inMap };
  }, [ir.edges, allNodeIds]);

  // Detect circular dependency cycles in call graph
  const cycleDetection: CycleDetectionResult = useMemo(() => {
    const nodeIds = [...moduleNodes, ...otherNodes].map(n => n.id);
    return findCycles(nodeIds, outgoingCalls);
  }, [moduleNodes, otherNodes, outgoingCalls]);

  // Compute blast radius for currently selected node
  const blastRadius: BlastRadiusResult | null = useMemo(() => {
    if (!selectedNodeId) return null;
    return computeBlastRadius(
      selectedNodeId,
      nodeById,
      outgoingCalls,
      incomingCalls,
      cycleDetection.cycleNodeIds
    );
  }, [selectedNodeId, nodeById, outgoingCalls, incomingCalls, cycleDetection]);

  // Module nodes → compound containers
  const moduleElements = useMemo(() => moduleNodes.map(n => ({
    data: { id: n.id, label: getLabel(n), kind: "Module" }
  })), [moduleNodes]);

  // Class / Function nodes → nested inside their file's container
  const childElements = useMemo(() => otherNodes.map(n => {
    const parentId = fileToModuleId.get(n.metadata.file_path);
    return {
      data: {
        id: n.id,
        label: getLabel(n),
        kind: getKind(n),
        ...(parentId ? { parent: parentId } : {}),
      }
    };
  }), [otherNodes, fileToModuleId]);

  // HasMember edges — pink dashed lines inside boxes
  const memberEdges = useMemo(() => ir.edges
    .filter(e => allNodeIds.has(e.from) && allNodeIds.has(e.to))
    .filter(e => e.edge_type === "HasMember" || (typeof e.edge_type === "object" && e.edge_type !== null && "HasMember" in (e.edge_type as object)))
    .map((e, i) => ({
      data: { id: `member-${i}`, source: e.from, target: e.to, kind: "HasMember" }
    })), [ir.edges, allNodeIds]);

  // All Calls edges drawn as direct function→function arrows
  const callEdges = useMemo(() => {
    const seen = new Set<string>();
    return ir.edges
      .filter(e => allNodeIds.has(e.from) && allNodeIds.has(e.to))
      .filter(e => typeof e.edge_type === "object" && e.edge_type !== null && "Calls" in (e.edge_type as object))
      .filter(e => {
        const key = `${e.from}→${e.to}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((e, i) => {
        const toNode  = nodeById.get(e.to);
        const fromNode = nodeById.get(e.from);
        const crossFile = fromNode && toNode &&
          fromNode.metadata.file_path !== toNode.metadata.file_path;
        return {
          data: {
            id: `call-${i}`,
            source: e.from,
            target: e.to,
            kind: crossFile ? "InterCall" : "IntraCall",
            label: toNode ? getLabel(toNode) : "",
          }
        };
      });
  }, [ir.edges, allNodeIds, nodeById]);

  // Synchronize highlights on Cytoscape elements
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    cy.batch(() => {
      // Clear previous classes
      cy.elements().removeClass(
        "blast-center blast-upstream blast-downstream blast-edge-upstream blast-edge-downstream blast-dimmed cycle-participant cycle-edge"
      );

      // Cycle highlighting
      if (showCycles) {
        cycleDetection.cycleNodeIds.forEach(id => {
          cy.$id(id).addClass("cycle-participant");
        });
        cy.edges().forEach(edge => {
          const key = `${edge.data("source")}→${edge.data("target")}`;
          if (cycleDetection.cycleEdgeKeys.has(key)) {
            edge.addClass("cycle-edge");
          } else if (!blastRadius && edge.data("kind") !== "HasMember") {
            edge.addClass("blast-dimmed");
          }
        });

        // Dim non-cycle nodes for maximum spotlight contrast if blast radius is not active
        if (!blastRadius) {
          cy.nodes().forEach(node => {
            const id = node.id();
            const kind = node.data("kind");
            if (kind !== "Module" && !cycleDetection.cycleNodeIds.has(id)) {
              node.addClass("blast-dimmed");
            }
          });
        }
      }

      // Blast Radius highlighting
      if (blastRadius) {
        const centerId = blastRadius.selectedNode.id;
        const upstreamIds = new Set(blastRadius.upstreamCallers.map(n => n.id));
        const downstreamIds = new Set(blastRadius.downstreamCallees.map(n => n.id));

        cy.$id(centerId).addClass("blast-center");
        upstreamIds.forEach(id => cy.$id(id).addClass("blast-upstream"));
        downstreamIds.forEach(id => cy.$id(id).addClass("blast-downstream"));

        cy.edges().forEach(edge => {
          const key = `${edge.data("source")}→${edge.data("target")}`;
          if (blastRadius.upstreamEdgeKeys.has(key)) {
            edge.addClass("blast-edge-upstream");
          } else if (blastRadius.downstreamEdgeKeys.has(key)) {
            edge.addClass("blast-edge-downstream");
          } else if (edge.data("kind") !== "HasMember") {
            edge.addClass("blast-dimmed");
          }
        });

        cy.nodes().forEach(node => {
          const id = node.id();
          const kind = node.data("kind");
          if (
            kind !== "Module" &&
            id !== centerId &&
            !upstreamIds.has(id) &&
            !downstreamIds.has(id)
          ) {
            node.addClass("blast-dimmed");
          }
        });
      }
    });
  }, [blastRadius, showCycles, cycleDetection]);

  // Tap handlers on nodes & background
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    const handleTapNode = (evt: any) => {
      const target = evt.target;
      if (target && target.isNode && target.isNode()) {
        const kind = target.data("kind");
        if (kind === "Module") {
          return;
        }
        setSelectedNodeId(target.id());
      }
    };

    const handleTapBg = (evt: any) => {
      if (evt.target === cy) {
        setSelectedNodeId(null);
      }
    };

    cy.on("tap", "node", handleTapNode);
    cy.on("tap", handleTapBg);

    return () => {
      cy.off("tap", "node", handleTapNode);
      cy.off("tap", handleTapBg);
    };
  }, [cyInstance]);

  // Handle graph expand / collapse camera refit
  useEffect(() => {
    const timer = setTimeout(() => {
      if (cyRef.current) {
        cyRef.current.resize();
        cyRef.current.fit(undefined, 40);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [isExpanded]);

  const focusElement = (id: string, targetZoom: number = 1.4) => {
    const cy = cyRef.current;
    if (!cy) return;
    const ele = cy.$id(id);
    if (ele.length === 0) return;

    const pos = ele.position();
    const panX = (cy.width() / 2) - (pos.x * targetZoom);
    const panY = (cy.height() / 2) - (pos.y * targetZoom);

    cy.stop();
    cy.animate({
      pan: { x: panX, y: panY },
      zoom: targetZoom,
      duration: 450,
      easing: "ease-out",
    } as any);
  };

  const selectNodeById = (id: string) => {
    setSelectedNodeId(id);
    setIsSearchOpen(false);
    setSearchQuery("");
    // Automatically center and zoom immediately onto the selected symbol!
    setTimeout(() => {
      focusElement(id, 1.4);
    }, 40);
  };

  const handleCenterNode = () => {
    if (!selectedNodeId) return;
    focusElement(selectedNodeId, 1.6);
  };

  const handleAskChatbot = () => {
    if (!blastRadius) return;
    const label = getLabel(blastRadius.selectedNode);
    const file = basename(blastRadius.selectedNode.metadata.file_path);
    const query = `What is the blast radius and architectural risk if I modify ${label} in ${file}?`;
    window.dispatchEvent(new CustomEvent("polycode:ask-chat", { detail: { query } }));
    setChatToast("Question sent to GraphRAG Chatbot!");
    setTimeout(() => setChatToast(null), 3500);
  };

  // Listen for Chat-to-Graph & Cross-Component Spotlight events
  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<{ name: string }>;
      const rawTarget = customEvent.detail?.name?.trim();
      if (!rawTarget) return;

      // Clean punctuation: quotes, backticks, brackets, parens, trailing colons
      let cleanTarget = rawTarget.trim().replace(/^[\`\'\"\(\)\[\]\{\}]+|[\`\'\"\(\)\[\]\{\}\;\,]+$/g, "");
      if (cleanTarget.includes(":") && !cleanTarget.startsWith("http")) {
        cleanTarget = cleanTarget.split(":")[0].trim();
      }
      cleanTarget = cleanTarget.toLowerCase();
      if (!cleanTarget) return;

      // 1. Try finding a function or class first (exact match)
      let matched = otherNodes.find(n => getLabel(n).toLowerCase() === cleanTarget);

      // 2. Try finding a module / file container (exact filename or basename)
      if (!matched) {
        matched = moduleNodes.find(n => {
          const lbl = getLabel(n).toLowerCase();
          const fp = ((n.node_type as any).Module?.file_path ?? "").toLowerCase();
          return lbl === cleanTarget || fp.endsWith(cleanTarget) || lbl.includes(cleanTarget);
        });
      }

      // 3. Fallback: contains or prefix match on function/class
      if (!matched) {
        matched = otherNodes.find(n => {
          const lbl = getLabel(n).toLowerCase();
          return lbl.includes(cleanTarget) || cleanTarget.includes(lbl);
        });
      }

      // 4. Token-based stem match (e.g. "cleanup_temp" -> matches "cleanup", "remove_item" -> "remove")
      if (!matched) {
        const tokens = cleanTarget.split(/[_.\-\s]+/).filter(t => t.length >= 3);
        for (const token of tokens) {
          matched =
            otherNodes.find(n => getLabel(n).toLowerCase() === token) ||
            otherNodes.find(n => getLabel(n).toLowerCase().startsWith(token));
          if (matched) break;
        }
      }

      // 5. File stem match (e.g. "p_manager.c" -> matches "manager.go", "manager.rs")
      if (!matched) {
        const fileBase = cleanTarget.replace(/\.[a-z0-9]+$/i, "");
        const tokens = fileBase.split(/[_.\-\s]+/).filter(t => t.length >= 3);
        for (const token of tokens) {
          matched = moduleNodes.find(n => {
            const lbl = getLabel(n).toLowerCase();
            return lbl.includes(token);
          });
          if (matched) break;
        }
      }

      if (matched) {
        const isModule = "Module" in matched.node_type;
        const cy = cyRef.current;

        // Smoothly scroll the page to the Dependency Graph canvas
        const graphEl = document.getElementById("dependency-graph-section");
        if (graphEl) {
          graphEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }

        if (isModule) {
          // If it's a file / module container box, zoom & fit that entire file box
          setSelectedNodeId(null);
          if (cy) {
            const ele = cy.$id(matched.id);
            if (ele.length > 0) {
              cy.stop();
              cy.animate({
                fit: { eles: ele, padding: 60 },
                duration: 500,
                easing: "ease-out",
              } as any);
              ele.addClass("spotlight-active");
              setTimeout(() => {
                ele.removeClass("spotlight-active");
              }, 3500);
            }
          }
          const fileName = getLabel(matched);
          setChatToast(`Spotlight: Focused on File "${fileName}"`);
          setTimeout(() => setChatToast(null), 4000);
        } else {
          // Function or Class node
          setSelectedNodeId(matched.id);

          setTimeout(() => {
            focusElement(matched.id, 1.8);
          }, 80);

          if (cy) {
            const ele = cy.$id(matched.id);
            ele.addClass("spotlight-active");
            setTimeout(() => {
              ele.removeClass("spotlight-active");
            }, 3500);
          }

          const matchedName = getLabel(matched);
          const matchedKind = getKind(matched);
          const file = basename(matched.metadata?.file_path || "");
          const isFuzzy = matchedName.toLowerCase() !== cleanTarget;
          setChatToast(
            isFuzzy
              ? `Spotlight: Matched ${matchedKind} "${matchedName}" (closest to "${rawTarget}")`
              : `Spotlight: Focused on ${matchedKind} "${matchedName}" ${file ? `(${file})` : ""}`
          );
          setTimeout(() => setChatToast(null), 4000);
        }
      } else {
        setChatToast(`Symbol "${rawTarget}" not found in current architecture graph.`);
        setTimeout(() => setChatToast(null), 3000);
      }
    };

    window.addEventListener("polycode:spotlight-node", handler);
    return () => window.removeEventListener("polycode:spotlight-node", handler);
  }, [otherNodes, moduleNodes]);

  const handleResetView = () => {
    setSelectedNodeId(null);
    const cy = cyRef.current || cyInstance;
    if (cy) {
      cy.stop();
      try {
        const l = cy.layout({
          ...layout,
          fit: true,
          padding: 40,
        } as any);
        l.run();
      } catch {
        cy.animate({
          fit: { padding: 40 },
          duration: 400,
          easing: "ease-out",
        } as any);
      }
    }
  };

  const handleExportPNG = () => {
    const cy = cyRef.current;
    if (!cy) return;
    const png = cy.png({ full: true, scale: 2, bg: "#0e1a26" });
    const a = document.createElement("a");
    a.href = png;
    a.download = `polycode_architecture_graph_${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setChatToast("High-resolution graph PNG exported!");
    setTimeout(() => setChatToast(null), 3500);
  };

  // Search matches
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return otherNodes.filter(n => {
      const label = getLabel(n).toLowerCase();
      const file = basename(n.metadata.file_path).toLowerCase();
      return label.includes(q) || file.includes(q);
    }).slice(0, 8);
  }, [searchQuery, otherNodes]);

  const stylesheet = useMemo(() => [
    // ── Base ────────────────────────────────────────────────────────────────
    {
      selector: "node",
      style: {
        label: "",
        shape: "ellipse",
        "background-color": "#3d5166",
        "border-width": 1,
        "border-color": "#507090",
        width: 10,
        height: 10,
      }
    },

    // ── Module: dashed container box ─────────────────────────────────────────
    {
      selector: 'node[kind = "Module"]',
      style: {
        shape: "roundrectangle",
        label: "data(label)",
        "font-size": "11px",
        "font-family": "ui-monospace, 'Cascadia Code', monospace",
        "font-weight": "600",
        "text-valign": "top",
        "text-halign": "center",
        "text-margin-y": 6,
        color: "#D5B893",
        "text-background-color": "#0e1520",
        "text-background-opacity": 0.85,
        "text-background-shape": "roundrectangle",
        "text-background-padding": "3px",
        "background-color": "#0e1a26",
        "background-opacity": 0.5,
        "border-style": "dashed",
        "border-color": "#D5B893",
        "border-width": 1.5,
        "border-opacity": 0.8,
        padding: "20px",
      }
    },

    // ── Class nodes ──────────────────────────────────────────────────────────
    {
      selector: 'node[kind = "Class"]',
      style: {
        shape: "roundrectangle",
        label: "data(label)",
        "font-size": "10px",
        "font-family": "ui-monospace, 'Cascadia Code', monospace",
        "text-valign": "center",
        "text-halign": "center",
        color: "#0e1520",
        "background-color": "#7aaed4",
        "border-width": 0,
        width: "label",
        height: "label",
        padding: "6px",
      }
    },

    // ── Interface nodes ──────────────────────────────────────────────────────
    {
      selector: 'node[kind = "Interface"]',
      style: {
        shape: "roundrectangle",
        label: "data(label)",
        "font-size": "10px",
        "font-family": "ui-monospace, 'Cascadia Code', monospace",
        "text-valign": "center",
        "text-halign": "center",
        color: "#0e1520",
        "background-color": "#6abfb8",
        "border-width": 0,
        width: "label",
        height: "label",
        padding: "6px",
      }
    },

    // ── Enum nodes ───────────────────────────────────────────────────────────
    {
      selector: 'node[kind = "Enum"]',
      style: {
        shape: "roundrectangle",
        label: "data(label)",
        "font-size": "10px",
        "font-family": "ui-monospace, 'Cascadia Code', monospace",
        "text-valign": "center",
        "text-halign": "center",
        color: "#0e1520",
        "background-color": "#c9a260",
        "border-width": 0,
        width: "label",
        height: "label",
        padding: "6px",
      }
    },

    // ── Function dots ────────────────────────────────────────────────────────
    {
      selector: 'node[kind = "Function"]',
      style: {
        shape: "ellipse",
        label: "",
        "background-color": "#a3536b",
        "border-width": 1,
        "border-color": "#c46a82",
        width: 9,
        height: 9,
      }
    },

    // ── HasMember: pink dashed lines inside a box ────────────────────────────
    {
      selector: 'edge[kind = "HasMember"]',
      style: {
        "line-color": "#a3536b",
        "line-style": "dashed",
        "line-dash-pattern": [6, 4],
        "target-arrow-shape": "none",
        "curve-style": "bezier",
        width: 1.8,
        opacity: 0.6,
      }
    },

    // ── Intra-file calls ──────────────────────────────────────────────────────
    {
      selector: 'edge[kind = "IntraCall"]',
      style: {
        "line-color": "#c9a870",
        "target-arrow-color": "#c9a870",
        "target-arrow-shape": "triangle",
        "arrow-scale": 1.1,
        "curve-style": "bezier",
        width: 1.2,
        opacity: 0.7,
      }
    },
    {
      selector: 'edge[kind = "IntraCall"]:selected',
      style: {
        label: "data(label)",
        "font-size": "10px",
        "font-family": "ui-monospace, 'Cascadia Code', monospace",
        color: "#c9a870",
        "text-background-color": "#0e1520",
        "text-background-opacity": 0.9,
        "text-background-shape": "roundrectangle",
        "text-background-padding": "3px",
        "text-rotation": "autorotate",
        width: 2,
        opacity: 1,
      }
    },

    // ── Inter-file calls ──────────────────────────────────────────────────────
    {
      selector: 'edge[kind = "InterCall"]',
      style: {
        label: "data(label)",
        "font-size": "9px",
        "font-family": "ui-monospace, 'Cascadia Code', monospace",
        color: "#e8c87a",
        "text-background-color": "#0e1520",
        "text-background-opacity": 0.88,
        "text-background-shape": "roundrectangle",
        "text-background-padding": "3px",
        "text-rotation": "autorotate",
        "line-color": "#e8c87a",
        "target-arrow-color": "#e8c87a",
        "target-arrow-shape": "triangle",
        "arrow-scale": 1.3,
        "curve-style": "bezier",
        width: 2,
        opacity: 0.9,
      }
    },
    {
      selector: 'edge[kind = "InterCall"]:selected',
      style: {
        width: 3,
        opacity: 1,
        "line-color": "#ffd97a",
        "target-arrow-color": "#ffd97a",
        color: "#ffd97a",
      }
    },

    // ── Blast Radius Center (Selected Node) ──────────────────────────────────
    // Spotlight Focus (Chat-to-Graph)
        // Module spotlight style
    {
      selector: 'node[kind = "Module"].spotlight-active',
      style: {
        "border-color": "#fbbf24",
        "border-width": 3.5,
        "border-style": "solid",
        "border-opacity": 1,
        color: "#fef08a",
        "text-background-color": "#78350f",
        "text-background-opacity": 0.95,
      }
    },
{
      selector: "node.spotlight-active",
      style: {
        "border-color": "#fbbf24",
        "border-width": 5,
        "border-style": "solid",
        label: "data(label)",
        color: "#fef08a",
        "font-size": "13px",
        "font-weight": "bold",
        "text-background-color": "#78350f",
        "text-background-opacity": 0.95,
        "text-background-shape": "roundrectangle",
        "text-background-padding": "5px",
        "background-color": "#eab308",
        width: 18,
        height: 18,
        "z-index": 1000,
      }
    },
    {
      selector: "node.blast-center",
      style: {
        "border-color": "#38bdf8",
        "border-width": 3.5,
        "border-style": "solid",
        label: "data(label)",
        color: "#38bdf8",
        "font-size": "12px",
        "font-weight": "bold",
        "text-background-color": "#072b42",
        "text-background-opacity": 0.95,
        "text-background-shape": "roundrectangle",
        "text-background-padding": "4px",
        "text-valign": "top",
        "text-margin-y": -8,
        "background-color": "#0284c7",
        width: 14,
        height: 14,
        "z-index": 999,
      }
    },

    // ── Blast Radius: Upstream Callers (Breakage Impact) ─────────────────────
    {
      selector: "node.blast-upstream",
      style: {
        "border-color": "#f97316",
        "border-width": 3,
        "border-style": "solid",
        label: "data(label)",
        color: "#fdba74",
        "font-size": "11px",
        "font-weight": "600",
        "text-background-color": "#431407",
        "text-background-opacity": 0.92,
        "text-background-shape": "roundrectangle",
        "text-background-padding": "3px",
        "text-valign": "bottom",
        "text-margin-y": 6,
        "background-color": "#ea580c",
        width: 12,
        height: 12,
        "z-index": 900,
      }
    },

    // ── Blast Radius: Downstream Callees (Dependencies) ─────────────────────
    {
      selector: "node.blast-downstream",
      style: {
        "border-color": "#10b981",
        "border-width": 2.5,
        "border-style": "solid",
        label: "data(label)",
        color: "#6ee7b7",
        "font-size": "10px",
        "text-background-color": "#064e3b",
        "text-background-opacity": 0.92,
        "text-background-shape": "roundrectangle",
        "text-background-padding": "3px",
        "text-valign": "bottom",
        "text-margin-y": 6,
        "background-color": "#059669",
        width: 11,
        height: 11,
        "z-index": 850,
      }
    },

    // ── Blast Edges ──────────────────────────────────────────────────────────
    {
      selector: "edge.blast-edge-upstream",
      style: {
        "line-color": "#f97316",
        "target-arrow-color": "#f97316",
        "target-arrow-shape": "triangle",
        width: 3.2,
        opacity: 1,
        "z-index": 900,
      }
    },
    {
      selector: "edge.blast-edge-downstream",
      style: {
        "line-color": "#10b981",
        "target-arrow-color": "#10b981",
        "target-arrow-shape": "triangle",
        width: 2.5,
        opacity: 0.95,
        "z-index": 850,
      }
    },

    // ── Dimmed Elements ──────────────────────────────────────────────────────
    {
      selector: "node.blast-dimmed",
      style: {
        opacity: 0.12,
      }
    },
    {
      selector: "edge.blast-dimmed",
      style: {
        opacity: 0.05,
      }
    },

    // ── Circular Dependency Cycle Highlights ─────────────────────────────────
    {
      selector: "node.cycle-participant",
      style: {
        "border-color": "#ef4444",
        "border-width": 3,
        "border-style": "dashed",
        "border-opacity": 1,
        "background-color": "#dc2626",
        "z-index": 950,
      }
    },
    {
      selector: "edge.cycle-edge",
      style: {
        "line-color": "#ef4444",
        "target-arrow-color": "#ef4444",
        "target-arrow-shape": "triangle",
        "line-style": "dashed",
        "line-dash-pattern": [6, 3],
        width: 3.5,
        opacity: 1,
        "z-index": 950,
      }
    },

    // ── Selected / Hover ─────────────────────────────────────────────────────
    {
      selector: "node:active",
      style: { "overlay-opacity": 0.08 }
    },
  ], []);

  const layout = useMemo(() => ({
    name: "fcose",
    animate: false,
    quality: "default",
    randomize: false,
    nodeSeparation: 80,
    idealEdgeLength: (edge: any) => edge.data("kind") === "InterCall" ? 200 : 80,
    edgeElasticity: (edge: any) => edge.data("kind") === "InterCall" ? 0.6 : 0.35,
    nodeRepulsion: () => 8000,
    gravity: 0.25,
    gravityRange: 3.8,
    gravityCompound: 1.0,
    gravityRangeCompound: 1.5,
    numIter: 2500,
    tile: true,
    tilingPaddingVertical: 10,
    tilingPaddingHorizontal: 10,
    fit: true,
    padding: 40,
  }), []);

  const elements = useMemo(() => [
    ...moduleElements,
    ...childElements,
    ...memberEdges,
    ...callEdges,
  ], [moduleElements, childElements, memberEdges, callEdges]);

  // Stable key identifying dataset - triggers clean canvas layout when loading audits
  const graphKey = useMemo(() => {
    const fileIds = moduleNodes.map(m => m.id).sort().slice(0, 3).join("_");
    return `graph_${moduleNodes.length}_${otherNodes.length}_${fileIds}`;
  }, [moduleNodes, otherNodes.length]);

  // Re-run layout and fit camera whenever elements change (e.g. loading an audit snapshot)
  useEffect(() => {
    const cy = cyRef.current || cyInstance;
    if (!cy || elements.length === 0) return;

    const timer = setTimeout(() => {
      try {
        cy.stop();
        const l = cy.layout({
          ...layout,
          fit: true,
          padding: 40,
        } as any);
        l.run();
      } catch (err) {
        console.warn("Cytoscape layout error:", err);
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [cyInstance, elements, layout]);

  const fnCount    = otherNodes.filter(n => "Function" in n.node_type).length;
  const classCount = otherNodes.filter(n => "Class"    in n.node_type).length;

  // Color helper for risk score
  const getRiskColor = (level: string) => {
    switch (level) {
      case "CRITICAL": return "#ef4444";
      case "HIGH": return "#f97316";
      case "MODERATE": return "#f59e0b";
      default: return "#10b981";
    }
  };

  return (
    <div id="dependency-graph-section" className={`graph-container ${isExpanded ? "expanded" : ""}`}>
      {/* Toast Alert */}
      {chatToast && (
        <div className="graph-toast">
          <span>💬 {chatToast}</span>
        </div>
      )}

      {/* Top Legend and Controls Toolbar */}
      <div className="graph-legend">
        <div className="legend-items">
          <span className="legend-module">⬚ File ({moduleNodes.length})</span>
          <span className="legend-class">■ Class ({classCount})</span>
          <span className="legend-fn" style={{ color: "#a3536b" }}>● Fn ({fnCount})</span>
          <span className="legend-member">- - Member ({memberEdges.length})</span>
          <span className="legend-calls" style={{ color: "#e8c87a" }}>→ Calls ({callEdges.length})</span>
        </div>

        <div className="graph-toolbar">
          {/* Symbol Search Bar */}
          <div className="graph-search-box">
            <input
              type="text"
              placeholder="🔍 Search symbol..."
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onFocus={() => setIsSearchOpen(true)}
              className="graph-search-input"
            />
            {isSearchOpen && searchResults.length > 0 && (
              <div className="graph-search-dropdown">
                {searchResults.map(n => {
                  const label = getLabel(n);
                  const kind = getKind(n);
                  const file = basename(n.metadata.file_path);
                  return (
                    <button
                      key={n.id}
                      onClick={() => selectNodeById(n.id)}
                      className="graph-search-item"
                    >
                      <span className="search-kind">{kind}</span>
                      <strong className="search-name">{label}</strong>
                      <span className="search-file">{file}:{n.metadata.line_number}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cycle Highlighting Toggle */}
          <button
            onClick={() => {
              setShowCycles(prev => {
                const next = !prev;
                if (next) {
                  setChatToast(`Spotlighting ${cycleDetection.cycles.length} circular dependency cycles! Unrelated code dimmed.`);
                  setTimeout(() => setChatToast(null), 4000);
                } else {
                  setChatToast(null);
                }
                return next;
              });
            }}
            className={`graph-btn ${showCycles ? "active-cycle" : ""}`}
            title="Toggle Circular Dependency Highlighting"
          >
            🔄 Cycles ({cycleDetection.cycles.length})
          </button>

          {/* Reset View Button */}
          <button
            onClick={handleResetView}
            className="graph-btn"
            title="Reset Camera & Center Entire Graph"
          >
            ↺ Reset View
          </button>

          {/* Export PNG */}
          <button
            onClick={handleExportPNG}
            className="graph-btn"
            title="Download High-Resolution Graph PNG"
          >
            📷 PNG
          </button>

          {/* Fullscreen Expand */}
          <button
            onClick={() => setIsExpanded(prev => !prev)}
            className="graph-btn expand-btn"
            title={isExpanded ? "Exit Fullscreen" : "Fullscreen Graph View"}
          >
            {isExpanded ? "🗗 Exit" : "⛶ Expand"}
          </button>
        </div>
      </div>

      {/* Floating Node Inspector & Risk HUD */}
      {blastRadius && (
        <div className="graph-hud">
          <div className="hud-header">
            <div className="hud-title-wrap">
              <span className="hud-badge">{getKind(blastRadius.selectedNode)}</span>
              <h4 className="hud-symbol-name">{getLabel(blastRadius.selectedNode)}</h4>
            </div>
            <button
              className="hud-close-btn"
              onClick={() => setSelectedNodeId(null)}
              title="Close Inspector"
            >
              ✕
            </button>
          </div>

          <div className="hud-file-info">
            <code>{basename(blastRadius.selectedNode.metadata.file_path)}:{blastRadius.selectedNode.metadata.line_number}</code>
          </div>

          {/* Dynamic Risk Gauge Section */}
          <div className="hud-risk-section">
            <div className="hud-risk-meta">
              <span className="hud-risk-title">Architectural Blast Risk</span>
              <span
                className="hud-risk-badge"
                style={{
                  backgroundColor: `${getRiskColor(blastRadius.riskLevel)}22`,
                  color: getRiskColor(blastRadius.riskLevel),
                  borderColor: getRiskColor(blastRadius.riskLevel),
                }}
              >
                {blastRadius.riskLevel} ({blastRadius.riskScore}/100)
              </span>
            </div>

            <div className="hud-meter-track">
              <div
                className="hud-meter-fill"
                style={{
                  width: `${blastRadius.riskScore}%`,
                  backgroundColor: getRiskColor(blastRadius.riskLevel),
                }}
              />
            </div>
          </div>

          {/* Blast Zone Metrics Grid */}
          <div className="hud-metrics-grid">
            <div className="hud-metric-card">
              <span className="metric-num" style={{ color: "#f97316" }}>
                {blastRadius.upstreamCallers.length}
              </span>
              <span className="metric-label">🚨 Callers At Risk</span>
            </div>
            <div className="hud-metric-card">
              <span className="metric-num" style={{ color: "#10b981" }}>
                {blastRadius.downstreamCallees.length}
              </span>
              <span className="metric-label">🔗 Dependencies</span>
            </div>
            <div className="hud-metric-card">
              <span className="metric-num" style={{ color: "#38bdf8" }}>
                {blastRadius.affectedFiles.length}
              </span>
              <span className="metric-label">📁 Files Impacted</span>
            </div>
            <div className="hud-metric-card">
              <span className="metric-num" style={{ color: blastRadius.isInCycle ? "#ef4444" : "#617891" }}>
                {blastRadius.isInCycle ? "YES" : "NO"}
              </span>
              <span className="metric-label">🔄 Cyclic Loop</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="hud-actions">
            <button
              className="hud-btn hud-btn-chat"
              onClick={handleAskChatbot}
              title="Send blast query to GraphRAG Chatbot"
            >
              💬 Ask Chatbot
            </button>
            <button
              className="hud-btn hud-btn-focus"
              onClick={handleCenterNode}
              title="Focus camera on this node"
            >
              🎯 Focus
            </button>
          </div>
        </div>
      )}

      {/* Main Cytoscape Canvas */}
      <CytoscapeComponent
        key={graphKey}
        elements={elements}
        layout={layout as any}
        stylesheet={stylesheet as any}
        style={{ width: "100%", height: "calc(100% - 36px)" }}
        wheelSensitivity={0.25}
        minZoom={0.1}
        maxZoom={4}
        cy={(cy: cytoscape.Core) => {
          cyRef.current = cy;
          setCyInstance(cy);
        }}
      />
    </div>
  );
}
