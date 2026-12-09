$classes = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$root = $argv[1];
ob_start();
require $root . '/vendor/autoload.php';
$app = require $root . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$columns = [];
$tables = [];
$frameworkMethods = [];
$failed = 0;
foreach ($classes as $class) {
    try {
        if (!is_subclass_of($class, Illuminate\Database\Eloquent\Model::class)) continue;
        $reflection = new ReflectionClass($class);
        if ($reflection->isAbstract()) continue;
        $methods = [];
        foreach ($reflection->getMethods(ReflectionMethod::IS_PUBLIC) as $method) {
            if (!$method->isStatic() && !str_starts_with($method->name, '__')
                && str_starts_with($method->getDeclaringClass()->name, 'Illuminate\\Database\\Eloquent\\')) {
                $methods[] = $method->name;
            }
        }
        // Eloquent exposes these protected mutation methods through Model::__call.
        foreach (['increment', 'decrement'] as $name) {
            if ($reflection->hasMethod($name) && !$reflection->getMethod($name)->isPrivate()) $methods[] = $name;
        }
        $frameworkMethods[$class] = array_values(array_unique($methods));
        $model = $reflection->newInstanceWithoutConstructor();
        $connection = $model->getConnection();
        $table = $model->getTable();
        $key = $connection->getName() . ':' . $table;
        if (!array_key_exists($key, $tables)) {
            $tables[$key] = $connection->getSchemaBuilder()->getColumnListing($table);
        }
        $columns[$class] = $tables[$key];
    } catch (Throwable) {
        ++$failed;
    }
}
ob_end_clean();
echo json_encode(['columns' => (object) $columns, 'frameworkMethods' => (object) $frameworkMethods, 'failed' => $failed], JSON_THROW_ON_ERROR);
