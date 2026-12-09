<?php

declare(strict_types=1);

function normalize(mixed $v, int $depth = 0, bool &$partial = false): mixed
{
    if ($depth > 8) {
        $partial = true;
        return '[Maximum depth reached]';
    }
    
    if (is_string($v) && strlen($v) > 1024 * 1024) {
        $partial = true;
        return substr($v, 0, 1024 * 1024).'[truncated]';
    }

    if ($v === null || is_scalar($v)) {
        return $v;
    }
    
    if ($v instanceof UnitEnum) {
        $case = ['__enum' => $v::class, 'case' => $v->name];
        if ($v instanceof BackedEnum) {
            $case['value'] = normalize($v->value, $depth, $partial);
        }
        return $case;
    }

    if ($v instanceof DateTimeInterface) {
        $format = $v->format('u') === '000000' ? 'Y-m-d H:i:s' : 'Y-m-d H:i:s.u';
        return [
            '__datetime' => $v::class,
            'timestamp' => $v->format('U'),
            'value' => $v->format($format),
            'timezone' => $v->format('P'),
        ];
    }
    
    if ($v instanceof Illuminate\Database\Eloquent\Model) {
        $attributes = $v->attributesToArray();
        $hidden = array_values(array_intersect(array_keys($v->getAttributes()), $v->getHidden()));
        foreach ($hidden as $key) {
            if (!array_key_exists($key, $attributes)) {
                $attributes[$key] = $v->getAttribute($key);
            }
        }
        $data = [
            '__model' => $v::class,
            'attributes' => normalize($attributes, $depth + 1, $partial),
            'hidden_attributes' => $hidden,
        ];
        
        $relations = $v->getRelations();
        if ($relations !== []) {
            $data['relations'] = normalize($relations, $depth + 1, $partial);
        }
        
        return $data;
    }
    
    if ($v instanceof Illuminate\Support\Collection) {
        $partial = $partial || $v->count() > 100;
        return [
            '__collection' => $v::class,
            'count' => $v->count(),
            'items' => normalize($v->take(100)->all(), $depth + 1, $partial),
        ];
    }
    
    if (is_array($v)) {
        $partial = $partial || count($v) > 100;
        $items = [];
        foreach ($v as $key => $item) {
            $items[$key] = normalize($item, $depth + 1, $partial);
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
            return normalize($data, $depth + 1, $partial);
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
    if (stripos($code, 'dd') === false) {
        return $code;
    }

    $tokens = PhpToken::tokenize('<?php '.$code);
    $prepared = '';
    $previous = null;
    $beforePrevious = null;
    foreach ($tokens as $index => $token) {
        if ($index === 0) {
            continue;
        }
        $text = $token->text;
        if ($token->is([T_STRING, T_NAME_FULLY_QUALIFIED]) && strtolower(ltrim($text, '\\')) === 'dd'
            && !$previous?->is([T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR, T_DOUBLE_COLON, T_FUNCTION, T_NEW, T_ATTRIBUTE])
            && !($previous?->text === '&' && $beforePrevious?->id === T_FUNCTION)) {
            $next = $index + 1;
            while (isset($tokens[$next]) && $tokens[$next]->isIgnorable()) {
                ++$next;
            }
            if (($tokens[$next]->text ?? '') === '(') {
                $text = '\\__dd';
            }
        }
        $prepared .= $text;
        if (!$token->isIgnorable()) {
            $beforePrevious = $previous;
            $previous = $token;
        }
    }
    return $prepared;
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

        $partial = false;
        try {
            $response = ['success' => true, 'result' => normalize($execute(prepare($code)), 0, $partial)];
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
            'result_partial' => $partial,
            'output_truncated' => $outputTruncated,
            'time_ms' => round((microtime(true) - $start) * 1000, 1),
        ];

        if ($metadata !== null) {
            $response['meta'] += $metadata();
        }
        send(STDOUT, $response);
    }
}
