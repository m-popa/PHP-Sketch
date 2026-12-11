import {version} from "../package.json";
import {shortcutConflict} from "./lib/shortcuts";
import {useEffect, useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import {Check, ChevronRight, Cpu, FolderOpen, Info, Keyboard, Plug, RotateCcw, Search, Settings, X} from "lucide-react";

export type PhpBinary = {
    path: string;
    version: string;
    label: string;
};

export type ShortcutAction =
    | "run"
    | "stop"
    | "reopenTab"
    | "newTab"
    | "closeTab"
    | "openProject"
    | "reindexProject"
    | "clearOutput"
    | "openSsh"
    | "openSettings";

export type Keybindings = Record<ShortcutAction, string>;

export const DEFAULT_KEYBINDINGS: Keybindings = {
    run: "Mod+R",
    stop: "Mod+.",
    reopenTab: "Mod+Shift+T",
    newTab: "Mod+T",
    closeTab: "Mod+W",
    openProject: "Mod+O",
    reindexProject: "Mod+Shift+.",
    clearOutput: "Ctrl+L",
    openSsh: "Mod+Shift+S",
    openSettings: "Mod+,",
};

const ACTION_LABELS: Record<ShortcutAction, string> = {
    run: "Run Snippet",
    stop: "Stop Execution",
    reopenTab: "Reopen Closed Tab",
    newTab: "New Tab",
    closeTab: "Close Tab",
    openProject: "Open Project",
    reindexProject: "Reindex Project",
    clearOutput: "Clear Output",
    openSsh: "Connect via SSH",
    openSettings: "Open Settings",
};

export function formatShortcut(combo: string): string {
    return combo
        .replace(/Mod\+/g, "⌘+")
        .replace(/Ctrl\+/g, "⌃+")
        .replace(/Alt\+/g, "⌥+")
        .replace(/Shift\+/g, "⇧+");
}

export function eventToCombo(e: KeyboardEvent): string | null {
    const key = e.key;
    if (["Meta", "Control", "Alt", "Shift"].includes(key)) return null;
    const parts: string[] = [];
    if (e.metaKey) parts.push("Mod");
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");
    if (parts.length === 0) return null;

    let normalized = key.length === 1 ? key.toUpperCase() : key;
    if (e.code.startsWith("Key")) {
        normalized = e.code.slice(3);
    } else if (e.code.startsWith("Digit")) {
        normalized = e.code.slice(5);
    } else if (e.code === "Comma") {
        normalized = ",";
    } else if (e.code === "Period") {
        normalized = ".";
    }
    parts.push(normalized);
    return parts.join("+");
}

type Props = {
    mcpContainer: (element: HTMLDivElement | null) => void;
    keybindings: Keybindings;
    onChange: (next: Keybindings) => void;
    phpBinaries: PhpBinary[];
    phpPath: string;
    onPhpPathChange: (path: string) => void;
    onClose: () => void;
};

const SETTINGS_SECTIONS = [
    {id: "shortcuts", title: "Shortcuts", Icon: Keyboard},
    {id: "php", title: "PHP", Icon: Cpu},
    {id: "mcp", title: "MCP", Icon: Plug},
    {id: "about", title: "About", Icon: Info},
] as const;

export function SettingsModal({keybindings, onChange, phpBinaries, phpPath, onPhpPathChange, onClose, mcpContainer}: Props) {
    const [tab, setTab] = useState<(typeof SETTINGS_SECTIONS)[number]["id"]>("shortcuts");
    const [customPath, setCustomPath] = useState(() => phpBinaries.some(binary => binary.path === phpPath) ? "" : phpPath);
    const [pathError, setPathError] = useState("");
    const [search, setSearch] = useState("");
    const [shortcutError, setShortcutError] = useState("");
    const [recording, setRecording] = useState<ShortcutAction | null>(null);

    useEffect(() => {
        if (!recording) return;
        const onKeyDown = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === "Escape") {
                setRecording(null);
                return;
            }
            const combo = eventToCombo(e);
            if (combo) {
                const conflict = shortcutConflict(combo, recording, keybindings);
                if (conflict) { setShortcutError(conflict); return; }
                setShortcutError("");
                onChange({...keybindings, [recording]: combo});
                setRecording(null);
            }
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    }, [recording, keybindings, onChange]);

    const detectedPath = phpBinaries.some(binary => binary.path === phpPath);
    const customActive = Boolean(phpPath) && !detectedPath;
    const selectRuntime = (path: string) => {
        setPathError("");
        onPhpPathChange(path);
    };

    const browseRuntime = async () => {
        setPathError("");
        try {
            const selected = await open({directory: false, multiple: false, title: "Select PHP binary"});
            if (typeof selected === "string") setCustomPath(selected);
        } catch (error) {
            setPathError(String(error));
        }
    };

    const entries = (Object.keys(ACTION_LABELS) as ShortcutAction[]).filter((action) =>
        ACTION_LABELS[action].toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-card settings-card" role="dialog" aria-modal="true" aria-labelledby="settings-title"
                onClick={(e) => e.stopPropagation()}>
                <header className="modal-head settings-header">
                    <div className="settings-title">
                        <span className="settings-title-icon"><Settings size={19} aria-hidden="true"/></span>
                        <h2 id="settings-title">Settings</h2>
                    </div>
                    <button type="button" className="tab-close" onClick={onClose} aria-label="Close settings">
                        <X size={18}/>
                    </button>
                </header>

                <div className="settings-body">
                    <nav className="settings-nav" aria-label="Settings sections">
                        {SETTINGS_SECTIONS.map(({id, title, Icon}) => (
                            <button key={id} type="button" aria-current={tab === id ? "true" : undefined}
                                onClick={() => {
                                    setRecording(null);
                                    setTab(id);
                                }}>
                                <Icon size={16} aria-hidden="true"/>
                                <span>{title}</span>
                                {tab === id && <ChevronRight className="settings-nav-chevron" size={14} aria-hidden="true"/>}
                            </button>
                        ))}
                    </nav>

                    <div className="settings-content">
                        {tab === "mcp" ? <div ref={mcpContainer}/> : tab === "php" ? (
                            <div className="php-settings">
                                <div className="settings-section-head">
                                    <h3>Default PHP runtime</h3>
                                    <p>Used for local snippets opened without a project.</p>
                                </div>
                                <div className="settings-runtime-list" aria-label="PHP runtimes">
                                    <button type="button" className="settings-runtime" aria-pressed={!phpPath}
                                        onClick={() => selectRuntime("")}>
                                        <span><strong>Automatic</strong><small>Use PHP from PATH or an installed binary</small></span>
                                        {!phpPath && <Check size={16} aria-hidden="true"/>}
                                    </button>
                                    {phpBinaries.map(binary => (
                                        <button key={binary.path} type="button" className="settings-runtime"
                                            aria-pressed={phpPath === binary.path} onClick={() => selectRuntime(binary.path)}>
                                            <span>
                                                <strong>{binary.label}</strong>
                                                <small className="settings-path" title={binary.path}>{binary.path}</small>
                                            </span>
                                            {phpPath === binary.path && <Check size={16} aria-hidden="true"/>}
                                        </button>
                                    ))}
                                    {customActive && (
                                        <div className="settings-runtime settings-runtime-current" role="status">
                                            <span><strong>Custom binary in use</strong><small className="settings-path">{phpPath}</small></span>
                                            <Check size={16} aria-hidden="true"/>
                                        </div>
                                    )}
                                </div>
                                <form className="settings-custom-runtime" onSubmit={(event) => {
                                    event.preventDefault();
                                    if (customPath.trim()) selectRuntime(customPath.trim());
                                }}>
                                    <label htmlFor="settings-php-path">Custom PHP binary</label>
                                    <div className="settings-path-row">
                                        <input id="settings-php-path" value={customPath} placeholder="/opt/homebrew/bin/php"
                                            spellCheck={false} onChange={(event) => setCustomPath(event.target.value)}/>
                                        <button type="button" className="secondary" onClick={browseRuntime}>
                                            <FolderOpen size={14} aria-hidden="true"/> Browse
                                        </button>
                                        <button type="submit" className="run-button"
                                            disabled={!customPath.trim() || customPath.trim() === phpPath}>Use path</button>
                                    </div>
                                    {pathError && <p role="alert" className="error-block">{pathError}</p>}
                                </form>
                            </div>
                        ) : tab === "shortcuts" ? (
                            <>
                                <div className="settings-section-head settings-shortcuts-head">
                                    <h3>Keyboard shortcuts</h3>
                                    <button type="button" className="secondary" onClick={() => {
                                        setRecording(null);
                                        setShortcutError("");
                                        onChange({...DEFAULT_KEYBINDINGS});
                                    }}>
                                        <RotateCcw size={13} aria-hidden="true"/> Reset defaults
                                    </button>
                                </div>
                                <label className="settings-search">
                                    <Search size={15} aria-hidden="true"/>
                                    <input type="search" aria-label="Search shortcuts" placeholder="Search shortcuts"
                                        value={search} onChange={(e) => setSearch(e.target.value)}/>
                                </label>
                                {shortcutError && <p role="alert" className="error-block">{shortcutError}</p>}
                                <div className="shortcuts-list">
                                    {entries.length === 0 && <p className="muted">No matching shortcuts.</p>}
                                    {entries.map((action) => {
                                        const isRec = recording === action;
                                        return (
                                            <div key={action} className="shortcut-row">
                                                <span className="shortcut-label">{ACTION_LABELS[action]}</span>
                                                <button
                                                    type="button"
                                                    className={`shortcut-key${isRec ? " recording" : ""}`}
                                                    onClick={() => setRecording(isRec ? null : action)}
                                                >
                                                    {isRec ? "Press keys…" : (formatShortcut(keybindings[action]) || "Unassigned")}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        ) : (
                            <div className="about-panel">
                                <img className="brand-mark" width={48} height={48} alt="" src={new URL("../src-tauri/icons/128x128.png", import.meta.url).href}/>
                                <h3>PHP Sketch</h3>
                                <p className="muted">Version {version} · MIT License</p>
                                <p className="about-desc">Created and open sourced by Mihai Popa.</p>
                                <p className="about-desc">
                                    A local-first, open-source PHP &amp; Laravel snippet workbench built with Tauri, Rust, and React.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
