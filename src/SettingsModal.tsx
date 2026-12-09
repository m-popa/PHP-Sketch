import {version} from "../package.json";
import {shortcutConflict} from "./lib/shortcuts";
import {useEffect, useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import {Cpu, FolderOpen, Info, Keyboard, Plug, RotateCcw, Settings, X} from "lucide-react";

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

export function SettingsModal({keybindings, onChange, phpBinaries, phpPath, onPhpPathChange, onClose, mcpContainer}: Props) {
    const [tab, setTab] = useState<"shortcuts" | "php" | "mcp" | "about">("shortcuts");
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

    const entries = (Object.keys(ACTION_LABELS) as ShortcutAction[]).filter((action) =>
        ACTION_LABELS[action].toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                <div className="modal-head">
                    <span><Settings size={15}/> Settings</span>
                    <div className="modal-actions">
                        {tab === "shortcuts" && (
                            <button
                                type="button"
                                className="secondary"
                                onClick={() => onChange({...DEFAULT_KEYBINDINGS})}
                            >
                                <RotateCcw size={13}/> Reset Defaults
                            </button>
                        )}
                        <button type="button" className="tab-close" onClick={onClose} aria-label="Close">
                            <X size={16}/>
                        </button>
                    </div>
                </div>

                <div className="modal-body">
                    <aside className="ssh-list">
                        <div
                            className={`ssh-item${tab === "shortcuts" ? " active" : ""}`}
                            onClick={() => setTab("shortcuts")}
                        >
                            <Keyboard size={14}/>
                            <span>Shortcuts</span>
                        </div>
                        <div
                            className={`ssh-item${tab === "php" ? " active" : ""}`}
                            onClick={() => setTab("php")}
                        >
                            <Cpu size={14}/>
                            <span>PHP</span>
                        </div>
                        <button type="button" className={`ssh-item mcp-settings-nav${tab === "mcp" ? " active" : ""}`}
                            onClick={() => setTab("mcp")}>
                            <Plug size={14} aria-hidden="true"/>
                            <span>MCP</span>
                        </button>
                        <div
                            className={`ssh-item${tab === "about" ? " active" : ""}`}
                            onClick={() => setTab("about")}
                        >
                            <Info size={14}/>
                            <span>About</span>
                        </div>
                    </aside>

                    <div className="ssh-form">
                        {tab === "mcp" ? <div ref={mcpContainer}/> : tab === "php" ? (
                            <div className="php-settings">
                                <label>
                                    <span>Standalone PHP default</span>
                                    <select
                                        className="php-select-input"
                                        value={phpBinaries.some((b) => b.path === phpPath) ? phpPath : ""}
                                        onChange={(e) => onPhpPathChange(e.target.value)}
                                    >
                                        <option value="">Automatic (PATH / installed PHP)</option>
                                        {phpBinaries.map((b) => (
                                            <option key={b.path} value={b.path}>{b.label}</option>
                                        ))}
                                    </select>
                                </label>
                                <label>
                                    <span>Custom PHP Binary Path</span>
                                    <div className="ssh-key-row">
                                        <input
                                            value={phpPath}
                                            placeholder="/opt/homebrew/bin/php"
                                            onChange={(e) => onPhpPathChange(e.target.value)}
                                        />
                                        <button
                                            type="button"
                                            className="secondary"
                                            onClick={async () => {
                                                const selected = await open({directory: false, multiple: false, title: "Select PHP binary"});
                                                if (typeof selected === "string") onPhpPathChange(selected);
                                            }}
                                        >
                                            <FolderOpen size={14}/> Select
                                        </button>
                                    </div>
                                </label>
                            </div>
                        ) : tab === "shortcuts" ? (
                            <>
                                <input
                                    placeholder="Search shortcuts…"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                />
                                {shortcutError && <p role="alert" className="error-block">{shortcutError}</p>}
                                <div className="shortcuts-list">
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
                                                    {isRec ? "Press keys…" : formatShortcut(keybindings[action])}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        ) : (
                            <div className="about-panel">
                                <img className="brand-mark" width={48} height={48} alt="" src={new URL("../src-tauri/icons/128x128.png", import.meta.url).href}/>
                                <h3>Laravel Lab</h3>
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
