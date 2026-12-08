<?php

declare(strict_types=1);

use Psy\CodeCleaner;
use Illuminate\Contracts\Console\Kernel;
use Symfony\Component\VarDumper\VarDumper;
use Illuminate\Database\Events\QueryExecuted;
use Symfony\Component\VarDumper\Dumper\CliDumper;
use Symfony\Component\VarDumper\Cloner\VarCloner;

require_once __DIR__.'/DdHalt.php';
require_once __DIR__.'/worker-common.php';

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
    send(STDOUT, ['ready' => false, 'error' => [
        'class' => $e::class,
        'message' => $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine(),
    ]]);
    exit(1);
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
    static $dumper, $cloner;
    if ($dumper === null) {
        $dumper = new CliDumper();
        $dumper->setColors(false);
        $cloner = new VarCloner();
    }
    echo $dumper->dump($cloner->cloneVar($var), true);
});

/** @noinspection PhpUnused */
function __dd(mixed ...$vars): never
{
    foreach ($vars as $var) {
        VarDumper::dump($var);
    }
    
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

$scope = ['app' => $app];
serveWorker(static function (string $code) use (&$scope, &$queries, &$queriesOmitted): mixed {
    $queries = [];
    $queriesOmitted = 0;
    try {
        $prepared = (new CodeCleaner())->clean([$code]) ?: $code;
    } catch (Throwable) {
        $prepared = $code;
    }
    $result = runInScope($prepared, $scope);
    return $result instanceof \Psy\CodeCleaner\NoReturnValue ? null : $result;
}, static function () use (&$queries, &$queriesOmitted): array {
    return [
        'query_count' => count($queries) + $queriesOmitted,
        'queries' => $queries,
        'queries_omitted' => $queriesOmitted,
    ];
});
