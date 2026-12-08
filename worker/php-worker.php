<?php

declare(strict_types=1);

$out = fopen('php://stdout', 'wb');

final class DdHalt extends Exception
{
}

function __dd(mixed ...$vars): never
{
    foreach ($vars as $var) {
        var_dump($var);
    }

    throw new DdHalt();
}

function normalize(mixed $v, int $depth = 0): mixed
{
    if ($depth > 8) {
        return '[Maximum depth reached]';
    }

    if (is_string($v) && strlen($v) > 1024 * 1024) { return substr($v, 0, 1024 * 1024).'[truncated]'; }

    if ($v === null || is_scalar($v)) {
        return $v;
    }

    if ($v instanceof DateTimeInterface) {
        return $v->format(DATE_ATOM);
    }

    if (is_array($v)) {
        return array_map(
            static fn($item) => normalize($item, $depth + 1),
            array_slice($v, 0, 100, true)
        );
    }

    if ($v instanceof Throwable) {
        return ['class' => $v::class, 'message' => $v->getMessage()];
    }

    if ($v instanceof JsonSerializable) {
        try {
            return normalize($v->jsonSerialize(), $depth + 1);
        } catch (Throwable $e) {
            return ['class' => get_debug_type($v), 'error' => 'jsonSerialize() failed: '.$e->getMessage()];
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
    $code = preg_replace('/(?<![\w$>:\\\\])dd\(/', '__dd(', $code) ?? $code;

    return $code;
}

function send($stream, array $data): void
{
    fwrite($stream, json_encode($data, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR).PHP_EOL);
    fflush($stream);
}

$baseLevel = ob_get_level();

send($out, ['ready' => true]);

while (($line = fgets(STDIN)) !== false) {
    $code = json_decode($line, true)['code'] ?? '';

    if (!is_string($code) || trim($code) === '') {
        send($out, ['success' => false, 'error' => 'Code cannot be empty.']);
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
        $response = ['success' => true, 'result' => normalize(eval(prepare($code)))];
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

    $output = '';

    while (ob_get_level() > $baseLevel) {
        ob_end_flush();
    }

    $response['output'] = $captured;
    $response['meta'] = [
        'output_truncated' => $outputTruncated,
        'time_ms' => round((microtime(true) - $start) * 1000, 1),
    ];

    send($out, $response);
}
