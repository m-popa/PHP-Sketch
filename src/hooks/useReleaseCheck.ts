import {useCallback, useEffect, useRef, useState} from "react";
import {relaunch} from "@tauri-apps/plugin-process";
import {check, type Update} from "@tauri-apps/plugin-updater";
import {version} from "../../package.json";
import {latestRelease, RELEASES_API, REPOSITORY_URL} from "../lib/releases";

export type UpdateStatus = {
    checking: boolean;
    latest?: string;
    url?: string;
    error?: string;
    message?: string;
    installable?: boolean;
    installing?: boolean;
    installed?: boolean;
    progress?: number;
    installError?: string;
};

function releaseUrl(tag: string) {
    return `${REPOSITORY_URL}/releases/tag/${encodeURIComponent(tag.startsWith("v") ? tag : `v${tag}`)}`;
}

export function useReleaseCheck() {
    const [updateOpen, setUpdateOpen] = useState(false);
    const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({checking: false});
    const request = useRef<AbortController | null>(null);
    const candidate = useRef<Update | null>(null);
    const installing = useRef(false);

    const clearCandidate = useCallback(() => {
        const previous = candidate.current;
        candidate.current = null;
        if (previous) void previous.close().catch(console.error);
    }, []);

    useEffect(() => () => {
        request.current?.abort();
        clearCandidate();
    }, [clearCandidate]);

    const closeUpdate = useCallback(() => {
        if (installing.current) return;
        const previous = request.current;
        request.current = null;
        previous?.abort();
        clearCandidate();
        setUpdateOpen(false);
    }, [clearCandidate]);

    async function checkForUpdates() {
        if (installing.current) return;
        request.current?.abort();
        clearCandidate();
        const controller = new AbortController();
        request.current = controller;
        setUpdateOpen(true);
        setUpdateStatus({checking: true});

        try {
            const update = await check({timeout: 5000}).catch(() => null);
            if (controller.signal.aborted) {
                if (update) await update.close().catch(console.error);
                return;
            }
            if (update) {
                candidate.current = update;
                setUpdateStatus({checking: false, latest: update.version, url: releaseUrl(update.version),
                    message: "Download the verified update and restart Laravel Lab.", installable: true});
                return;
            }

            const timeout = setTimeout(() => controller.abort(), 10000);
            try {
                const res = await fetch(RELEASES_API, {
                    signal: controller.signal, headers: {Accept: "application/vnd.github+json"},
                });
                if (!res.ok) throw new Error(res.status === 403 ? "GitHub rate limit reached. Try again later." : `GitHub returned ${res.status}`);
                const release = latestRelease(await res.json(), version);
                if (request.current !== controller || controller.signal.aborted) return;
                setUpdateStatus({checking: false, latest: release?.tag, url: release?.url,
                    message: !release ? "No published releases are available yet." : release.newer
                        ? "Download this release from GitHub." : "You’re up to date."});
            } catch (error) {
                if (request.current === controller) {
                    setUpdateStatus({checking: false, error: controller.signal.aborted ? "The update check timed out." : String(error)});
                }
            } finally {
                clearTimeout(timeout);
            }
        } finally {
            if (request.current === controller) request.current = null;
        }
    }

    async function installUpdate() {
        const update = candidate.current;
        if (installing.current || (!update && !updateStatus.installed)) return;
        installing.current = true;
        setUpdateStatus(previous => ({...previous, installing: true, installError: undefined, progress: undefined}));
        let installed = updateStatus.installed ?? false;
        try {
            if (!installed && update) {
                let downloaded = 0;
                let total: number | undefined;
                await update.downloadAndInstall(event => {
                    if (event.event === "Started") total = event.data.contentLength;
                    if (event.event === "Progress") {
                        downloaded += event.data.chunkLength;
                        if (total) {
                            const progress = Math.min(100, Math.floor(100 * downloaded / total));
                            setUpdateStatus(previous => previous.progress === progress ? previous : {...previous, progress});
                        }
                    }
                    if (event.event === "Finished") {
                        setUpdateStatus(previous => ({...previous, message: "Verifying and installing update…", progress: 100}));
                    }
                }, {timeout: 120000});
                installed = true;
                clearCandidate();
            }
            setUpdateStatus(previous => ({...previous, installed: true, message: "Restarting Laravel Lab…"}));
            await relaunch();
        } catch (error) {
            setUpdateStatus(previous => ({
                ...previous, installed, installing: false, progress: undefined,
                installError: installed ? `Update installed. Restart Laravel Lab to finish. ${error}` : `Could not install update: ${error}`,
            }));
        } finally {
            installing.current = false;
        }
    }

    return {updateOpen, closeUpdate, updateStatus, checkForUpdates, installUpdate};
}
