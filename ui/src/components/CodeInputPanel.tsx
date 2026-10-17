import { useState } from "react";
import type { ChangeEvent } from "react";
import type { AnalysisResult } from "../types";

type Mode = "file" | "repo";

interface Props {
  onResult: (result: AnalysisResult) => void;
  onLoading: (loading: boolean) => void;
  onError: (error: string | null) => void;
  onOpenHistory?: () => void;
  historyCount?: number;
}

export default function CodeInputPanel({ onResult, onLoading, onError, onOpenHistory, historyCount }: Props) {
  const [mode, setMode] = useState<Mode>("file");
  const [files, setFiles] = useState<File[]>([]);
  const [repoUrl, setRepoUrl] = useState("");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
    e.target.value = "";
  };

  const removeFile = (i: number) =>
    setFiles((prev) => prev.filter((_, idx) => idx !== i));

  const handleAnalyze = async () => {
    onError(null);
    onLoading(true);
    try {
      let response: Response;

      if (mode === "file") {
        if (files.length === 0) {
          onError("Please upload at least one file.");
          return;
        }
        const form = new FormData();
        files.forEach((f) => form.append("file", f, f.name));
        response = await fetch("/api/analyze/files", { method: "POST", body: form });
      } else {
        if (!repoUrl.trim()) {
          onError("Please enter a repository URL.");
          return;
        }
        const payload: Record<string, unknown> = {
          url: repoUrl.trim(),
          max_fixes: 10,
        };
        if (token.trim()) {
          payload.token = token.trim();
        }
        response = await fetch("/api/analyze/repo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }

      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: response.statusText }));
        throw new Error(body.error ?? `Server error ${response.status}`);
      }

      onResult(await response.json());
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      onLoading(false);
    }
  };

  return (
    <section>
      <div className="code-input-title-row">
        <h3>Code Input</h3>
        {onOpenHistory && (
          <button
            type="button"
            className="btn-open-history"
            onClick={onOpenHistory}
            title="View Saved Repository Audits (CO2 Database)"
          >
            🕒 Audits {historyCount !== undefined && historyCount > 0 ? `(${historyCount})` : ""}
          </button>
        )}
      </div>

      <div className="input-mode-toggle">
        <label className={`mode-option ${mode === "file" ? "active" : ""}`}>
          <input type="radio" name="inputMode" value="file" checked={mode === "file"} onChange={() => setMode("file")} />
          Upload Files
        </label>
        <label className={`mode-option ${mode === "repo" ? "active" : ""}`}>
          <input type="radio" name="inputMode" value="repo" checked={mode === "repo"} onChange={() => setMode("repo")} />
          GitHub Repo
        </label>
      </div>

      {mode === "file" && (
        <>
          <input type="file" multiple onChange={handleFileChange} />
          {files.length > 0 && (
            <div>
              <strong>Uploaded Files:</strong>
              <ul>
                {files.map((file, i) => (
                  <li key={i}>
                    <span>{file.name}</span>
                    <button onClick={() => removeFile(i)}>Remove</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {mode === "repo" && (
        <div className="repo-input-wrapper">
          <label className="repo-input-label">Repository URL</label>
          <input
            className="repo-input"
            type="text"
            placeholder="https://github.com/user/repo"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
          />

          <div className="token-input-section">
            <div className="token-label-row">
              <label className="token-label">
                🔒 Personal Access Token <span className="token-optional">(Optional · Private Repos)</span>
              </label>
              {token.length > 0 && (
                <button
                  type="button"
                  className="btn-toggle-token-visibility"
                  onClick={() => setShowToken(!showToken)}
                  title={showToken ? "Mask token" : "Show token"}
                >
                  {showToken ? "🙈" : "👁️"}
                </button>
              )}
            </div>
            <input
              className="repo-input token-input"
              type={showToken ? "text" : "password"}
              placeholder="ghp_... or github_pat_... (Read scope)"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="off"
            />
            <span className="token-helper-text">
              Ephemeral & never stored. Required only for private or enterprise repos.
            </span>
          </div>
        </div>
      )}

      <button onClick={handleAnalyze}>Analyze</button>
    </section>
  );
}