import {useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import {ShieldAlert} from "lucide-react";
import {SshModal} from "./SshModal";
import {SettingsModal} from "./SettingsModal";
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

export default function App() {
    const {tabs, activeTab, setActiveTabId, updateTab, addTab, closeTab} = useTabs();
    const {phpBinaries, recentProjects, setRecentProjects, keybindings, setKeybindings,
        sshConnections, setSshConnections, theme, setTheme} = useAppPreferences(activeTab.phpPath);
    const [sshOpen, setSshOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const {updateOpen, setUpdateOpen, updateStatus, checkForUpdates} = useReleaseCheck();
    const runSnippet = useSnippetRunner(activeTab, updateTab);
    const openProjectPath = (path: string) => {
        updateTab(activeTab.id, {project: path, ssh: null, result: null, error: ""});
        setRecentProjects((prev) => [path, ...prev.filter((p) => p !== path)].slice(0, 10));
    };

    async function chooseProject() {
        const selected = await open({directory: true, multiple: false, title: "Choose Laravel project"});
        if (typeof selected === "string") {
            openProjectPath(selected);
        }
    }

    useNativeMenu({setTheme, openSsh: () => setSshOpen(true), run: runSnippet,
        openProject: chooseProject, openSettings: () => setSettingsOpen(true), checkUpdates: checkForUpdates});
    useAppShortcuts({keybindings, modalOpen: settingsOpen || sshOpen || updateOpen,
        tabIds: tabs.map(tab => tab.id), selectTab: setActiveTabId,
        actions: {
            run: runSnippet, newTab: addTab, closeTab: () => closeTab(activeTab.id),
            openProject: chooseProject, clearOutput: () => updateTab(activeTab.id, {result: null, error: ""}),
            openSsh: () => setSshOpen(true), openSettings: () => setSettingsOpen(true),
        },
    });

    return (
        <main className="app-shell">
            <AppToolbar activeTab={activeTab} recentProjects={recentProjects} openProjectPath={openProjectPath}
                chooseProject={chooseProject} onOpenSsh={() => setSshOpen(true)} theme={theme} setTheme={setTheme}
                runSnippet={runSnippet} keybindings={keybindings} onOpenSettings={() => setSettingsOpen(true)}/>
            <TabBar tabs={tabs} activeTab={activeTab} setActiveTabId={setActiveTabId} closeTab={closeTab}
                addTab={addTab} newTabShortcut={keybindings.newTab}/>
            <section className="workspace">
                <SnippetEditor activeTab={activeTab} theme={theme}
                    onCodeChange={code => updateTab(activeTab.id, {code})}/>
                <OutputPane activeTab={activeTab}/>
            </section>
            <footer className="warning">
                <ShieldAlert size={14}/> Snippets execute with the permissions of your PHP process. Use trusted code
                and local development projects only.
            </footer>

            {sshOpen && (
                <SshModal
                    connections={sshConnections}
                    activeSsh={activeTab.ssh}
                    onSave={setSshConnections}
                    onConnect={(conn) => updateTab(activeTab.id, {ssh: conn, result: null, error: ""})}
                    onDisconnect={() => updateTab(activeTab.id, {ssh: null, result: null, error: ""})}
                    onClose={() => setSshOpen(false)}
                />
            )}

            {settingsOpen && (
                <SettingsModal
                    keybindings={keybindings}
                    onChange={setKeybindings}
                    phpBinaries={phpBinaries}
                    phpPath={activeTab.phpPath}
                    onPhpPathChange={(p) => updateTab(activeTab.id, {phpPath: p})}
                    onClose={() => setSettingsOpen(false)}
                />
            )}

            {updateOpen && <UpdateModal updateStatus={updateStatus} onClose={() => setUpdateOpen(false)}/>}
        </main>
    );
}
