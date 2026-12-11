import {invoke} from "@tauri-apps/api/core";
import {useEffect, useRef, useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import {CheckCircle2, CircleAlert, FlaskConical, FolderOpen, KeyRound, LoaderCircle, LockKeyhole, Plus, Server, Terminal, Trash2, X} from "lucide-react";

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
        user: "ploi",
        appFolder: "/home/ploi/",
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

    useEffect(() => { modalRef.current?.focus(); }, []);

    useEffect(() => {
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

    const valid = Boolean(draft.host.trim() && draft.user.trim() && draft.appFolder.trim())
        && Number.isInteger(draft.port) && draft.port >= 1 && draft.port <= 65535;
    const canConnect = valid && (draft.authMethod !== "password" || Boolean(password));
    const [testing, setTesting] = useState(false);
    const [feedback, setFeedback] = useState<{ok: boolean; message: string} | null>(null);
    const attempt = useRef(0);
    useEffect(() => {
        setFeedback(null);
        return () => { attempt.current++; };
    }, [draft, password]);

    async function testConnection() {
        const id = ++attempt.current;
        setTesting(true);
        setFeedback(null);
        try {
            const version = await invoke<string>("test_ssh_connection", {ssh: {
                host: draft.host, port: draft.port, user: draft.user, app_folder: draft.appFolder,
                auth_method: draft.authMethod ?? "key", private_key: draft.privateKey,
                password: draft.authMethod === "password" ? password : undefined, php_path: draft.phpPath,
            }});
            if (id === attempt.current) setFeedback({ok: true, message: `Connected. PHP ${version} is available in the application folder.`});
        } catch (error) {
            if (id === attempt.current) setFeedback({ok: false, message: `Connection test failed. ${String(error)}`});
        } finally {
            setTesting(false);
        }
    }
    const isSaved = connections.some((c) => c.id === draft.id);

    return (
        <div className="modal-backdrop">
            <div className="modal-card ssh-modal-card" ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="SSH Connections">
                <header className="modal-head ssh-header">
                    <div className="ssh-title">
                        <span className="ssh-title-icon"><Terminal size={19} aria-hidden="true"/></span>
                        <h2>SSH connections</h2>
                    </div>
                    <button type="button" className="tab-close" onClick={onClose} aria-label="Close">
                        <X size={18}/>
                    </button>
                </header>

                <div className="modal-body ssh-body">
                    <aside className="ssh-list" aria-label="Saved servers">
                        <div className="ssh-list-heading">
                            <h3>Saved servers</h3>
                            <button type="button" className="secondary ssh-new" onClick={() => select(emptyConn())}>
                                <Plus size={14} aria-hidden="true"/> New
                            </button>
                        </div>
                        {connections.length === 0 && <p className="ssh-empty">Saved connections will appear here.</p>}
                        {connections.map((c) => (
                            <div key={c.id} className={`ssh-item${draft.id === c.id ? " active" : ""}`}>
                                <button type="button" className="ssh-select" onClick={() => select(c)}
                                    aria-pressed={draft.id === c.id}>
                                    <span className="ssh-dot" style={{background: c.color}}/>
                                    <span className="ssh-server">
                                        <strong>{c.label || c.host}</strong>
                                        <small>{c.user}@{c.host}{c.port !== 22 ? `:${c.port}` : ""}</small>
                                    </span>
                                    {activeSsh?.id === c.id && <CheckCircle2 size={14} aria-label="Active in this tab"/>}
                                </button>
                                <button type="button" className="tab-close" aria-label={`Delete ${c.label || c.host}`}
                                    onClick={() => remove(c.id)}>
                                    <Trash2 size={13}/>
                                </button>
                            </div>
                        ))}
                    </aside>

                    <div className="ssh-form">
                        <section className="ssh-section" aria-labelledby="ssh-server-heading">
                            <h3 id="ssh-server-heading"><Server size={15} aria-hidden="true"/> Server</h3>
                            <div className="ssh-grid">
                                <div className="ssh-host-row">
                                    <label className="flex-1">
                                        <span>Host</span>
                                        <input value={draft.host} placeholder="192.168.1.10" onChange={(e) => { setPassword(""); setDraft({...draft, host: e.target.value}); }}/>
                                    </label>
                                    <label className="ssh-port">
                                        <span>Port</span>
                                        <input type="number" min={1} max={65535} placeholder="22" value={draft.port || ""} onChange={(e) => { setPassword(""); setDraft({...draft, port: Number(e.target.value)}); }}/>
                                    </label>
                                </div>
                                <label>
                                    <span>Label</span>
                                    <input value={draft.label} placeholder="Production" onChange={(e) => setDraft({...draft, label: e.target.value})}/>
                                </label>
                                <label>
                                    <span>Username</span>
                                    <input value={draft.user} placeholder="ploi" onChange={(e) => { setPassword(""); setDraft({...draft, user: e.target.value}); }}/>
                                </label>
                            </div>
                        </section>

                        <section className="ssh-section" aria-labelledby="ssh-auth-heading">
                            <h3 id="ssh-auth-heading"><LockKeyhole size={15} aria-hidden="true"/> Authentication</h3>
                            <fieldset className="ssh-auth" aria-labelledby="ssh-auth-heading">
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
                        </section>

                        <section className="ssh-section" aria-labelledby="ssh-project-heading">
                            <h3 id="ssh-project-heading"><FolderOpen size={15} aria-hidden="true"/> Remote project</h3>
                            <label>
                                <span>Application folder</span>
                                <input value={draft.appFolder} placeholder="/home/ploi/example.com"
                                    onChange={(e) => setDraft({...draft, appFolder: e.target.value})}/>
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
                                                aria-label={`Connection color ${c}`}
                                                aria-pressed={draft.color === c}
                                                style={{background: c}}
                                                onClick={() => setDraft({...draft, color: c})}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </section>
                    </div>
                </div>

                <footer className="ssh-footer">
                    {(testing || feedback || saveMessage) && (
                        <div role="status" className={`ssh-feedback${feedback ? feedback.ok ? " success" : " error" : ""}`}>
                            {testing ? <LoaderCircle size={16} aria-hidden="true"/> : feedback?.ok === false
                                ? <CircleAlert size={16} aria-hidden="true"/> : <CheckCircle2 size={16} aria-hidden="true"/>}
                            <span>{testing ? "Checking SSH access and PHP…" : feedback?.message ?? saveMessage}</span>
                        </div>
                    )}
                    <div className="ssh-footer-actions">
                        <div className="modal-actions">
                            <button type="button" className="secondary" onClick={testConnection} disabled={testing || !canConnect}>
                                <FlaskConical size={14} aria-hidden="true"/> Test connection
                            </button>
                            {activeSsh && (
                                <button type="button" className="secondary" onClick={() => {
                                    passwords.delete(identity(activeSsh));
                                    onDisconnect();
                                    onClose();
                                }}>Disconnect</button>
                            )}
                        </div>
                        <div className="modal-actions">
                            <button type="button" className="secondary" disabled={!valid}
                                onClick={() => upsert({...draft, label: draft.label.trim() || draft.host.trim()})}>
                                {saveMessage && savedSnapshot.current === JSON.stringify({...draft, label: draft.label.trim() || draft.host.trim()}) ? "Saved" : "Save"}
                            </button>
                            <button type="button" className="run-button" disabled={!canConnect} onClick={() => {
                                const saved = {...draft, label: draft.label.trim() || draft.host.trim()};
                                if (saved.authMethod === "password") passwords.set(identity(saved), password);
                                else passwords.delete(identity(saved));
                                upsert(saved);
                                onConnect(saved);
                                onClose();
                            }}>
                                <Terminal size={14} aria-hidden="true"/> {isSaved ? "Connect" : "Save & Connect"}
                            </button>
                        </div>
                    </div>
                </footer>
            </div>
        </div>
    );
}
