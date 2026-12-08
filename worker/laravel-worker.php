<?php

declare(strict_types=1);

use Psy\CodeCleaner;
use Illuminate\Support\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Contracts\Console\Kernel;
use Symfony\Component\VarDumper\VarDumper;
use Illuminate\Database\Events\QueryExecuted;
use Symfony\Component\VarDumper\Dumper\CliDumper;
use Symfony\Component\VarDumper\Cloner\VarCloner;

$out = fopen('php://stdout', 'wb'); // JSON protocol only; snippet output goes through ob_*

function send($stream, array $data): void
{
    fwrite($stream, json_encode($data, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR).PHP_EOL);
    fflush($stream);
}

try {
    $project = realpath($argv[1] ?? '');
    if ($project === false) {
        throw new RuntimeException('The selected Laravel project directory does not exist.');
    }
    foreach ([
        'artisan' => 'This directory does not contain artisan.',
        'vendor/autoload.php' => 'Laravel dependencies are missing. Run composer install in the project.',
        'bootstrap/app.php' => 'This project is missing bootstrap/app.php.',
    ] as $file => $message) {
        if (!is_file($project.'/'.$file)) {
            throw new RuntimeException($message);
        }
    }

    require $project.'/vendor/autoload.php';
    $app = require $project.'/bootstrap/app.php';
    if (!is_object($app) || !method_exists($app, 'make')) {
        throw new RuntimeException('bootstrap/app.php did not return a Laravel application.');
    }
    $app->make(Kernel::class)->bootstrap();
} catch (Throwable $e) {
    send($out, ['ready' => false, 'error' => [
        'class' => $e::class,
        'message' => $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine(),
    ]]);
    exit(1);
}

final class DdHalt extends Exception
{
}

// Short class names: Listing -> App\Models\Listing
spl_autoload_register(static function (string $class): void {
    if (str_contains($class, '\\')) {
        return;
    }
    
    foreach (['App\\Models\\', 'App\\'] as $ns) {
        if (class_exists($ns.$class)) {
            class_alias($ns.$class, $class);
            
            return;
        }
    }
});

// dump() prints plain text; dd() halts the snippet instead of exit()-ing the worker.
VarDumper::setHandler(static function (mixed $var): void {
    $dumper = new CliDumper();
    $dumper->setColors(false);
    echo $dumper->dump((new VarCloner())->cloneVar($var), true);
});

function __dd(mixed ...$vars): never
{
    array_map([VarDumper::class, 'dump'], $vars);
    
    throw new DdHalt();
}

$queries = [];
$queriesOmitted = 0;
try {
    $app['events']->listen(QueryExecuted::class, static function (QueryExecuted $q) use (&$queries, &$queriesOmitted): void {
        if (count($queries) >= 250) {
            $queriesOmitted++;
            return;
        }
        $queries[] = ['sql' => $q->sql, 'bindings' => $q->bindings, 'time_ms' => round($q->time, 2)];
    });
} catch (Throwable) {
    // Query logging is optional for Laravel applications with a custom event setup.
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
    
    if ($v instanceof Model) {
        $data = ['__model' => $v::class, 'attributes' => normalize($v->attributesToArray(), $depth + 1)];
        
        if ($v->getRelations() !== []) {
            $data['relations'] = normalize($v->getRelations(), $depth + 1);
        }
        
        return $data;
    }
    
    if ($v instanceof Collection) {
        return [
            '__collection' => $v::class,
            'count' => $v->count(),
            'items' => normalize($v->take(100)->all(), $depth + 1),
        ];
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
    $code = preg_replace(['/^\xEF\xBB\xBF/', '/^\s*<\?(?:php)?\s*/i', '/\s*\?>\s*$/'], '', $code);
    $code = preg_replace('/(?<![\w$>:\\\\])dd\(/', '__dd(', $code);
    
    // PsySH adds the auto-return and fixes missing semicolons; on a real syntax
    // error, fall back to the raw code so eval reports PHP's own message.
    try {
        return (new CodeCleaner())->clean([$code]) ?: $code;
    } catch (Throwable) {
        return $code;
    }
}

// Variables survive between runs: extracted before eval, saved back after.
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

$scope = ['app' => $app];
$baseLevel = ob_get_level();

send($out, ['ready' => true]);

while (($line = fgets(STDIN)) !== false) {
    $code = json_decode($line, true)['code'] ?? '';
    
    if (!is_string($code) || trim($code) === '') {
        send($out, ['success' => false, 'error' => 'Code cannot be empty.']);
        continue;
    }
    
    $queries = [];
    $queriesOmitted = 0;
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
        $rawResult = runInScope(prepare($code), $scope);
        if ($rawResult instanceof \Psy\CodeCleaner\NoReturnValue) {
            $rawResult = null;
        }
        $response = ['success' => true, 'result' => normalize($rawResult)];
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
        'query_count' => count($queries) + $queriesOmitted,
        'queries' => $queries,
        'queries_omitted' => $queriesOmitted,
    ];
    
    send($out, $response);
}