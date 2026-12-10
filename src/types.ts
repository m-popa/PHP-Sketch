import type {SshConnection} from "./SshModal";

export type QueryLog = {
    sql: string;
    bindings?: unknown[];
    time_ms: number;
};

export type RunMeta = {
    time_ms?: number;
    page_cursor?: string | null;
    elapsed_ms?: number;
    result_partial?: boolean;
    query_count?: number;
    output_truncated?: boolean;
    php_version?: string;
    queries?: QueryLog[];
};

export type RunResult = {
    success: boolean;
    output?: string;
    result?: unknown;
    error?: { class?: string; message?: string; file?: string; line?: number } | string;
    meta?: RunMeta;
};

export type DockerConfig = {mode?: "compose" | "container"; laravel?: boolean; composeFolder?: string; service: string; workdir: string; phpPath: string};

export type Tab = {
    id: string;
    project: string;
    phpPath: string | null;
    ssh: SshConnection | null;
    docker?: DockerConfig;
    code: string;
    result: RunResult | null;
    busy: boolean;
    runId: string | null;
    error: string;
};

