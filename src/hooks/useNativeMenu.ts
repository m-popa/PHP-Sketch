import {useEffect, useRef, useState} from "react";
import {listen} from "@tauri-apps/api/event";
import {invoke} from "@tauri-apps/api/core";
import {isThemeId, type ThemeId} from "../themes";
import type {Keybindings, ShortcutAction} from "../SettingsModal";
import {toNativeShortcut} from "../lib/shortcuts";
type Options = {setTheme: (theme: ThemeId) => void; checkUpdates: () => void;
    actions: Record<ShortcutAction, () => void>; keybindings: Keybindings; blocked: boolean};
export function useNativeMenu(options: Options) {
    const latest = useRef(options);
    latest.current = options;
    const [active, setActive] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        const subscriptions = [
            listen<string>("set-theme", event => { if (isThemeId(event.payload)) latest.current.setTheme(event.payload); }),
            listen<string>("menu-action", event => {
                if (latest.current.blocked) return;
                if (event.payload === "checkUpdates") latest.current.checkUpdates();
                else latest.current.actions[event.payload as ShortcutAction]?.();
            }),
        ];
        return () => { subscriptions.forEach(promise => { void promise.then(unlisten => unlisten()).catch(console.error); }); };
    }, []);
    useEffect(() => {
        let cancelled = false;
        const bindings = Object.fromEntries(Object.entries(options.keybindings).filter(([, value]) => value)
            .map(([key, value]) => [key, toNativeShortcut(value)]));
        invoke("sync_shortcuts", {bindings, blocked: options.blocked})
            .then(() => { if (!cancelled) { setActive(true); setError(""); } })
            .catch(error => { if (!cancelled) { setActive(false); setError(`Native shortcuts could not be updated: ${error}`); } });
        return () => { cancelled = true; };
    }, [options.keybindings, options.blocked]);
    return {active, error};
}
