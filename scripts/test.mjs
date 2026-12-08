import {build} from 'esbuild';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = await mkdtemp(join(tmpdir(), 'laravel-lab-tests-'));
try {
    const outfile=join(temporary,'frontend.test.mjs');
    await build({entryPoints:[join(root,'tests/frontend.test.ts')],outfile,bundle:true,platform:'node',format:'esm'});
    const result=spawnSync(process.execPath,['--test',outfile],{stdio:'inherit'});
    if (result.error) throw result.error;
    process.exitCode=result.status ?? 1;
} finally { await rm(temporary,{recursive:true,force:true}); }
