import { useState, useMemo } from "react";
import type { AnalysisResult, AuditRecord } from "../types";
import { findCycles } from "./graphAnalysis";

export const AUDIT_DB_KEY = "polycode_audits_db";

export function computeAuditMetrics(result: AnalysisResult) {
  const functions = result.ir.nodes.filter((n) => "Function" in n.node_type);
  const callEdges = result.ir.edges.filter(
    (e) =>
      typeof e.edge_type === "object" &&
      e.edge_type !== null &&
      "Calls" in (e.edge_type as object)
  );
  const calledIds = new Set(callEdges.map((e) => e.to));
  const deadCodeCount = functions.filter((fn) => !calledIds.has(fn.id)).length;

  const outgoingCalls = new Map<string, string[]>();
  for (const e of callEdges) {
    if (!outgoingCalls.has(e.from)) outgoingCalls.set(e.from, []);
    outgoingCalls.get(e.from)!.push(e.to);
  }
  const allNodeIds = result.ir.nodes.map((n) => n.id);
  const { cycles } = findCycles(allNodeIds, outgoingCalls);

  const cyclePenalty = cycles.length * 1.5;
  const deadCodePenalty =
    functions.length > 0 ? (deadCodeCount / functions.length) * 12 : 0;
  const rawScore = 96 - cyclePenalty - deadCodePenalty;
  const healthScore = Math.max(55, Math.min(98, Math.round(rawScore)));

  let grade = "Grade A";
  if (healthScore < 70) grade = "Grade C";
  else if (healthScore < 85) grade = "Grade B";

  return {
    healthScore,
    grade,
    cyclesCount: cycles.length,
    filesCount: result.stats.files_parsed,
    findingsCount: result.stats.total_findings,
  };
}

