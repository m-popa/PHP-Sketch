import type * as Monaco from "monaco-editor";

export type ProjectIndex = {
    classes: {name: string; qualified: string; methods: string[]; relationships?: string[]; attributes?: string[]}[];
    limited: boolean;
};

export type LaravelProjectMetadata = {
    columns: Record<string, string[]>;
    frameworkMethods: Record<string, string[]>;
    failed: number;
};

export function phpCompletions(
    monaco: typeof Monaco, model: Monaco.editor.ITextModel, position: Monaco.Position, index: ProjectIndex, metadata?: LaravelProjectMetadata,
): Monaco.languages.CompletionList {
    const word = model.getWordUntilPosition(position);
    const line = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
    const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
    const member = line.match(/(\$[a-zA-Z_]\w*)->\s*$/);
    const findClass = (name: string) => {
        const normalized = name.replace(/^\\/, "").toLowerCase();
        const matches = index.classes.filter(entry => entry.qualified.toLowerCase() === normalized || entry.name.toLowerCase() === normalized);
        return matches.length === 1 ? matches[0] : undefined;
    };
    const hasArguments = /^\s*\(/.test(model.getLineContent(position.lineNumber).slice(word.endColumn - 1));
    if (member) {
        const start = Math.max(1, position.lineNumber - 150);
        const previous = model.getValueInRange(new monaco.Range(start, 1, position.lineNumber, word.startColumn));
        const variable = member[1].slice(1);
        const assignments = [...previous.matchAll(new RegExp(`\\$${variable}\\s*=(?!=|>)\\s*([^;\\n]*)`, "g"))];
        const assigned = assignments[assignments.length - 1]?.[1];
        const inferred = assigned?.match(/^new\s+([\\\w]+)\b|^([\\\w]+)::(?:first|firstOrFail|find|findOrFail)\s*\(/);
        const entry = inferred && findClass(inferred[1] || inferred[2]);
        const relationships = new Set(entry?.relationships ?? []);
        const methods = (entry?.methods ?? []).map(name => {
                const relationship = relationships.has(name);
                return {
                    label: relationship ? name : `${name}()`, filterText: name, sortText: `0${name}`,
                    kind: relationship ? monaco.languages.CompletionItemKind.Reference : monaco.languages.CompletionItemKind.Method,
                    insertText: relationship || hasArguments ? name : `${name}()`,
                    range, detail: relationship ? "Eloquent relationship" : "Project method",
                };
        });
        const attributes = new Set([...(entry?.attributes ?? []), ...(entry ? metadata?.columns[entry.qualified] ?? [] : [])]);
        const projectMembers = new Set((entry?.methods ?? []).map(name => name.toLowerCase()));
        const frameworkMethods = entry ? metadata?.frameworkMethods[entry.qualified] ?? [] : [];
        const inherited = frameworkMethods.filter(name => !projectMembers.has(name.toLowerCase())).map(name => ({
            label: `${name}()`, filterText: name, sortText: `2${name}`,
            kind: monaco.languages.CompletionItemKind.Event, insertText: hasArguments ? name : `${name}()`,
            range, detail: "Laravel",
        }));
        return {
            suggestions: [...methods, ...inherited, ...[...attributes].filter(name => !relationships.has(name)).map(name => ({
                label: name, kind: monaco.languages.CompletionItemKind.Property, insertText: name,
                sortText: `1${name}`, range, detail: "Eloquent attribute",
            }))],
        };
    }
    if (line.trimEnd().endsWith("::")) return {suggestions: []};
    if (!word.word || /[\\$]$/.test(line)) return {suggestions: []};
    const prefix = word.word.toLowerCase();
    return {
        suggestions: index.classes.filter(entry => entry.name.toLowerCase().startsWith(prefix)).slice(0, 40).map(entry => ({
            label: entry.name, kind: monaco.languages.CompletionItemKind.Class, detail: entry.qualified,
            insertText: entry.qualified.includes("\\") ? `\\${entry.qualified}` : entry.name, range, documentation: entry.qualified,
        })),
    };
}
