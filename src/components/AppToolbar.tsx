import {BookOpen, Check, ChevronDown, Palette, Play, Square, Server, Settings} from "lucide-react";
import {useEffect, useRef, useState} from "react";
import {THEME_LIST, isThemeId, type ThemeId} from "../themes";
import {formatShortcut, type Keybindings} from "../SettingsModal";
import {ProjectSwitcher} from "./ProjectSwitcher";
import type {Tab} from "../types";

const appIconUrl = new URL("../../src-tauri/icons/128x128.png", import.meta.url).href;

export function AppToolbar({activeTab, recentProjects, onRemoveRecent, openProjectPath, chooseProject, onOpenSsh, onOpenSnippets, theme, setTheme, runSnippet, stopSnippet, keybindings, onOpenSettings}: {
    activeTab: Tab; recentProjects: string[]; onRemoveRecent: (path: string) => void; openProjectPath: (path: string) => void;
    chooseProject: () => void; onOpenSsh: () => void; onOpenSnippets: () => void; theme: ThemeId; setTheme: (theme: ThemeId) => void;
    runSnippet: () => void; stopSnippet: () => void; keybindings: Keybindings; onOpenSettings: () => void;
}) {
    const [themeMenuOpen, setThemeMenuOpen] = useState(false);
    const themePickerRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!themeMenuOpen) return;
        const closeOnOutside = (event: PointerEvent) => {
            if (!themePickerRef.current?.contains(event.target as Node)) setThemeMenuOpen(false);
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setThemeMenuOpen(false);
        };
        document.addEventListener("pointerdown", closeOnOutside);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("pointerdown", closeOnOutside);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [themeMenuOpen]);
    const selectedTheme = THEME_LIST.find((candidate) => candidate.id === theme)!;

    return (
        <header className="topbar">
            <div className="brand">
                <img className="brand-mark" src={appIconUrl} alt="" width={34} height={34}/>
                <div><strong>PHP Sketch</strong><small>PHP &amp; Laravel scratchpad</small></div>
            </div>
            <div className="project-picker">
                <ProjectSwitcher key={activeTab.id} project={activeTab.project} remote={Boolean(activeTab.ssh)}
                    recentProjects={recentProjects} onSelect={openProjectPath} onBrowse={chooseProject}
                    onRemoveRecent={onRemoveRecent}/>
                <button className="secondary" onClick={onOpenSsh} title="Connect via SSH">
                    {activeTab.ssh && <span className="ssh-dot" style={{background: activeTab.ssh.color}}/>}
                    <Server size={15}/> {activeTab.ssh ? (activeTab.ssh.label || activeTab.ssh.host) : "SSH"}
                </button>
            </div>
            <button type="button" className="secondary snippets-toolbar-button" onClick={onOpenSnippets} title="Saved snippets">
                <BookOpen size={15}/> Snippets
            </button>
            <div className="theme-picker-wrap" ref={themePickerRef}>
                <button className="theme-picker" type="button" title="Change editor and app theme"
                    aria-label={`Theme: ${selectedTheme.label}`} aria-haspopup="menu" aria-expanded={themeMenuOpen}
                    onClick={() => setThemeMenuOpen(!themeMenuOpen)}>
                    <Palette size={14}/><span>{selectedTheme.label}</span><ChevronDown size={13} className="theme-chevron"/>
                </button>
                {themeMenuOpen && <div className="theme-menu" role="menu" aria-label="Choose a theme">
                    {THEME_LIST.map((t) => (
                        <button key={t.id} type="button" role="menuitemradio" aria-checked={theme === t.id}
                            className={`theme-option${theme === t.id ? " selected" : ""}`}
                            onClick={() => { if (isThemeId(t.id)) setTheme(t.id); setThemeMenuOpen(false); }}>
                            <span className="theme-swatch" aria-hidden="true" style={{background: t.ui.bgPane, borderColor: t.ui.border}}>
                                <i style={{background: t.ui.accent}}/><i style={{background: t.ui.textMuted}}/><i style={{background: t.editor.string}}/>
                            </span>
                            <span className="theme-option-label">{t.label}<small>{t.base === "vs" ? "Light appearance" : "Dark appearance"}</small></span>
                            {theme === t.id && <Check size={15} className="theme-check"/>}
                        </button>
                    ))}
                </div>}
            </div>
            <button className="run-button" onClick={activeTab.busy ? stopSnippet : runSnippet}>
                {activeTab.busy ? <Square size={15} fill="currentColor"/> : <Play size={15} fill="currentColor"/>}{activeTab.busy ? "Stop" : "Run"} {!activeTab.busy && <kbd>{formatShortcut(keybindings.run).replace(/\+/g, " ")}</kbd>}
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
