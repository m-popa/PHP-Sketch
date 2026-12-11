import type {editor as MonacoEditor, Position} from "monaco-editor";
import {useEffect, useRef} from "react";
import {phpCompletions} from "../lib/phpCompletion";
import type {ReactNode} from "react";
import Editor from "@monaco-editor/react";
import {Braces, Check, FileSearch, LoaderCircle} from "lucide-react";
import {tabTitle} from "../lib/tabs";
import {defineMonacoThemes, registerPhpSnippetTokenizer, type ThemeId} from "../themes";
import type {useProjectIndex} from "../hooks/useProjectIndex";
import {formatShortcut} from "../SettingsModal";
import type {Tab} from "../types";

export function SnippetEditor({activeTab, theme, onCodeChange, phpSelector, projectIndex, reindexShortcut}: {
    activeTab: Tab; theme: ThemeId; onCodeChange: (code: string) => void; phpSelector: ReactNode;
    projectIndex: ReturnType<typeof useProjectIndex>; reindexShortcut: string;
}) {
    const {project, index, schema, indexing, readingSchema, indexError, summary, reindex} = projectIndex;
    const laravelContext = useRef(false);
    laravelContext.current = Boolean(activeTab.project || activeTab.ssh || activeTab.docker?.laravel);
    const completionData = useRef({index, metadata: schema ?? undefined});
    completionData.current = {index, metadata: schema ?? undefined};
    const provider = useRef<{dispose: () => void} | null>(null);
    useEffect(() => () => provider.current?.dispose(), []);

    return (
        <div className="pane editor-pane">
            <div className="pane-heading">
                <span>
                    <Braces size={15}/> {tabTitle(activeTab)}
                    {activeTab.ssh
                        ? <span className="ssh-badge">SSH</span>
                        : <span className="local-badge">{activeTab.docker ? "DOCKER" : "LOCAL"}</span>}
                </span>
                <div className="editor-runtime-actions">
                    {project && <button type="button" className="php-runtime-trigger" onClick={reindex}
                        disabled={!projectIndex.canReindex}
                        title={reindexShortcut ? `Index project (${formatShortcut(reindexShortcut)})` : "Index project"}>
                        <FileSearch size={14} aria-hidden="true"/>
                        {indexing === project ? "Indexing…" : index ? "Reindex project" : "Index project"}
                    </button>}
                    {phpSelector}
                </div>
            </div>
            {indexError?.project === project && <p className="error-block" role="alert">{indexError.message}</p>}
            {project && (indexing === project || summary) && <div className="project-index-status" role="status">
                {indexing === project ? <>
                    <LoaderCircle size={13} className="update-spinner" aria-hidden="true"/>
                    {readingSchema ? "Reading Laravel database schema…" : "Scanning project PHP files…"}
                </> : summary && <>
                    <Check size={13} aria-hidden="true"/>
                    {summary.classCount} classes indexed in {(summary.elapsedMs / 1000).toFixed(1)} s
                    {schema && ` · database columns for ${Object.keys(schema.columns).length} models${schema.failed ? ` (${schema.failed} unavailable)` : ""}`}
                    {summary.schemaError && <span title={summary.schemaError}> · Database columns unavailable</span>}
                    {summary.limited && " · 1,500 file limit reached"}
                </>}
            </div>}
            <div className="editor-host">
                <Editor
                    height="100%"
                    language="php-snippet"
                    path={`tab-${activeTab.id}`}
                    theme={theme}
                    value={activeTab.code}
                    onChange={(value) => onCodeChange(value ?? "")}
                    beforeMount={(monaco) => {
                        registerPhpSnippetTokenizer(monaco, () => laravelContext.current);
                        defineMonacoThemes(monaco);
                    }}
                    options={{
                        fixedOverflowWidgets: true,
                        suggestFontSize: 13,
                        suggestLineHeight: 27,
                        wordBasedSuggestions: "off",
                        minimap: {enabled: false},
                        fontSize: 14,
                        fontFamily: "'SFMono-Regular', Menlo, monospace",
                        padding: {top: 18, bottom: 18},
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                        tabSize: 4,
                        wordWrap: "on",
                        lineNumbers: "on",
                        smoothScrolling: true,
                        overviewRulerLanes: 0,
                        overviewRulerBorder: false,
                        hideCursorInOverviewRuler: true,
                        renderLineHighlight: "none",
                        scrollbar: {
                            vertical: "auto",
                            horizontal: "auto",
                            verticalScrollbarSize: 8,
                            horizontalScrollbarSize: 8,
                            useShadows: false,
                            alwaysConsumeMouseWheel: false,
                        },
                    }}
                    onMount={(editor, monaco) => {
                        const model = editor.getModel();
                        if (model) {
                            monaco.editor.setModelLanguage(model, "php-snippet");
                        }
                        monaco.editor.setTheme(theme);
                        provider.current?.dispose();
                        provider.current = monaco.languages.registerCompletionItemProvider("php-snippet", {
                            triggerCharacters: [">", ":"],
                            provideCompletionItems: (model: MonacoEditor.ITextModel, position: Position) => {
                                const {index, metadata} = completionData.current;
                                if (!index || model !== editor.getModel()) return {suggestions: []};
                                return phpCompletions(monaco, model, position, index, metadata);
                            },
                        });
                    }}
                />
            </div>
        </div>
    );
}
