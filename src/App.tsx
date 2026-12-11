import {Box} from "lucide-react";
import {DockerModal} from "./components/DockerModal";
import {McpPanel} from "./components/McpPanel";
import {PhpSelector} from "./components/PhpSelector";
import {useProjectIndex} from "./hooks/useProjectIndex";
import {usePhpRuntime} from "./hooks/usePhpRuntime";
import {useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import {SshModal} from "./SshModal";
import {SettingsModal, type ShortcutAction} from "./SettingsModal";
import {AppToolbar} from "./components/AppToolbar";
import {TabBar} from "./components/TabBar";
import {SnippetEditor} from "./components/SnippetEditor";
import {OutputPane} from "./components/OutputPane";
import {UpdateModal} from "./components/UpdateModal";
import {useTabs} from "./hooks/useTabs";
import {useAppPreferences} from "./hooks/useAppPreferences";
import {useSnippetRunner} from "./hooks/useSnippetRunner";
import {useAppShortcuts} from "./hooks/useAppShortcuts";
import {useNativeMenu} from "./hooks/useNativeMenu";
import {useReleaseCheck} from "./hooks/useReleaseCheck";
import {SnippetLibraryModal} from "./components/SnippetLibraryModal";

export default function App() {
    const {tabs, activeTab, setActiveTabId, updateTab, addTab, closeTab, reopenTab, canReopen, sessionError} = useTabs();
    const {phpBinaries, refreshPhpBinaries, recentProjects, setRecentProjects, keybindings, setKeybindings,
        sshConnections, setSshConnections, theme, setTheme} = useAppPreferences();
    const [dockerOpen, setDockerOpen] = useState(false);
    const [sshOpen, setSshOpen] = useState(false);
    const [mcpContainer, setMcpContainer] = useState<HTMLDivElement | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [snippetsOpen, setSnippetsOpen] = useState(false);
    const {updateOpen, closeUpdate, updateStatus, checkForUpdates, installUpdate} = useReleaseCheck();
    const php = usePhpRuntime(activeTab);
    const indexableProject = activeTab.ssh || activeTab.docker ? "" : activeTab.project;
    const projectIndex = useProjectIndex(indexableProject, php.runtime?.path);
    const {runSnippet, stopSnippet, loadMore} = useSnippetRunner(tabs, activeTab, php.phpPath, php.refresh, updateTab);
    const openProjectPath = (path: string) => {
        updateTab(activeTab.id, {project: path, phpPath: null, ssh: null, docker: undefined, result: null, error: ""});
        if (path) setRecentProjects((prev) => [path, ...prev.filter((p) => p !== path)].slice(0, 10));
    };

    async function chooseProject() {
        const selected = await open({directory: true, multiple: false, title: "Choose Laravel project"});
        if (typeof selected === "string") {
            openProjectPath(selected);
        }
    }

    const actions: Record<ShortcutAction, () => void> = {
        run: runSnippet, stop: stopSnippet, reopenTab, newTab: () => addTab(), closeTab: () => closeTab(activeTab.id),
        openProject: chooseProject, reindexProject: projectIndex.reindex, clearOutput: () => updateTab(activeTab.id, {result: null, error: ""}),
        openSsh: () => setSshOpen(true), openSettings: () => setSettingsOpen(true),
    };
    const modalOpen = settingsOpen || sshOpen || updateOpen || snippetsOpen || dockerOpen;
    const nativeMenu = useNativeMenu({setTheme, checkUpdates: checkForUpdates, actions, keybindings, blocked: modalOpen});
    useAppShortcuts({keybindings, modalOpen, nativeActive: nativeMenu.active,
        tabIds: tabs.map(tab => tab.id), selectTab: setActiveTabId, actions});

    return (
        <main className="app-shell">
            <AppToolbar activeTab={activeTab} recentProjects={recentProjects} openProjectPath={openProjectPath}
                onRemoveRecent={path => setRecentProjects(previous => previous.filter(project => project !== path))}
                chooseProject={chooseProject} onOpenSsh={() => setSshOpen(true)} theme={theme} setTheme={setTheme}
                onOpenSnippets={() => setSnippetsOpen(true)}
                runSnippet={runSnippet} stopSnippet={stopSnippet} keybindings={keybindings} onOpenSettings={() => setSettingsOpen(true)}/>
            <TabBar tabs={tabs} activeTab={activeTab} setActiveTabId={setActiveTabId} closeTab={closeTab}
                addTab={() => addTab()} reopenTab={reopenTab} canReopen={canReopen} newTabShortcut={keybindings.newTab}/>
            {nativeMenu.error && <div role="alert" className="error-block">{nativeMenu.error}</div>}
            {sessionError && <div role="alert" className="error-block">{sessionError}</div>}
            <section className="workspace">
                <SnippetEditor activeTab={activeTab} theme={theme} projectIndex={projectIndex} reindexShortcut={keybindings.reindexProject}
                    phpSelector={<>
                        {!activeTab.ssh && <button type="button" className="php-runtime-trigger"
                            disabled={activeTab.busy} onClick={() => setDockerOpen(true)}
                            title="Configure Docker Compose for this tab">
                            <Box size={14} aria-hidden="true"/> {activeTab.docker?.service ?? "Docker"}
                        </button>}
                        {!activeTab.docker && (activeTab.ssh ? <span className="muted" title={activeTab.ssh.phpPath}>PHP · SSH</span> :
                        <PhpSelector key={`${activeTab.id}:${activeTab.project}`} runtime={php.runtime} error={php.error} phpPath={php.phpPath}
                            inherited={php.inherited} override={activeTab.phpPath !== null} binaries={phpBinaries}
                            project={Boolean(activeTab.project)} busy={activeTab.busy}
                            onSelect={path => updateTab(activeTab.id, {phpPath: path, result: null, error: ""})}
                            onRemember={() => { php.rememberProject(php.phpPath); updateTab(activeTab.id, {phpPath: null}); }}
                            onRefresh={() => { php.refresh(); refreshPhpBinaries(); }}/>)}</>}

                    onCodeChange={code => updateTab(activeTab.id, {code})}/>
                <OutputPane loadMore={loadMore} activeTab={activeTab}/>
            </section>

            <McpPanel container={mcpContainer} tab={activeTab} phpPath={php.runtime?.path ?? (php.phpPath || null)} blocked={modalOpen}
                onDraft={addTab}/>

            {dockerOpen && <DockerModal project={activeTab.project} current={activeTab.docker}
                onClose={() => setDockerOpen(false)} onSave={docker => {
                    updateTab(activeTab.id, {docker});
                    setDockerOpen(false);
                }}/>}
            {sshOpen && (
                <SshModal
                    connections={sshConnections}
                    activeSsh={activeTab.ssh}
                    onSave={setSshConnections}
                    onConnect={(conn) => updateTab(activeTab.id, {ssh: conn, docker: undefined, result: null, error: ""})}
                    onDisconnect={() => updateTab(activeTab.id, {ssh: null, result: null, error: ""})}
                    onClose={() => setSshOpen(false)}
                />
            )}

            {settingsOpen && (
                <SettingsModal
                    mcpContainer={setMcpContainer}
                    keybindings={keybindings}
                    onChange={setKeybindings}
                    phpBinaries={phpBinaries}
                    phpPath={php.standalone}
                    onPhpPathChange={php.setStandalone}
                    onClose={() => setSettingsOpen(false)}
                />
            )}

            {updateOpen && <UpdateModal updateStatus={updateStatus} onClose={closeUpdate}
                onInstall={installUpdate} runInProgress={tabs.some(tab => tab.busy)}/>}
            {snippetsOpen && <SnippetLibraryModal currentCode={activeTab.code}
                onInsert={code => updateTab(activeTab.id, {code})} onClose={() => setSnippetsOpen(false)}/>}
        </main>
    );
}
