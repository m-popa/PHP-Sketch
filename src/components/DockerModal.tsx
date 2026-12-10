import {open} from "@tauri-apps/plugin-dialog";
import {invoke} from "@tauri-apps/api/core";
import {Box, X} from "lucide-react";
import {useState} from "react";
import type {DockerConfig} from "../types";

export function DockerModal({project, current, onSave, onClose}: {
    project: string;
    current?: DockerConfig;
    onSave: (config?: DockerConfig) => void;
    onClose: () => void;
}) {
    const [draft, setDraft] = useState<DockerConfig>(current ?? {service: "laravel.test", workdir: "/var/www/html", phpPath: "php"});
    const [checking, setChecking] = useState(false);
    const [status, setStatus] = useState<{message: string; error: boolean}>();
    const direct = draft.mode === "container";
    const config = {mode: draft.mode ?? "compose", laravel: draft.laravel,
        composeFolder: project || direct ? undefined : draft.composeFolder?.trim(), service: draft.service.trim(), workdir: draft.workdir.trim(), phpPath: draft.phpPath.trim()};
    const valid = Boolean(project || direct || config.composeFolder) && /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(config.service) && config.workdir.startsWith("/") && Boolean(config.phpPath);
    const fields = [
        {key: "service", label: direct ? "Container name" : "Compose service"},
        {key: "workdir", label: project || draft.laravel ? "Laravel folder inside the container" : "Working folder inside the container"},
        {key: "phpPath", label: "PHP executable inside the container"},
    ] as const;

    async function testConnection() {
        setChecking(true);
        setStatus(undefined);
        try {
            const version = await invoke<string>("test_docker_connection", {projectPath: project, docker: config});
            setStatus({message: `Connected to ${config.service} · PHP ${version}`, error: false});
        } catch (error) {
            setStatus({message: String(error), error: true});
        } finally {
            setChecking(false);
        }
    }

    return <div className="modal-backdrop">
        <div className="modal-card docker-modal" role="dialog" aria-modal="true" aria-label="Docker"
            onKeyDown={event => {
                if (event.key === "Escape") { event.stopPropagation(); onClose(); }
            }}>
            <div className="modal-head">
                <span><Box size={15}/> Docker</span>
                <button type="button" className="tab-close" aria-label="Close" onClick={onClose}><X size={16}/></button>
            </div>
            <div className="ssh-form">
                <p className="muted">Use PHP from a running service or container for this tab.</p>
                <label>
                    Connection type
                    <select className="php-select-input" disabled={checking} value={config.mode} onChange={event => {
                        const mode = event.target.value === "container" ? "container" : "compose";
                        setStatus(undefined);
                        setDraft(previous => ({...previous, mode, service: mode === "container" ? "" : "laravel.test"}));
                    }}>
                        <option value="compose">Docker Compose</option>
                        <option value="container">Running container</option>
                    </select>
                </label>
                {!project && !direct && <label>
                    Local Compose folder
                    <span className="ssh-key-row">
                        <input value={draft.composeFolder ?? ""} placeholder="/path/to/compose-project" disabled={checking}
                            onChange={event => {
                                setStatus(undefined);
                                setDraft(previous => ({...previous, composeFolder: event.target.value}));
                            }}/>
                        <button type="button" className="secondary" disabled={checking} onClick={async () => {
                            const folder = await open({directory: true, multiple: false, title: "Choose Compose project folder"});
                            if (typeof folder === "string") {
                                setStatus(undefined);
                                setDraft(previous => ({...previous, composeFolder: folder}));
                            }
                        }}>Browse…</button>
                    </span>
                </label>}
                {fields.map(({key, label}) => <label key={key}>
                    {label}
                    <input autoFocus={key === "service"} value={draft[key]} disabled={checking}
                        onChange={event => {
                            setStatus(undefined);
                            setDraft(previous => ({...previous, [key]: event.target.value}));
                        }}/>
                </label>)}
                {!project && <label className="docker-laravel-toggle">
                    <input type="checkbox" checked={Boolean(draft.laravel)} disabled={checking}
                        onChange={event => {
                            setStatus(undefined);
                            setDraft(previous => ({...previous, laravel: event.target.checked}));
                        }}/>
                    Boot Laravel from the container folder
                </label>}
                {status && <p role={status.error ? "alert" : "status"} className={status.error ? "error-block" : "muted"}>{status.message}</p>}
                <div className="modal-actions">
                    {current && <button type="button" className="secondary" onClick={() => onSave()}>Use local PHP</button>}
                    <button type="button" className="secondary" disabled={!valid || checking} onClick={testConnection}>
                        {checking ? "Testing…" : "Test Connection"}
                    </button>
                    <button type="button" className="run-button" disabled={!valid || checking}
                        onClick={() => onSave(config)}>Use Docker</button>
                </div>
            </div>
        </div>
    </div>;
}
