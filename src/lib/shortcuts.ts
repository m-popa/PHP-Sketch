export function toNativeShortcut(combo: string): string {
    const keys: Record<string, string> = {Mod: "CommandOrControl", Ctrl: "Control", ",": "Comma", ".": "Period", " ": "Space", "=": "Equal", "-": "Minus", "[": "BracketLeft", "]": "BracketRight", "/": "Slash", "\\": "Backslash", "'": "Quote", ";": "Semicolon", "`": "Backquote"};
    return combo.split("+").map(part => keys[part] ?? part).join("+");
}
export function shortcutConflict(combo: string, current: string, bindings: Record<string, string>): string | null {
    const reserved = ["Mod+Q", "Mod+H", "Mod+Alt+H", "Mod+M", "Mod+C", "Mod+V", "Mod+X", "Mod+A", "Mod+Z", "Mod+Shift+Z"];
    if (reserved.includes(combo) || /^Mod\+[1-9]$/.test(combo)) return "That shortcut is reserved for standard editing, window controls, or tab selection.";
    const conflict = Object.entries(bindings).find(([action, value]) => action !== current && value === combo);
    return conflict ? `Already assigned to ${conflict[0]}. Choose another shortcut.` : null;
}
