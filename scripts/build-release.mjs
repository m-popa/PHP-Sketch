import {spawnSync} from "node:child_process";
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {homedir} from "node:os";
import {join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const {version} = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const {productName} = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"));
const arch = {arm64: "aarch64", x64: "x86_64"}[process.arch];
if (process.platform !== "darwin" || !arch) {
    throw new Error("Run the release build on a supported Mac.");
}

const key = process.env.TAURI_SIGNING_PRIVATE_KEY || join(homedir(), ".tauri", "laravel-lab-updater.key");
const build = spawnSync("npm", [
    "run", "tauri", "build", "--", "--target", `${arch}-apple-darwin`,
    "--bundles", "app,dmg", "--config", JSON.stringify({bundle: {createUpdaterArtifacts: true}}),
], {
    cwd: root,
    stdio: "inherit",
    env: {...process.env, TAURI_SIGNING_PRIVATE_KEY: key},
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const bundle = resolve(root, "src-tauri/target", `${arch}-apple-darwin`, "release/bundle");
const destination = join(bundle, "github-release", `v${version}`);
mkdirSync(destination, {recursive: true});
const archive = join(bundle, "macos", `${productName}.app.tar.gz`);
const signature = readFileSync(`${archive}.sig`, "utf8").trim();
const asset = `${productName.replaceAll(" ", "-")}_${version}_${arch}.app.tar.gz`;
const dmg = `${productName}_${version}_${arch}.dmg`;
copyFileSync(archive, join(destination, asset));
copyFileSync(`${archive}.sig`, join(destination, `${asset}.sig`));
copyFileSync(join(bundle, "dmg", dmg), join(destination, dmg));

const manifest = {
    version,
    platforms: {
        [`darwin-${arch}`]: {
            signature,
            url: `https://github.com/m-popa/PHP-Sketch/releases/download/v${version}/${asset}`,
        },
    },
};
writeFileSync(join(destination, "latest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Upload the assets in ${destination} to GitHub release v${version}.`);
