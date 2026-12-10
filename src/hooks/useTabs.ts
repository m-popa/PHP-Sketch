import {useLayoutEffect, useReducer, useState} from "react";
import {createTab} from "../lib/tabs";
import {freshSession, parseSession, serializeSession, SESSION_KEY, type Session} from "../lib/session";
import type {Tab} from "../types";

type Action = {type: "add"; tab: Tab} | {type: "close"; id: string} | {type: "reopen"} |
    {type: "select"; id: string} | {type: "update"; id: string; patch: Partial<Tab>; expectedRunId?: string};
export function tabsReducer(state: Session, action: Action): Session {
    switch (action.type) {
        case "add": return {...state, tabs: [...state.tabs, action.tab], activeTabId: action.tab.id};
        case "select": return state.tabs.some(t => t.id === action.id) ? {...state, activeTabId: action.id} : state;
        case "update": return {...state, tabs: state.tabs.map(tab => {
            if (tab.id !== action.id || (action.expectedRunId && tab.runId !== action.expectedRunId)) return tab;
            const changedContext = (["project", "phpPath", "ssh", "docker"] as const).some(key => key in action.patch && action.patch[key] !== tab[key]);
            return {...tab, ...action.patch, ...(changedContext ? {runId: null, busy: false, result: null, error: ""} : {})};
        })};
        case "reopen": {
            const closed = state.closedTabs[state.closedTabs.length - 1];
            if (!closed) return state;
            const tab = {...closed, busy: false, runId: null, result: null, error: ""};
            return {...state, tabs: [...state.tabs, tab], activeTabId: tab.id, closedTabs: state.closedTabs.slice(0, -1)};
        }
        case "close": {
            const index = state.tabs.findIndex(t => t.id === action.id);
            if (state.tabs.length <= 1 || index < 0) return state;
            const tabs = state.tabs.filter(t => t.id !== action.id);
            const closed = {...state.tabs[index], busy: false, runId: null, result: null, error: ""};
            return {tabs, closedTabs: [...state.closedTabs, closed].slice(-10), activeTabId: action.id === state.activeTabId ? tabs[Math.min(index, tabs.length - 1)].id : state.activeTabId};
        }
    }
}
export function useTabs() {
    const [initial] = useState(() => {
        try {
            const raw = localStorage.getItem(SESSION_KEY);
            return {session: raw ? parseSession(raw) : freshSession(), error: "", canSave: true};
        } catch {
            // Preserve an unreadable workspace instead of overwriting potentially recoverable code.
            return {session: freshSession(), error: "Could not restore the saved workspace. The original data has been preserved; this session is not being saved.", canSave: false};
        }
    });
    const [state, dispatch] = useReducer(tabsReducer, initial.session);
    const [sessionError, setSessionError] = useState(initial.error);
    useLayoutEffect(() => {
        if (!initial.canSave) return;
        try { localStorage.setItem(SESSION_KEY, serializeSession(state)); setSessionError(""); }
        catch { setSessionError("Workspace autosave failed (storage may be full). Keep the app open and copy your snippets before quitting."); }
    }, [state, initial.canSave]);
    const activeTab = state.tabs.find(t => t.id === state.activeTabId)!;
    return {
        tabs: state.tabs, activeTab, sessionError, canReopen: state.closedTabs.length > 0,
        reopenTab: () => dispatch({type: "reopen"}),
        setActiveTabId: (id: string) => dispatch({type: "select", id}),
        updateTab: (id: string, patch: Partial<Tab>, expectedRunId?: string) => dispatch({type: "update", id, patch, expectedRunId}),
        addTab: (draft?: Pick<Tab, "code" | "project" | "phpPath">) =>
            dispatch({type: "add", tab: {...createTab(), ...draft}}),
        closeTab: (id: string) => dispatch({type: "close", id}),
    };
}
