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

const MODEL_TERMINALS = new Set(["first", "firstorfail", "find", "findorfail", "sole"]);

function inferClass(expression: string): string | undefined {
    const constructed = expression.match(/^new\s+([\\\w]+)\b/);
    if (constructed) return constructed[1];

    const root = expression.match(/^([\\\w]+)\s*::\s*/);
    if (!root) return undefined;
    let rest = expression.slice(root[0].length);
    while (rest) {
        const call = rest.match(/^(\w+)\s*\(/);
        if (!call) return undefined;
        const tokens = /"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|[()]/g;
        tokens.lastIndex = call[0].length;
        let depth = 1;
        let token: RegExpExecArray | null;
        while ((token = tokens.exec(rest))) {
            if (token[0] === "(") depth++;
            if (token[0] === ")" && --depth === 0) break;
        }
        if (!token) return undefined;
        rest = rest.slice(tokens.lastIndex).trimStart();
        if (!rest) return MODEL_TERMINALS.has(call[1].toLowerCase()) ? root[1] : undefined;
        if (!rest.startsWith("->")) return undefined;
        rest = rest.slice(2).trimStart();
    }
    return undefined;
}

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
        const assignments = [...previous.matchAll(new RegExp(`\\$${variable}\\s*=(?!=|>)\\s*([^;]*)`, "g"))];
        const assigned = assignments[assignments.length - 1]?.[1];
        const inferred = assigned && inferClass(assigned.trim());
        const entry = inferred ? findClass(inferred) : undefined;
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
                sortText: `1${name}`, range, detail: "Attribute",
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
