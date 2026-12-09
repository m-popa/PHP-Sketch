import {useEffect, useRef, useState} from "react";
import {Check, ChevronDown, ChevronRight, Copy, Database, Play, Terminal} from "lucide-react";
import {ResultTree} from "./ResultTree";
import type {Tab} from "../types";

export function OutputPane({activeTab, loadMore}: {activeTab: Tab; loadMore: () => void}) {
    const [copied, setCopied] = useState(false);
    const [copyError, setCopyError] = useState("");
    const [queriesOpen, setQueriesOpen] = useState(true);
    const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const copyAttempt = useRef(0);
    useEffect(() => {
        copyAttempt.current++;
        setCopied(false);
        setCopyError("");
        clearTimeout(timeout.current);
        return () => { copyAttempt.current++; clearTimeout(timeout.current); };
    }, [activeTab.id, activeTab.result]);
    async function copyResult() {
        const attempt = ++copyAttempt.current;
        clearTimeout(timeout.current);
        setCopied(false);
        setCopyError("");
        try {
            const value = activeTab.result?.result;
            const text = typeof value === "string" ? value : JSON.stringify(value, null, 2) ?? "null";
            await navigator.clipboard.writeText(text);
            if (attempt !== copyAttempt.current) return;
            setCopied(true);
            timeout.current = setTimeout(() => setCopied(false), 1500);
        } catch {
            if (attempt === copyAttempt.current) setCopyError("Could not copy the result to the clipboard.");
        }
    }

    return (
        <div className="pane output-pane">
            <div className="pane-heading">
                <span><Terminal size={15}/> Output</span>
                <span className="muted">
                    {activeTab.result?.meta?.elapsed_ms !== undefined && `${activeTab.result.meta.elapsed_ms} ms · `}
                    {activeTab.result?.success ? "Success" : activeTab.result ? "Error" : "Ready"}
                </span>
            </div>
            <div className="output-content">
                {!activeTab.result && !activeTab.error && (
                    <div className="empty-state">
                        <div className="empty-icon"><Play size={20}/></div>
                        <strong>Ready to run</strong>
                        <p>Write any PHP snippet and press Run, or open a Laravel project.</p>
                    </div>
                )}
                {activeTab.result?.meta?.result_partial && <p role="status">Partial result. Some items or values were truncated.</p>}
                {copyError && <div role="alert" className="error-block">{copyError}</div>}
                {activeTab.result?.meta?.output_truncated && <div role="status" className="error-block">Output truncated at 1 MiB.</div>}
                {activeTab.error && <div className="error-block">{activeTab.error}</div>}
                {activeTab.result?.output && <>
                    <div className="result-label">STDOUT</div>
                    <pre>{activeTab.result.output}</pre>
                </>}
                {activeTab.result && <>
                    <div className="result-header">
                        <div className="result-label">RESULT</div>
                        {activeTab.result.success && (
                            <button
                                type="button"
                                className="copy-btn"
                                onClick={copyResult}
                            >
                                {copied ? <Check size={12}/> : <Copy size={12}/>}
                                {copied ? "Copied" : activeTab.result.meta?.result_partial ? "Copy partial result" : "Copy"}
                            </button>
                        )}
                    </div>
                    {activeTab.result.success
                        ? <ResultTree value={activeTab.result.result}/>
                        : <pre className="error-block">{JSON.stringify(activeTab.result.error, null, 2)}</pre>}
                </>}
                {activeTab.result?.meta?.page_cursor && <button className="secondary" disabled={activeTab.busy} onClick={loadMore}>
                    {activeTab.busy ? "Loading…" : "Load 50 more"}
                </button>}
                {activeTab.result?.meta?.queries && activeTab.result.meta.queries.length > 0 && (
                    <div className="queries-section">
                        <button
                            type="button"
                            className="queries-head"
                            onClick={() => setQueriesOpen(!queriesOpen)}
                        >
                            {queriesOpen ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                            <Database size={12}/>
                            <span>QUERIES ({activeTab.result.meta.queries.length}{(activeTab.result.meta.query_count ?? 0) > activeTab.result.meta.queries.length && ` of ${activeTab.result.meta.query_count}`})</span>
                            <span className="queries-total">
                                {activeTab.result.meta.queries.reduce((sum, q) => sum + q.time_ms, 0).toFixed(2)} ms shown
                            </span>
                        </button>
                        {queriesOpen && (
                            <div className="queries-list">
                                {activeTab.result.meta.queries.map((q, i) => (
                                    <div key={i} className="query-item">
                                        <div className="query-top">
                                            <code className="query-sql">{q.sql}</code>
                                            <span className="query-time">{q.time_ms} ms</span>
                                        </div>
                                        {q.bindings && q.bindings.length > 0 && (
                                            <div className="query-bindings">
                                                Bindings: {JSON.stringify(q.bindings)}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
            <div className="statusbar">
                <span className="status-dot" style={activeTab.ssh ? {background: activeTab.ssh.color} : undefined}/>
                {activeTab.ssh ? `SSH: ${activeTab.ssh.user}@${activeTab.ssh.host}` : activeTab.project ? "Laravel project" : "Standalone PHP"}
                <span className="status-spacer"/>
                <span>{activeTab.project || activeTab.ssh ? "Laravel worker" : "PHP worker"}</span>
            </div>
        </div>
    );
}
