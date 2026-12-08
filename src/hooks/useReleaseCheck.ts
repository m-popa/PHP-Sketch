import {useEffect, useRef, useState} from "react";
import {version} from "../../package.json";
import {latestRelease, RELEASES_API} from "../lib/releases";
export type UpdateStatus = {checking: boolean; latest?: string; url?: string; error?: string; message?: string};
export function useReleaseCheck() {
    const [updateOpen, setUpdateOpen] = useState(false);
    const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({checking: false});
    const request = useRef<AbortController | null>(null);
    useEffect(() => () => request.current?.abort(), []);
    async function checkForUpdates() {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        const timeout = setTimeout(() => controller.abort(), 10000);
        setUpdateOpen(true);
        setUpdateStatus({checking: true});
        try {
            const res = await fetch(RELEASES_API, {signal: controller.signal, headers: {Accept: "application/vnd.github+json"}});
            if (!res.ok) throw new Error(res.status === 403 ? "GitHub rate limit reached. Try again later." : `GitHub returned ${res.status}`);
            const release = latestRelease(await res.json(), version);
            if (request.current !== controller) return;
            setUpdateStatus({checking: false, latest: release?.tag, url: release?.url,
                message: !release ? "No published releases are available yet." : release.newer ? "A newer version is available." : "You’re up to date."});
        } catch (error) {
            if (request.current === controller) setUpdateStatus({checking: false, error: controller.signal.aborted ? "The update check timed out." : String(error)});
        } finally { clearTimeout(timeout); }
    }
    return {updateOpen, setUpdateOpen, updateStatus, checkForUpdates};
}
