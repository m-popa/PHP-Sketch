import {mkdtemp, copyFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(join(tmpdir(), 'laravel-lab-icons-'));
// Generate with Tauri's own encoder, then retain only our configured desktop assets.
const icons = ['32x32.png', '128x128.png', '128x128@2x.png', 'icon.icns', 'icon.ico'];
try {
    const cli = join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
    const result = spawnSync(process.execPath, [cli, 'icon', join(root, 'app-icon.png'), '--output', temporary], {
        cwd: root,
        stdio: 'inherit',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Icon generation failed (${result.status})`);
    for (const icon of icons) {
        await copyFile(join(temporary, icon), join(root, 'src-tauri', 'icons', icon));
    }
    console.log(`Updated ${icons.length} macOS/Windows icon files.`);
} finally {
    await rm(temporary, {recursive: true, force: true});
}
