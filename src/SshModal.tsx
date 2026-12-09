import {invoke} from "@tauri-apps/api/core";
import {useEffect, useRef, useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import {FolderOpen, KeyRound, LockKeyhole, Server, Trash2, X} from "lucide-react";

export type SshConnection = {
    id: string;
    label: string;
    host: string;
    port: number;
    user: string;
    appFolder: string;
    authMethod?: "key" | "password";
    privateKey: string;
    phpPath: string;
    color: string;
};

// Credentials live only in this window and are bound to the exact SSH destination.
const passwords = new Map<string, string>();
function identity(conn: SshConnection) {
    return JSON.stringify([conn.id, conn.user, conn.host, conn.port]);
}
export function sshPassword(conn: SshConnection) {
    return passwords.get(identity(conn));
}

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

    const [password, setPassword] = useState(() => activeSsh ? sshPassword(activeSsh) ?? "" : "");
    const [saveMessage, setSaveMessage] = useState("");
    const savedSnapshot = useRef("");
    const modalRef = useRef<HTMLDivElement>(null);
    const select = (conn: SshConnection) => {
        setDraft({...conn});
        setPassword(sshPassword(conn) ?? "");
    };

    const upsert = (conn: SshConnection) => {
        const exists = connections.some((c) => c.id === conn.id);
        const next = exists ? connections.map((c) => (c.id === conn.id ? conn : c)) : [...connections, conn];
        onSave(next);
        savedSnapshot.current = JSON.stringify(conn);
        setSaveMessage("Connection saved");
    };

    useEffect(() => {
        modalRef.current?.focus();
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                onClose();
            }
        };
        document.addEventListener("keydown", closeOnEscape, true);
        return () => document.removeEventListener("keydown", closeOnEscape, true);
    }, [onClose]);

    useEffect(() => {
        setSaveMessage("");
    }, [draft]);

    const remove = (id: string) => {
        onSave(connections.filter((c) => c.id !== id));
        if (draft.id === id) select(emptyConn());
        const removed = connections.find(c => c.id === id);
        if (removed) passwords.delete(identity(removed));
    };

    const pickKey = async () => {
        const selected = await open({directory: false, multiple: false, title: "Select Private Key"});
        if (typeof selected === "string") setDraft({...draft, privateKey: selected});
    };

    const valid = draft.host.trim() && draft.user.trim() && draft.appFolder.trim();
    const [testing, setTesting] = useState(false);
    const [feedback, setFeedback] = useState("");
    const attempt = useRef(0);
    useEffect(() => {
        setFeedback("");
        return () => { attempt.current++; };
    }, [draft, password]);

    async function testConnection() {
        const id = ++attempt.current;
        setTesting(true);
        setFeedback("");
        try {
            const version = await invoke<string>("test_ssh_connection", {ssh: {
                host: draft.host, port: draft.port, user: draft.user, app_folder: draft.appFolder,
                auth_method: draft.authMethod ?? "key", private_key: draft.privateKey,
                password: draft.authMethod === "password" ? password : undefined, php_path: draft.phpPath,
            }});
            if (id === attempt.current) setFeedback(`Connected. PHP ${version} is available in the application folder.`);
        } catch (error) {
            if (id === attempt.current) setFeedback(`Connection test failed. ${String(error)}`);
        } finally {
            setTesting(false);
        }
    }
    const isSaved = connections.some((c) => c.id === draft.id);

    return (
        <div className="modal-backdrop">
            <div className="modal-card ssh-modal-card" ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="SSH Connections">
                <div className="modal-head">
                    <span><Server size={15}/> SSH Connections</span>
                    <div className="modal-actions">
                        {activeSsh && (
                            <button type="button" className="secondary" onClick={() => { passwords.delete(identity(activeSsh)); onDisconnect(); onClose(); }}>
                                Disconnect
                            </button>
                        )}
                        <button
                            type="button"
                            className="secondary"
                            disabled={!valid}
                            onClick={() => upsert({...draft, label: draft.label.trim() || draft.host.trim()})}
                        >
                            {saveMessage && savedSnapshot.current === JSON.stringify({...draft, label: draft.label.trim() || draft.host.trim()}) ? "Saved" : "Save"}
                        </button>
                        <button
                            type="button"
                            className="run-button"
                            disabled={!valid || (draft.authMethod === "password" && !password)}
                            onClick={() => {
                                const saved = {...draft, label: draft.label.trim() || draft.host.trim()};
                                if (saved.authMethod === "password") passwords.set(identity(saved), password);
                                else passwords.delete(identity(saved));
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
                        <button type="button" className="secondary ssh-new" onClick={() => select(emptyConn())}>
                            + New Connection
                        </button>
                        {connections.map((c) => (
                            <div
                                key={c.id}
                                className={`ssh-item${draft.id === c.id ? " active" : ""}`}
                                onClick={() => select(c)}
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
                                    <input value={draft.host} placeholder="192.168.1.10" onChange={(e) => { setPassword(""); setDraft({...draft, host: e.target.value}); }}/>
                                </label>
                                <label className="ssh-port">
                                    <span>Port</span>
                                    <input type="number" value={draft.port} onChange={(e) => { setPassword(""); setDraft({...draft, port: Number(e.target.value) || 22}); }}/>
                                </label>
                            </div>
                            <label>
                                <span>Username</span>
                                <input value={draft.user} placeholder="forge" onChange={(e) => { setPassword(""); setDraft({...draft, user: e.target.value}); }}/>
                            </label>
                            <label>
                                <span>Application Folder</span>
                                <input value={draft.appFolder} placeholder="/home/forge/app" onChange={(e) => setDraft({...draft, appFolder: e.target.value})}/>
                            </label>
                        </div>

                        <fieldset className="ssh-auth">
                            <legend>Authentication</legend>
                            <div className="ssh-grid">
                                {([{value: "key", label: "SSH key", Icon: KeyRound},
                                    {value: "password", label: "Password", Icon: LockKeyhole}] as const).map(({value, label, Icon}) => (
                                    <label key={value} className="ssh-auth-option">
                                        <input type="radio" name="ssh-auth-method" value={value}
                                            checked={(draft.authMethod ?? "key") === value}
                                            onChange={() => setDraft({...draft, authMethod: value})}/>
                                        <Icon size={15} aria-hidden="true"/>
                                        <span>{label}</span>
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        {draft.authMethod === "password" ? <label>
                            <span>Password (this session only)</span>
                            <input type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)}/>
                        </label> : <label>
                            <span>Private Key</span>
                            <div className="ssh-key-row">
                                <input value={draft.privateKey} placeholder="~/.ssh/id_rsa" onChange={(e) => setDraft({...draft, privateKey: e.target.value})}/>
                                <button type="button" className="secondary" onClick={pickKey}><FolderOpen size={14}/> Select</button>
                            </div>
                        </label>}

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
                        <div>
                            <button type="button" className="secondary" onClick={testConnection}
                                disabled={testing || !valid || (draft.authMethod === "password" && !password)}>
                                {testing ? "Testing…" : "Test Connection"}
                            </button>
                            <p role="status" className="muted">{feedback}</p>
                            <p role="status" className="muted">{saveMessage}</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