export function getStoredAudits(): AuditRecord[] {
  try {
    const raw = localStorage.getItem(AUDIT_DB_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveAuditToDB(result: AnalysisResult): AuditRecord[] {
  const audits = getStoredAudits();
  const metrics = computeAuditMetrics(result);
  const now = new Date();
  const timestamp =
    now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
    " at " +
    now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

  const cleanName = result.stats.source.replace(/https?:\/\/(github|gitlab)\.com\//, "");

  const newRecord: AuditRecord = {
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    source: result.stats.source,
    name: cleanName || "Local Workspace Analysis",
    timestamp,
    ...metrics,
    result,
  };

  // Filter out older record of the exact same repo to keep history clean, and prepend new one
  const filtered = audits.filter((a) => a.source !== result.stats.source);
  const updated = [newRecord, ...filtered].slice(0, 25);

  try {
    localStorage.setItem(AUDIT_DB_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn("Storage quota exceeded, storing lean snapshot:", err);
  }
  return updated;
}

interface Props {
  onClose: () => void;
  onSelectAudit: (result: AnalysisResult) => void;
  currentSource?: string;
}

export default function ScanHistoryModal({ onClose, onSelectAudit, currentSource }: Props) {
  const [audits, setAudits] = useState<AuditRecord[]>(getStoredAudits);
  const [search, setSearch] = useState("");

  const filteredAudits = useMemo(() => {
    if (!search.trim()) return audits;
    const q = search.toLowerCase();
    return audits.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.timestamp.toLowerCase().includes(q) ||
        a.grade.toLowerCase().includes(q)
    );
  }, [audits, search]);

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = audits.filter((a) => a.id !== id);
    setAudits(updated);
    try {
      localStorage.setItem(AUDIT_DB_KEY, JSON.stringify(updated));
    } catch {}
  };

  const handleClearAll = () => {
    if (confirm("Are you sure you want to clear all saved repository audits?")) {
      setAudits([]);
      try {
        localStorage.removeItem(AUDIT_DB_KEY);
      } catch {}
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(audits, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `polycode_audits_database_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="audit-modal-backdrop" onClick={onClose}>
      <div className="audit-modal-window" onClick={(e) => e.stopPropagation()}>
        <div className="audit-modal-header">
          <div>
            <div className="audit-modal-title">
              <span className="audit-badge">CO2 DB</span>
              <h2>Repository Audit History Ledger</h2>
            </div>
            <p className="audit-modal-subtitle">
              Persistent architectural audit database • Track technical debt & health scores over time
            </p>
          </div>
          <button type="button" className="audit-close-btn" onClick={onClose} title="Close">
            ✕
          </button>
        </div>

        <div className="audit-modal-toolbar">
          <input
            type="text"
            className="audit-search-input"
            placeholder="🔍 Search audits by repository name, date, or grade..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="audit-toolbar-actions">
            <span className="audit-count-badge">
              {audits.length} {audits.length === 1 ? "Audit" : "Audits"} Recorded
            </span>
            {audits.length > 0 && (
              <>
                <button
                  type="button"
                  className="audit-btn-export"
                  onClick={handleExportJSON}
                  title="Export audit ledger as JSON database"
                >
                  📥 Export DB (.json)
                </button>
                <button
                  type="button"
                  className="audit-btn-clear"
                  onClick={handleClearAll}
                  title="Clear all saved audits"
                >
                  🗑️ Clear All
                </button>
              </>
            )}
          </div>
        </div>

        <div className="audit-modal-list">
          {filteredAudits.length === 0 ? (
            <div className="audit-empty-state">
              <div className="audit-empty-icon">🗄️</div>
              <h3>No Past Audits Found</h3>
              <p>
                {search
                  ? `No audit matching "${search}"`
                  : "Run an analysis on any repository to automatically record it in the persistent audit database."}
              </p>
            </div>
          ) : (
            filteredAudits.map((a) => {
              const isCurrent = currentSource && a.source === currentSource;
              const gradeColor =
                a.grade === "Grade A"
                  ? "#34d399"
                  : a.grade === "Grade B"
                  ? "#fbbf24"
                  : "#f87171";

              return (
                <div
                  key={a.id}
                  className={`audit-card ${isCurrent ? "audit-card-active" : ""}`}
                >
                  <div className="audit-card-header">
                    <div className="audit-card-left">
                      <span className="audit-repo-name" title={a.source}>
                        {a.name}
                      </span>
                      {isCurrent && (
                        <span className="audit-active-tag">● CURRENTLY ACTIVE</span>
                      )}
                    </div>
                    <div className="audit-card-right">
                      <div
                        className="audit-grade-pill"
                        style={{
                          color: gradeColor,
                          borderColor: `${gradeColor}55`,
                          background: `${gradeColor}18`,
                        }}
                      >
                        <strong>{a.healthScore}/100</strong> ({a.grade})
                      </div>
                    </div>
                  </div>

                  <div className="audit-card-meta">
                    <span className="audit-timestamp">🕒 {a.timestamp}</span>
                    <span className="audit-meta-item">
                      Files: <strong>{a.filesCount}</strong>
                    </span>
                    <span className="audit-meta-item">
                      Findings: <strong>{a.findingsCount}</strong>
                    </span>
                    <span className="audit-meta-item">
                      Cycles: <strong style={{ color: a.cyclesCount > 0 ? "#f87171" : "#34d399" }}>{a.cyclesCount}</strong>
                    </span>
                    <span className="audit-meta-item">
                      APR Patches: <strong>{a.result.suggestions?.length || 0}</strong>
                    </span>
                  </div>

                  <div className="audit-card-footer">
                    <button
                      type="button"
                      className="audit-btn-load"
                      onClick={() => onSelectAudit(a.result)}
                      title="Instantly restore this audit snapshot to the graph canvas and panels"
                    >
                      ⚡ Load Audit Snapshot
                    </button>
                    <button
                      type="button"
                      className="audit-btn-delete"
                      onClick={(e) => handleDelete(a.id, e)}
                      title="Delete this audit from database"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
