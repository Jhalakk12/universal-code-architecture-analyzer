import { useState, useEffect } from "react";
import MainPanel from "./MainPanel";
import CodeInputPanel from "./CodeInputPanel";
import LandingPage from "./LandingPage";
import ChatBox from "./ChatBox";
import ScanHistoryModal, { saveAuditToDB, getStoredAudits } from "./ScanHistoryModal";
import type { AnalysisResult } from "../types";

export default function AppShell() {
  const [started, setStarted] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyCount, setHistoryCount] = useState<number>(() => getStoredAudits().length);

  // When a new analysis result comes in, automatically record to database
  const handleNewResult = (newResult: AnalysisResult) => {
    setResult(newResult);
    const updated = saveAuditToDB(newResult);
    setHistoryCount(updated.length);
  };

  // Auto-record to audit database whenever an analysis result is present
  useEffect(() => {
    if (result) {
      const updated = saveAuditToDB(result);
      setHistoryCount(updated.length);
    }
  }, [result]);

  // Keep history count in sync
  useEffect(() => {
    setHistoryCount(getStoredAudits().length);
  }, [isHistoryOpen]);

  if (!started) return <LandingPage onEnter={() => setStarted(true)} />;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <CodeInputPanel
            onResult={handleNewResult}
            onLoading={setLoading}
            onError={setError}
            onOpenHistory={() => setIsHistoryOpen(true)}
            historyCount={historyCount}
          />
        </div>
        <div className="sidebar-bottom">
          <ChatBox result={result} />
        </div>
      </aside>
      <MainPanel result={result} loading={loading} error={error} />
      {isHistoryOpen && (
        <ScanHistoryModal
          onClose={() => {
            setIsHistoryOpen(false);
            setHistoryCount(getStoredAudits().length);
          }}
          onSelectAudit={(auditResult) => {
            setResult(auditResult);
            setIsHistoryOpen(false);
          }}
          currentSource={result?.stats.source}
        />
      )}
    </div>
  );
}
