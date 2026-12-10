import {createTab} from "./tabs";
import type {Tab} from "../types";

export type Session = {tabs: Tab[]; activeTabId: string; closedTabs: Tab[]};
export const SESSION_KEY = "workspace-session-v1";
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
function restoreTab(value: unknown): Tab | null {
    if (!isRecord(value) || typeof value.id !== "string" || typeof value.code !== "string" || typeof value.project !== "string") return null;
    if (value.phpPath !== null && typeof value.phpPath !== "string") return null;
    let ssh: Tab["ssh"] = null;
    if (isRecord(value.ssh)) {
        const candidate = value.ssh;
        if (["id", "label", "host", "user", "appFolder", "privateKey", "phpPath", "color"].every(key => typeof candidate[key] === "string") && typeof candidate.port === "number") {
            ssh = candidate as unknown as NonNullable<Tab["ssh"]>;
        } else return null;
    } else if (value.ssh !== null) return null;
    const candidate = value.docker;
    const docker = !ssh && isRecord(candidate) && (value.project || candidate.mode === "container" || typeof candidate.composeFolder === "string") && typeof candidate.service === "string"
        && typeof candidate.workdir === "string" && typeof candidate.phpPath === "string"
        ? {mode: candidate.mode === "container" ? "container" as const : "compose" as const, laravel: candidate.laravel === true, composeFolder: typeof candidate.composeFolder === "string" ? candidate.composeFolder : undefined, service: candidate.service, workdir: candidate.workdir, phpPath: candidate.phpPath} : undefined;
    return {...createTab(value.phpPath), id: value.id, code: value.code, project: value.project, ssh, docker,
        error: value.busy ? "The previous execution was interrupted. Run again when ready." : ""};
}
export function freshSession(): Session {
    const tab = createTab();
    return {tabs: [tab], activeTabId: tab.id, closedTabs: []};
}
export function parseSession(raw: string): Session {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.tabs) || !Array.isArray(value.closedTabs)) throw new Error("Unrecognized saved workspace");
    const tabs = value.tabs.map(restoreTab);
    const closedTabs = value.closedTabs.map(restoreTab);
    if (!tabs.length || tabs.some(tab => !tab) || closedTabs.some(tab => !tab)) throw new Error("Saved workspace contains invalid tabs");
    const valid = tabs as Tab[];
    if (new Set([...valid, ...closedTabs as Tab[]].map(tab => tab.id)).size !== valid.length + closedTabs.length) throw new Error("Saved workspace contains duplicate tab identifiers");
    return {tabs: valid, activeTabId: valid.some(tab => tab.id === value.activeTabId) ? value.activeTabId as string : valid[0].id, closedTabs: (closedTabs as Tab[]).slice(-10)};
}
export function serializeSession(session: Session): string {
    const save = ({id, project, phpPath, ssh, docker, code, busy}: Tab) => ({id, project, phpPath, ssh, docker, code, busy});
    return JSON.stringify({version: 1, tabs: session.tabs.map(save), activeTabId: session.activeTabId, closedTabs: session.closedTabs.slice(-10).map(save)});
}
