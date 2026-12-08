import {useState} from "react";
export type UpdateStatus = {checking: boolean; latest?: string; url?: string; error?: string};
export function useReleaseCheck() {
    const [updateOpen, setUpdateOpen] = useState(false);
    const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({checking: false});
    async function checkForUpdates() {
        setUpdateOpen(true);
        setUpdateStatus({checking: true});
        try {
            const res = await fetch("https://api.github.com/repos/laravel-lab/laravel-lab/releases/latest");
            if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
            const data = await res.json();
            setUpdateStatus({
                checking: false,
                latest: data.tag_name ?? data.name,
                url: data.html_url,
            });
        } catch (e) {
            setUpdateStatus({
                checking: false,
                error: e instanceof Error ? e.message : String(e),
            });
        }
    }

    return {updateOpen, setUpdateOpen, updateStatus, checkForUpdates};
}
