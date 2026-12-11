export type ThemeId =
    | "laravel-lab-dark"
    | "laravel-lab-light"
    | "github-dark"
    | "github-light"
    | "dracula"
    | "one-dark"
    | "monokai";

export type ThemeDef = {
    id: ThemeId;
    label: string;
    base: "vs" | "vs-dark";
    editor: {
        bg: string;
        fg: string;
        sel: string;
        cursor: string;
        lineNo: string;
        comment: string;
        keyword: string;
        string: string;
        number: string;
        variable: string;
        type: string;
        fn: string;
    };
    ui: {
        bgApp: string;
        bgTopbar: string;
        bgPane: string;
        bgElevated: string;
        bgHover: string;
        bgCard: string;
        bgCardHead: string;
        border: string;
        borderCard: string;
        textPrimary: string;
        textSecondary: string;
        textMuted: string;
        accent: string;
        accentHover: string;
        accentText: string;
        warningBg: string;
        warningBorder: string;
        warningText: string;
        errorText: string;
        valNull: string;
        valBool: string;
        valNum: string;
        valStr: string;
        scrollbarThumb: string;
        scrollbarThumbHover: string;
    };
};

export const THEMES: Record<ThemeId, ThemeDef> = {
    "laravel-lab-dark": {
        id: "laravel-lab-dark",
        label: "PHP Sketch Dark",
        base: "vs-dark",
        editor: {
            bg: "#0d1117",
            fg: "#e6edf3",
            sel: "#163b3a",
            cursor: "#2dd4bf",
            lineNo: "#6e7681",
            comment: "8b949e",
            keyword: "ff7b72",
            string: "a5d6ff",
            number: "79c0ff",
            variable: "2dd4bf",
            type: "56d4c5",
            fn: "c4b5fd",
        },
        ui: {
            bgApp: "#0d1117",
            bgTopbar: "#010409",
            bgPane: "#0d1117",
            bgElevated: "#21262d",
            bgHover: "#30363d",
            bgCard: "#0d1117",
            bgCardHead: "#161b22",
            border: "#212832",
            borderCard: "#1c222b",
            textPrimary: "#e6edf3",
            textSecondary: "#c9d1d9",
            textMuted: "#8b949e",
            accent: "#14b8a6",
            accentHover: "#0d9488",
            accentText: "#5eead4",
            warningBg: "#1c1a12",
            warningBorder: "#6e5416",
            warningText: "#fbbf24",
            errorText: "#ff7b72",
            valNull: "#8b949e",
            valBool: "#c4b5fd",
            valNum: "#5eead4",
            valStr: "#a7f3d0",
            scrollbarThumb: "#ffffff1f",
            scrollbarThumbHover: "#ffffff40",
        },
    },
    "laravel-lab-light": {
        id: "laravel-lab-light",
        label: "PHP Sketch Light",
        base: "vs",
        editor: {
            bg: "#ffffff",
            fg: "#202e2d",
            sel: "#c5eae4",
            cursor: "#0f766e",
            lineNo: "#667b78",
            comment: "657671",
            keyword: "a63e40",
            string: "28634a",
            number: "0f766e",
            variable: "087266",
            type: "11635b",
            fn: "6945a0",
        },
        ui: {
            bgApp: "#f4f8f7",
            bgTopbar: "#fbfdfc",
            bgPane: "#ffffff",
            bgElevated: "#edf4f2",
            bgHover: "#e1eeeb",
            bgCard: "#ffffff",
            bgCardHead: "#f1f7f5",
            border: "#dce8e4",
            borderCard: "#e4ece9",
            textPrimary: "#202e2d",
            textSecondary: "#354b48",
            textMuted: "#556c68",
            accent: "#0f766e",
            accentHover: "#115e59",
            accentText: "#0f6b62",
            warningBg: "#fff8e6",
            warningBorder: "#e8d8a8",
            warningText: "#765310",
            errorText: "#b3353e",
            valNull: "#556c68",
            valBool: "#6945a0",
            valNum: "#0f6b62",
            valStr: "#28634a",
            scrollbarThumb: "#243d3926",
            scrollbarThumbHover: "#243d394d",
        },
    },
    "github-dark": {
        id: "github-dark",
        label: "GitHub Dark",
        base: "vs-dark",
        editor: {
            bg: "#0d1117",
            fg: "#e6edf3",
            sel: "#1f3a5f",
            cursor: "#2f81f7",
            lineNo: "#6e7681",
            comment: "8b949e",
            keyword: "ff7b72",
            string: "a5d6ff",
            number: "79c0ff",
            variable: "ffa657",
            type: "ffa657",
            fn: "d2a8ff",
        },
        ui: {
            bgApp: "#0d1117",
            bgTopbar: "#010409",
            bgPane: "#0d1117",
            bgElevated: "#21262d",
            bgHover: "#30363d",
            bgCard: "#0d1117",
            bgCardHead: "#161b22",
            border: "#212832",
            borderCard: "#1c222b",
            textPrimary: "#e6edf3",
            textSecondary: "#c9d1d9",
            textMuted: "#8b949e",
            accent: "#2f81f7",
            accentHover: "#1f6feb",
            accentText: "#58a6ff",
            warningBg: "#1c1a12",
            warningBorder: "#6e5416",
            warningText: "#d29922",
            errorText: "#ff7b72",
            valNull: "#8b949e",
            valBool: "#d2a8ff",
            valNum: "#79c0ff",
            valStr: "#a5d6ff",
            scrollbarThumb: "#ffffff1f",
            scrollbarThumbHover: "#ffffff40",
        },
    },
    "github-light": {
        id: "github-light",
        label: "GitHub Light",
        base: "vs",
        editor: {
            bg: "#ffffff",
            fg: "#24292f",
            sel: "#b6e3ff",
            cursor: "#0969da",
            lineNo: "#8c959f",
            comment: "6e7781",
            keyword: "cf222e",
            string: "0a3069",
            number: "0550ae",
            variable: "953800",
            type: "953800",
            fn: "8250df",
        },
        ui: {
            bgApp: "#f6f8fa",
            bgTopbar: "#ffffff",
            bgPane: "#ffffff",
            bgElevated: "#eef1f4",
            bgHover: "#eaeef2",
            bgCard: "#ffffff",
            bgCardHead: "#f6f8fa",
            border: "#e1e5e9",
            borderCard: "#e7eaee",
            textPrimary: "#1f2328",
            textSecondary: "#32383f",
            textMuted: "#656d76",
            accent: "#0969da",
            accentHover: "#0550ae",
            accentText: "#0969da",
            warningBg: "#fff8c5",
            warningBorder: "#d4a72c",
            warningText: "#6e5100",
            errorText: "#cf222e",
            valNull: "#656d76",
            valBool: "#8250df",
            valNum: "#0550ae",
            valStr: "#116329",
            scrollbarThumb: "#1f23281f",
            scrollbarThumbHover: "#1f232840",
        },
    },
    dracula: {
        id: "dracula",
        label: "Dracula",
        base: "vs-dark",
        editor: {
            bg: "#282a36",
            fg: "#f8f8f2",
            sel: "#44475a",
            cursor: "#f8f8f0",
            lineNo: "#6272a4",
            comment: "6272a4",
            keyword: "ff79c6",
            string: "f1fa8c",
            number: "bd93f9",
            variable: "ffb86c",
            type: "8be9fd",
            fn: "50fa7b",
        },
        ui: {
            bgApp: "#1e1f29",
            bgTopbar: "#21222c",
            bgPane: "#282a36",
            bgElevated: "#343746",
            bgHover: "#44475a",
            bgCard: "#21222c",
            bgCardHead: "#2d303e",
            border: "#373947",
            borderCard: "#313340",
            textPrimary: "#f8f8f2",
            textSecondary: "#e2e2dc",
            textMuted: "#8be9fd",
            accent: "#ff79c6",
            accentHover: "#ff55b8",
            accentText: "#ffb86c",
            warningBg: "#2b2421",
            warningBorder: "#6b4f35",
            warningText: "#f1fa8c",
            errorText: "#ff5555",
            valNull: "#6272a4",
            valBool: "#bd93f9",
            valNum: "#ffb86c",
            valStr: "#50fa7b",
            scrollbarThumb: "#ffffff24",
            scrollbarThumbHover: "#ffffff44",
        },
    },
    "one-dark": {
        id: "one-dark",
        label: "One Dark",
        base: "vs-dark",
        editor: {
            bg: "#282c34",
            fg: "#abb2bf",
            sel: "#3e4451",
            cursor: "#528bff",
            lineNo: "#636d83",
            comment: "5c6370",
            keyword: "c678dd",
            string: "98c379",
            number: "d19a66",
            variable: "e06c75",
            type: "e5c07b",
            fn: "61afef",
        },
        ui: {
            bgApp: "#21252b",
            bgTopbar: "#21252b",
            bgPane: "#282c34",
            bgElevated: "#2c313c",
            bgHover: "#383e4a",
            bgCard: "#21252b",
            bgCardHead: "#2c313c",
            border: "#303640",
            borderCard: "#2b3039",
            textPrimary: "#abb2bf",
            textSecondary: "#9da5b4",
            textMuted: "#636d83",
            accent: "#528bff",
            accentHover: "#3b78f5",
            accentText: "#e5c07b",
            warningBg: "#2c261f",
            warningBorder: "#5b482c",
            warningText: "#e5c07b",
            errorText: "#e06c75",
            valNull: "#5c6370",
            valBool: "#c678dd",
            valNum: "#d19a66",
            valStr: "#98c379",
            scrollbarThumb: "#ffffff1f",
            scrollbarThumbHover: "#ffffff40",
        },
    },
    monokai: {
        id: "monokai",
        label: "Monokai",
        base: "vs-dark",
        editor: {
            bg: "#272822",
            fg: "#f8f8f2",
            sel: "#49483e",
            cursor: "#f8f8f0",
            lineNo: "#90908a",
            comment: "75715e",
            keyword: "f92672",
            string: "e6db74",
            number: "ae81ff",
            variable: "fd971f",
            type: "66d9ef",
            fn: "a6e22e",
        },
        ui: {
            bgApp: "#1e1f1c",
            bgTopbar: "#1e1f1c",
            bgPane: "#272822",
            bgElevated: "#34352e",
            bgHover: "#44453d",
            bgCard: "#20211c",
            bgCardHead: "#2f3029",
            border: "#34352e",
            borderCard: "#30312b",
            textPrimary: "#f8f8f2",
            textSecondary: "#e6e6de",
            textMuted: "#90908a",
            accent: "#f92672",
            accentHover: "#d81b60",
            accentText: "#fd971f",
            warningBg: "#2b271c",
            warningBorder: "#5c4d26",
            warningText: "#e6db74",
            errorText: "#f92672",
            valNull: "#75715e",
            valBool: "#ae81ff",
            valNum: "#fd971f",
            valStr: "#a6e22e",
            scrollbarThumb: "#ffffff1f",
            scrollbarThumbHover: "#ffffff40",
        },
    },
};

