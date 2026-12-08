import {useRef} from "react";
import {invoke} from "@tauri-apps/api/core";
import type {Tab, RunResult} from "../types";
export function useSnippetRunner(activeTab: Tab, updateTab: (id: string, patch: Partial<Tab>) => void) {
    const running = useRef(new Set<string>());
    async function runSnippet() {
        const tab = activeTab;
        if (tab.busy || running.current.has(tab.id)) return;
        running.current.add(tab.id);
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
        } finally {
            running.current.delete(tab.id);
        }
    }

    return runSnippet;
}
