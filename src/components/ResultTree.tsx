import {useState} from "react";
import {ChevronDown, ChevronRight} from "lucide-react";

type Obj = Record<string, unknown>;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export function ResultTree({value, compact = false, modelAttribute = false}: { value: unknown; compact?: boolean; modelAttribute?: boolean }) {
    const [open, setOpen] = useState(!compact);

    if (isObj(value) && typeof value.__datetime === "string" && typeof value.timestamp === "string"
        && typeof value.value === "string" && typeof value.timezone === "string") {
        return (
            <div className="rv-datetime">
                <div className="rv-datetime-type">
                    <code>{value.__datetime}</code>
                    <code className="v-num">@{value.timestamp}</code>
                </div>
                <div className="rv-datetime-value">
                    <code className="v-date">{value.value}</code>
                    <small className="muted">UTC{value.timezone}</small>
                </div>
            </div>
        );
    }

    if (isObj(value) && typeof value.__enum === "string" && typeof value.case === "string") {
        const name = value.__enum.split("\\").pop() ?? value.__enum;
        const backing = value.value;
        return (
            <span className="rv-enum">
                <small className="rv-enum-badge">Enum</small>
                <code className="rv-enum-case" title={value.__enum}>{name}::{value.case}</code>
                {(typeof backing === "string" || typeof backing === "number") && (
                    <code className={typeof backing === "string" ? "v-str" : "v-num"}>
                        {typeof backing === "string" ? JSON.stringify(backing) : backing}
                    </code>
                )}
            </span>
        );
    }

    if (isObj(value) && typeof value.__model === "string") {
        const attrs = (value.attributes ?? {}) as Obj;
        const hiddenAttributes = new Set(
            Array.isArray(value.hidden_attributes)
                ? value.hidden_attributes.filter((key): key is string => typeof key === "string")
                : [],
        );
        const rels = Object.entries((value.relations ?? {}) as Obj);
        const shortName = value.__model.split("\\").pop() ?? value.__model;
        const title = [attrs.file_name, attrs.title, attrs.name].find(
            (field): field is string => typeof field === "string" && field.trim() !== ""
        );
        const info = [shortName];
        if (typeof attrs.mime_type === "string") info.push(attrs.mime_type);
        if (typeof attrs.size === "number" && typeof attrs.mime_type === "string") {
            info.push(attrs.size < 1024 ? `${attrs.size} B` : attrs.size < 1048576
                ? `${Math.round(attrs.size / 1024)} KB` : `${(attrs.size / 1048576).toFixed(1)} MB`);
        }
        return (
            <div className="rv-card">
                <button className="rv-head" onClick={() => setOpen(!open)} type="button" aria-expanded={open}>
                    {open ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
                    <span className="rv-record-label" title={value.__model}>
                        <b>{title ?? shortName}</b>
                        {title && <small>{info.join(" · ")}</small>}
                    </span>
                    {attrs.id !== undefined && <i>#{String(attrs.id)}</i>}
                </button>
                {open && (
                    <div className="rv-body">
                        {Object.entries(attrs).map(([k, v]) => (
                            <Row key={k} k={k} v={v} hidden={hiddenAttributes.has(k)} modelAttribute/>
                        ))}
                        {rels.length > 0 && (
                            <div className="rv-relations">
                                <div className="rv-rels-title">Relationships <span>{rels.length}</span></div>
                                <div className="rv-relations-list">
                                    {rels.map(([k, v]) => <div key={k} className="rv-relation-item">
                                        <div className="rv-relation-name">{k}</div>
                                        <ResultTree value={v}/>
                                    </div>)}
                                </div>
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
                <button aria-expanded={open} className="rv-col-head" onClick={() => setOpen(!open)} type="button">
                    {open ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                    <span>{items.length && items.every(it => isObj(it) && isObj(it.attributes) && typeof it.attributes.mime_type === "string" && it.attributes.mime_type.startsWith("image/")) ? "Images" : "Collection"}</span>
                    <span className="rv-badge">{items.length < count && `${items.length} of `}{count} {count === 1 ? "item" : "items"}</span>
                </button>
                {count > items.length && isObj(items[0]) && typeof items[0].__model === "string" &&
                    <small>To browse more, return {items[0].__model.split("\\").pop()}::query() in the editor.</small>}
                {open && (
                    <div className="rv-col-body">
                        {items.map((it, i) => <ResultTree key={i} value={it} compact/>)}
                    </div>
                )}
            </div>
        );
    }

    if (Array.isArray(value) || isObj(value)) {
        const entries = Object.entries(value);
        const array = Array.isArray(value);
        return (
            <div className="rv-group">
                <button className="rv-group-head" onClick={() => setOpen(!open)} type="button" aria-expanded={open}>
                    {open ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                    <span className="rv-group-type">{array ? "Array" : "Object"}</span>
                    <span className="rv-badge">{entries.length} {entries.length === 1 ? "item" : "items"}</span>
                </button>
                {open && (entries.length ? <div className="rv-group-body">
                    {entries.map(([k, v]) => <Row key={k} k={k} v={v}/>)}</div>
                    : <div className="rv-empty">{array ? "Empty array" : "Empty object"}</div>)}
            </div>
        );
    }

    if (value === null) return <span className="v-null">null</span>;
    if (typeof value === "boolean") return <span className="v-bool">{String(value)}</span>;
    if (typeof value === "number") return <span className="v-num">{value}</span>;
    const str = String(value);
    if (typeof value === "string" && ISO_DATE_RE.test(str)) {
        const display = modelAttribute
            ? str.replace("T", " ").replace(/\.0+(?=Z|[+-]\d{2}:\d{2}$)/, "").replace(/(Z|[+-]\d{2}:\d{2})$/, offset => offset === "Z" ? " UTC" : ` ${offset}`)
            : str;
        return <span className="v-date" title={str}>{display}</span>;
    }
    return <span className="v-str">{str}</span>;
}

const Row = ({k, v, hidden = false, modelAttribute = false}: { k: string; v: unknown; hidden?: boolean; modelAttribute?: boolean }) => (
    <div className={`rv-row${hidden ? " rv-row-hidden" : ""}`}>
        <span className="rv-key">{k}{hidden && <small className="rv-hidden-badge">Hidden</small>}</span>
        <div className="rv-val"><ResultTree value={v} compact modelAttribute={modelAttribute}/></div>
    </div>
);

