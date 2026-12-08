import {useState} from "react";
import {ChevronDown, ChevronRight} from "lucide-react";

type Obj = Record<string, unknown>;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function formatIsoDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export function ResultTree({value}: { value: unknown }) {
    const [open, setOpen] = useState(true);

    if (isObj(value) && typeof value.__model === "string") {
        const attrs = (value.attributes ?? {}) as Obj;
        const rels = Object.entries((value.relations ?? {}) as Obj);
        const shortName = value.__model.split("\\").pop() ?? value.__model;
        return (
            <div className="rv-card">
                <button className="rv-head" onClick={() => setOpen(!open)} type="button">
                    {open ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
                    <b>{shortName}</b>
                    <span className="rv-ns">{value.__model}</span>
                    {attrs.id !== undefined && <i>#{String(attrs.id)}</i>}
                </button>
                {open && (
                    <div className="rv-body">
                        {Object.entries(attrs).map(([k, v]) => <Row key={k} k={k} v={v}/>)}
                        {rels.length > 0 && (
                            <div className="rv-rels">
                                <div className="rv-rels-title">Relations ({rels.length})</div>
                                {rels.map(([k, v]) => <Row key={k} k={k} v={v}/>)}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    }

    if (isObj(value) && typeof value.__collection === "string") {
        const items = Object.values((value.items ?? {}) as Obj);
        const count = typeof value.count === "number" ? value.count : items.length;
        return (
            <div className="rv-collection">
                <button className="rv-col-head" onClick={() => setOpen(!open)} type="button">
                    {open ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                    <span>Collection</span>
                    <span className="rv-badge">{count} {count === 1 ? "item" : "items"}</span>
                </button>
                {open && (
                    <div className="rv-col-body">
                        {items.map((it, i) => <ResultTree key={i} value={it}/>)}
                    </div>
                )}
            </div>
        );
    }

    if (Array.isArray(value) || isObj(value)) {
        return <>{Object.entries(value).map(([k, v]) => <Row key={k} k={k} v={v}/>)}</>;
    }

    if (value === null) return <span className="v-null">null</span>;
    if (typeof value === "boolean") return <span className="v-bool">{String(value)}</span>;
    if (typeof value === "number") return <span className="v-num">{value}</span>;
    const str = String(value);
    if (typeof value === "string" && ISO_DATE_RE.test(str)) {
        return <span className="v-date" title={str}>{formatIsoDate(str)}</span>;
    }
    return <span className="v-str">{str}</span>;
}

const Row = ({k, v}: { k: string; v: unknown }) => (
    <div className="rv-row">
        <span className="rv-key">{k}</span>
        <span className="rv-val"><ResultTree value={v}/></span>
    </div>
);

