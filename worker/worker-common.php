<?php

declare(strict_types=1);

function normalize(mixed $v, int $depth = 0): mixed
{
    if ($depth > 8) {
        return '[Maximum depth reached]';
    }
    
    if (is_string($v) && strlen($v) > 1024 * 1024) {
        return substr($v, 0, 1024 * 1024).'[truncated]';
    }

    if ($v === null || is_scalar($v)) {
        return $v;
    }
    
    if ($v instanceof DateTimeInterface) {
        return $v->format(DATE_ATOM);
    }
    
    if ($v instanceof Illuminate\Database\Eloquent\Model) {
        $data = ['__model' => $v::class, 'attributes' => normalize($v->attributesToArray(), $depth + 1)];
        
        $relations = $v->getRelations();
        if ($relations !== []) {
            $data['relations'] = normalize($relations, $depth + 1);
        }
        
        return $data;
    }
    
    if ($v instanceof Illuminate\Support\Collection) {
        return [
            '__collection' => $v::class,
            'count' => $v->count(),
            'items' => normalize($v->take(100)->all(), $depth + 1),
        ];
    }
    
    if (is_array($v)) {
        $items = [];
        foreach ($v as $key => $item) {
            $items[$key] = normalize($item, $depth + 1);
            if (count($items) === 100) {
                break;
            }
        }
        return $items;
    }
    
    if ($v instanceof Throwable) {
        return ['class' => $v::class, 'message' => $v->getMessage()];
    }
    
    if ($v instanceof JsonSerializable || $v instanceof Illuminate\Contracts\Support\Arrayable) {
        try {
            $data = $v instanceof JsonSerializable ? $v->jsonSerialize() : $v->toArray();
            return normalize($data, $depth + 1);
        } catch (Throwable $e) {
            return ['class' => get_debug_type($v), 'error' => 'Could not serialize value: '.$e->getMessage()];
        }
    }

    $description = null;
    if ($v instanceof Stringable) {
        try {
            $description = (string) $v;
        } catch (Throwable $e) {
            return ['class' => get_debug_type($v), 'error' => '__toString() failed: '.$e->getMessage()];
        }
    }
    return ['class' => get_debug_type($v), 'description' => $description];
}

function prepare(string $code): string
{
    $code = preg_replace(['/^\xEF\xBB\xBF/', '/^\s*<\?(?:php)?\s*/i', '/\s*\?>\s*$/'], '', $code) ?? $code;
    return preg_replace('/(?<![\w$>:\\\\])dd\(/', '__dd(', $code) ?? $code;

}

function send(mixed $stream, array $data): void
{
    try {
        $json = json_encode($data, JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        $json = '{"success":false,"error":"Worker could not encode its response."}';
    }
    fwrite($stream, $json.PHP_EOL);
    fflush($stream);
}

// Variables persist across requests handled by this worker process. The UI currently starts a fresh process per run.
function runInScope(string $__code, array &$__scope): mixed
{
    extract($__scope, EXTR_SKIP | EXTR_REFS);
    
    try {
        return eval($__code);
    } finally {
        foreach (get_defined_vars() as $__k => $__v) {
            if (!str_starts_with((string) $__k, '__')) {
                $__scope[$__k] = $__v;
            }
        }
    }
}

function serveWorker(callable $execute, ?callable $metadata = null): void
{
    $baseLevel = ob_get_level();

    send(STDOUT, ['ready' => true]);

    while (($line = fgets(STDIN)) !== false) {
        try {
            $request = json_decode($line, true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            $request = null;
        }
        $code = is_array($request) ? ($request['code'] ?? null) : null;

        if (!is_string($code) || trim($code) === '') {
            send(STDOUT, ['success' => false, 'error' => 'Code cannot be empty.']);
            continue;
        }

        $start = microtime(true);
        $captured = '';
        $outputTruncated = false;
        ob_start(static function (string $chunk) use (&$captured, &$outputTruncated): string {
            $remaining = max(0, 1024 * 1024 - strlen($captured));
            if (strlen($chunk) > $remaining) { $outputTruncated = true; }
            $captured .= substr($chunk, 0, $remaining);
            return '';
        }, 8192);

        try {
            $response = ['success' => true, 'result' => normalize($execute(prepare($code)))];
        } catch (DdHalt) {
            $response = ['success' => true, 'result' => null];
        } catch (Throwable $e) {
            $response = [
                'success' => false,
                'error' => [
                    'class' => $e::class,
                    'message' => $e->getMessage(),
                    'file' => str_contains($e->getFile(), "eval()'d code") ? 'Snippet' : $e->getFile(),
                    'line' => $e->getLine(),
                ],
            ];
        }

        while (ob_get_level() > $baseLevel) {
            ob_end_flush();
        }

        $response['output'] = $captured;
        $response['meta'] = [
            'output_truncated' => $outputTruncated,
            'time_ms' => round((microtime(true) - $start) * 1000, 1),
        ];

        if ($metadata !== null) {
            $response['meta'] += $metadata();
        }
        send(STDOUT, $response);
    }
}
