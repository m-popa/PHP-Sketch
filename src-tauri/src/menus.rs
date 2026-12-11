use std::collections::HashMap;
use tauri::{menu::{Menu, MenuItem, Submenu, PredefinedMenuItem, CheckMenuItem, IsMenuItem}, Manager, State, Wry};
pub struct ThemeItems(pub Vec<CheckMenuItem<Wry>>);
pub struct ActionItems(Vec<(String, MenuItem<Wry>)>);
const THEMES: [(&str, &str); 7] = [
    ("laravel-lab-dark", "PHP Sketch Dark"),
    ("laravel-lab-light", "PHP Sketch Light"),
    ("github-dark", "GitHub Dark"),
    ("github-light", "GitHub Light"),
    ("dracula", "Dracula"),
    ("one-dark", "One Dark"),
    ("monokai", "Monokai"),
];
pub fn check(items: &[CheckMenuItem<Wry>], id: &str) {
    for item in items { let _ = item.set_checked(item.id().0 == format!("theme:{id}")); }
}
#[tauri::command]
pub fn select_theme(id: String, items: State<ThemeItems>) { check(&items.0, &id); }
#[tauri::command]
pub fn sync_shortcuts(bindings: HashMap<String, String>, blocked: bool, items: State<ActionItems>) -> Result<(), String> {
    // Clear old bindings first, so swapped shortcuts cannot conflict during an update.
    for (_, item) in &items.0 { item.set_accelerator(None::<&str>).map_err(|e| e.to_string())?; }
    for (key, item) in &items.0 {
        item.set_enabled(!blocked).map_err(|e| e.to_string())?;
        if !blocked {
            if let Some(binding) = bindings.get(key) {
                if let Err(error) = item.set_accelerator(Some(binding)) {
                    for (_, item) in &items.0 { let _ = item.set_accelerator(None::<&str>); }
                    return Err(error.to_string());
                }
            }
        }
    }
    Ok(())
}
pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle();
    let mut actions = Vec::new();
    for (key, label) in [("run","Run"),("stop","Stop"),("newTab","New Tab"),("closeTab","Close Tab"),("reopenTab","Reopen Closed Tab"),("openProject","Open Project…"),("reindexProject","Reindex Project"),("clearOutput","Clear Output"),("openSsh","Connect via SSH…"),("openSettings","Settings…")] {
        actions.push((key.to_string(), MenuItem::with_id(handle, format!("action:{key}"), label, true, None::<&str>)?));
    }
    let get = |key: &str| -> &MenuItem<Wry> { &actions.iter().find(|(k,_)| k == key).unwrap().1 };
    let updates = MenuItem::with_id(handle,"action:checkUpdates","Check for Updates…",true,None::<&str>)?;
    let app_menu = Submenu::with_items(handle, "PHP Sketch", true, &[
        &PredefinedMenuItem::about(handle, None, None)?, get("openSettings"), &updates,
        &PredefinedMenuItem::separator(handle)?, &PredefinedMenuItem::hide(handle,None)?,
        &PredefinedMenuItem::hide_others(handle,None)?, &PredefinedMenuItem::quit(handle,None)?,
    ])?;
    let file = Submenu::with_items(handle,"File",true,&[get("newTab"),get("closeTab"),get("reopenTab"),get("openProject"),get("reindexProject")])?;
    let edit = Submenu::with_items(handle,"Edit",true,&[
        &PredefinedMenuItem::undo(handle,None)?, &PredefinedMenuItem::redo(handle,None)?,
        &PredefinedMenuItem::cut(handle,None)?, &PredefinedMenuItem::copy(handle,None)?,
        &PredefinedMenuItem::paste(handle,None)?, &PredefinedMenuItem::select_all(handle,None)?,
    ])?;
    let action = Submenu::with_items(handle,"Action",true,&[get("run"),get("stop"),get("clearOutput"),get("openSsh")])?;
    let themes = THEMES.iter().enumerate().map(|(i,(id,label))| CheckMenuItem::with_id(handle, format!("theme:{id}"), *label,true,i==0,None::<&str>)).collect::<Result<Vec<_>,_>>()?;
    let refs: Vec<&dyn IsMenuItem<Wry>> = themes.iter().map(|i| i as &dyn IsMenuItem<Wry>).collect();
    let theme = Submenu::with_items(handle,"Theme",true,&refs)?;
    let window = Submenu::with_items(handle,"Window",true,&[&PredefinedMenuItem::minimize(handle,None)?,&PredefinedMenuItem::maximize(handle,None)?])?;
    app.set_menu(Menu::with_items(handle,&[&app_menu,&file,&edit,&action,&theme,&window])?)?;
    app.manage(ThemeItems(themes)); app.manage(ActionItems(actions));
    Ok(())
}
