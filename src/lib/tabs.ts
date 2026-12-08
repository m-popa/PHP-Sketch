import type {Tab} from "../types";

const starter = `// Write PHP directly — no <?php tag needed.

$user = User::first();
$user;`;

export function createTab(phpPath = ""): Tab {
    return {
        id: crypto.randomUUID(),
        project: "",
        phpPath,
        ssh: null,
        code: starter,
        result: null,
        busy: false,
        error: "",
    };
}

export function tabTitle(tab: Tab): string {
    if (tab.ssh) return tab.ssh.label || tab.ssh.host;
    if (!tab.project) return "Standalone PHP";
    const parts = tab.project.split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] || tab.project;
}

