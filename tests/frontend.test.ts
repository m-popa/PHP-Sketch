import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createTab} from '../src/lib/tabs';
import {parseSession, serializeSession, freshSession} from '../src/lib/session';
import {tabsReducer} from '../src/hooks/useTabs';
import {compareVersions, latestRelease} from '../src/lib/releases';
import {shortcutConflict, toNativeShortcut} from '../src/lib/shortcuts';
if (!globalThis.crypto) Object.defineProperty(globalThis,'crypto',{value:webcrypto});

test('workspace restores code, contexts, active tab and closed history without transient output', () => {
    const a = {...createTab(), project:'/project-a', code:'return 42;', phpPath:'/php84', busy:true, result:{success:true, result:'large data'}};
    const b = {...createTab(), code:'echo "standalone";'};
    const closed = {...createTab(), code:'recover me'};
    const restored = parseSession(serializeSession({tabs:[a,b],activeTabId:b.id,closedTabs:[closed]}));
    assert.equal(restored.activeTabId,b.id);
    assert.equal(restored.tabs[0].code,a.code);
    assert.equal(restored.tabs[0].phpPath,a.phpPath);
    assert.equal(restored.tabs[0].busy,false);
    assert.equal(restored.tabs[0].runId,null);
    assert.equal(restored.tabs[0].result,null);
    assert.match(restored.tabs[0].error,/interrupted/);
    assert.equal(restored.closedTabs[0].code,'recover me');
});
test('corrupt saved workspace is rejected rather than silently discarding snippets', () => {
    assert.throws(()=>parseSession('{bad'));
    assert.throws(()=>parseSession(JSON.stringify({version:1,tabs:[{id:'a'}],closedTabs:[]})));
});
test('closing and reopening preserve code and reset running state', () => {
    const state=freshSession(); const extra={...createTab(),code:'saved',busy:true};
    const added=tabsReducer(state,{type:'add',tab:extra});
    const closed=tabsReducer(added,{type:'close',id:extra.id});
    assert.equal(closed.closedTabs[0].code,'saved');
    const reopened=tabsReducer(closed,{type:'reopen'});
    assert.equal(reopened.activeTabId,extra.id);
    assert.equal(reopened.tabs[1].busy,false);
    assert.equal(reopened.tabs[1].code,'saved');
});
test('late execution result cannot overwrite a tab after its context changes', () => {
    const state=freshSession(); const id=state.activeTabId;
    const running=tabsReducer(state,{type:'update',id,patch:{runId:'old',busy:true}});
    const switched=tabsReducer(running,{type:'update',id,patch:{project:'/another'}});
    const late=tabsReducer(switched,{type:'update',id,expectedRunId:'old',patch:{result:{success:true,result:42}}});
    assert.equal(late.tabs[0].result,null);
    assert.equal(late.tabs[0].busy,false);
});
test('tab-specific PHP override never changes another tab', () => {
    const state=freshSession(); const other=createTab();
    const added=tabsReducer(state,{type:'add',tab:other});
    const updated=tabsReducer(added,{type:'update',id:state.activeTabId,patch:{phpPath:'/php85'}});
    assert.equal(updated.tabs[1].phpPath,null);
});
test('release selection includes beta updates for beta installations and compares numeric prereleases', () => {
    assert.equal(compareVersions('0.1.0-beta.10','0.1.0-beta.2'),1);
    assert.equal(compareVersions('0.1.0','0.1.0-beta.10'),1);
    const releases=[{tag_name:'v0.1.0-beta.2',draft:false,prerelease:true},{tag_name:'v0.1.0-beta.10',draft:false,prerelease:true}];
    assert.equal(latestRelease(releases,'0.1.0-beta.1')?.tag,'v0.1.0-beta.10');
    assert.equal(latestRelease(releases,'0.1.0'),null);
    assert.equal(latestRelease([],'0.1.0-beta.1'),null);
    assert.equal(latestRelease([{tag_name:'v0.1.0',draft:true}],'0.1.0'),null);
});
test('native accelerators match recorded shortcuts and reject conflicts', () => {
    assert.equal(toNativeShortcut('Mod+.'),'CommandOrControl+Period');
    assert.equal(toNativeShortcut('Mod+Shift+T'),'CommandOrControl+Shift+T');
    assert.ok(shortcutConflict('Mod+Q','run',{run:'Mod+R'}));
    assert.ok(shortcutConflict('Mod+T','run',{newTab:'Mod+T'}));
    assert.equal(shortcutConflict('Mod+R','run',{run:'Mod+R'}),null);
});
