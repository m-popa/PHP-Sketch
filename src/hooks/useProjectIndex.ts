import {invoke} from "@tauri-apps/api/core";
import {useEffect, useRef, useState} from "react";
import type {LaravelProjectMetadata, ProjectIndex} from "../lib/phpCompletion";

type IndexSummary = {
    project: string;
    classCount: number;
    elapsedMs: number;
    limited: boolean;
    schemaError?: string;
};

const SUMMARY_DURATION_MS = 6000;

export function useProjectIndex(project: string, executable?: string) {
    const [indexes, setIndexes] = useState<Record<string, ProjectIndex>>({});
    const [schemas, setSchemas] = useState<Record<string, LaravelProjectMetadata | null>>({});
    const [indexing, setIndexing] = useState<string | null>(null);
    const [readingSchema, setReadingSchema] = useState(false);
    const [indexError, setIndexError] = useState<{project: string; message: string}>();
    const [summary, setSummary] = useState<IndexSummary>();
    const running = useRef(false);

    useEffect(() => {
        if (!summary) return;
        const timer = setTimeout(() => setSummary(undefined), SUMMARY_DURATION_MS);
        return () => clearTimeout(timer);
    }, [summary]);

    async function reindex() {
        if (!project || !executable || running.current) return;
        running.current = true;
        setIndexing(project);
        setIndexError(undefined);
        setSummary(undefined);
        const startedAt = performance.now();

        try {
            const result = await invoke<ProjectIndex>("index_php_project", {project, executable});
            setIndexes(previous => ({...previous, [project]: result}));
            setReadingSchema(true);
            let schemaError: string | undefined;
            try {
                const schema = await invoke<LaravelProjectMetadata | null>("read_project_columns", {
                    project, executable, classes: result.classes.map(entry => entry.qualified),
                });
                setSchemas(previous => ({...previous, [project]: schema}));
            } catch (error) {
                schemaError = String(error);
                setSchemas(previous => ({...previous, [project]: null}));
            } finally {
                setReadingSchema(false);
            }
            setSummary({
                project,
                classCount: result.classes.length,
                elapsedMs: performance.now() - startedAt,
                limited: result.limited,
                schemaError,
            });
        } catch (error) {
            setIndexError({project, message: String(error)});
        } finally {
            running.current = false;
            setIndexing(null);
        }
    }

    return {
        project,
        index: project ? indexes[project] : undefined,
        schema: project ? schemas[project] : undefined,
        indexing,
        readingSchema,
        indexError,
        summary: summary?.project === project ? summary : undefined,
        canReindex: Boolean(project && executable) && indexing === null,
        reindex,
    };
}
