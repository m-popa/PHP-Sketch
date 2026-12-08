import type {ReactNode} from "react";
import Editor from "@monaco-editor/react";
import {Braces} from "lucide-react";
import {tabTitle} from "../lib/tabs";
import {defineMonacoThemes, registerPhpSnippetTokenizer, type ThemeId} from "../themes";
import type {Tab} from "../types";

export function SnippetEditor({activeTab, theme, onCodeChange, phpSelector}: {
    activeTab: Tab; theme: ThemeId; onCodeChange: (code: string) => void; phpSelector: ReactNode;
}) {
    return (
        <div className="pane editor-pane">
            <div className="pane-heading">
                <span>
                    <Braces size={15}/> {tabTitle(activeTab)}
                    {activeTab.ssh
                        ? <span className="ssh-badge">SSH</span>
                        : <span className="local-badge">LOCAL</span>}
                </span>
                {phpSelector}
            </div>
            <div className="editor-host">
                <Editor
                    height="100%"
                    language="php-snippet"
                    path={`tab-${activeTab.id}`}
                    theme={theme}
                    value={activeTab.code}
                    onChange={(value) => onCodeChange(value ?? "")}
                    beforeMount={(monaco) => {
                        registerPhpSnippetTokenizer(monaco);
                        defineMonacoThemes(monaco);
                    }}
                    options={{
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
                    }}
                />
            </div>
        </div>
    );
}