export const THEME_LIST = Object.values(THEMES);

export function isThemeId(value: string): value is ThemeId {
    return Object.prototype.hasOwnProperty.call(THEMES, value);
}

export function applyUiTheme(themeId: ThemeId) {
    const def = THEMES[themeId];
    const root = document.documentElement;
    root.dataset.theme = themeId;
    root.style.colorScheme = def.base === "vs" ? "light" : "dark";

    const vars: Record<string, string> = {
        "--bg-app": def.ui.bgApp,
        "--bg-topbar": def.ui.bgTopbar,
        "--bg-pane": def.ui.bgPane,
        "--bg-elevated": def.ui.bgElevated,
        "--bg-hover": def.ui.bgHover,
        "--bg-card": def.ui.bgCard,
        "--bg-card-head": def.ui.bgCardHead,
        "--border": def.ui.border,
        "--border-card": def.ui.borderCard,
        "--text-primary": def.ui.textPrimary,
        "--text-secondary": def.ui.textSecondary,
        "--text-muted": def.ui.textMuted,
        "--accent": def.ui.accent,
        "--accent-hover": def.ui.accentHover,
        "--accent-text": def.ui.accentText,
        "--warning-bg": def.ui.warningBg,
        "--warning-border": def.ui.warningBorder,
        "--warning-text": def.ui.warningText,
        "--error-text": def.ui.errorText,
        "--val-null": def.ui.valNull,
        "--val-bool": def.ui.valBool,
        "--val-num": def.ui.valNum,
        "--val-str": def.ui.valStr,
        "--scrollbar-thumb": def.ui.scrollbarThumb,
        "--scrollbar-thumb-hover": def.ui.scrollbarThumbHover,
    };

    for (const [key, value] of Object.entries(vars)) {
        root.style.setProperty(key, value);
    }
}

