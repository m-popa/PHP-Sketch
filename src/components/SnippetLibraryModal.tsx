import {useEffect, useMemo, useRef, useState} from "react";
import {BookOpen, Check, Code2, Pencil, Plus, Search, Trash2, X} from "lucide-react";

type SavedSnippet = {id: string; title: string; code: string; updatedAt: number};
const STORAGE_KEY = "saved-snippets-v1";

function loadSnippets(): SavedSnippet[] {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
        if (!Array.isArray(value)) return [];
        return value.filter((item): item is SavedSnippet =>
            !!item && typeof item === "object" &&
            typeof item.id === "string" && typeof item.title === "string" &&
            typeof item.code === "string" && typeof item.updatedAt === "number");
    } catch {
        return [];
    }
}

export function SnippetLibraryModal({currentCode, onInsert, onClose}: {
    currentCode: string; onInsert: (code: string) => void; onClose: () => void;
}) {
    const [snippets, setSnippets] = useState(loadSnippets);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [title, setTitle] = useState("");
    const [search, setSearch] = useState("");
    const [editing, setEditing] = useState(false);
    const [message, setMessage] = useState("");
    const dialogRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        dialogRef.current?.focus();
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            }
        };
        document.addEventListener("keydown", onKeyDown, true);
        return () => document.removeEventListener("keydown", onKeyDown, true);
    }, [onClose]);

    const selected = snippets.find(snippet => snippet.id === selectedId) ?? null;
    const visible = useMemo(() => snippets
        .filter(snippet => snippet.title.toLowerCase().includes(search.toLowerCase()) ||
            snippet.code.toLowerCase().includes(search.toLowerCase()))
        .sort((a, b) => b.updatedAt - a.updatedAt), [snippets, search]);

    function persist(next: SavedSnippet[]) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            setSnippets(next);
            setMessage("");
            return true;
        } catch {
            setMessage("Could not save snippets. Local storage may be full.");
            return false;
        }
    }

    function saveCurrent() {
        const nextTitle = title.trim();
        if (!nextTitle || !currentCode.trim()) return;
        const snippet = {id: crypto.randomUUID(), title: nextTitle, code: currentCode, updatedAt: Date.now()};
        if (persist([snippet, ...snippets])) {
            setSelectedId(snippet.id);
            setTitle("");
        }
    }

    function saveTitle() {
        if (!selected || !title.trim()) return;
        const next = snippets.map(snippet => snippet.id === selected.id
            ? {...snippet, title: title.trim(), updatedAt: Date.now()} : snippet);
        if (persist(next)) {
            setEditing(false);
            setTitle("");
        }
    }

    function removeSelected() {
        if (!selected) return;
        const next = snippets.filter(snippet => snippet.id !== selected.id);
        if (persist(next)) {
            setSelectedId(next[0]?.id ?? null);
            setEditing(false);
        }
    }

    return (
        <div className="modal-backdrop">
            <div className="modal-card snippet-library-card" ref={dialogRef} tabIndex={-1}
                role="dialog" aria-modal="true" aria-label="Saved snippets">
                <div className="modal-head">
                    <span><BookOpen size={15}/> Saved Snippets</span>
                    <button type="button" className="tab-close" onClick={onClose} aria-label="Close"><X size={16}/></button>
                </div>
                <div className="snippet-library-body">
                    <aside className="snippet-library-sidebar">
                        <label className="snippet-search">
                            <Search size={14}/>
                            <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search snippets"/>
                        </label>
                        <button type="button" className={`snippet-list-item snippet-current-item${selectedId === null ? " active" : ""}`}
                            onClick={() => {setSelectedId(null); setEditing(false);}}>
                            <span><b>Current editor</b><small>Live preview · {currentCode.trim() ? "Ready to save" : "Empty"}</small></span>
                        </button>
                        <div className="snippet-list">
                            {visible.map(snippet => (
                                <button key={snippet.id} type="button"
                                    className={`snippet-list-item${snippet.id === selectedId ? " active" : ""}`}
                                    onClick={() => {setSelectedId(snippet.id); setEditing(false);}}>
                                    <span><b>{snippet.title}</b><small>{new Date(snippet.updatedAt).toLocaleDateString()}</small></span>
                                </button>
                            ))}
                            {!visible.length && <p className="muted snippet-empty">{snippets.length ? "No matching snippets" : "Your saved snippets will appear here"}</p>}
                        </div>
                        <div className="snippet-sidebar-footer">{snippets.length} saved {snippets.length === 1 ? "snippet" : "snippets"}</div>
                    </aside>
                    <section className="snippet-preview">
                        {selected ? <>
                            <div className="snippet-preview-head">
                                {editing ? <input autoFocus value={title} onChange={event => setTitle(event.target.value)} aria-label="Snippet name"/> :
                                    <h2>{selected.title}</h2>}
                                <div>
                                    {editing ? <button className="secondary" onClick={saveTitle}><Check size={14}/> Save name</button> :
                                        <button className="secondary" onClick={() => {setTitle(selected.title); setEditing(true);}}><Pencil size={14}/> Rename</button>}
                                    <button className="tab-close" onClick={removeSelected} aria-label="Delete snippet"><Trash2 size={14}/></button>
                                </div>
                            </div>
                            <pre className="snippet-preview-code">{selected.code}</pre>
                            <button type="button" className="run-button snippet-insert" onClick={() => {onInsert(selected.code); onClose();}}>
                                Insert into Editor
                            </button>
                        </> : <>
                            <div className="snippet-preview-head snippet-draft-head">
                                <div><h2>Current editor</h2><p>Preview exactly what will be saved</p></div>
                                <span className="snippet-live-badge"><i/> Live</span>
                            </div>
                            {currentCode.trim() ? <pre className="snippet-preview-code">{currentCode}</pre> :
                                <div className="snippet-empty-state"><Code2 size={26}/><p>The editor is empty. Add some code, then save it as a snippet.</p></div>}
                            <div className="snippet-draft-actions">
                                <label>
                                    <span>Snippet name</span>
                                    <input value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Find a user by email"/>
                                </label>
                                <button type="button" className="run-button" disabled={!title.trim() || !currentCode.trim()} onClick={saveCurrent}>
                                    <Plus size={14}/> Save Snippet
                                </button>
                            </div>
                        </>}
                        {message && <p role="alert" className="error-block">{message}</p>}
                    </section>
                </div>
            </div>
        </div>
    );
}
