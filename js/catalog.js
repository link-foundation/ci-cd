// The keys match both template names and links-notation's language directories.
// Each stage is an ordered list of argv vectors. Never evaluate shell text.
export const stages = [
  'install',
  'format',
  'lint',
  'secrets',
  'audit',
  'docs',
  'test',
  'build',
  'package',
  'preflight',
  'publish',
  'deploy',
];
export const profiles = {
  js: {
    markers: ['package.json', 'deno.json', 'deno.jsonc'],
    install: [['npm', 'ci']],
    format: [['npm', 'run', 'format:check', '--if-present']],
    lint: [['npm', 'run', 'lint', '--if-present']],
    test: [['npm', 'test']],
    build: [['npm', 'run', 'build', '--if-present']],
  },
  rust: {
    markers: ['Cargo.toml'],
    format: [['cargo', 'fmt', '--all', '--', '--check']],
    lint: [
      [
        'cargo',
        'clippy',
        '--all-targets',
        '--all-features',
        '--',
        '-D',
        'warnings',
      ],
    ],
    test: [['cargo', 'test', '--all-features']],
    build: [['cargo', 'build', '--release']],
    package: [['cargo', 'package', '--list', '--allow-dirty']],
  },
  python: {
    markers: ['pyproject.toml', 'setup.py', 'setup.cfg', 'requirements.txt'],
    test: [['python', '-m', 'pytest']],
    build: [['python', '-m', 'compileall', '-q', 'src']],
  },
  go: {
    markers: ['go.mod'],
    lint: [['go', 'vet', './...']],
    test: [['go', 'test', './...']],
    build: [['go', 'build', './...']],
  },
  csharp: {
    markers: ['.sln', '.slnx', '.csproj', '.fsproj'],
    build: [['dotnet', 'build', '--configuration', 'Release']],
    test: [['dotnet', 'test', '--configuration', 'Release']],
  },
  java: {
    markers: ['pom.xml', 'build.gradle', 'settings.gradle'],
    test: [['mvn', '--batch-mode', 'test']],
    package: [['mvn', '--batch-mode', 'package', '-DskipTests']],
  },
  cpp: {
    markers: ['CMakeLists.txt', 'meson.build'],
    install: [
      ['cmake', '-S', '.', '-B', 'build'],
      ['cmake', '--build', 'build'],
    ],
    test: [
      [
        'ctest',
        '--test-dir',
        'build',
        '--output-on-failure',
        '--no-tests=error',
      ],
    ],
  },
  php: {
    markers: ['composer.json'],
    install: [['composer', 'install', '--no-interaction']],
    lint: [['composer', 'validate']],
    test: [['composer', 'test']],
  },
  swift: {
    markers: ['Package.swift'],
    test: [['swift', 'test']],
    build: [['swift', 'build', '-c', 'release']],
  },
  kotlin: {
    markers: ['build.gradle.kts', 'settings.gradle.kts'],
    test: [['gradle', 'test']],
    build: [['gradle', 'assemble']],
  },
};

function jsDefaults(names, steps) {
  if (!names.includes('package.json')) {
    return {
      format: [['deno', 'fmt', '--check']],
      lint: [['deno', 'lint']],
      test: [['deno', 'test']],
    };
  }
  const manager = [
    ['bun.lock', 'bun'],
    ['bun.lockb', 'bun'],
    ['pnpm-lock.yaml', 'pnpm'],
    ['yarn.lock', 'yarn'],
  ].find(([file]) => names.includes(file));
  if (manager && !names.includes('package-lock.json')) {
    return {
      install: [[manager[1], 'install', '--frozen-lockfile']],
      test: [[manager[1], 'test']],
    };
  }
  if (
    !names.includes('package-lock.json') &&
    !names.includes('npm-shrinkwrap.json')
  ) {
    steps.install = [['npm', 'install']];
  }
  return steps;
}
export function defaults(language, names) {
  const steps = globalThis.structuredClone(profiles[language]);
  delete steps.markers;
  if (language === 'js') {
    return jsDefaults(names, steps);
  }
  if (language === 'python') {
    if (names.includes('uv.lock')) {
      return {
        install: [['uv', 'sync', '--frozen', '--extra', 'dev']],
        test: [['uv', 'run', '--frozen', '--extra', 'dev', 'pytest']],
      };
    }
    steps.install = [
      [
        'python',
        '-m',
        'pip',
        'install',
        'pytest',
        ...(names.includes('requirements.txt')
          ? ['-r', 'requirements.txt']
          : ['-e', '.']),
      ],
    ];
    if (!names.includes('src')) {
      delete steps.build;
    }
  }
  if (
    language === 'kotlin' ||
    (language === 'java' && !names.includes('pom.xml'))
  ) {
    const gradle = names.includes('gradlew') ? './gradlew' : 'gradle';
    return { test: [[gradle, 'test']], build: [[gradle, 'assemble']] };
  }
  if (language === 'cpp' && !names.includes('CMakeLists.txt')) {
    return {
      install: [['meson', 'setup', 'build']],
      test: [['meson', 'test', '-C', 'build']],
    };
  }
  return steps;
}
