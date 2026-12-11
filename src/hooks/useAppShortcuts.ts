import {useEffect, useRef} from "react";
import {eventToCombo, type Keybindings, type ShortcutAction} from "../SettingsModal";
type Options = {
    nativeActive: boolean; keybindings: Keybindings; modalOpen: boolean; tabIds: string[];
    selectTab: (id: string) => void; actions: Record<ShortcutAction, () => void>;
};
export function useAppShortcuts(options: Options) {
    const latest = useRef(options);
    latest.current = options;
    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            const {keybindings, modalOpen, tabIds, selectTab, actions} = latest.current;
            if (modalOpen) return;
            if ((event.metaKey || event.ctrlKey) && event.key >= "1" && event.key <= "9") {
                const id = tabIds[Number(event.key) - 1];
                if (id) { event.preventDefault(); event.stopPropagation(); selectTab(id); return; }
            }
            const combo = eventToCombo(event);
            if (!combo) return;
            const action = (Object.keys(keybindings) as ShortcutAction[]).find(key => keybindings[key] === combo);
            // Handle reindex before Monaco consumes the key, even when the native menu is active.
            if (action && (!latest.current.nativeActive || action === "reindexProject")) {
                event.preventDefault();
                event.stopPropagation();
                actions[action]();
            }
        }
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    }, []);
}
