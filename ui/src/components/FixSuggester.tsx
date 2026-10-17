import { useState, useEffect } from "react";
import type { Suggestion, AnalysisStats } from "../types";

interface Props {
  suggestions: Suggestion[];
  stats: AnalysisStats;
}

export default function FixSuggester({ suggestions, stats }: Props) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Repository-specific persistent storage key
  const storageKey = `polycode_audit_${stats.source || "default"}`;

  // Load repo-specific audit state from browser localStorage on startup
  const [resolvedMap, setResolvedMap] = useState<Record<number, string>>(() => {
    try {
      const saved = localStorage.getItem(`polycode_audit_${stats.source || "default"}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Automatically switch audit state when analyzing a different repository
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setResolvedMap(saved ? JSON.parse(saved) : {});
    } catch {
      setResolvedMap({});
    }
  }, [storageKey]);

  const saveToStorage = (newMap: Record<number, string>) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(newMap));
    } catch (err) {
      console.warn("Failed to save audit history to localStorage:", err);
    }
  };

  const toggleResolved = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setResolvedMap((prev) => {
      const next = { ...prev };
      if (next[id]) {
        delete next[id];
      } else {
        const now = new Date();
        const formatted =
          now.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
          " at " +
          now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
        next[id] = formatted;
      }
      saveToStorage(next);
      return next;
    });
  };

  const copyDiff = async (s: Suggestion, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!s.diff) return;
    try {
      await navigator.clipboard.writeText(s.diff);
      setCopiedId(s.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error("Failed to copy diff:", err);
    }
  };

  const downloadPatch = (s: Suggestion, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!s.diff) return;
    const blob = new Blob([s.diff], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${s.function}_removal.patch`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadAllPatches = (e: React.MouseEvent) => {
    e.stopPropagation();
    const patches = suggestions.filter((s) => s.diff);
    if (patches.length === 0) return;

    const timestamp = new Date().toLocaleString();
    const header = `# PolyCode Automated Program Repair (APR) Patch Bundle\n# Source: ${stats.source}\n# Generated: ${timestamp}\n# Total Patches: ${patches.length}\n# Apply with: git apply polycode_all_fixes.patch\n\n`;

    const combinedDiffs = patches
      .map((s, idx) => {
        return `# ====================================================================\n# Patch ${idx + 1}/${patches.length}: ${s.function} (${s.file}:${s.line})\n# ====================================================================\n${s.diff}`;
      })
      .join("\n\n");

    const fullContent = header + combinedDiffs + "\n";
    const blob = new Blob([fullContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "polycode_all_fixes.patch";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderDiff = (diffText: string) => {
    const lines = diffText.split("\n");
    return (
      <div className="diff-viewer">
        <div className="diff-viewer-header">
          <span>Unified Git Patch (Unified Diff)</span>
        </div>
        <div className="diff-viewer-code">
          {lines.map((line, idx) => {
            let lineClass = "diff-line-ctx";
            if (line.startsWith("---") || line.startsWith("+++")) {
              lineClass = "diff-line-header";
            } else if (line.startsWith("@@")) {
              lineClass = "diff-line-hunk";
            } else if (line.startsWith("-")) {
              lineClass = "diff-line-del";
            } else if (line.startsWith("+")) {
              lineClass = "diff-line-add";
            }

            return (
              <div key={idx} className={`diff-line ${lineClass}`}>
                <span className="diff-line-num">{idx + 1}</span>
                <span className="diff-line-text">{line}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const currentResolvedCount = suggestions.filter((s) => Boolean(resolvedMap[s.id])).length;
  const patchesWithDiffCount = suggestions.filter((s) => s.diff).length;

  return (
    <section className="fix-suggester">
      <div className="fix-suggester-title-row">
        <h2>Automated Program Repair (APR) &amp; Fix Suggester</h2>
        {patchesWithDiffCount > 0 && (
          <button
            type="button"
            className="fix-btn-download-all"
            onClick={downloadAllPatches}
            title="Download all generated patches into a single polycode_all_fixes.patch file"
          >
            📦 Download All Patches ({patchesWithDiffCount})
          </button>
        )}
      </div>

      <div className="fix-meta">
        <span>Source: <strong>{stats.source.replace(/https?:\/\/(github|gitlab)\.com\//, "")}</strong></span>
        <span>Files: <strong>{stats.files_parsed}</strong></span>
        <span>Findings: <strong>{stats.total_findings}</strong></span>
        <span>Showing: <strong>{suggestions.length}</strong></span>
        {currentResolvedCount > 0 && (
          <span className="fix-resolved-count">
            Resolved: <strong>{currentResolvedCount} / {suggestions.length}</strong>
          </span>
        )}
      </div>

      {suggestions.length === 0 ? (
        <p style={{ opacity: 0.6, padding: "1rem 0" }}>No dead code findings to repair.</p>
      ) : (
        <div className="fix-list">
          {suggestions.map((s) => {
            const resolvedTime = resolvedMap[s.id];
            const isResolved = Boolean(resolvedTime);
            const isExpanded = expanded === s.id;

            return (
              <div
                key={s.id}
                className={`fix-card ${isExpanded ? "expanded" : ""} ${isResolved ? "is-resolved" : ""}`}
                onClick={() => setExpanded(isExpanded ? null : s.id)}
              >
                <div className="fix-card-header">
                  <div className="fix-card-left">
                    <span className={`fix-badge ${isResolved ? "resolved-badge" : ""}`}>
                      {isResolved ? "✔ RESOLVED" : "DEAD CODE"}
                    </span>
                    <span
                      className={`fix-function ${isResolved ? "strikethrough" : ""}`}
                      title="Click to spotlight this function in the Architecture Graph"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.dispatchEvent(
                          new CustomEvent("polycode:spotlight-node", { detail: { name: s.function } })
                        );
                      }}
                    >
                      {s.function}
                    </span>
                    <span className="fix-line">line {s.line}</span>
                    {isResolved && (
                      <span className="fix-resolved-time-tag">
                        ✔ Resolved {resolvedTime}
                      </span>
                    )}
                  </div>

                  <div className="fix-card-right">
                    <span className="fix-file">{s.file.split("/").pop()?.split("\\").pop()}</span>
                    <span className="fix-chevron">{isExpanded ? "▲" : "▼"}</span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="fix-card-body" onClick={(e) => e.stopPropagation()}>
                    <p className="fix-filepath">{s.file}</p>
                    <p className="fix-suggestion">{s.suggestion}</p>

                    {s.diff && renderDiff(s.diff)}

                    <div className="fix-actions-toolbar">
                      <button
                        type="button"
                        className={`fix-action-btn fix-btn-apply ${isResolved ? "btn-unresolve" : ""}`}
                        onClick={(e) => toggleResolved(s.id, e)}
                      >
                        {isResolved ? "↺ Reopen Finding" : "✔ Apply Fix (Mark Resolved)"}
                      </button>

                      {s.diff && (
                        <>
                          <button
                            type="button"
                            className="fix-action-btn fix-btn-copy"
                            onClick={(e) => copyDiff(s, e)}
                          >
                            {copiedId === s.id ? "✔ Copied!" : "📋 Copy Diff"}
                          </button>

                          <button
                            type="button"
                            className="fix-action-btn fix-btn-download"
                            onClick={(e) => downloadPatch(s, e)}
                          >
                            ⬇ Download Patch (.diff)
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}