import {ChevronDown, FolderOpen, RefreshCw, X} from "lucide-react";
import {useEffect, useId, useRef, useState} from "react";
import {open} from "@tauri-apps/plugin-dialog";
import type {PhpBinary} from "../SettingsModal";
import type {PhpRuntime} from "../hooks/usePhpRuntime";

type Props = {
    runtime?: PhpRuntime; error?: string; phpPath: string; inherited: string; override: boolean;
    binaries: PhpBinary[]; project: boolean; busy: boolean;
    onSelect: (path: string | null) => void; onRemember: () => void; onRefresh: () => void;
};
export function PhpSelector({runtime, error, phpPath, inherited, override, binaries, project, busy, onSelect, onRemember, onRefresh}: Props) {
    const [expanded, setExpanded] = useState(false);
    const id = useId();
    const trigger = useRef<HTMLButtonElement>(null);
    const inheritedLabel = project ? "Project preference" : "Standalone default";
    const choices = [
        {path: null, label: inheritedLabel, detail: inherited || "Uses automatic selection"},
        {path: "", label: "Automatic", detail: project ? "Detect PHP from this project’s environment" : "Detect PHP from the system environment"},
        ...binaries.map(binary => ({path: binary.path, label: binary.label, detail: binary.path})),
        ...(phpPath && !binaries.some(binary => binary.path === phpPath)
            ? [{path: phpPath, label: "Custom executable", detail: phpPath}] : []),
    ];
    const container = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!expanded) return;
        const dismiss = (event: PointerEvent) => {
            if (!container.current?.contains(event.target as Node)) setExpanded(false);
        };
        document.addEventListener("pointerdown", dismiss);
        return () => document.removeEventListener("pointerdown", dismiss);
    }, [expanded]);
    return (
        <div className="php-runtime-picker" ref={container}>
            <button type="button" className="php-runtime-trigger" ref={trigger} aria-expanded={expanded} aria-controls={expanded ? id : undefined}
                title={error || (runtime ? `${runtime.path}\n${runtime.source}` : "Resolving PHP…")}
                onClick={() => setExpanded(value => !value)}>
                {error ? "PHP unavailable" : runtime ? `PHP ${runtime.version}` : "Resolving PHP…"}
                {runtime && <small>{phpPath ? override ? "Tab" : project ? "Project" : "Default" : "Auto"}</small>}
                <ChevronDown size={13} aria-hidden="true"/>
            </button>
            {expanded && <section id={id} className="php-runtime-panel" aria-label="PHP runtime" onKeyDown={event => {
                if (event.key === "Escape") {
                    event.stopPropagation();
                    setExpanded(false);
                    trigger.current?.focus();
                }
            }}>
                <header className="php-runtime-header">
                    <h2>PHP for this tab</h2>
                    <button type="button" className="tab-close" aria-label="Close PHP picker"
                        onClick={() => {setExpanded(false); trigger.current?.focus();}}><X size={15}/></button>
                </header>
                {runtime && !error && <div className="php-runtime-current">
                    <strong>Using PHP {runtime.version}</strong>
                    <span>{runtime.source}</span>
                    <code>{runtime.path}</code>
                </div>}
                {error && <p role="alert" className="error-block">{error}</p>}
                <fieldset className="php-runtime-options" disabled={busy}>
                    <legend>Choose executable</legend>
                    {choices.map(({path, label, detail}) => <label key={path ?? "inherit"} className="php-runtime-option">
                        <input type="radio" name={id} checked={path === (override ? phpPath : null)}
                            onChange={() => onSelect(path)}/>
                        <span><strong>{label}</strong><small>{detail}</small></span>
                    </label>)}
                </fieldset>
                <div className="php-runtime-actions">
                    <button type="button" className="secondary" disabled={busy} onClick={async () => {
                        const path = await open({multiple: false, directory: false, title: "Select PHP executable"});
                        if (typeof path === "string") onSelect(path);
                    }}><FolderOpen size={14}/> Browse…</button>
                    <button type="button" className="secondary" disabled={busy} onClick={onRefresh}>
                        <RefreshCw size={13}/> Rescan
                    </button>
                    {project && override && <button type="button" className="secondary" disabled={busy || !runtime}
                        onClick={onRemember}>Save for project</button>}
                </div>
            </section>}
        </div>
    );
}
