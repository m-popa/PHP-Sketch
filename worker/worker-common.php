<?php

declare(strict_types=1);

const LARAVEL_LAB_MAX_DEPTH = 8;
const LARAVEL_LAB_MAX_ITEMS = 100;
const LARAVEL_LAB_MAX_OUTPUT = 1024 * 1024;

function normalize(mixed $value, int $depth = 0, bool &$partial = false): mixed
{
    if ($depth > LARAVEL_LAB_MAX_DEPTH) {
        $partial = true;
        return '[Maximum depth reached]';
    }

    if (is_string($value) && strlen($value) > LARAVEL_LAB_MAX_OUTPUT) {
        $partial = true;
        return substr($value, 0, LARAVEL_LAB_MAX_OUTPUT).'[truncated]';
    }

    if ($value === null || is_scalar($value)) {
        return $value;
    }

    if ($value instanceof UnitEnum) {
        $case = ['__enum' => $value::class, 'case' => $value->name];
        if ($value instanceof BackedEnum) {
            $case['value'] = normalize($value->value, $depth, $partial);
        }
        return $case;
    }

    if ($value instanceof DateTimeInterface) {
        $format = $value->format('u') === '000000' ? 'Y-m-d H:i:s' : 'Y-m-d H:i:s.u';
        return [
            '__datetime' => $value::class,
            'timestamp' => $value->format('U'),
            'value' => $value->format($format),
            'timezone' => $value->format('P'),
        ];
    }

    if ($value instanceof \Illuminate\Database\Eloquent\Model) {
        return normalizeModel($value, $depth, $partial);
    }

    if ($value instanceof \Illuminate\Support\Collection) {
        $count = $value->count();
        $partial = $partial || $count > LARAVEL_LAB_MAX_ITEMS;
        return [
            '__collection' => $value::class,
            'count' => $count,
            'items' => normalize($value->take(LARAVEL_LAB_MAX_ITEMS)->all(), $depth + 1, $partial),
        ];
    }

    if (is_array($value)) {
        return normalizeArray($value, $depth, $partial);
    }

    if ($value instanceof Throwable) {
        return ['class' => $value::class, 'message' => $value->getMessage()];
    }

    if ($value instanceof JsonSerializable || $value instanceof Illuminate\Contracts\Support\Arrayable) {
        try {
            $data = $value instanceof JsonSerializable ? $value->jsonSerialize() : $value->toArray();
            return normalize($data, $depth + 1, $partial);
        } catch (Throwable $e) {
            return ['class' => get_debug_type($value), 'error' => 'Could not serialize value: '.$e->getMessage()];
        }
    }

    $description = null;
    if ($value instanceof Stringable) {
        try {
            $description = (string) $value;
        } catch (Throwable $e) {
            return ['class' => get_debug_type($value), 'error' => '__toString() failed: '.$e->getMessage()];
        }
    }
    return ['class' => get_debug_type($value), 'description' => $description];
}

function normalizeModel(\Illuminate\Database\Eloquent\Model $model, int $depth, bool &$partial): array
{
    $attributes = $model->attributesToArray();
    $hidden = array_values(array_intersect(array_keys($model->getAttributes()), $model->getHidden()));
    foreach ($hidden as $key) {
        if (!array_key_exists($key, $attributes)) {
            $attributes[$key] = $model->getAttribute($key);
        }
    }

    $result = [
        '__model' => $model::class,
        'attributes' => normalize($attributes, $depth + 1, $partial),
        'hidden_attributes' => $hidden,
    ];
    $relations = $model->getRelations();
    if ($relations !== []) {
        $result['relations'] = normalize($relations, $depth + 1, $partial);
    }

    return $result;
}

function normalizeArray(array $values, int $depth, bool &$partial): array
{
    $partial = $partial || count($values) > LARAVEL_LAB_MAX_ITEMS;
    $items = [];
    foreach ($values as $key => $value) {
        $items[$key] = normalize($value, $depth + 1, $partial);
        if (count($items) === LARAVEL_LAB_MAX_ITEMS) {
            break;
        }
    }
    return $items;
}

function prepare(string $code): string
{
    $code = preg_replace('/^\xEF\xBB\xBF/', '', $code) ?? $code;

    // Keep the editor's line numbers when removing optional PHP tags.
    return preg_replace_callback(
        ['/^\s*<\?(?:php)?\s*/i', '/\s*\?>\s*$/'],
        static fn (array $match): string => preg_replace('/[^\r\n]/', '', $match[0]) ?? '',
        $code
    ) ?? $code;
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

function workerError(Throwable $error, bool $isSnippet = false): array
{
    $file = $error->getFile();
    return [
        'class' => $error::class,
        'message' => $error->getMessage(),
        'file' => $isSnippet && str_contains($file, "eval()'d code") ? 'Snippet' : $file,
        'line' => $error->getLine(),
    ];
}

function executeWorkerRequest(string $code, callable $execute, ?callable $metadata): array
{
    $bufferLevel = ob_get_level();
    $start = microtime(true);
    $output = '';
    $outputTruncated = false;
    ob_start(static function (string $chunk) use (&$output, &$outputTruncated): string {
        $remaining = max(0, LARAVEL_LAB_MAX_OUTPUT - strlen($output));
        if (strlen($chunk) > $remaining) {
            $outputTruncated = true;
        }
        $output .= substr($chunk, 0, $remaining);
        return '';
    }, 8192);

    $partial = false;
    try {
        $value = $execute(prepare($code));
        $response = ['success' => true, 'result' => normalize($value, 0, $partial)];
    } catch (Throwable $error) {
        $response = ['success' => false, 'error' => workerError($error, isSnippet: true)];
    } finally {
        while (ob_get_level() > $bufferLevel) {
            if (!ob_end_flush()) {
                break;
            }
        }
    }

    $response['output'] = $output;
    $response['meta'] = [
        'result_partial' => $partial,
        'output_truncated' => $outputTruncated,
        'time_ms' => round((microtime(true) - $start) * 1000, 1),
    ];
    if ($metadata !== null) {
        $response['meta'] += $metadata();
    }
    return $response;
}

function serveWorker(callable $execute, ?callable $metadata = null): void
{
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

        send(STDOUT, executeWorkerRequest($code, $execute, $metadata));
    }
}