const LARAVEL_METHODS_WITHOUT_REQUIRED_ARGUMENTS = new Set([
    "first", "firstOrFail", "sole", "get", "all",
    "inRandomOrder", "latest", "oldest", "distinct", "count", "exists", "doesntExist",
    "delete", "forceDelete", "restore", "withTrashed", "onlyTrashed", "filter",
    "toArray", "toJson", "toSql", "toRawSql", "paginate", "simplePaginate", "cursorPaginate",
    "fresh", "refresh", "save",
]);

export function registerPhpSnippetTokenizer(monaco: any, hasLaravelContext: () => boolean) {
    if (!monaco.languages.getLanguages().some((l: any) => l.id === "php-snippet")) {
        monaco.languages.register({id: "php-snippet"});
    }
    monaco.languages.setLanguageConfiguration("php-snippet", {
        comments: {
            lineComment: "//",
            blockComment: ["/*", "*/"],
        },
        brackets: [
            ["{", "}"],
            ["[", "]"],
            ["(", ")"],
        ],
        autoClosingPairs: [
            {open: "{", close: "}"},
            {open: "[", close: "]"},
            {open: "(", close: ")"},
            {open: "'", close: "'"},
            {open: "\"", close: "\""},
        ],
    });
    monaco.languages.setMonarchTokensProvider("php-snippet", {
        defaultToken: "",
        tokenPostfix: ".php",
        keywords: [
            "abstract", "and", "array", "as", "break", "callable", "case", "catch",
            "class", "clone", "const", "continue", "declare", "default", "do", "echo",
            "else", "elseif", "empty", "enddeclare", "endfor", "endforeach", "endif",
            "endswitch", "endwhile", "enum", "eval", "exit", "extends", "final",
            "finally", "fn", "for", "foreach", "function", "global", "goto", "if",
            "implements", "include", "include_once", "instanceof", "insteadof",
            "interface", "isset", "list", "match", "namespace", "new", "or",
            "print", "private", "protected", "public", "readonly", "require",
            "require_once", "return", "static", "switch", "throw", "trait", "try",
            "unset", "use", "var", "while", "xor", "yield", "true", "false", "null",
        ],
        tokenizer: {
            root: [
                [/<\?(?:php|=)?|\?>/, "metatag"],
                [/\/\/.*$/, "comment"],
                [/#(?=\[)/, "metatag"],
                [/#.*$/, "comment"],
                [/\/\*/, "comment", "@comment"],
                [/\$[a-zA-Z_\x7f-\xff][a-zA-Z0-9_\x7f-\xff]*/, "variable"],
                [/"([^"\\]|\\.)*$/, "string.invalid"],
                [/"/, "string", "@string_double"],
                [/'([^'\\]|\\.)*$/, "string.invalid"],
                [/'/, "string", "@string_single"],
                [/\d*\.\d+([eE][-+]?\d+)?/, "number.float"],
                [/0[xX][0-9a-fA-F]+/, "number.hex"],
                [/\d+/, "number"],
                [/[A-Z][a-zA-Z0-9_]*(?=\s*::|\\)/, "type"],
                [/[a-zA-Z_\x7f-\xff][a-zA-Z0-9_\x7f-\xff]*/, {
                    cases: {
                        "@keywords": "keyword",
                        "@default": "identifier",
                    },
                }],
                [/[{}()\[\]]/, "delimiter.bracket"],
                [/[;,.]/, "delimiter"],
                [/[=<>!+\-*/%&|^~?:]+/, "operator"],
            ],
            comment: [
                [/[^/*]+/, "comment"],
                [/\*\//, "comment", "@pop"],
                [/[/*]/, "comment"],
            ],
            string_double: [
                [/[^\\"$]+/, "string"],
                [/\$[a-zA-Z_\x7f-\xff][a-zA-Z0-9_\x7f-\xff]*/, "variable"],
                [/\\./, "string.escape"],
                [/"/, "string", "@pop"],
            ],
            string_single: [
                [/[^\\']+/, "string"],
                [/\\./, "string.escape"],
                [/'/, "string", "@pop"],
            ],
        },
    });

    monaco.languages.registerCompletionItemProvider("php-snippet", {
        triggerCharacters: [">", ":"],
        provideCompletionItems(model: any, position: any) {
            const word = model.getWordUntilPosition(position);
            const range = {
                startLineNumber: position.lineNumber,
                endLineNumber: position.lineNumber,
                startColumn: word.startColumn,
                endColumn: word.endColumn,
            };
            const Kind = monaco.languages.CompletionItemKind;
            const source = model.getLineContent(position.lineNumber);
            const prefix = source.slice(0, word.startColumn - 1);
            const laravel = hasLaravelContext();
            const member = /(?:->|::)\s*$/.test(prefix);
            const hasArguments = /^\s*\(/.test(source.slice(word.endColumn - 1));
            const call = (name: string, argumentsOptional = false) => {
                if (hasArguments) return name;
                return argumentsOptional ? `${name}()$0` : `${name}($0)`;
            };

            const methods = [
                "first", "firstOrFail", "firstOrCreate", "firstOrNew", "find", "findOrFail",
                "sole", "value", "get", "all", "where", "orWhere", "whereIn", "whereNotIn",
                "whereNull", "whereNotNull", "whereBetween", "whereHas", "doesntHave",
                "orderBy", "orderByDesc", "inRandomOrder", "latest", "oldest",
                "groupBy", "having", "select", "addSelect", "distinct", "join", "leftJoin",
                "limit", "take", "skip", "offset", "count", "sum", "avg", "min", "max",
                "exists", "doesntExist", "create", "update", "updateOrCreate", "upsert",
                "delete", "forceDelete", "restore", "withTrashed", "onlyTrashed",
                "increment", "decrement", "pluck", "map", "filter", "reject", "each",
                "reduce", "toArray", "toJson", "toSql", "toRawSql", "with", "load",
                "paginate", "simplePaginate", "cursorPaginate", "chunk", "when", "unless",
                "fresh", "refresh", "save",
            ];
            const helpers = [
                "dump", "collect", "now", "today", "config", "env", "app",
                "auth", "request", "response", "route", "view", "abort", "throw_if",
            ];
            const phpFunctions = [
                "array_map", "array_filter", "json_encode", "json_decode",
                "str_contains", "str_replace", "count", "empty", "isset", "sprintf",
            ];
            const keywords = [
                "return", "foreach", "function", "match", "class", "new", "try", "catch",
            ];

            return {
                suggestions: [
                    ...(member && laravel ? methods : []).map((m) => ({
                        label: m,
                        detail: "Laravel",
                        kind: Kind.Event,
                        insertText: call(m, LARAVEL_METHODS_WITHOUT_REQUIRED_ARGUMENTS.has(m)),
                        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                        range,
                    })),
                    ...(member ? [] : laravel ? [...helpers, ...phpFunctions] : phpFunctions).map((h) => ({
                        label: h,
                        detail: helpers.includes(h) ? "Laravel helper" : "PHP built-in",
                        kind: helpers.includes(h) ? Kind.Event : Kind.Function,
                        insertText: call(h),
                        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                        range,
                    })),
                    ...(member ? [] : keywords).map((k) => ({
                        label: k,
                        kind: Kind.Keyword,
                        insertText: k,
                        range,
                    })),
                ],
            };
        },
    });
}

export function defineMonacoThemes(monaco: any) {
    for (const t of THEME_LIST) {
        const e = t.editor;
        const light = t.base === "vs";
        const thumb = light ? "1f2328" : "ffffff";
        monaco.editor.defineTheme(t.id, {
            base: t.base,
            inherit: true,
            rules: [
                {token: "comment", foreground: e.comment, fontStyle: "italic"},
                {token: "keyword", foreground: e.keyword},
                {token: "string", foreground: e.string},
                {token: "number", foreground: e.number},
                {token: "variable", foreground: e.variable},
                {token: "type", foreground: e.type},
                {token: "predefined", foreground: e.fn},
                {token: "delimiter", foreground: e.fg.slice(1)},
                {token: "identifier", foreground: e.fg.slice(1)},
            ],
            colors: {
                "editor.background": e.bg,
                "editor.foreground": e.fg,
                "editorLineNumber.foreground": e.lineNo,
                "editorLineNumber.activeForeground": e.fg,
                "editor.selectionBackground": e.sel,
                "editorCursor.foreground": e.cursor,
                "scrollbar.shadow": "#00000000",
                "scrollbarSlider.background": `#${thumb}1a`,
                "scrollbarSlider.hoverBackground": `#${thumb}33`,
                "scrollbarSlider.activeBackground": `#${thumb}4d`,
            },
        });
    }
}
