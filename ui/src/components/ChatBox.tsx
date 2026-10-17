import { useState, useRef, useEffect } from "react";
import { marked } from "marked";
import type { AnalysisResult } from "../types";

// Configure marked for clean GFM rendering
marked.setOptions({
  breaks: true,
  gfm: true,
});

type Message = {
  id: number;
  role: "user" | "bot";
  text: string;
};

interface Props {
  result: AnalysisResult | null;
}

const suggestions = [
  "Find dead code & unused functions",
  "Show circular dependencies",
  "Explain architecture & key modules",
  "What functions have the highest impact?",
];

const CHAT_URL = "/api/chat";

export default function ChatBox({ result }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    { id: 0, role: "bot", text: "Hi! Ask me anything about your code or architecture." }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Reset conversation when analysis result changes (new file/repo analyzed)
  useEffect(() => {
    setConversationId(null);
    setMessages([{ id: 0, role: "bot", text: "Hi! Ask me anything about your code or architecture." }]);
  }, [result]);

  const sendRef = useRef<(text: string) => Promise<void>>(async () => {});

  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<{ query: string }>;
      if (customEvent.detail?.query) {
        sendRef.current(customEvent.detail.query);
      }
    };
    window.addEventListener("polycode:ask-chat", handler);
    return () => window.removeEventListener("polycode:ask-chat", handler);
  }, []);

  const send = async (text: string) => {
    if (!text.trim() || loading) return;

    if (!result) {
      setMessages(prev => [...prev,
        { id: Date.now(), role: "user", text },
        { id: Date.now() + 1, role: "bot", text: "Please run an analysis first before asking questions." }
      ]);
      return;
    }

    setMessages(prev => [...prev, { id: Date.now(), role: "user", text }]);
    setInput("");
    setLoading(true);

    try {
      const body: Record<string, unknown> = {
        message: text,
        conversation_id: conversationId,
      };

      // Pass analysis result as context on first message only
      if (conversationId === null) {
        body.context = result;
      }

      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ detail: resp.statusText }));
        throw new Error(err.detail ?? `Server error ${resp.status}`);
      }

      const data = await resp.json();

      if (conversationId === null) {
        setConversationId(data.conversation_id);
      }

      setMessages(prev => [...prev, { id: Date.now() + 1, role: "bot", text: data.reply }]);

    } catch (err) {
      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: "bot",
        text: `Error: ${err instanceof Error ? err.message : String(err)}`,
      }]);
    } finally {
      setLoading(false);
    }
  };
  sendRef.current = send;

  const clearChat = () => {
    setConversationId(null);
    setMessages([{ id: 0, role: "bot", text: "Conversation cleared. Ready for your questions!" }]);
  };

  const handleMessageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const codeEl = target.closest("code");
    if (codeEl) {
      const rawText = codeEl.innerText.trim();
      const symbol = rawText.replace(/[`()]/g, "").trim();
      if (symbol) {
        window.dispatchEvent(
          new CustomEvent("polycode:spotlight-node", { detail: { name: symbol } })
        );
      }
    }
  };

  const renderContent = (isModal: boolean) => (
    <div className={`chatbox ${isModal ? "chatbox-modal-inner" : ""}`}>
      <div className="chatbox-header">
        <div className="chatbox-title">
          <span className="chatbox-badge">RAG</span>
          <h3>GraphRAG Intelligence</h3>
        </div>
        <div className="chatbox-actions">
          {messages.length > 1 && (
            <button className="chat-btn-icon" onClick={clearChat} title="Clear conversation">
              ↺
            </button>
          )}
          <button
            className="chat-expand-btn"
            onClick={() => setIsExpanded(!isExpanded)}
            title={isExpanded ? "Collapse to Sidebar" : "Expand to Full Panel"}
          >
            {isExpanded ? "✕ Close" : "⛶ Expand"}
          </button>
        </div>
      </div>

      <div className="chatbox-spotlight-tip">
        <span>💡 Click any <code>symbol</code> in chat to spotlight on Graph</span>
      </div>

      <div className="chat-messages">
        {messages.map(m => (
          <div key={m.id} className={`chat-bubble ${m.role}`}>
            {m.role === "bot" ? (
              <div
                className="markdown-body"
                dangerouslySetInnerHTML={{ __html: marked.parse(m.text) as string }}
                onClick={handleMessageClick}
                title="Click any code symbol to spotlight on Cytoscape graph"
              />
            ) : (
              <span>{m.text}</span>
            )}
          </div>
        ))}
        {loading && (
          <div className="chat-bubble bot chat-loading">
            <span className="dot-pulse">Traversing code graph & synthesizing...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-suggestions">
        {suggestions.map(s => (
          <button
            key={s}
            className="chat-suggestion"
            onClick={() => send(s)}
            disabled={loading || !result}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="chat-input-row">
        <input
          className="chat-input"
          type="text"
          placeholder={result ? "Ask about callers, dead code, cycles, impact…" : "Run analysis first…"}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && send(input)}
          disabled={loading}
        />
        <button
          className="chat-send"
          onClick={() => send(input)}
          disabled={loading || !result || !input.trim()}
        >
          ↑
        </button>
      </div>
    </div>
  );

  return (
    <>
      {renderContent(false)}

      {/* Expanded Modal Overlay */}
      {isExpanded && (
        <div className="chat-modal-overlay" onClick={() => setIsExpanded(false)}>
          <div className="chat-modal-window" onClick={e => e.stopPropagation()}>
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
}