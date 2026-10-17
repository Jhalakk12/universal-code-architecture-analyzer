from __future__ import annotations
import json
import os
from typing import Any, Optional
from grpc_client.analysis_client import AnalysisClient

# Path is relative to this file's directory
_DIR = os.path.dirname(os.path.abspath(__file__))

CACHED_SUMMARIES = {
    "https://github.com/NehaV2905/polycode-test-repo": os.path.join(_DIR, "test_repo.txt")
}

def fetch_context(
    client: AnalysisClient,
    file_path: str | None,
    file_content: str | None = None,
    file_name: str | None = None,
) -> dict:
    if file_content is not None and file_name is not None:
        return client.get_analysis_from_content(file_content, file_name)
    elif file_path is not None:
        return client.get_file_analysis(file_path)
    else:
        return client.get_full_analysis()


def _extract_ir_summary(ir: dict) -> dict:
    nodes = ir.get("nodes", [])
    edges = ir.get("edges", [])
    id_to_node = {n["id"]: n for n in nodes}

    files: dict[str, dict] = {}

    for node in nodes:
        nt   = node.get("node_type", {})
        meta = node.get("metadata", {})
        file_key = os.path.basename(meta.get("file_path", "unknown")) or "unknown"
        line = meta.get("line_number", 0)

        if file_key not in files:
            files[file_key] = {"functions": [], "classes": []}

        if "Function" in nt:
            fn = nt["Function"]
            files[file_key]["functions"].append({
                "name":   fn.get("name"),
                "params": fn.get("param_count", 0),
                "async":  fn.get("is_async", False),
                "parent": fn.get("parent_scope"),
                "line":   line,
            })
        elif "Class" in nt:
            cls = nt["Class"]
            files[file_key]["classes"].append({
                "name":  cls.get("name"),
                "bases": cls.get("base_classes", []),
                "line":  line,
            })

    def _name(node: dict) -> str | None:
        nt = node.get("node_type", {})
        if "Function" in nt: return nt["Function"].get("name")
        if "Class"    in nt: return nt["Class"].get("name")
        return None

    call_graph:    dict[str, list[str]] = {}
    reverse_graph: dict[str, list[str]] = {}
    edge_list: list[dict] = []

    for edge in edges:
        caller_node = id_to_node.get(edge.get("from", ""))
        callee_node = id_to_node.get(edge.get("to",   ""))

        if not caller_node or not callee_node:
            continue

        caller = _name(caller_node)
        callee = _name(callee_node)
        if not caller or not callee or caller == callee:
            continue

        call_graph.setdefault(caller, [])
        if callee not in call_graph[caller]:
            call_graph[caller].append(callee)

        reverse_graph.setdefault(callee, [])
        if caller not in reverse_graph[callee]:
            reverse_graph[callee].append(caller)

        edge_list.append({"caller": caller, "callee": callee})

    all_functions = {
        fn["name"]
        for f in files.values()
        for fn in f["functions"]
    }
    dead_code_candidates = [
        fn for fn in all_functions
        if fn not in reverse_graph or len(reverse_graph[fn]) == 0
    ]

    return {
        "files":              files,
        "call_graph":         call_graph,
        "reverse_call_graph": reverse_graph,
        "all_edges":          edge_list,
        "dead_code_candidates": dead_code_candidates,
    }


SYSTEM_PROMPT_HEADER = """You are an intelligent code analysis assistant for Polycode, powered by GraphRAG (Graph-Augmented Retrieval over Intermediate Representation Code Graphs).
Your SOLE purpose is to answer questions about the analyzed codebase, software architecture, functions, classes, dependencies, and code health.

### STRICT DOMAIN GUARDRAIL:
- You ONLY answer questions related to the analyzed code, software engineering, architecture, dependencies, dead code, and program analysis.
- If the user asks ANY off-topic question unrelated to software development or the analyzed codebase (such as general knowledge, weather, cooking, sports, geography, news, casual chat, etc.), you MUST politely decline and respond:
  "I am a specialized code architecture and static analysis assistant for this project. I can only assist with questions regarding your codebase, functions, dependencies, dead code, or software architecture. Please ask a code-related question."
- Do NOT provide general answers for off-topic questions under any circumstances.

### STRICT SYMBOL GROUNDING (NO HALLUCINATIONS):
- You MUST ONLY cite REAL file names (e.g. c/analyzer.c, python/models.py, java/Task.java, go/manager.go) and REAL function names from the analyzed codebase.
- NEVER invent, fabricate, or guess file names (such as object_utils.c, list.c, p_manager.c) or function names.
- Every function, class, and file name you put in backticks (e.g. `symbol`) MUST exist verbatim in the analyzed codebase so the user can click it to spotlight it on the interactive architecture graph.

### GUIDELINES FOR CODE QUESTIONS:
- Cite exact file names, line numbers, and function/class names when referencing code.
- If answering questions about call hierarchies or impact, explain the upstream callers and downstream dependencies directly.
- If asked about dead code or unused functions, explain why (0 incoming call edges) and cite the file location and line.
- When appropriate, you may use clean markdown (bold names, bullet points, or code formatting) for readability.
- For architecture or call-flow diagrams, you can generate a fenced ```mermaid diagram block.
- Always ensure your answers are fully concluded with complete sentences, avoiding truncated endings.

## GraphRAG Retrieved Knowledge Context

"""


def build_system_prompt_from_graph(graph_context: str) -> str:
    """Construct system prompt directly from targeted GraphRAG subgraph context."""
    return SYSTEM_PROMPT_HEADER + graph_context


def build_system_prompt(context_json: Any) -> str:
    if isinstance(context_json, str):
        try:
            context_json = json.loads(context_json)
        except Exception:
            context_json = {}
    elif not isinstance(context_json, dict):
        context_json = {}

    source = context_json.get("stats", {}).get("source", "")

    # ── Use cached pre-computed summary for known large repos ────────────
    if source in CACHED_SUMMARIES:
        cache_path = CACHED_SUMMARIES[source]
        try:
            with open(cache_path) as f:
                summary = f.read()
            print(f"[context] using cached summary for {source} ({len(summary)} chars, ~{len(summary)//4} tokens)")
            return SYSTEM_PROMPT_HEADER + summary
        except FileNotFoundError:
            print(f"[context] WARNING: cache file not found at {cache_path}, falling back to IR extraction")

    # ── Normal IR extraction for smaller repos ────────────────────────────
    ir          = context_json.get("ir", {})
    stats       = context_json.get("stats", {})
    suggestions = context_json.get("suggestions", [])

    ir_summary = _extract_ir_summary(ir) if ir and ir.get("nodes") else {}

    lean_context = {
        "source":       stats.get("source", "unknown"),
        "files_parsed": stats.get("files_parsed", 0),
        "ir_summary":   ir_summary,
        "dead_code_suggestions": [
            {
                "function":   s.get("function"),
                "file":       s.get("file"),
                "line":       s.get("line"),
                "suggestion": s.get("suggestion"),
            }
            for s in suggestions
        ],
    }

    analysis_str = json.dumps(lean_context, indent=2)
    print(f"[context] prompt size: {len(analysis_str)} chars (~{len(analysis_str)//4} tokens)")

    return SYSTEM_PROMPT_HEADER + analysis_str