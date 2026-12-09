$relationBuilders = array_fill_keys([
    'belongsto', 'belongstomany', 'hasone', 'hasmany', 'hasonethrough',
    'hasmanythrough', 'morphone', 'morphmany', 'morphto', 'morphtomany', 'morphedbymany',
], true);
function declaredAttributes(array $tokens, int $start, bool $keys): array
{
    if (($tokens[$start] ?? null) !== '[') return [];
    $attributes = [];
    $depth = 1;
    for ($i = $start + 1; isset($tokens[$i]) && $depth > 0; ++$i) {
        $token = $tokens[$i];
        if ($depth === 1 && is_array($token) && $token[0] === T_CONSTANT_ENCAPSED_STRING) {
            $next = $tokens[$i + 1] ?? null;
            if ($keys ? is_array($next) && $next[0] === T_DOUBLE_ARROW : in_array($next, [',', ']'], true)) {
                $name = substr($token[1], 1, -1);
                if (preg_match('/^[a-zA-Z_]\w*$/D', $name)) $attributes[] = $name;
            }
        }
        if (in_array($token, ['[', '(', '{'], true)) ++$depth;
        if (in_array($token, [']', ')', '}'], true)) --$depth;
    }
    return $attributes;
}

$root = $argv[1];
$models = [];
$files = 0;
foreach (['app', 'modules', 'src'] as $directory) {
    $path = $root . DIRECTORY_SEPARATOR . $directory;
    if (!is_dir($path) || is_link($path)) continue;
    $entries = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($path, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::LEAVES_ONLY,
        RecursiveIteratorIterator::CATCH_GET_CHILD
    );
    foreach ($entries as $file) {
        if ($files >= 1500) break 2;
        if ($file->isLink() || !$file->isFile() || $file->getExtension() !== 'php' || $file->getSize() > 262144) continue;
        ++$files;
        $source = @file_get_contents($file->getPathname());
        if ($source === false) continue;
        $tokens = array_values(array_filter(token_get_all($source), static fn ($token) =>
            !is_array($token) || !in_array($token[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)));
        $class = null;
        $classDepth = null;
        $depth = 0;
        $namespace = '';
        $visibility = null;
        $method = null;
        foreach ($tokens as $i => $token) {
            $id = is_array($token) ? $token[0] : null;
            $next = $tokens[$i + 1] ?? null;
            if ($id === T_NAMESPACE && is_array($next) && in_array($next[0], [T_STRING, T_NAME_QUALIFIED], true)) {
                $namespace = $next[1];
            }
            if ($id === T_CLASS && $class === null && is_array($next) && $next[0] === T_STRING) {
                $class = ['name' => $next[1], 'qualified' => ltrim($namespace . '\\' . $next[1], '\\'), 'methods' => [], 'relationships' => [], 'attributes' => []];
                $visibility = null;
            }
            if ($token === '{' || $id === T_CURLY_OPEN || $id === T_DOLLAR_OPEN_CURLY_BRACES) {
                ++$depth;
                if ($class !== null && $classDepth === null) $classDepth = $depth;
            } elseif ($token === '}') {
                if ($classDepth !== null && $depth === $classDepth + 1) $method = null;
                if ($classDepth === $depth && $class !== null) {
                    $models[] = $class;
                    $class = $classDepth = null;
                }
                --$depth;
            }
            if ($method !== null && $classDepth !== null && $depth === $classDepth + 1 && $id === T_RETURN
                && is_array($next) && $next[0] === T_VARIABLE && $next[1] === '$this'
                && ($tokens[$i + 2][0] ?? null) === T_OBJECT_OPERATOR
                && ($tokens[$i + 3][0] ?? null) === T_STRING
                && ($tokens[$i + 4] ?? null) === '('
                && isset($relationBuilders[strtolower($tokens[$i + 3][1])])) {
                $class['relationships'][] = $method;
                $method = null;
            }
            if ($classDepth === null || $depth !== $classDepth) continue;
            if ($id === T_VARIABLE && in_array($token[1], ['$fillable', '$casts', '$appends'], true) && $next === '=') {
                array_push($class['attributes'], ...declaredAttributes($tokens, $i + 2, $token[1] === '$casts'));
            }
            if (in_array($id, [T_PRIVATE, T_PROTECTED, T_PUBLIC], true)) $visibility = $id;
            if ($id === T_FUNCTION) {
                $name = $tokens[$i + (is_array($next) && $next[1] === '&' ? 2 : 1)] ?? null;
                if (is_array($name) && $name[0] === T_STRING && !str_starts_with($name[1], '__')
                    && !in_array($visibility, [T_PRIVATE, T_PROTECTED], true)) {
                    $method = $name[1];
                    $class['methods'][] = $method;
                }
                $visibility = null;
            }
            if ($token === ';') {
                $visibility = null;
                $method = null;
            }
        }
    }
}
echo json_encode(['classes' => $models, 'limited' => $files >= 1500], JSON_THROW_ON_ERROR);
