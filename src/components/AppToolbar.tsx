import {FolderOpen, History, Palette, Play, Server, Settings} from "lucide-react";
import {THEME_LIST, isThemeId, type ThemeId} from "../themes";
import {formatShortcut, type Keybindings} from "../SettingsModal";
import type {Tab} from "../types";

const appIconUrl = new URL("../../src-tauri/icons/128x128.png", import.meta.url).href;

export function AppToolbar({activeTab, recentProjects, openProjectPath, chooseProject, onOpenSsh, theme, setTheme, runSnippet, keybindings, onOpenSettings}: {
    activeTab: Tab; recentProjects: string[]; openProjectPath: (path: string) => void;
    chooseProject: () => void; onOpenSsh: () => void; theme: ThemeId; setTheme: (theme: ThemeId) => void;
    runSnippet: () => void; keybindings: Keybindings; onOpenSettings: () => void;
}) {
    return (
        <header className="topbar">
            <div className="brand">
                <img className="brand-mark" src={appIconUrl} alt="" width={34} height={34}/>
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
                <button className="secondary" onClick={onOpenSsh} title="Connect via SSH">
                    {activeTab.ssh && <span className="ssh-dot" style={{background: activeTab.ssh.color}}/>}
                    <Server size={15}/> {activeTab.ssh ? (activeTab.ssh.label || activeTab.ssh.host) : "SSH"}
                </button>
            </div>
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
                onClick={onOpenSettings}
                title={`Settings (${formatShortcut(keybindings.openSettings)})`}
                aria-label="Settings"
            >
                <Settings size={16}/>
            </button>
        </header>
    );
}
