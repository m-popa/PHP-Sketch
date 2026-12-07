import {useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import {FolderOpen, Server, Trash2, X} from "lucide-react";

export type SshConnection = {
    id: string;
    label: string;
    host: string;
    port: number;
    user: string;
    appFolder: string;
    privateKey: string;
    phpPath: string;
    color: string;
};

const COLORS = [
    "#ef4444", "#f97316", "#eab308", "#22c55e",
    "#06b6d4", "#3b82f6", "#a855f7", "#ec4899",
];

function emptyConn(): SshConnection {
    return {
        id: crypto.randomUUID(),
        label: "",
        host: "",
        port: 22,
        user: "forge",
        appFolder: "/home/forge/",
        privateKey: "~/.ssh/id_rsa",
        phpPath: "php",
        color: COLORS[0],
    };
}

type Props = {
    connections: SshConnection[];
    activeSsh: SshConnection | null;
    onSave: (connections: SshConnection[]) => void;
    onConnect: (conn: SshConnection) => void;
    onDisconnect: () => void;
    onClose: () => void;
};

export function SshModal({connections, activeSsh, onSave, onConnect, onDisconnect, onClose}: Props) {
    const [draft, setDraft] = useState<SshConnection>(() => activeSsh ? {...activeSsh} : emptyConn());

    const upsert = (conn: SshConnection) => {
        const exists = connections.some((c) => c.id === conn.id);
        const next = exists ? connections.map((c) => (c.id === conn.id ? conn : c)) : [...connections, conn];
        onSave(next);
    };

    const remove = (id: string) => {
        onSave(connections.filter((c) => c.id !== id));
        if (draft.id === id) setDraft(emptyConn());
    };

    const pickKey = async () => {
        const selected = await open({directory: false, multiple: false, title: "Select Private Key"});
        if (typeof selected === "string") setDraft({...draft, privateKey: selected});
    };

    const valid = draft.host.trim() && draft.user.trim() && draft.appFolder.trim();
    const isSaved = connections.some((c) => c.id === draft.id);

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                <div className="modal-head">
                    <span><Server size={15}/> SSH Connections</span>
                    <div className="modal-actions">
                        {activeSsh && (
                            <button type="button" className="secondary" onClick={() => { onDisconnect(); onClose(); }}>
                                Disconnect
                            </button>
                        )}
                        <button
                            type="button"
                            className="secondary"
                            disabled={!valid}
                            onClick={() => upsert({...draft, label: draft.label.trim() || draft.host.trim()})}
                        >
                            Save
                        </button>
                        <button
                            type="button"
                            className="run-button"
                            disabled={!valid}
                            onClick={() => {
                                const saved = {...draft, label: draft.label.trim() || draft.host.trim()};
                                upsert(saved);
                                onConnect(saved);
                                onClose();
                            }}
                        >
                            {isSaved ? "Connect" : "Save & Connect"}
                        </button>
                        <button type="button" className="tab-close" onClick={onClose} aria-label="Close">
                            <X size={16}/>
                        </button>
                    </div>
                </div>

                <div className="modal-body">
                    <aside className="ssh-list">
                        <button type="button" className="secondary ssh-new" onClick={() => setDraft(emptyConn())}>
                            + New Connection
                        </button>
                        {connections.map((c) => (
                            <div
                                key={c.id}
                                className={`ssh-item${draft.id === c.id ? " active" : ""}`}
                                onClick={() => setDraft({...c})}
                            >
                                <span className="ssh-dot" style={{background: c.color}}/>
                                <span className="ssh-name">{c.label || c.host}</span>
                                <button
                                    type="button"
                                    className="tab-close"
                                    aria-label="Delete"
                                    onClick={(e) => { e.stopPropagation(); remove(c.id); }}
                                >
                                    <Trash2 size={12}/>
                                </button>
                            </div>
                        ))}
                    </aside>

                    <div className="ssh-form">
                        <div className="ssh-grid">
                            <label>
                                <span>Label</span>
                                <input value={draft.label} placeholder="Production" onChange={(e) => setDraft({...draft, label: e.target.value})}/>
                            </label>
                            <div className="ssh-host-row">
                                <label className="flex-1">
                                    <span>Host</span>
                                    <input value={draft.host} placeholder="192.168.1.10" onChange={(e) => setDraft({...draft, host: e.target.value})}/>
                                </label>
                                <label className="ssh-port">
                                    <span>Port</span>
                                    <input type="number" value={draft.port} onChange={(e) => setDraft({...draft, port: Number(e.target.value) || 22})}/>
                                </label>
                            </div>
                            <label>
                                <span>Username</span>
                                <input value={draft.user} placeholder="forge" onChange={(e) => setDraft({...draft, user: e.target.value})}/>
                            </label>
                            <label>
                                <span>Application Folder</span>
                                <input value={draft.appFolder} placeholder="/home/forge/app" onChange={(e) => setDraft({...draft, appFolder: e.target.value})}/>
                            </label>
                        </div>

                        <label>
                            <span>Private Key</span>
                            <div className="ssh-key-row">
                                <input value={draft.privateKey} placeholder="~/.ssh/id_rsa" onChange={(e) => setDraft({...draft, privateKey: e.target.value})}/>
                                <button type="button" className="secondary" onClick={pickKey}><FolderOpen size={14}/> Select</button>
                            </div>
                        </label>

                        <div className="ssh-grid">
                            <label>
                                <span>PHP binary path</span>
                                <input value={draft.phpPath} placeholder="php" onChange={(e) => setDraft({...draft, phpPath: e.target.value})}/>
                            </label>
                            <div>
                                <span className="ssh-field-label">Color</span>
                                <div className="ssh-colors">
                                    {COLORS.map((c) => (
                                        <button
                                            key={c}
                                            type="button"
                                            className={`ssh-swatch${draft.color === c ? " active" : ""}`}
                                            style={{background: c}}
                                            onClick={() => setDraft({...draft, color: c})}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
