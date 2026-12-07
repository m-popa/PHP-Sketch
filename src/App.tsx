import {useEffect, useRef, useState} from "react";
import Editor from "@monaco-editor/react";
import {invoke} from "@tauri-apps/api/core";
import {listen} from "@tauri-apps/api/event";
import {open} from "@tauri-apps/plugin-dialog";
import {Braces, Check, ChevronDown, ChevronRight, Copy, Cpu, Database, FolderOpen, History, Palette, Play, Plus, Server, Settings, ShieldAlert, Terminal, X} from "lucide-react";
import {THEME_LIST, ThemeId, applyUiTheme, defineMonacoThemes, isThemeId, registerPhpSnippetTokenizer} from "./themes";
import {SshConnection, SshModal} from "./SshModal";
import {DEFAULT_KEYBINDINGS, Keybindings, SettingsModal, eventToCombo, formatShortcut} from "./SettingsModal";

type QueryLog = {
    sql: string;
    bindings?: unknown[];
    time_ms: number;
};

type RunMeta = {
    time_ms?: number;
    query_count?: number;
    queries?: QueryLog[];
};

type RunResult = {
    success: boolean;
    output?: string;
    result?: unknown;
    error?: { class?: string; message?: string; file?: string; line?: number } | string;
    meta?: RunMeta;
};

type PhpBinary = {
    path: string;
    version: string;
    label: string;
};

