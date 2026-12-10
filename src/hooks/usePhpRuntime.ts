import {useEffect, useRef, useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import type {Tab} from "../types";

export type PhpRuntime = {path: string; version: string; source: string};
function loadProjects(): Record<string, string> {
    try {
        const value = JSON.parse(localStorage.getItem("project-php-paths") ?? "{}");
        return value && typeof value === "object" && !Array.isArray(value)
            ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string")) : {};
    } catch { return {}; }
}
export function usePhpRuntime(tab: Tab) {
    const [projects, setProjects] = useState(loadProjects);
    const [standalone, setStandalone] = useState(() => localStorage.getItem("standalone-php-path") ?? localStorage.getItem("php-path") ?? "");
    const [revision, setRevision] = useState(0);
    const [state, setState] = useState<{key: string; runtime?: PhpRuntime; error?: string}>({key: ""});
    const inherited = tab.project ? projects[tab.project] ?? "" : standalone;
    const phpPath = tab.phpPath ?? inherited;
    const key = JSON.stringify([tab.id, tab.project, phpPath, Boolean(tab.ssh || tab.docker), revision]);
    const latestKey = useRef(key);
    latestKey.current = key;
    const request = useRef(0);
    useEffect(() => { localStorage.setItem("project-php-paths", JSON.stringify(projects)); }, [projects]);
    useEffect(() => { localStorage.setItem("standalone-php-path", standalone); }, [standalone]);
    useEffect(() => {
        if (tab.ssh || tab.docker) return;
        let cancelled = false;
        const attempt = ++request.current;
        invoke<PhpRuntime>("resolve_php_runtime", {projectPath: tab.project || null, phpPath: phpPath || null})
            .then(runtime => { if (!cancelled && attempt === request.current) setState({key, runtime}); })
            .catch(error => { if (!cancelled && attempt === request.current) setState({key, error: String(error)}); });
        return () => { cancelled = true; };
    }, [key]);
    async function resolveNow() {
        const attempt = ++request.current;
        try {
            const runtime = await invoke<PhpRuntime>("resolve_php_runtime", {projectPath: tab.project || null, phpPath: phpPath || null});
            if (latestKey.current === key && attempt === request.current) setState({key, runtime});
            return runtime;
        } catch (error) {
            if (latestKey.current === key && attempt === request.current) setState({key, error: String(error)});
            throw error;
        }
    }
    return {
        resolveNow,
        phpPath, inherited, standalone, setStandalone,
        runtime: state.key === key ? state.runtime : undefined,
        error: state.key === key ? state.error : undefined,
        refresh: () => setRevision(value => value + 1),
        rememberProject: (path: string) => setProjects(previous => ({...previous, [tab.project]: path})),
    };
}
