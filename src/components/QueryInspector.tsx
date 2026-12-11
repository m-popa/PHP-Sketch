import {useEffect, useId, useRef, useState} from "react";
import {Check, ChevronDown, ChevronRight, Copy, Database, Layers, Search} from "lucide-react";
import type {QueryLog} from "../types";

const EMPTY_QUERIES: QueryLog[] = [];

type QueryEntry = {query: QueryLog; index: number; bindings?: string};
type ClipboardStatus = {id: string; error: boolean};

function timeLabel(duration: number) {
    return `${duration.toFixed(2)} ms`;
}

export function QueryInspector({queries = EMPTY_QUERIES, total}: {queries?: QueryLog[]; total?: number}) {
    const [open, setOpen] = useState(true);
    const [search, setSearch] = useState("");
    const [slowestFirst, setSlowestFirst] = useState(false);
    const [grouped, setGrouped] = useState(false);
    const [clipboard, setClipboard] = useState<ClipboardStatus>();
    const contentId = useId();
    const copyAttempt = useRef(0);

    useEffect(() => {
        setClipboard(undefined);
        return () => { copyAttempt.current++; };
    }, [queries]);

    useEffect(() => {
        if (!clipboard) return;
        const timer = setTimeout(() => setClipboard(undefined), 2200);
        return () => clearTimeout(timer);
    }, [clipboard]);

    const queryCount = Math.max(total ?? 0, queries.length);
    if (!queryCount) return null;

    const term = search.trim().toLowerCase();
    const matching = queries.map((query, index): QueryEntry => ({
        query,
        index,
        bindings: query.bindings?.length ? JSON.stringify(query.bindings) : undefined,
    })).filter(({query, bindings}) =>
        !term || query.sql.toLowerCase().includes(term) || bindings?.toLowerCase().includes(term));

    const groups = new Map<string, QueryEntry[]>();
    if (grouped) {
        for (const entry of matching) {
            const group = groups.get(entry.query.sql);
            if (group) group.push(entry);
            else groups.set(entry.query.sql, [entry]);
        }
    }

    const rows = [...(grouped ? groups.values() : matching.map(entry => [entry]))].map(entries => ({
        entries, duration: entries.reduce((sum, {query}) => sum + query.time_ms, 0),
    }));
    if (slowestFirst) rows.sort((a, b) => b.duration - a.duration);

    async function copy(id: string, value: string) {
        const attempt = ++copyAttempt.current;
        try {
            await navigator.clipboard.writeText(value);
            if (attempt === copyAttempt.current) setClipboard({id, error: false});
        } catch {
            if (attempt === copyAttempt.current) setClipboard({id, error: true});
        }
    }

    function copyButton(id: string, label: string, value: string) {
        const copied = clipboard?.id === id && !clipboard.error;
        return (
            <button type="button" className="copy-btn" onClick={() => void copy(id, value)} aria-label={label}>
                {copied ? <Check size={12} aria-hidden="true"/> : <Copy size={12} aria-hidden="true"/>}
                {copied ? "Copied" : label}
            </button>
        );
    }

    function renderBindings(entry: QueryEntry) {
        return entry.bindings && (
            <div className="query-bindings">
                <span>Bindings</span> <code>{entry.bindings}</code>
                {copyButton(`bindings-${entry.index}`, "Copy bindings", entry.bindings)}
            </div>
        );
    }

    return (
        <section className="queries-section" aria-label="SQL queries">
            <button type="button" className="queries-head" aria-expanded={open} aria-controls={contentId}
                onClick={() => setOpen(previous => !previous)}>
                <Database size={15} aria-hidden="true"/>
                <span>Queries</span>
                <span className="queries-count">{queryCount > queries.length ? `${queries.length} of ${queryCount}` : queryCount}</span>
                {queries.length > 0 && <span className="queries-total">
                    {timeLabel(queries.reduce((sum, query) => sum + query.time_ms, 0))}
                    {queryCount > queries.length && " shown"}
                </span>}
                {open ? <ChevronDown size={14} aria-hidden="true"/> : <ChevronRight size={14} aria-hidden="true"/>}
            </button>
            <div id={contentId} hidden={!open}>
                {queries.length === 0 ? <p className="queries-empty">No query details were retained.</p> : <>
                    <div className="queries-toolbar">
                        <label className="queries-search">
                            <Search size={14} aria-hidden="true"/>
                            <input type="search" aria-label="Search SQL and bindings" placeholder="Search SQL and bindings"
                                value={search} onChange={event => setSearch(event.target.value)}/>
                        </label>
                        <select aria-label="Query sort order" value={slowestFirst ? "slowest" : "execution"}
                            onChange={event => setSlowestFirst(event.target.value === "slowest")}>
                            <option value="execution">Execution order</option>
                            <option value="slowest">{grouped ? "Highest total time" : "Slowest first"}</option>
                        </select>
                        <button className="secondary queries-group" type="button" aria-pressed={grouped}
                            onClick={() => setGrouped(previous => !previous)}>
                            <Layers size={14} aria-hidden="true"/> Group repeats
                        </button>
                    </div>
                    {term && <p className="queries-filter-count" role="status">{matching.length} of {queries.length} captured queries match</p>}
                    {clipboard?.error && <p className="queries-empty error-block" role="alert">Could not copy to the clipboard.</p>}
                    {rows.length ? <ol className="queries-list">
                        {rows.map(({entries, duration}) => {
                            const first = entries[0];
                            const repeated = entries.length > 1;
                            return (
                                <li key={first.index} className="query-item">
                                    <div className="query-top">
                                        <code className="query-sql">{first.query.sql}</code>
                                        <span className="query-time">{timeLabel(duration)}{repeated && " total"}</span>
                                    </div>
                                    <div className="query-item-actions">
                                        {copyButton(`sql-${first.index}`, "Copy SQL", first.query.sql)}
                                    </div>
                                    {repeated ? <details className="query-repeat">
                                        <summary>{entries.length} executions</summary>
                                        <ol className="queries-list">
                                            {entries.map(entry => <li key={entry.index} className="query-occurrence">
                                                <div className="query-top">
                                                    <span>Query {entry.index + 1}</span>
                                                    <span className="query-time">{timeLabel(entry.query.time_ms)}</span>
                                                </div>
                                                {renderBindings(entry)}
                                            </li>)}
                                        </ol>
                                    </details> : renderBindings(first)}
                                </li>
                            );
                        })}
                    </ol> : <p className="queries-empty">No matching queries.</p>}
                </>}
            </div>
        </section>
    );
}
