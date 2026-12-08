import {useEffect, useRef} from "react";
import {listen} from "@tauri-apps/api/event";
import {isThemeId, type ThemeId} from "../themes";
type Handlers = {setTheme: (theme: ThemeId) => void; openSsh: () => void; run: () => void;
    openProject: () => void; openSettings: () => void; checkUpdates: () => void};
export function useNativeMenu(handlers: Handlers) {
    const latest = useRef(handlers);
    latest.current = handlers;
    useEffect(() => {
        const subscriptions = [
            listen<string>("set-theme", e => { if (isThemeId(e.payload)) latest.current.setTheme(e.payload); }),
            ...([
                ["action:ssh", "openSsh"], ["action:run", "run"],
                ["action:open-project", "openProject"], ["action:settings", "openSettings"],
                ["action:check-updates", "checkUpdates"],
            ] as const).map(([event, handler]) => listen(event, () => latest.current[handler]())),
        ].map(promise => promise.catch(error => { console.error("Could not register native menu listener", error); return () => {}; }));
        return () => { subscriptions.forEach(promise => { void promise.then(unlisten => unlisten()); }); };
    }, []);
}
