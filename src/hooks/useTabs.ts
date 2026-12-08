import {useReducer} from "react";
import {createTab} from "../lib/tabs";
import type {Tab} from "../types";

type State = {tabs: Tab[]; activeTabId: string};
type Action = {type: "add"; tab: Tab} | {type: "close"; id: string} |
    {type: "select"; id: string} | {type: "update"; id: string; patch: Partial<Tab>};
export function tabsReducer(state: State, action: Action): State {
    switch (action.type) {
        case "add": return {tabs: [...state.tabs, action.tab], activeTabId: action.tab.id};
        case "select": return state.tabs.some(t => t.id === action.id) ? {...state, activeTabId: action.id} : state;
        case "update": return {...state, tabs: state.tabs.map(t => t.id === action.id ? {...t, ...action.patch} : t)};
        case "close": {
            const index = state.tabs.findIndex(t => t.id === action.id);
            if (state.tabs.length <= 1 || index < 0) return state;
            const tabs = state.tabs.filter(t => t.id !== action.id);
            return {tabs, activeTabId: action.id === state.activeTabId ? tabs[Math.min(index, tabs.length - 1)].id : state.activeTabId};
        }
    }
}
export function useTabs() {
    const [state, dispatch] = useReducer(tabsReducer, undefined, () => {
        const tab = createTab(localStorage.getItem("php-path") ?? "");
        return {tabs: [tab], activeTabId: tab.id};
    });
    const activeTab = state.tabs.find(t => t.id === state.activeTabId)!;
    return {
        tabs: state.tabs, activeTab,
        setActiveTabId: (id: string) => dispatch({type: "select", id}),
        updateTab: (id: string, patch: Partial<Tab>) => dispatch({type: "update", id, patch}),
        addTab: () => dispatch({type: "add", tab: createTab(activeTab.phpPath)}),
        closeTab: (id: string) => dispatch({type: "close", id}),
    };
}
