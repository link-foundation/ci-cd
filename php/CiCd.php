<?php
namespace LinkFoundation\CiCd;

require_once __DIR__ . '/Policy.php';

function runTask(string $root, string $name, array $args = []): int
{
    return run(array_merge(['task', '--root=' . $root, '--', 'php', $name], $args));
}

function run(array $args): int
{
    if (($args[0] ?? '') === 'policy') {
        $names = ['pipelineStatus', 'versionBump', 'releaseDecision', 'changeScope'];
        if (count($args) !== 5 || !in_array($args[1], $names, true)) {
            throw new \InvalidArgumentException('Invalid policy arguments');
        }
        $inputs = array_map(function ($s) {
            if ((string)(int)$s !== $s || (int)$s < 0 || (int)$s > 2147483647) {
                throw new \InvalidArgumentException('Invalid count');
            }
            return (int)$s;
        }, array_slice($args, 2));
        $policy = __NAMESPACE__ . '\\' . $args[1];
        echo $policy(...$inputs), PHP_EOL;
        return 0;
    }
    $engine = getenv('CI_CD_ENGINE');
    $cmd = $engine === false ? ['ci-cd'] : ['node', $engine];
    $child = proc_open(array_merge($cmd, $args), [STDIN, STDOUT, STDERR], $pipes);
    return is_resource($child) ? proc_close($child) : 2;
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    try {
        exit(run(array_slice($argv, 1)));
    } catch (\Throwable $e) {
        fwrite(STDERR, $e->getMessage() . PHP_EOL);
        exit(2);
    }
}
