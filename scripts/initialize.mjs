import { accessSync, constants, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const marker = join(root, '.angular-template-initialized');
const markerContents = 'angular-template-initialized-v1\n';

function projectName(input) {
  if (!/^[A-Za-z][A-Za-z0-9 _-]*$/.test(input)) {
    throw new Error(
      'Project name must start with a letter and contain only ASCII letters, digits, spaces, underscores, or hyphens.',
    );
  }

  const name = input
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/[ _-]+/g, '-')
    .replace(/-+$/g, '')
    .toLowerCase();

  if (name.length > 214 || name === 'angular-starter') {
    throw new Error(
      'Project name must be at most 214 characters and differ from the template name.',
    );
  }
  return name;
}

function replaceOnce(content, before, after, path) {
  const first = content.indexOf(before);
  if (first === -1 || content.indexOf(before, first + before.length) !== -1) {
    throw new Error(
      `${path}: expected exactly one template placeholder ${JSON.stringify(before)}.`,
    );
  }
  return content.slice(0, first) + after + content.slice(first + before.length);
}

function readTemplate(path) {
  const parts = relative(root, join(root, path)).split(sep);
  let current = root;
  for (const [index, part] of parts.entries()) {
    current = join(current, part);
    let stat;
    try {
      stat = lstatSync(current);
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error(`${path}: required template path is missing.`);
      }
      throw error;
    }
    if (
      stat.isSymbolicLink() ||
      (index === parts.length - 1 ? !stat.isFile() : !stat.isDirectory())
    ) {
      throw new Error(`${path}: required path must be a regular file with no symbolic links.`);
    }
  }
  try {
    accessSync(current, constants.W_OK);
  } catch (error) {
    throw new Error(`${path}: destination is not writable: ${error.message}`);
  }
  return readFileSync(current, 'utf8');
}

function initialize(input, ifNeeded) {
  let markerStat;
  try {
    markerStat = lstatSync(marker);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
  if (markerStat) {
    if (!ifNeeded) {
      throw new Error(
        'Project is already initialized or the initialization marker already exists.',
      );
    }
    if (
      markerStat.isSymbolicLink() ||
      !markerStat.isFile() ||
      readFileSync(marker, 'utf8').replace(/\r\n/g, '\n') !== markerContents
    ) {
      throw new Error('Initialization marker exists but is not valid.');
    }
    console.log('Project is already initialized.');
    return;
  }
  try {
    accessSync(root, constants.W_OK);
  } catch (error) {
    throw new Error(`Initialization marker destination is not writable: ${error.message}`);
  }

  const packageContents = readTemplate('package.json');
  const packageJson = JSON.parse(packageContents);
  const name = projectName(input);
  const title = name
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('');
  const changes = [
    ['package.json', [['"name": "angular-starter"', `"name": "${name}"`]]],
    [
      'package-lock.json',
      [
        ['\n  "name": "angular-starter",', `\n  "name": "${name}",`],
        ['\n      "name": "angular-starter",', `\n      "name": "${name}",`],
      ],
    ],
    [
      'angular.json',
      [
        ['"angular-starter": {', `"${name}": {`],
        ['"angular-starter:build:production"', `"${name}:build:production"`],
        ['"angular-starter:build:development"', `"${name}:build:development"`],
      ],
    ],
    ['src/index.html', [['<title>AngularStarter</title>', `<title>${title}</title>`]]],
    ['src/app/app.ts', [["signal('angular-starter')", `signal('${name}')`]]],
    ['src/app/app.spec.ts', [["'Hello, angular-starter'", `'Hello, ${name}'`]]],
    ['README.md', [['# Angular starter', `# ${name}`]]],
  ];

  const files = new Map(
    changes.map(([path]) => [path, path === 'package.json' ? packageContents : readTemplate(path)]),
  );
  const lock = JSON.parse(files.get('package-lock.json'));
  const workspace = JSON.parse(files.get('angular.json'));
  if (
    packageJson.name !== 'angular-starter' ||
    lock.name !== 'angular-starter' ||
    lock.packages?.['']?.name !== 'angular-starter' ||
    Object.keys(workspace.projects ?? {}).length !== 1 ||
    !Object.hasOwn(workspace.projects, 'angular-starter') ||
    workspace.projects['angular-starter'].architect?.serve?.configurations?.production
      ?.buildTarget !== 'angular-starter:build:production' ||
    workspace.projects['angular-starter'].architect?.serve?.configurations?.development
      ?.buildTarget !== 'angular-starter:build:development'
  ) {
    throw new Error('Package, lockfile, or Angular workspace is not a fresh template.');
  }

  const updated = changes.map(([path, replacements]) => {
    const original = files.get(path);
    const content = replacements.reduce(
      (text, [before, after]) => replaceOnce(text, before, after, path),
      original,
    );
    return [path, content];
  });

  for (const [path, content] of updated) {
    writeFileSync(join(root, path), content, 'utf8');
  }
  writeFileSync(marker, markerContents, { encoding: 'utf8', flag: 'wx' });
  console.log(`Initialized project "${name}".`);
}

try {
  const args = process.argv.slice(2);
  const ifNeeded = args[0] === '--if-needed';
  if (ifNeeded) {
    args.shift();
  }
  if (args.length > 1 || args[0]?.startsWith('--')) {
    throw new Error('Usage: npm run initialize -- [--if-needed] [project-name]');
  }
  initialize(args[0] ?? basename(root), ifNeeded);
} catch (error) {
  console.error(`Initialization failed: ${error.message}`);
  process.exitCode = 1;
}
