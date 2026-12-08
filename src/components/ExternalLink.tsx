import {useState, type ReactNode} from "react";
import {invoke} from "@tauri-apps/api/core";
export function ExternalLink({href, children}: {href: string; children: ReactNode}) {
    const [error, setError] = useState("");
    return <><a href={href} style={{color: "var(--accent-text)"}} onClick={event => {
        event.preventDefault();
        void invoke("open_project_url", {url: href}).catch(() => setError("Could not open the browser. Copy the link address and open it manually."));
    }}>{children}</a>{error && <span role="alert">{error}</span>}</>;
}
