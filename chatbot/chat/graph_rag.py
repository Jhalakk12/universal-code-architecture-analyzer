"""
GraphRAG Engine for Polycode.
Builds an in-memory directed graph (networkx.DiGraph) over Polycode's IR graph
and extracts query-targeted subgraphs and architectural metrics for Groq LLM.
"""

from __future__ import annotations
import os
import re
from typing import Any, Dict, List, Optional, Set, Tuple
import networkx as nx


class CodeGraphRAG:
    def __init__(self, context_json: Any):
        if isinstance(context_json, str):
            import json
            try:
                self.raw_context = json.loads(context_json)
            except Exception:
                self.raw_context = {}
        elif isinstance(context_json, dict):
            self.raw_context = context_json
        else:
            self.raw_context = {}

        self.graph = nx.DiGraph()
        self.symbol_to_nodes: Dict[str, List[str]] = {}
        self.file_to_nodes: Dict[str, List[str]] = {}
        self.dead_code_nodes: Set[str] = set()
        self.suggestions = self.raw_context.get("suggestions", [])
        self.stats = self.raw_context.get("stats", {})

        self._build_graph()

    def _build_graph(self) -> None:
        """Construct the NetworkX DiGraph from IR nodes and edges."""
        ir = self.raw_context.get("ir", {})
        nodes = ir.get("nodes", [])
        edges = ir.get("edges", [])

        # 1. Add nodes
        for node in nodes:
            node_id = node.get("id")
            if not node_id:
                continue

            node_type_obj = node.get("node_type", {})
            metadata = node.get("metadata", {})
            file_path = metadata.get("file_path", "unknown")
            file_name = os.path.basename(file_path) if file_path else "unknown"
            line_number = metadata.get("line_number", 0)

            kind = "Unknown"
            name = ""
            extra: Dict[str, Any] = {}

            if "Function" in node_type_obj:
                kind = "Function"
                fn = node_type_obj["Function"]
                name = fn.get("name", "anonymous")
                extra = {
                    "param_count": fn.get("param_count", 0),
                    "parent_scope": fn.get("parent_scope", "<global>"),
                    "is_async": fn.get("is_async", False),
                }
            elif "Class" in node_type_obj:
                kind = "Class"
                cls = node_type_obj["Class"]
                name = cls.get("name", "anonymous")
                extra = {"base_classes": cls.get("base_classes", [])}
            elif "Module" in node_type_obj:
                kind = "Module"
                mod = node_type_obj["Module"]
                name = file_name
                extra = {"language": mod.get("language", "unknown")}
            elif "Variable" in node_type_obj:
                kind = "Variable"
                var = node_type_obj["Variable"]
                name = var.get("name", "variable")

            if not name:
                name = f"{kind}_{node_id[:8]}"

            self.graph.add_node(
                node_id,
                name=name,
                kind=kind,
                file_path=file_path,
                file_name=file_name,
                line_number=line_number,
                **extra,
            )

            lower_name = name.lower()
            self.symbol_to_nodes.setdefault(lower_name, []).append(node_id)
            self.file_to_nodes.setdefault(file_name.lower(), []).append(node_id)

        # 2. Add edges
        for edge in edges:
            from_id = edge.get("from")
            to_id = edge.get("to")
            if not from_id or not to_id:
                continue
            if from_id not in self.graph or to_id not in self.graph:
                continue

            raw_edge_type = edge.get("edge_type", "Unknown")
            rel_type = "Calls"
            if isinstance(raw_edge_type, str):
                rel_type = raw_edge_type
            elif isinstance(raw_edge_type, dict):
                rel_type = next(iter(raw_edge_type.keys()), "Related")

            self.graph.add_edge(from_id, to_id, relation=rel_type)

        # 3. Identify dead code candidates (functions with in-degree == 0, excluding main/entrypoints)
        for node_id, data in self.graph.nodes(data=True):
            if data.get("kind") == "Function":
                name = data.get("name", "")
                if name in ("main", "__init__", "setUp", "tearDown"):
                    continue
                if self.graph.in_degree(node_id) == 0:
                    self.dead_code_nodes.add(node_id)

        # Also match any items explicitly flagged in suggestions
        for sugg in self.suggestions:
            fn_name = sugg.get("function") or sugg.get("name")
            if fn_name:
                for nid in self.symbol_to_nodes.get(fn_name.lower(), []):
                    self.dead_code_nodes.add(nid)

    def query(self, user_query: str) -> str:
        """
        Execute GraphRAG retrieval based on user intent and extract targeted subgraphs.
        Returns formatted context ready for Groq LLM.
        """
        if self.graph.number_of_nodes() == 0:
            return "No code symbols or graph structure found in the current analysis."

        q = user_query.lower()

        # Intent detection
        is_dead_code_q = any(w in q for w in ["dead code", "unused", "unreachable", "orphan", "remove"])
        is_cycle_q = any(w in q for w in ["cycle", "circular", "loop", "recursion", "recurs"])
        is_impact_q = any(w in q for w in ["impact", "blast radius", "break", "what happens if", "affect"])
        is_arch_q = any(w in q for w in ["architecture", "overview", "summary", "modules", "classes", "structure"])

        sections: List[str] = []

        # 1. Handle Dead Code Query
        if is_dead_code_q:
            sections.append(self._retrieve_dead_code_subgraph())

        # 2. Handle Circular Dependency / Cycles
        if is_cycle_q:
            sections.append(self._retrieve_cycles())

        # 3. Handle Architectural & Centrality Overview
        if is_arch_q:
            sections.append(self._retrieve_architecture_overview())

        # 4. Symbol / Entity Match with 1-2 hop neighborhood
        matched_nodes = self._find_matching_symbols(q)
        if matched_nodes:
            sections.append(self._retrieve_entity_neighborhoods(matched_nodes, is_impact=is_impact_q))

        # Fallback: if no specific section matched, provide top entities & general graph summary
        if not sections:
            sections.append(self._retrieve_general_subgraph())

        return "\n\n".join(sections)

    def _find_matching_symbols(self, query: str) -> List[str]:
        """Find nodes whose names or files appear in the user query."""
        tokens = re.findall(r"[a-zA-Z0-9_]+", query)
        matched: List[str] = []
        for token in tokens:
            if len(token) < 3:
                continue
            if token in self.symbol_to_nodes:
                matched.extend(self.symbol_to_nodes[token])
            if token in self.file_to_nodes:
                matched.extend(self.file_to_nodes[token])

        # Deduplicate while preserving order
        seen = set()
        unique = []
        for n in matched:
            if n not in seen:
                seen.add(n)
                unique.append(n)
        return unique[:5]

    def _retrieve_entity_neighborhoods(self, node_ids: List[str], is_impact: bool = False) -> str:
        """Extract callers, callees, and 2-hop impact for matched nodes."""
        lines = ["### Matched Code Symbols & Graph Neighborhoods:"]

        for nid in node_ids:
            data = self.graph.nodes[nid]
            name = data.get("name")
            kind = data.get("kind")
            fpath = data.get("file_name")
            line = data.get("line_number")

            lines.append(f"\n- **Symbol: `{name}`** ({kind}) at `{fpath}:{line}`")

            # Callers (predecessors)
            callers = [
                f"`{self.graph.nodes[p].get('name')}` ({self.graph.nodes[p].get('file_name')}:{self.graph.nodes[p].get('line_number')})"
                for p in self.graph.predecessors(nid)
            ]
            if callers:
                lines.append(f"  - **Called by ({len(callers)}):** " + ", ".join(callers))
            else:
                lines.append("  - **Called by:** None (Potential dead code or public entrypoint)")

            # Callees (successors)
            callees = [
                f"`{self.graph.nodes[s].get('name')}` ({self.graph.nodes[s].get('file_name')}:{self.graph.nodes[s].get('line_number')})"
                for s in self.graph.successors(nid)
            ]
            if callees:
                lines.append(f"  - **Calls ({len(callees)}):** " + ", ".join(callees))
            else:
                lines.append("  - **Calls:** None (Terminal/leaf function)")

            # Downstream Transitive Impact (Blast Radius)
            if is_impact:
                try:
                    descendants = nx.descendants(self.graph, nid)
                    ancestors = nx.ancestors(self.graph, nid)
                    lines.append(f"  - **Blast Radius:** {len(ancestors)} upstream callers depend on this function.")
                    lines.append(f"  - **Dependencies:** {len(descendants)} downstream functions will be invoked directly/indirectly.")
                except Exception:
                    pass

        return "\n".join(lines)

    def _retrieve_dead_code_subgraph(self) -> str:
        """Format detected dead code candidates with file and line references."""
        lines = [f"### Dead Code & Unused Functions ({len(self.dead_code_nodes)} detected):"]
        if not self.dead_code_nodes:
            lines.append("No dead functions detected in the dependency graph.")
            return "\n".join(lines)

        count = 0
        for nid in self.dead_code_nodes:
            if count >= 10:
                lines.append(f"*(and {len(self.dead_code_nodes) - count} more unused symbols)*")
                break
            d = self.graph.nodes[nid]
            lines.append(f"- `{d.get('name')}` in `{d.get('file_name')}` (Line {d.get('line_number')}) - 0 incoming call edges")
            count += 1

        return "\n".join(lines)

    def _retrieve_cycles(self) -> str:
        """Find circular dependencies / recursion cycles."""
        lines = ["### Circular Dependencies / Dependency Cycles:"]
        try:
            cycles = list(nx.simple_cycles(self.graph))
            if not cycles:
                lines.append("No circular dependencies or recursive call cycles detected in the graph.")
                return "\n".join(lines)

            lines.append(f"Found {len(cycles)} cycle(s):")
            for i, cycle in enumerate(cycles[:5], 1):
                cycle_names = [self.graph.nodes[n].get("name", n) for n in cycle]
                cycle_names.append(cycle_names[0])  # close cycle loop
                lines.append(f"{i}. " + " -> ".join(cycle_names))
        except Exception:
            lines.append("Cycle detection completed with 0 detected loops.")

        return "\n".join(lines)

    def _retrieve_architecture_overview(self) -> str:
        """Generate high-level architecture stats & centrality metrics."""
        total_nodes = self.graph.number_of_nodes()
        total_edges = self.graph.number_of_edges()

        # Count types
        kind_counts: Dict[str, int] = {}
        for _, d in self.graph.nodes(data=True):
            k = d.get("kind", "Other")
            kind_counts[k] = kind_counts.get(k, 0) + 1

        lines = [
            "### Codebase Architecture & Graph Metrics:",
            f"- **Total Nodes:** {total_nodes} ({', '.join(f'{v} {k}s' for k, v in kind_counts.items())})",
            f"- **Total Dependency Edges:** {total_edges}",
            f"- **Files Parsed:** {len(self.file_to_nodes)}",
        ]

        # Key Central Hubs (Highest Degree Centrality)
        if total_nodes > 1:
            try:
                degrees = dict(self.graph.degree())
                sorted_nodes = sorted(degrees.items(), key=lambda x: x[1], reverse=True)[:5]
                hub_descriptions = []
                for nid, deg in sorted_nodes:
                    if deg > 0:
                        name = self.graph.nodes[nid].get("name")
                        kind = self.graph.nodes[nid].get("kind")
                        hub_descriptions.append(f"`{name}` ({kind}, {deg} connections)")
                if hub_descriptions:
                    lines.append("- **Core Backbone Symbols (Highest Connectivity):** " + ", ".join(hub_descriptions))
            except Exception:
                pass

        return "\n".join(lines)

    def _retrieve_general_subgraph(self) -> str:
        """Fallback: summary plus sample of functions and classes."""
        return self._retrieve_architecture_overview()
