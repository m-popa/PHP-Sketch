import {createPortal} from "react-dom";
import {invoke} from "@tauri-apps/api/core";
import {useEffect, useRef, useState} from "react";
import type {Tab} from "../types";

type Props = {
    container: HTMLDivElement | null;
    tab: Tab;
    phpPath: string | null;
    blocked: boolean;
    onDraft: (draft: Pick<Tab, "code" | "project" | "phpPath">) => void;
};

export function McpPanel(props: Props) {
    const [socket, setSocket] = useState("");
    const [message, setMessage] = useState("");
    const [pending, setPending] = useState(false);
    const latest = useRef(props);
    latest.current = props;

    useEffect(() => {
        if (!socket) return;
        let stopped = false;
        let timer: ReturnType<typeof setTimeout>;
        async function sync() {
            const {tab, phpPath, blocked} = latest.current;
            const context = (tab.ssh || tab.docker) ? null : {project: tab.project, phpPath};
            try {
                const drafts = await invoke<Pick<Tab, "code" | "project" | "phpPath">[]>("mcp_sync", {context, acceptDrafts: !blocked && context !== null});
                if (!stopped && context) {
                    for (const draft of drafts) latest.current.onDraft(draft);
                }
            } catch (error) {
                if (!stopped) setMessage(String(error));
            }
            if (!stopped) timer = setTimeout(sync, 500);
        }
        void sync();
        return () => { stopped = true; clearTimeout(timer); };
    }, [socket]);

    async function toggle() {
        setPending(true);
        setMessage("");
        try {
            if (socket) {
                await invoke("mcp_disable");
                setSocket("");
            } else {
                setSocket(await invoke<string>("mcp_enable"));
            }
        } catch (error) {
            setMessage(String(error));
        } finally {
            setPending(false);
        }
    }

    async function share() {
        const {tab, phpPath} = latest.current;
        if (!tab.result || tab.ssh || tab.docker) return;
        const {success, meta} = tab.result;
        try {
            await invoke("mcp_sync", {
                context: {project: tab.project, phpPath},
                acceptDrafts: false,
                shared: {
                    success, elapsedMs: meta?.elapsed_ms ?? meta?.time_ms,
                    queryCount: meta?.query_count,
                    queryTimingsMs: meta?.queries?.map(query => query.time_ms),
                    partial: meta?.result_partial,
                },
            });
            setMessage("Run summary shared with the agent.");
        } catch (error) {
            setMessage(String(error));
        }
    }

    if (!props.container) return null;
    return createPortal(
        <section className="mcp-controls">
            <h2>MCP agent integration</h2>
            <p>Let an agent open PHP drafts in new tabs. Review each draft before running it.</p>
            <button type="button" className="secondary" disabled={pending} onClick={toggle}>
                {socket ? "Disable MCP" : "Enable MCP for this session"}
            </button>
            {socket && <>
                <label>Socket path <input readOnly value={socket} onFocus={event => event.target.select()}/></label>
                <button type="button" className="secondary" disabled={!props.tab.result || Boolean(props.tab.ssh || props.tab.docker)} onClick={share}>
                    Share run summary
                </button>
                <p>Shares run status and query timings. Code, result values, SQL, and bindings stay in the app.</p>
            </>}
            {message && <p role="status">{message}</p>}
        </section>,
        props.container,
    );
}
