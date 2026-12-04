import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'scripts/initialize.mjs',
  'package.json',
  'package-lock.json',
  'angular.json',
  'src/index.html',
  'src/app/app.ts',
  'src/app/app.spec.ts',
  'README.md',
  '.github/workflows/initialize.yml',
  '.github/workflows/ci.yml',
  '.github/workflows/deploy-static-web-app.yml',
  'public/staticwebapp.config.json',
];

function fixture(run) {
  const parent = mkdtempSync(join(tmpdir(), 'angular-init-'));
  const directory = join(parent, 'ExampleWebApp');
  try {
    for (const file of files) {
      mkdirSync(dirname(join(directory, file)), { recursive: true });
      cpSync(join(root, file), join(directory, file));
    }
    run(directory);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

function initialize(directory, ...args) {
  return spawnSync(process.execPath, [join(directory, 'scripts', 'initialize.mjs'), ...args], {
    encoding: 'utf8',
  });
}

function contents(directory) {
  return files.map((file) => readFileSync(join(directory, file), 'utf8'));
}

test('initializes all project identifiers and preserves generic app paths', () => {
  fixture((directory) => {
    const preserved = files
      .filter((file) => file.startsWith('.github/') || file === 'public/staticwebapp.config.json')
      .map((file) => readFileSync(join(directory, file), 'utf8'));
    for (const file of ['node_modules/sentinel', 'dist/sentinel', 'unrelated.txt']) {
      mkdirSync(dirname(join(directory, file)), { recursive: true });
      writeFileSync(join(directory, file), 'unchanged');
    }
    const result = initialize(directory, 'MyHTTP_App 2');
    assert.equal(result.status, 0, result.stderr);
    for (const file of ['node_modules/sentinel', 'dist/sentinel', 'unrelated.txt']) {
      assert.equal(readFileSync(join(directory, file), 'utf8'), 'unchanged');
    }
    const pkg = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
    const lock = JSON.parse(readFileSync(join(directory, 'package-lock.json'), 'utf8'));
    const workspace = JSON.parse(readFileSync(join(directory, 'angular.json'), 'utf8'));
    const name = 'my-http-app-2';
    assert.equal(pkg.name, name);
    assert.equal(lock.name, name);
    assert.equal(lock.packages[''].name, name);
    assert.deepEqual(Object.keys(workspace.projects), [name]);
    const project = workspace.projects[name];
    assert.equal(
      project.architect.serve.configurations.production.buildTarget,
      `${name}:build:production`,
    );
    assert.equal(
      project.architect.serve.configurations.development.buildTarget,
      `${name}:build:development`,
    );
    assert.equal(project.architect.build.options.outputPath, 'dist/app');
    assert.match(
      readFileSync(join(directory, 'src/index.html'), 'utf8'),
      /<title>MyHttpApp2<\/title>/,
    );
    assert.match(
      readFileSync(join(directory, 'src/app/app.ts'), 'utf8'),
      /signal\('my-http-app-2'\)/,
    );
    assert.match(
      readFileSync(join(directory, 'src/app/app.spec.ts'), 'utf8'),
      /Hello, my-http-app-2/,
    );
    assert.match(readFileSync(join(directory, 'README.md'), 'utf8'), /^# my-http-app-2/);
    assert.equal(
      readFileSync(join(directory, '.angular-template-initialized'), 'utf8'),
      'angular-template-initialized-v1\n',
    );
    assert.deepEqual(
      files
        .filter((file) => file.startsWith('.github/') || file === 'public/staticwebapp.config.json')
        .map((file) => readFileSync(join(directory, file), 'utf8')),
      preserved,
    );
  });
});

test('defaults to the repository directory name', () => {
  fixture((directory) => {
    const result = initialize(directory);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).name,
      'example-web-app',
    );
  });
});

test('rejects invalid and template names without changes', () => {
  fixture((directory) => {
    const original = contents(directory);
    for (const name of [
      '',
      '1project',
      '../other',
      'project.name',
      'angular-starter',
      `a${'b'.repeat(214)}`,
    ]) {
      const result = initialize(directory, name);
      assert.notEqual(result.status, 0, name);
      assert.match(result.stderr, /Initialization failed:/);
      assert.deepEqual(contents(directory), original);
    }
  });
});

test('refuses to initialize twice without changing any files', () => {
  fixture((directory) => {
    assert.equal(initialize(directory, 'NewProject').status, 0);
    const initialized = contents(directory);
    const result = initialize(directory, 'AnotherProject');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /already initialized/);
    assert.deepEqual(contents(directory), initialized);
  });
});

