import {useEffect, useId, useRef, useState} from "react";
import {Check, ChevronDown, FolderOpen, Terminal, X} from "lucide-react";

const projectName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() || path;

type Props = {
    project: string;
    remote: boolean;
    recentProjects: string[];
    onSelect: (path: string) => void;
    onBrowse: () => void;
    onRemoveRecent: (path: string) => void;
};

export function ProjectSwitcher({project, remote, recentProjects, onSelect, onBrowse, onRemoveRecent}: Props) {
    const [open, setOpen] = useState(false);
    const container = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const id = useId();
    const label = remote ? "Choose local project" : project ? projectName(project) : "Standalone PHP";

    useEffect(() => {
        if (!open) return;
        panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
        const dismiss = (event: PointerEvent) => {
            if (!container.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("pointerdown", dismiss);
        return () => document.removeEventListener("pointerdown", dismiss);
    }, [open]);

    function close() {
        setOpen(false);
        trigger.current?.focus();
    }

    return (
        <div className="project-switcher" ref={container}
            onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}
            onKeyDown={event => {
                if (event.key === "Escape" && open) {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                }
            }}>
            <button type="button" className="secondary project-trigger" ref={trigger}
                aria-expanded={open} aria-controls={id} title={remote ? "Switch this tab to a local project" : project || label}
                onClick={() => setOpen(previous => !previous)}>
                {project || remote ? <FolderOpen size={16}/> : <Terminal size={16}/>}
                <span>{label}</span>
                <ChevronDown size={14}/>
            </button>
            {open && (
                <div className="project-menu" id={id} ref={panel}>
                    <div className="project-menu-caption">CURRENT TAB</div>
                    <button type="button" className="project-menu-action" onClick={() => { close(); onBrowse(); }}>
                        <FolderOpen size={16}/> Open project…
                    </button>
                    <button type="button" className="project-menu-action" onClick={() => { close(); onSelect(""); }}>
                        <Terminal size={16}/> Standalone PHP
                        {!project && !remote && <Check size={14} className="project-selected" aria-label="Current context"/>}
                    </button>
                    <div className="project-menu-divider"/>
                    <div className="project-menu-caption">RECENT PROJECTS</div>
                    {recentProjects.length === 0 && <p className="project-menu-empty">Projects you open will appear here.</p>}
                    <div className="project-recents">
                        {recentProjects.map(path => (
                            <div className="project-recent-row" key={path}>
                                <button type="button" className="project-recent-select" title={path}
                                    onClick={() => { close(); onSelect(path); }}>
                                    <FolderOpen size={15}/>
                                    <span className="project-recent-text"><strong>{projectName(path)}</strong><small>{path}</small></span>
                                    {project === path && !remote && <Check size={14} className="project-selected" aria-label="Current project"/>}
                                </button>
                                <button type="button" className="project-recent-remove" aria-label={`Remove ${path} from recent projects`}
                                    title="Remove from recent projects" onClick={() => {
                                        onRemoveRecent(path);
                                        panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
                                    }}><X size={13}/></button>
                            </div>
                        ))}
                    </div>
                    <div className="project-menu-note">Changes apply to this tab only.</div>
                </div>
            )}
        </div>
    );
}
