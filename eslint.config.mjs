/**
 * Core ESLint rules only. Names must exist and be used, and each architecture rule names the module
 * that owns a fact, so that nothing restates it elsewhere. See todo/architecture.md.
 */
const globals = names => Object.fromEntries(names.split(' ').map(name => [name, 'readonly']));
const SHARED = globals(
  'AbortSignal Blob MessageChannel Response TextEncoder URL clearTimeout console crypto fetch ' +
    'globalThis queueMicrotask setTimeout structuredClone',
);
const BROWSER = globals(
  'CustomEvent DOMParser Event IntersectionObserver MutationObserver ace confirm document history ' +
    'innerWidth localStorage location navigator sessionStorage window',
);
const NODE = globals('Buffer process');
const WORKER = globals('caches self');

// URL intents and widget specs have kinds of their own.
const KIND_COMPARISON = {
  selector:
    "BinaryExpression[operator=/^[!=]==?$/][left.property.name='kind'][left.object.name!=/^(spec|intent)$/][right.type='Literal']",
  message: 'Ask src/model/cell-kinds.js what a kind means instead of comparing it.',
};

const STATE_OWNER = 'Only src/model/ changes the notebook: use its methods or cell-state.js.';
const STATE_WRITES = [
  {
    selector:
      'AssignmentExpression[left.property.name=/^(status|outputs|error|executionCount|analysis)$/][left.object.type!="ThisExpression"]',
    message: STATE_OWNER,
  },
  {
    selector:
      'AssignmentExpression[left.property.name=/^(cells|settings|metadata|frontMatter|undoStack)$/]' +
      ':matches([left.object.name="model"], [left.object.property.name="model"])',
    message: STATE_OWNER,
  },
  {
    selector:
      'AssignmentExpression:matches([left.object.property.name="settings"], [left.object.property.name="options"])',
    message: STATE_OWNER,
  },
  {
    selector:
      'CallExpression[callee.property.name="advance"][callee.object.property.name="changes"]',
    message: STATE_OWNER,
  },
];

export default [
  {
    ignores: [
      'vendor/',
      'ace/',
      '_site/',
      '.venv/',
      'test-results/',
      '*.min.js',
      'src/examples.js',
    ],
  },
  {
    files: ['src/**/*.{js,mjs}', 'scripts/*.mjs', 'tests/**/*.{js,mjs,cjs}', '*.mjs'],
    languageOptions: {ecmaVersion: 'latest', sourceType: 'module', globals: SHARED},
    linterOptions: {reportUnusedDisableDirectives: 'error'},
    rules: {'no-undef': 'error', 'no-unused-vars': 'error', 'no-unreachable': 'error'},
  },
  {files: ['src/**'], languageOptions: {globals: BROWSER}},
  {files: ['scripts/**', 'tests/**', '*.mjs'], languageOptions: {globals: NODE}},
  {
    // Browser tests pass functions that run inside the page.
    files: ['tests/browser/all.mjs', 'testing-contract.config.mjs'],
    languageOptions: {globals: {...BROWSER, NotebookOnline: 'readonly'}},
  },
  {
    files: ['**/*.cjs'],
    languageOptions: {globals: globals('require __dirname'), sourceType: 'commonjs'},
  },
  {
    files: ['src/**'],
    rules: {'no-restricted-syntax': ['error', KIND_COMPARISON, ...STATE_WRITES]},
  },
  {
    // The model owns its state, and importers build new cells before the model takes them.
    files: ['src/model/**', 'src/formats/**'],
    rules: {'no-restricted-syntax': ['error', KIND_COMPARISON]},
  },
  {files: ['src/offline-extras.js'], languageOptions: {globals: WORKER, sourceType: 'script'}},
  {
    // Runs inside the sandbox as text, so it cannot import the kind table.
    files: ['src/kernels/python-worker.js'],
    languageOptions: {globals: {...WORKER, hashbinSandbox: 'readonly', POLICY: 'readonly'}},
    rules: {'no-restricted-syntax': 'off'},
  },
];
