import {useEffect, useRef} from "react";
import {sshPassword} from "../SshModal";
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
    async function execute(page = false) {
        const tab = activeTab;
        if (tab.busy || running.current.has(tab.id)) return;
        const cursor = page ? tab.result?.meta?.page_cursor : null;
        if (page && !cursor) return;
        const started = performance.now();
        const record = {id: crypto.randomUUID(), cancelled: false, prepared: false};
        running.current.set(tab.id, record);
        updateTab(tab.id, {busy: true, runId: record.id, error: "", result: page ? tab.result : null});
        try {
            await invoke("prepare_run", {runId: record.id});
            record.prepared = true;
            if (record.cancelled) throw new Error("Execution stopped.");
            const response = await invoke<RunResult>("run_snippet", {
                runId: record.id, projectPath: tab.project || null, phpPath: phpPath || null,
                docker: tab.docker ?? null,
                ssh: tab.ssh ? {host: tab.ssh.host, port: tab.ssh.port, user: tab.ssh.user,
                    auth_method: tab.ssh.authMethod ?? "key", password: tab.ssh.authMethod === "password" ? sshPassword(tab.ssh) : undefined,
                    app_folder: tab.ssh.appFolder, private_key: tab.ssh.privateKey || null, php_path: tab.ssh.phpPath || null} : null,
                code: cursor ? `@laravel-lab-page ${cursor}` : tab.code,
            });
            if (page && tab.result) {
                if (!response.success) throw new Error(typeof response.error === "string" ? response.error : response.error?.message ?? "Could not load page");
                const prior = tab.result.result as {items: unknown[]};
                const next = response.result as {items: unknown[]; count: number};
                next.items = [...prior.items, ...next.items];
                next.count = next.items.length;
                response.output = tab.result.output;
                response.meta = {...response.meta, result_partial: !!(response.meta?.result_partial || tab.result.meta?.result_partial)};
            }
            response.meta = {...response.meta, elapsed_ms: Math.round(performance.now() - started)};
            updateTab(tab.id, {result: response, busy: false, runId: null}, record.id);
        } catch (error) {
            updateTab(tab.id, {result: page ? tab.result : null, error: String(error), busy: false, runId: null}, record.id);
        } finally {
            if (record.prepared) await invoke("finish_run", {runId: record.id}).catch(console.error);
            running.current.delete(tab.id);
            refreshPhp();
        }
    }
    return {runSnippet: () => execute(), loadMore: () => execute(true), stopSnippet};
}
