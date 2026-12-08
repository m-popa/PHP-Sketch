import {useEffect, useRef, useState} from "react";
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
            <button type="button" className="php-runtime-trigger" aria-expanded={expanded}
                title={error || (runtime ? `${runtime.path}\n${runtime.source}` : "Resolving PHP…")}
                onClick={() => setExpanded(value => !value)}>
                {error ? "PHP unavailable" : runtime ? `PHP ${runtime.version}` : "Resolving PHP…"}
                {runtime && <small>{phpPath ? override ? "Tab" : project ? "Project" : "Default" : "Auto"}</small>}
            </button>
            {expanded && <div className="php-runtime-panel" onKeyDown={event => {
                if (event.key === "Escape") { event.stopPropagation(); setExpanded(false); }
            }}>
                <label>PHP for this tab
                    <select disabled={busy} value={override ? phpPath : "__inherit__"}
                        onChange={event => onSelect(event.target.value === "__inherit__" ? null : event.target.value)}>
                        <option value="__inherit__">{project ? "Project preference" : "Standalone default"}{inherited ? " (saved binary)" : " (automatic)"}</option>
                        <option value="">Automatic — {project ? "project environment" : "system environment"}</option>
                        {binaries.map(binary => <option key={binary.path} value={binary.path}>{binary.label}</option>)}
                        {phpPath && !binaries.some(binary => binary.path === phpPath) && <option value={phpPath}>{phpPath}</option>}
                    </select>
                </label>
                <button type="button" className="secondary" disabled={busy} onClick={async () => {
                    const path = await open({multiple: false, directory: false, title: "Select PHP executable"});
                    if (typeof path === "string") onSelect(path);
                }}>Choose custom executable…</button>
                {runtime && <p title={runtime.path}>Using {runtime.source}<br/><code>{runtime.path}</code></p>}
                {error && <p role="alert" className="error-block">{error}</p>}
                <div className="php-runtime-actions">
                    {project && <button type="button" className="secondary" disabled={busy || !runtime} onClick={onRemember}>Remember for project</button>}
                    <button type="button" className="secondary" disabled={busy} onClick={onRefresh}>Refresh</button>
                    <button type="button" className="secondary" onClick={() => setExpanded(false)}>Done</button>
                </div>
                <p>Tab overrides stay in this tab. Saved project preferences apply to tabs using the project preference.</p>
            </div>}
        </div>
    );
}