type Obj = Record<string, unknown>;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function formatIsoDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function Node({value}: { value: unknown }) {
    const [open, setOpen] = useState(true);

    if (isObj(value) && typeof value.__model === "string") {
        const attrs = (value.attributes ?? {}) as Obj;
        const rels = Object.entries((value.relations ?? {}) as Obj);
        const shortName = value.__model.split("\\").pop() ?? value.__model;
        return (
            <div className="rv-card">
                <button className="rv-head" onClick={() => setOpen(!open)} type="button">
                    {open ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
                    <b>{shortName}</b>
                    <span className="rv-ns">{value.__model}</span>
                    {attrs.id !== undefined && <i>#{String(attrs.id)}</i>}
                </button>
                {open && (
                    <div className="rv-body">
                        {Object.entries(attrs).map(([k, v]) => <Row key={k} k={k} v={v}/>)}
                        {rels.length > 0 && (
                            <div className="rv-rels">
                                <div className="rv-rels-title">Relations ({rels.length})</div>
                                {rels.map(([k, v]) => <Row key={k} k={k} v={v}/>)}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    }

    if (isObj(value) && typeof value.__collection === "string") {
        const items = Object.values((value.items ?? {}) as Obj);
        const count = typeof value.count === "number" ? value.count : items.length;
        return (
            <div className="rv-collection">
                <button className="rv-col-head" onClick={() => setOpen(!open)} type="button">
                    {open ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                    <span>Collection</span>
                    <span className="rv-badge">{count} {count === 1 ? "item" : "items"}</span>
                </button>
                {open && (
                    <div className="rv-col-body">
                        {items.map((it, i) => <Node key={i} value={it}/>)}
                    </div>
                )}
            </div>
        );
    }

    if (Array.isArray(value) || isObj(value)) {
        return <>{Object.entries(value).map(([k, v]) => <Row key={k} k={k} v={v}/>)}</>;
    }

    if (value === null) return <span className="v-null">null</span>;
    if (typeof value === "boolean") return <span className="v-bool">{String(value)}</span>;
    if (typeof value === "number") return <span className="v-num">{value}</span>;
    const str = String(value);
    if (typeof value === "string" && ISO_DATE_RE.test(str)) {
        return <span className="v-date" title={str}>{formatIsoDate(str)}</span>;
    }
    return <span className="v-str">{str}</span>;
}

const Row = ({k, v}: { k: string; v: unknown }) => (
    <div className="rv-row">
        <span className="rv-key">{k}</span>
        <span className="rv-val"><Node value={v}/></span>
    </div>
);

const starter = `// Write PHP directly — no <?php tag needed.

$user = User::first();
$user;`;

type Tab = {
    id: string;
    project: string;
    phpPath: string;
    ssh: SshConnection | null;
    code: string;
    result: RunResult | null;
    busy: boolean;
    error: string;
};

function createTab(phpPath = ""): Tab {
    return {
        id: crypto.randomUUID(),
        project: "",
        phpPath,
        ssh: null,
        code: starter,
        result: null,
        busy: false,
        error: "",
    };
}

function tabTitle(tab: Tab): string {
    if (tab.ssh) return tab.ssh.label || tab.ssh.host;
    if (!tab.project) return "Standalone PHP";
    const parts = tab.project.split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] || tab.project;
}

export default function App() {
    const [phpBinaries, setPhpBinaries] = useState<PhpBinary[]>([]);
    const [recentProjects, setRecentProjects] = useState<string[]>(() => {
        try {
            const raw = localStorage.getItem("recent-projects");
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string") : [];
        } catch {
            return [];
        }
    });
    const [tabs, setTabs] = useState<Tab[]>(() => [createTab(localStorage.getItem("php-path") ?? "")]);
    const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
    const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
    const [copied, setCopied] = useState(false);
    const [queriesOpen, setQueriesOpen] = useState(true);
    const [sshOpen, setSshOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [updateOpen, setUpdateOpen] = useState(false);
    const [updateStatus, setUpdateStatus] = useState<{
        checking: boolean;
        latest?: string;
        url?: string;
        error?: string;
    }>({checking: false});
    const [keybindings, setKeybindings] = useState<Keybindings>(() => {
        try {
            const raw = localStorage.getItem("keybindings");
            return raw ? {...DEFAULT_KEYBINDINGS, ...JSON.parse(raw)} : DEFAULT_KEYBINDINGS;
        } catch {
            return DEFAULT_KEYBINDINGS;
        }
    });
    const [sshConnections, setSshConnections] = useState<SshConnection[]>(() => {
        try {
            const raw = localStorage.getItem("ssh-connections");
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });
    const [theme, setTheme] = useState<ThemeId>(() => {
        const saved = localStorage.getItem("editor-theme") ?? "";
        return isThemeId(saved) ? saved : "github-dark";
    });
    const monacoRef = useRef<any>(null);

    const updateTab = (id: string, patch: Partial<Tab>) => {
        setTabs((prev) => prev.map((t) => (t.id === id ? {...t, ...patch} : t)));
    };

    const addTab = () => {
        const next = createTab(activeTab.phpPath);
        setTabs((prev) => [...prev, next]);
        setActiveTabId(next.id);
    };

    const closeTab = (id: string) => {
        setTabs((prev) => {
            if (prev.length <= 1) return prev;
            const idx = prev.findIndex((t) => t.id === id);
            const next = prev.filter((t) => t.id !== id);
            if (id === activeTabId) {
                const fallback = next[Math.min(idx, next.length - 1)];
                setActiveTabId(fallback.id);
            }
            return next;
        });
    };

    // Apply UI + Monaco theme, persist the choice, and sync the native menu checkmark.
    useEffect(() => {
        applyUiTheme(theme);
        monacoRef.current?.editor.setTheme(theme);
        localStorage.setItem("editor-theme", theme);
        invoke("select_theme", {id: theme}).catch(() => {
        });
    }, [theme]);

    // Native menu -> app.
    useEffect(() => {
        const unsubs = [
            listen<string>("set-theme", (e) => {
                if (isThemeId(e.payload)) setTheme(e.payload);
            }),
            listen("action:ssh", () => setSshOpen(true)),
            listen("action:run", () => runRef.current()),
            listen("action:open-project", () => chooseProjectRef.current()),
            listen("action:settings", () => setSettingsOpen(true)),
            listen("action:check-updates", () => checkForUpdates()),
        ];
        return () => {
            unsubs.forEach((p) => p.then((fn) => fn()));
        };
    }, []);

    // Detect available PHP binaries on startup.
    useEffect(() => {
        invoke<PhpBinary[]>("detect_php_binaries")
            .then((bins) => setPhpBinaries(bins))
            .catch(() => {
            });
    }, []);

    useEffect(() => {
        localStorage.setItem("php-path", activeTab.phpPath);
    }, [activeTab.phpPath]);

    useEffect(() => {
        localStorage.setItem("recent-projects", JSON.stringify(recentProjects));
    }, [recentProjects]);

    useEffect(() => {
        localStorage.setItem("ssh-connections", JSON.stringify(sshConnections));
    }, [sshConnections]);

    const openProjectPath = (path: string) => {
        updateTab(activeTab.id, {project: path, ssh: null, result: null, error: ""});
        setRecentProjects((prev) => [path, ...prev.filter((p) => p !== path)].slice(0, 10));
    };

    async function chooseProject() {
        const selected = await open({directory: true, multiple: false, title: "Choose Laravel project"});
        if (typeof selected === "string") {
            openProjectPath(selected);
        }
    }

    async function checkForUpdates() {
        setUpdateOpen(true);
        setUpdateStatus({checking: true});
        try {
            const res = await fetch("https://api.github.com/repos/laravel-lab/laravel-lab/releases/latest");
            if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
            const data = await res.json();
            setUpdateStatus({
                checking: false,
                latest: data.tag_name ?? data.name,
                url: data.html_url,
            });
        } catch (e) {
            setUpdateStatus({
                checking: false,
                error: e instanceof Error ? e.message : String(e),
            });
        }
    }

    const chooseProjectRef = useRef(chooseProject);
    chooseProjectRef.current = chooseProject;

    async function runSnippet() {
        const tab = activeTab;
        if (tab.busy) return;
        updateTab(tab.id, {busy: true, error: ""});
        try {
            const response = await invoke<RunResult>("run_snippet", {
                projectPath: tab.project || null,
                phpPath: tab.phpPath || null,
                ssh: tab.ssh
                    ? {
                        host: tab.ssh.host,
                        port: tab.ssh.port,
                        user: tab.ssh.user,
                        app_folder: tab.ssh.appFolder,
                        private_key: tab.ssh.privateKey || null,
                        php_path: tab.ssh.phpPath || null,
                    }
                    : null,
                code: tab.code,
            });
            updateTab(tab.id, {result: response, busy: false});
        } catch (e) {
            updateTab(tab.id, {result: null, error: String(e), busy: false});
        }
    }

    // Always points at the latest handlers, so keybinds never use stale state.
    const runRef = useRef(runSnippet);
    runRef.current = runSnippet;
    const addTabRef = useRef(addTab);
    addTabRef.current = addTab;
    const closeTabRef = useRef(() => closeTab(activeTab.id));
    closeTabRef.current = () => closeTab(activeTab.id);

    useEffect(() => {
        localStorage.setItem("keybindings", JSON.stringify(keybindings));
    }, [keybindings]);

    const keybindingsRef = useRef(keybindings);
    keybindingsRef.current = keybindings;

    const modalOpenRef = useRef(false);
    modalOpenRef.current = settingsOpen || sshOpen;

    const tabsRef = useRef(tabs);
    tabsRef.current = tabs;

    useEffect(() => {
        function onKeyDown(e: KeyboardEvent) {
            if (modalOpenRef.current) return;
            if ((e.metaKey || e.ctrlKey) && e.key >= "1" && e.key <= "9") {
                const target = tabsRef.current[Number(e.key) - 1];
                if (target) {
                    e.preventDefault();
                    setActiveTabId(target.id);
                    return;
                }
            }

            const combo = eventToCombo(e);
            if (!combo) return;
            const kb = keybindingsRef.current;

            if (combo === kb.run) {
                e.preventDefault();
                runRef.current();
            } else if (combo === kb.newTab) {
                e.preventDefault();
                addTabRef.current();
            } else if (combo === kb.closeTab) {
                e.preventDefault();
                closeTabRef.current();
            } else if (combo === kb.openProject) {
                e.preventDefault();
                chooseProjectRef.current();
            } else if (combo === kb.clearOutput) {
                e.preventDefault();
                updateTab(tabsRef.current.find((t) => t.id === activeTab.id)?.id ?? activeTab.id, {result: null, error: ""});
            } else if (combo === kb.openSsh) {
                e.preventDefault();
                setSshOpen(true);
            } else if (combo === kb.openSettings) {
                e.preventDefault();
                setSettingsOpen((prev) => !prev);
            }
        }

        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    }, [activeTab.id]);

    return (
        <main className="app-shell">
            <header className="topbar">
                <div className="brand">
                    <div className="brand-mark">L</div>
                    <div><strong>Laravel Lab</strong><small>Local Laravel workbench</small></div>
                </div>
                <div className="project-picker">
                    <span className="project-path" title={activeTab.project}>{activeTab.project || "Standalone PHP (no project)"}</span>
                    {recentProjects.length > 0 && (
                        <label className="theme-picker" title="Recent Projects">
                            <History size={14}/>
                            <select
                                className="theme-select"
                                aria-label="Recent Projects"
                                value=""
                                onChange={(e) => {
                                    if (e.target.value) openProjectPath(e.target.value);
                                }}
                            >
                                <option value="">Recent…</option>
                                {recentProjects.map((p) => {
                                    const name = p.split(/[\\/]/).filter(Boolean).pop() ?? p;
                                    return <option key={p} value={p}>{name}</option>;
                                })}
                            </select>
                        </label>
                    )}
                    <button className="secondary" onClick={chooseProject}><FolderOpen size={16}/> Open project</button>
                    <button className="secondary" onClick={() => setSshOpen(true)} title="Connect via SSH">
                        {activeTab.ssh && <span className="ssh-dot" style={{background: activeTab.ssh.color}}/>}
                        <Server size={15}/> {activeTab.ssh ? (activeTab.ssh.label || activeTab.ssh.host) : "SSH"}
                    </button>
                </div>
                {phpBinaries.length > 0 && (
                    <label className="theme-picker" title="PHP Binary">
                        <Cpu size={14}/>
                        <select
                            className="theme-select"
                            aria-label="PHP Binary"
                            value={activeTab.phpPath}
                            onChange={(e) => updateTab(activeTab.id, {phpPath: e.target.value})}
                        >
                            <option value="">Default (php on PATH)</option>
                            {phpBinaries.map((b) => (
                                <option key={b.path} value={b.path}>{b.label}</option>
                            ))}
                        </select>
                    </label>
                )}
                <label className="theme-picker" title="Editor & UI Theme">
                    <Palette size={14}/>
                    <select
                        className="theme-select"
                        aria-label="Theme"
                        value={theme}
                        onChange={(e) => {
                            if (isThemeId(e.target.value)) setTheme(e.target.value);
                        }}
                    >
                        {THEME_LIST.map((t) => (
                            <option key={t.id} value={t.id}>{t.label}</option>
                        ))}
                    </select>
                </label>
                <button className="run-button" onClick={runSnippet} disabled={activeTab.busy}>
                    <Play size={15} fill="currentColor"/>{activeTab.busy ? "Running…" : "Run"} <kbd>{formatShortcut(keybindings.run).replace(/\+/g, " ")}</kbd>
                </button>
                <button
                    type="button"
                    className="secondary icon-btn"
                    onClick={() => setSettingsOpen(true)}
                    title={`Settings (${formatShortcut(keybindings.openSettings)})`}
                    aria-label="Settings"
                >
                    <Settings size={16}/>
                </button>
            </header>

            <nav className="tabbar" aria-label="Tabs">
                {tabs.map((tab) => {
                    const isActive = tab.id === activeTab.id;
                    return (
                        <div
                            key={tab.id}
                            className={`tab-item${isActive ? " active" : ""}`}
                            onClick={() => setActiveTabId(tab.id)}
                            title={tab.project || "Standalone PHP"}
                        >
                            <span className="tab-label">
                                {tab.ssh && <span className="ssh-dot" style={{background: tab.ssh.color, marginRight: 6}}/>}
                                {tabTitle(tab)}
                            </span>
                            {tabs.length > 1 && (
                                <button
                                    type="button"
                                    className="tab-close"
                                    aria-label="Close tab"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        closeTab(tab.id);
                                    }}
                                >
                                    <X size={12}/>
                                </button>
                            )}
                        </div>
                    );
                })}
                <button type="button" className="tab-add" onClick={addTab} title="New tab (⌘T)">
                    <Plus size={14}/>
                </button>
            </nav>

            <section className="workspace">
                <div className="pane editor-pane">
                    <div className="pane-heading">
                        <span>
                            <Braces size={15}/> {tabTitle(activeTab)}
                            {activeTab.ssh
                                ? <span className="ssh-badge">SSH</span>
                                : <span className="local-badge">LOCAL</span>}
                        </span>
                        <span className="muted">PHP</span>
                    </div>
                    <div className="editor-host">
                        <Editor
                            height="100%"
                            language="php-snippet"
                            path={`tab-${activeTab.id}`}
                            theme={theme}
                            value={activeTab.code}
                            onChange={(value) => updateTab(activeTab.id, {code: value ?? ""})}
                            beforeMount={(monaco) => {
                                monacoRef.current = monaco;
                                registerPhpSnippetTokenizer(monaco);
                                defineMonacoThemes(monaco);
                            }}
                            options={{
                                minimap: {enabled: false},
                                fontSize: 14,
                                fontFamily: "'SFMono-Regular', Menlo, monospace",
                                padding: {top: 18, bottom: 18},
                                scrollBeyondLastLine: false,
                                automaticLayout: true,
                                tabSize: 4,
                                wordWrap: "on",
                                lineNumbers: "on",
                                smoothScrolling: true,
                                overviewRulerLanes: 0,
                                overviewRulerBorder: false,
                                hideCursorInOverviewRuler: true,
                                renderLineHighlight: "none",
                                scrollbar: {
                                    vertical: "auto",
                                    horizontal: "auto",
                                    verticalScrollbarSize: 8,
                                    horizontalScrollbarSize: 8,
                                    useShadows: false,
                                    alwaysConsumeMouseWheel: false,
                                },
                            }}
                            onMount={(editor, monaco) => {
                                monacoRef.current = monaco;
                                const model = editor.getModel();
                                if (model) {
                                    monaco.editor.setModelLanguage(model, "php-snippet");
                                }
                                monaco.editor.setTheme(theme);
                                const run = () => runRef.current();
                                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyR, run);
                                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, run);
                            }}
                        />
                    </div>
                </div>

                <div className="pane output-pane">
                    <div className="pane-heading">
                        <span><Terminal size={15}/> Output</span>
                        <span className="muted">
                            {activeTab.result?.meta?.time_ms !== undefined && `${activeTab.result.meta.time_ms} ms · `}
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
                                        onClick={() => {
                                            navigator.clipboard?.writeText(JSON.stringify(activeTab.result?.result, null, 2));
                                            setCopied(true);
                                            setTimeout(() => setCopied(false), 1500);
                                        }}
                                    >
                                        {copied ? <Check size={12}/> : <Copy size={12}/>}
                                        {copied ? "Copied" : "Copy JSON"}
                                    </button>
                                )}
                            </div>
                            {activeTab.result.success
                                ? <Node value={activeTab.result.result}/>
                                : <pre className="error-block">{JSON.stringify(activeTab.result.error, null, 2)}</pre>}
                        </>}
                        {activeTab.result?.meta?.queries && activeTab.result.meta.queries.length > 0 && (
                            <div className="queries-section">
                                <button
                                    type="button"
                                    className="queries-head"
                                    onClick={() => setQueriesOpen(!queriesOpen)}
                                >
                                    {queriesOpen ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                                    <Database size={12}/>
                                    <span>QUERIES ({activeTab.result.meta.queries.length})</span>
                                    <span className="queries-total">
                                        {activeTab.result.meta.queries.reduce((sum, q) => sum + q.time_ms, 0).toFixed(2)} ms total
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
                        <span>PHP worker</span>
                    </div>
                </div>
            </section>

            <footer className="warning">
                <ShieldAlert size={14}/> Snippets execute with the permissions of your PHP process. Use trusted code
                and local development projects only.
            </footer>

            {sshOpen && (
                <SshModal
                    connections={sshConnections}
                    activeSsh={activeTab.ssh}
                    onSave={setSshConnections}
                    onConnect={(conn) => updateTab(activeTab.id, {ssh: conn, result: null, error: ""})}
                    onDisconnect={() => updateTab(activeTab.id, {ssh: null, result: null, error: ""})}
                    onClose={() => setSshOpen(false)}
                />
            )}

            {settingsOpen && (
                <SettingsModal
                    keybindings={keybindings}
                    onChange={setKeybindings}
                    onClose={() => setSettingsOpen(false)}
                />
            )}

            {updateOpen && (
                <div className="modal-backdrop" onClick={() => setUpdateOpen(false)}>
                    <div className="modal-card" style={{width: "min(440px, 92vw)", minHeight: "auto"}} onClick={(e) => e.stopPropagation()}>
                        <div className="modal-head">
                            <span>Check for Updates</span>
                            <button type="button" className="tab-close" onClick={() => setUpdateOpen(false)} aria-label="Close">
                                <X size={16}/>
                            </button>
                        </div>
                        <div className="ssh-form">
                            <p style={{margin: 0, fontSize: 13}}>
                                Current version: <strong>0.1.0-beta.1</strong>
                            </p>
                            {updateStatus.checking && <p className="muted" style={{margin: 0}}>Checking GitHub Releases…</p>}
                            {updateStatus.error && (
                                <p className="error-block" style={{margin: 0, fontSize: 12}}>
                                    Could not check for updates: {updateStatus.error}
                                </p>
                            )}
                            {!updateStatus.checking && !updateStatus.error && updateStatus.latest && (
                                <p style={{margin: 0, fontSize: 13}}>
                                    Latest release: <strong>{updateStatus.latest}</strong>{" "}
                                    {updateStatus.url && (
                                        <a href={updateStatus.url} target="_blank" rel="noreferrer" style={{color: "var(--accent-text)"}}>
                                            View on GitHub
                                        </a>
                                    )}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}