test('if-needed reruns are no-ops, including after a custom manual name', () => {
  fixture((directory) => {
    assert.equal(initialize(directory, '--if-needed', 'CustomName').status, 0);
    writeFileSync(join(directory, 'src/app/app.ts'), 'custom application code');
    writeFileSync(
      join(directory, '.angular-template-initialized'),
      'angular-template-initialized-v1\r\n',
    );
    const initialized = contents(directory);
    const result = initialize(directory, '--if-needed', 'DifferentRepositoryName');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /already initialized/);
    assert.deepEqual(contents(directory), initialized);
  });
});

test('if-needed refuses a partially initialized project without a marker', () => {
  fixture((directory) => {
    assert.equal(initialize(directory, 'NewProject').status, 0);
    rmSync(join(directory, '.angular-template-initialized'));
    const original = contents(directory);
    const result = initialize(directory, '--if-needed', 'NewProject');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /not a fresh template/);
    assert.deepEqual(contents(directory), original);
    assert.equal(existsSync(join(directory, '.angular-template-initialized')), false);
  });
});

test('refuses to overwrite an existing invalid marker', () => {
  fixture((directory) => {
    const marker = join(directory, '.angular-template-initialized');
    writeFileSync(marker, 'user data');
    const original = contents(directory);
    for (const args of [['NewProject'], ['--if-needed', 'NewProject']]) {
      const result = initialize(directory, ...args);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /marker/);
      assert.deepEqual(contents(directory), original);
      assert.equal(readFileSync(marker, 'utf8'), 'user data');
    }
  });
});

test('checks every placeholder before writing', () => {
  fixture((directory) => {
    const path = join(directory, 'src/app/app.spec.ts');
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replace('Hello, angular-starter', 'custom title'),
    );
    const original = contents(directory);
    const result = initialize(directory, 'NewProject');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /app\.spec\.ts.*placeholder/);
    assert.deepEqual(contents(directory), original);
  });
});

test('refuses to overwrite a non-file destination before writing', () => {
  fixture((directory) => {
    const destination = join(directory, 'src/app/app.spec.ts');
    rmSync(destination);
    mkdirSync(destination);
    const untouched = readFileSync(join(directory, 'package.json'), 'utf8');
    const result = initialize(directory, 'NewProject');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /regular file/);
    assert.equal(readFileSync(join(directory, 'package.json'), 'utf8'), untouched);
  });
});

test('refuses missing files and inconsistent workspace configuration before writing', () => {
  fixture((directory) => {
    const path = join(directory, 'src/app/app.spec.ts');
    rmSync(path);
    const packageBefore = readFileSync(join(directory, 'package.json'), 'utf8');
    const missing = initialize(directory, 'NewProject');
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /required template path is missing/);
    assert.equal(readFileSync(join(directory, 'package.json'), 'utf8'), packageBefore);
  });

  fixture((directory) => {
    const path = join(directory, 'angular.json');
    const workspace = JSON.parse(readFileSync(path, 'utf8'));
    workspace.projects.extra = {};
    writeFileSync(path, JSON.stringify(workspace, null, 2));
    const original = contents(directory);
    const result = initialize(directory, 'NewProject');
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /not a fresh template/);
    assert.deepEqual(contents(directory), original);
  });
});
