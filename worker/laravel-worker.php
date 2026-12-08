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

$project = realpath($argv[1] ?? '');

if ($project === false || !is_file("$project/artisan") || !is_file("$project/vendor/autoload.php")) {
    fwrite(STDERR, "Invalid Laravel project.\n");
    exit(1);
}

$out = fopen('php://stdout', 'wb'); // JSON protocol only; snippet output goes through ob_*

require "$project/vendor/autoload.php";
$app = require "$project/bootstrap/app.php";
$app->make(Kernel::class)->bootstrap();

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
$app['events']->listen(QueryExecuted::class, static function (QueryExecuted $q) use (&$queries): void {
    if (count($queries) >= 1000) { return; }
    $queries[] = ['sql' => $q->sql, 'bindings' => $q->bindings, 'time_ms' => round($q->time, 2)];
});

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
        return normalize($v instanceof JsonSerializable ? $v->jsonSerialize() : $v->toArray(), $depth + 1);
    }
    
    return ['class' => get_debug_type($v), 'description' => $v instanceof Stringable ? (string) $v : null];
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

function send($stream, array $data): void
{
    fwrite($stream, json_encode($data, JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR).PHP_EOL);
    fflush($stream);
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
        'query_count' => count($queries),
        'queries' => $queries,
    ];
    
    send($out, $response);
}