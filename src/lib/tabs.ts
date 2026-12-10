import type {Tab} from "../types";

const starter = `// Write PHP directly — no <?php tag needed.

return ['message' => 'Hello from Laravel Lab', 'php' => PHP_VERSION];`;

export function createTab(phpPath: string | null = null): Tab {
    return {
        id: crypto.randomUUID(),
        project: "",
        phpPath,
        ssh: null,
        code: starter,
        result: null,
        busy: false,
        runId: null,
        error: "",
    };
}

export function tabTitle(tab: Tab): string {
    if (tab.ssh) return tab.ssh.label || tab.ssh.host;
    if (!tab.project) return tab.docker?.service || "Standalone PHP";
    const parts = tab.project.split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] || tab.project;
}

