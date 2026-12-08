import {Plus, X} from "lucide-react";
import {tabTitle} from "../lib/tabs";
import {formatShortcut} from "../SettingsModal";
import type {Tab} from "../types";

export function TabBar({tabs, activeTab, setActiveTabId, closeTab, addTab, newTabShortcut}: {
    tabs: Tab[]; activeTab: Tab; setActiveTabId: (id: string) => void;
    closeTab: (id: string) => void; addTab: () => void; newTabShortcut: string;
}) {
    return (
        <nav className="tabbar" aria-label="Tabs">
            {tabs.map((tab) => {
                const isActive = tab.id === activeTab.id;
                return (
                    <div
                        key={tab.id}
                        className={`tab-item${isActive ? " active" : ""}`}
                        onClick={() => setActiveTabId(tab.id)}
                        title={tab.project || "Standalone PHP"}
                    >
                        <span className="tab-label">
                            {tab.ssh && <span className="ssh-dot" style={{background: tab.ssh.color, marginRight: 6}}/>}
                            {tabTitle(tab)}
                        </span>
                        {tabs.length > 1 && (
                            <button
                                type="button"
                                className="tab-close"
                                aria-label="Close tab"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    closeTab(tab.id);
                                }}
                            >
                                <X size={12}/>
                            </button>
                        )}
                    </div>
                );
            })}
            <button type="button" className="tab-add" onClick={addTab} title={`New tab (${formatShortcut(newTabShortcut)})`}>
                <Plus size={14}/>
            </button>
        </nav>
    );
}
