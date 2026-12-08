import {useEffect, useRef} from "react";
import {invoke} from "@tauri-apps/api/core";
import type {Tab, RunResult} from "../types";
type Pending = {id: string; cancelled: boolean; prepared: boolean};
export function useSnippetRunner(tabs: Tab[], activeTab: Tab, phpPath: string, refreshPhp: () => void,
    updateTab: (id: string, patch: Partial<Tab>, expectedRunId?: string) => void) {
    const running = useRef(new Map<string, Pending>());
    async function cancel(record: Pending) {
        record.cancelled = true;
        if (record.prepared) await invoke("cancel_run", {runId: record.id});
    }
    useEffect(() => {
        for (const [tabId, record] of running.current) {
            if (!tabs.some(tab => tab.id === tabId && tab.runId === record.id)) void cancel(record).catch(console.error);
        }
    }, [tabs]);
    async function stopSnippet() {
        const record = running.current.get(activeTab.id);
        if (record) await cancel(record).catch(error => updateTab(activeTab.id, {error: `Could not stop: ${error}`}));
    }
    async function runSnippet() {
        const tab = activeTab;
        if (tab.busy || running.current.has(tab.id)) return;
        const record = {id: crypto.randomUUID(), cancelled: false, prepared: false};
        running.current.set(tab.id, record);
        updateTab(tab.id, {busy: true, runId: record.id, error: "", result: null});
        try {
            await invoke("prepare_run", {runId: record.id});
            record.prepared = true;
            if (record.cancelled) throw new Error("Execution stopped.");
            const response = await invoke<RunResult>("run_snippet", {
                runId: record.id, projectPath: tab.project || null, phpPath: phpPath || null,
                ssh: tab.ssh ? {host: tab.ssh.host, port: tab.ssh.port, user: tab.ssh.user,
                    app_folder: tab.ssh.appFolder, private_key: tab.ssh.privateKey || null, php_path: tab.ssh.phpPath || null} : null,
                code: tab.code,
            });
            updateTab(tab.id, {result: response, busy: false, runId: null}, record.id);
        } catch (error) {
            updateTab(tab.id, {result: null, error: String(error), busy: false, runId: null}, record.id);
        } finally {
            if (record.prepared) await invoke("finish_run", {runId: record.id}).catch(console.error);
            running.current.delete(tab.id);
            refreshPhp();
        }
    }
    return {runSnippet, stopSnippet};
}
