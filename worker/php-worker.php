<?php

declare(strict_types=1);

require_once __DIR__.'/DdHalt.php';
require_once __DIR__.'/worker-common.php';

/** @noinspection PhpUnused */
function __dd(mixed ...$vars): never
{
    // var_dump output is intentional: it is captured as snippet output for dd().
    foreach ($vars as $var) {
        /** @noinspection ForgottenDebugOutputInspection */
        var_dump($var);
    }

    throw new DdHalt();
}

$scope = [];
serveWorker(static function (string $code) use (&$scope): mixed {
    return runInScope($code, $scope);
});
