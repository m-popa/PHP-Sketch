import {useEffect, useId, useRef, useState} from "react";
import {Check, CircleAlert, Copy, Database, FileCode, Play, Terminal} from "lucide-react";
import {QueryInspector} from "./QueryInspector";
import {ResultTree} from "./ResultTree";
import type {RunResult, Tab} from "../types";

function RunError({error}: {error: RunResult["error"]}) {
    const details = typeof error === "object" ? error : undefined;
    const message = (typeof error === "string" ? error : details?.message) || "The run failed without an error message.";
    const file = details?.file === "Snippet" ? undefined : details?.file;
    const line = details?.line;
    const location = file ? `${file}${line === undefined ? "" : `:${line}`}`
        : line === undefined ? "" : `Line ${line}`;

    return (
        <section className="run-error" role="alert">
            <CircleAlert className="run-error-icon" size={19} aria-hidden="true"/>
            <div className="run-error-body">
                <h3>{message}</h3>
                {(details?.class || location) && (
                    <div className="run-error-meta">
                        {details?.class && <code>{details.class}</code>}
                        {location && <span><FileCode size={13} aria-hidden="true"/><code>{location}</code></span>}
                    </div>
                )}
            </div>
        </section>
    );
}

export function OutputPane({activeTab, loadMore}: {activeTab: Tab; loadMore: () => void}) {
    const [selectedPane, setSelectedPane] = useState<"result" | "sql">("result");
    const paneId = useId();
    const [copied, setCopied] = useState(false);
    const [copyError, setCopyError] = useState("");
    const meta = activeTab.result?.meta;
    const status = activeTab.busy ? "Running" : activeTab.error || activeTab.result?.success === false
        ? "Error" : activeTab.result?.success ? "Success" : "Ready";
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
                <span className="output-run-state" role="status">
                    {meta?.elapsed_ms !== undefined && <span className="muted">{meta.elapsed_ms} ms</span>}
                    <span className="output-status" data-status={status}>{status}</span>
                </span>
            </div>
            <div className="output-tabs" role="tablist" aria-label="Output view"
                onKeyDown={event => {
                    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                    event.preventDefault();
                    const next = event.key === "Home" ? "result" : event.key === "End" ? "sql" : selectedPane === "result" ? "sql" : "result";
                    setSelectedPane(next);
                    document.getElementById(`${paneId}-${next}-tab`)?.focus();
                }}>
                {(["result", "sql"] as const).map(pane => (
                    <button key={pane} type="button" role="tab" id={`${paneId}-${pane}-tab`}
                        aria-selected={selectedPane === pane} aria-controls={`${paneId}-${pane}-panel`}
                        tabIndex={selectedPane === pane ? 0 : -1} onClick={() => setSelectedPane(pane)}>
                        {pane === "result" ? <><Terminal size={14} aria-hidden="true"/> Result</>
                            : <><Database size={14} aria-hidden="true"/> SQL</>}
                    </button>
                ))}
            </div>
            <div className="output-content" role="tabpanel" id={`${paneId}-result-panel`}
                aria-labelledby={`${paneId}-result-tab`} hidden={selectedPane !== "result"} tabIndex={0}>
                {!activeTab.result && !activeTab.error && !activeTab.busy && (
                    <div className="empty-state">
                        <div className="empty-icon"><Play size={20}/></div>
                        <strong>Ready to run</strong>
                        <p>Write any PHP snippet and press Run, or open a Laravel project.</p>
                    </div>
                )}
                {activeTab.result?.meta?.result_partial && <p role="status">Partial result. Some items or values were truncated.</p>}
                {copyError && <div role="alert" className="error-block">{copyError}</div>}
                {activeTab.result?.meta?.output_truncated && <div role="status" className="error-block">Output truncated at 1 MiB.</div>}
                {activeTab.error
                    ? <RunError error={activeTab.error}/>
                    : activeTab.result?.success === false && <RunError error={activeTab.result.error}/>}
                {activeTab.result?.output && <>
                    <div className="result-label">STDOUT</div>
                    <pre>{activeTab.result.output}</pre>
                </>}
                {activeTab.result?.success && <>
                    <div className="result-header">
                        <div className="result-label">RESULT</div>
                        <button type="button" className="copy-btn" onClick={copyResult}>
                            {copied ? <Check size={12}/> : <Copy size={12}/>}
                            {copied ? "Copied" : meta?.result_partial ? "Copy partial result" : "Copy"}
                        </button>
                    </div>
                    <ResultTree value={activeTab.result.result}/>
                </>}
                {activeTab.result?.meta?.page_cursor && <button className="secondary" disabled={activeTab.busy} onClick={loadMore}>
                    {activeTab.busy ? "Loading…" : "Load 50 more"}
                </button>}
            </div>
            <div className="output-content" role="tabpanel" id={`${paneId}-sql-panel`}
                aria-labelledby={`${paneId}-sql-tab`} hidden={selectedPane !== "sql"} tabIndex={0}>
                <QueryInspector key={activeTab.id} queries={meta?.queries} total={meta?.query_count}/>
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
