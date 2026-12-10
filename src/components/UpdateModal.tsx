import {ExternalLink} from "./ExternalLink";
import {AlertTriangle, ArrowUpRight, CheckCircle2, LoaderCircle, X} from "lucide-react";
import {version} from "../../package.json";
import type {UpdateStatus} from "../hooks/useReleaseCheck";
import {useEffect, useRef} from "react";

export function UpdateModal({updateStatus, onClose, onInstall, runInProgress}: {
    updateStatus: UpdateStatus; onClose: () => void; onInstall: () => void; runInProgress: boolean;
}) {
    const dialogRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        dialogRef.current?.focus();
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            }
        };
        document.addEventListener("keydown", closeOnEscape, true);
        return () => document.removeEventListener("keydown", closeOnEscape, true);
    }, [onClose]);

    const hasError = Boolean(updateStatus.error);
    const upToDate = updateStatus.message === "You’re up to date.";
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-card update-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true"
                aria-label="Check for Updates" onClick={(event) => event.stopPropagation()}>
                <div className="update-modal-head">
                    <div className="update-brand-mark"><ArrowUpRight size={17}/></div>
                    <button type="button" className="tab-close" onClick={onClose} disabled={updateStatus.installing} aria-label="Close"><X size={16}/></button>
                </div>
                <div className="update-modal-body">
                    <div className={`update-status-icon${hasError ? " error" : upToDate ? " success" : ""}`}>
                        {updateStatus.checking || updateStatus.installing ? <LoaderCircle size={23} className="update-spinner"/> :
                            hasError ? <AlertTriangle size={22}/> : <CheckCircle2 size={22}/>}
                    </div>
                    <h2>{updateStatus.checking ? "Checking for updates" : hasError ? "Couldn’t check for updates" :
                        upToDate ? "You’re up to date" : updateStatus.latest ? "A new version is available" : "Update check complete"}</h2>
                    <p className="update-status-copy" role="status">
                        {updateStatus.checking ? "Looking for the latest Laravel Lab release on GitHub…" :
                            hasError ? updateStatus.error : updateStatus.installing && updateStatus.progress !== 100 && !updateStatus.installed
                                ? "Downloading update…" : updateStatus.message}
                    </p>
                    <div className="update-version-row">
                        <div><span>Installed version</span><strong>{version}</strong></div>
                        {!updateStatus.checking && updateStatus.latest && <div><span>Latest release</span><strong>{updateStatus.latest}</strong></div>}
                    </div>
                    {updateStatus.installing && <progress className="update-progress" aria-label="Update download" max={100}
                        value={updateStatus.progress}/>}
                    {updateStatus.installError && <p className="error-block" role="alert">{updateStatus.installError}</p>}
                    {(updateStatus.installable || updateStatus.installed) && <div className="update-install-action">
                        <button type="button" className="run-button" disabled={updateStatus.installing || runInProgress} onClick={onInstall}>
                            {updateStatus.installing ? "Updating…" : updateStatus.installed ? "Restart Laravel Lab" : "Install & Restart"}
                        </button>
                        {runInProgress && <p className="update-help">Wait for active snippets to finish.</p>}
                    </div>}
                    {updateStatus.url && !updateStatus.checking && (
                        <ExternalLink href={updateStatus.url} className="update-release-link">View release on GitHub <ArrowUpRight size={14}/></ExternalLink>
                    )}
                    {updateStatus.error && updateStatus.error.includes("GitHub") && <p className="update-help">Check your connection and try again later.</p>}
                </div>
            </div>
        </div>
    );
}
