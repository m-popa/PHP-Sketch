import {useEffect, useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {DEFAULT_KEYBINDINGS, type Keybindings, type PhpBinary} from "../SettingsModal";
import type {SshConnection} from "../SshModal";
import {applyUiTheme, isThemeId, type ThemeId} from "../themes";
export function useAppPreferences(phpPath: string) {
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
    useEffect(() => {
        applyUiTheme(theme);
        localStorage.setItem("editor-theme", theme);
        void invoke("select_theme", {id: theme}).catch(console.error);
    }, [theme]);
    useEffect(() => {
        void invoke<PhpBinary[]>("detect_php_binaries").then(setPhpBinaries).catch(console.error);
    }, []);
    useEffect(() => { localStorage.setItem("php-path", phpPath); }, [phpPath]);
    useEffect(() => { localStorage.setItem("recent-projects", JSON.stringify(recentProjects)); }, [recentProjects]);
    useEffect(() => { localStorage.setItem("ssh-connections", JSON.stringify(sshConnections)); }, [sshConnections]);
    useEffect(() => { localStorage.setItem("keybindings", JSON.stringify(keybindings)); }, [keybindings]);
    return {phpBinaries, recentProjects, setRecentProjects, keybindings, setKeybindings,
        sshConnections, setSshConnections, theme, setTheme};
}
