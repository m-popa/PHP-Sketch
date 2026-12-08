import {ExternalLink} from "./ExternalLink";
import {X} from "lucide-react";
import {version} from "../../package.json";
import type {UpdateStatus} from "../hooks/useReleaseCheck";

export function UpdateModal({updateStatus, onClose}: {updateStatus: UpdateStatus; onClose: () => void}) {
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-card" style={{width: "min(440px, 92vw)", minHeight: "auto"}} onClick={(e) => e.stopPropagation()}>
                <div className="modal-head">
                    <span>Check for Updates</span>
                    <button type="button" className="tab-close" onClick={onClose} aria-label="Close">
                        <X size={16}/>
                    </button>
                </div>
                <div className="ssh-form">
                    <p style={{margin: 0, fontSize: 13}}>
                        Current version: <strong>{version}</strong>
                    </p>
                    {updateStatus.checking && <p className="muted" style={{margin: 0}}>Checking GitHub Releases…</p>}
                    {updateStatus.message && <p role="status">{updateStatus.message}</p>}
                    {updateStatus.error && (
                        <p className="error-block" style={{margin: 0, fontSize: 12}}>
                            Could not check for updates: {updateStatus.error}
                        </p>
                    )}
                    {!updateStatus.checking && !updateStatus.error && updateStatus.latest && (
                        <p style={{margin: 0, fontSize: 13}}>
                            Latest release: <strong>{updateStatus.latest}</strong>{" "}
                            {updateStatus.url && (
                                <ExternalLink href={updateStatus.url}>View on GitHub</ExternalLink>
                            )}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
