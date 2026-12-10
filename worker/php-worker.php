<?php

declare(strict_types=1);

require_once __DIR__.'/worker-common.php';

$scope = [];
serveWorker(static function (string $code) use (&$scope): mixed {
    return runInScope($code, $scope);
});
