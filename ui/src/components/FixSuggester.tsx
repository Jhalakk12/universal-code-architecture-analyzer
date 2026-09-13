import { useState } from "react";
import type { Suggestion, AnalysisStats } from "../types";

interface Props {
  suggestions: Suggestion[];
  stats: AnalysisStats;
}

export default function FixSuggester({ suggestions, stats }: Props) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [resolvedIds, setResolvedIds] = useState<Set<number>>(new Set());
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const toggleResolved = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setResolvedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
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

  return (
    <section className="fix-suggester">
      <h2>Automated Program Repair (APR) & Fix Suggester</h2>

      <div className="fix-meta">
        <span>Source: <strong>{stats.source.replace(/https?:\/\/(github|gitlab)\.com\//, "")}</strong></span>
        <span>Files: <strong>{stats.files_parsed}</strong></span>
        <span>Findings: <strong>{stats.total_findings}</strong></span>
        <span>Showing: <strong>{suggestions.length}</strong></span>
        {resolvedIds.size > 0 && (
          <span className="fix-resolved-count">
            Resolved: <strong>{resolvedIds.size} / {suggestions.length}</strong>
          </span>
        )}
      </div>

      {suggestions.length === 0 ? (
        <p style={{ opacity: 0.6, padding: "1rem 0" }}>No dead code findings to repair.</p>
      ) : (
        <div className="fix-list">
          {suggestions.map((s) => {
            const isResolved = resolvedIds.has(s.id);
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
                      {isResolved ? "✓ RESOLVED" : "DEAD CODE"}
                    </span>
                    <span className={`fix-function ${isResolved ? "strikethrough" : ""}`}>
                      {s.function}
                    </span>
                    <span className="fix-line">line {s.line}</span>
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
                        className={`fix-action-btn fix-btn-apply ${isResolved ? "btn-unresolve" : ""}`}
                        onClick={(e) => toggleResolved(s.id, e)}
                      >
                        {isResolved ? "↩ Reopen Finding" : "⚡ Apply Fix (Mark Resolved)"}
                      </button>

                      {s.diff && (
                        <>
                          <button
                            className="fix-action-btn fix-btn-copy"
                            onClick={(e) => copyDiff(s, e)}
                          >
                            {copiedId === s.id ? "✓ Copied!" : "📋 Copy Diff"}
                          </button>

                          <button
                            className="fix-action-btn fix-btn-download"
                            onClick={(e) => downloadPatch(s, e)}
                          >
                            📥 Download Patch (.diff)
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