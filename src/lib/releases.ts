export const REPOSITORY_URL = "https://github.com/m-popa/laravel-lab";
export const RELEASES_API = "https://api.github.com/repos/m-popa/laravel-lab/releases?per_page=30";
type Version = {core: number[]; pre: string[]};
function parse(value: string): Version | null {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(value);
    return match ? {core: match.slice(1,4).map(Number), pre: match[4]?.split(".") ?? []} : null;
}
export function compareVersions(left: string, right: string): number {
    const a = parse(left), b = parse(right);
    if (!a || !b) throw new Error("Unrecognized release version");
    for (let i=0; i<3; i++) { if (a.core[i] !== b.core[i]) return a.core[i] > b.core[i] ? 1 : -1; }
    if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
    for (let i=0; i<Math.max(a.pre.length,b.pre.length); i++) {
        const x=a.pre[i], y=b.pre[i];
        if (x === y) continue;
        if (x === undefined || y === undefined) return x === undefined ? -1 : 1;
        const xn=/^\d+$/.test(x), yn=/^\d+$/.test(y);
        if (xn && yn) return Number(x) > Number(y) ? 1 : -1;
        if (xn !== yn) return xn ? -1 : 1;
        return x > y ? 1 : -1;
    }
    return 0;
}
export function latestRelease(data: unknown, current: string): {tag: string; url: string; newer: boolean} | null {
    if (!Array.isArray(data)) throw new Error("Invalid release response");
    const releases = data.filter((item): item is {tag_name: string; prerelease: boolean; draft: boolean} => {
        if (!item || typeof item !== "object" || typeof item.tag_name !== "string") return false;
        const version = parse(item.tag_name);
        return !!version && !item.draft && (current.includes("-") || (!item.prerelease && !version.pre.length));
    }).sort((a,b) => compareVersions(b.tag_name,a.tag_name));
    const latest = releases[0];
    return latest ? {tag: latest.tag_name, url: `${REPOSITORY_URL}/releases/tag/${encodeURIComponent(latest.tag_name)}`, newer: compareVersions(latest.tag_name,current)>0} : null;
}
