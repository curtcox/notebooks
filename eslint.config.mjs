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

// ---- Bypass patterns: a fact restated, or changed, outside the module that owns it.

// URL intents and widget specs have kinds of their own.
const KIND_COMPARISON = {
  selector:
    "BinaryExpression[operator=/^[!=]==?$/][left.property.name='kind'][left.object.name!=/^(spec|intent)$/][right.type='Literal']",
  message: 'Ask src/model/cell-kinds.js what a kind means instead of comparing it.',
};
const POLICY_LITERALS = [
  {
    selector:
      "BinaryExpression[operator='*'][left.value=1024], BinaryExpression[operator='*'][right.value=1024], Literal[value=1048576]",
    message: 'State size limits in src/policy.js.',
  },
  {
    selector:
      "CallExpression[callee.name='setTimeout'] > Literal.arguments:nth-child(2), CallExpression[callee.property.name=/^(setTimeout|timeout)$/] > Literal.arguments",
    message: 'State delays and time limits in src/policy.js.',
  },
  {
    selector:
      'Literal[value=/pyodide.v?[0-9]+[.]/], TemplateElement[value.raw=/pyodide.v?[0-9]+[.]/]',
    message: 'Use the Pyodide pin in src/policy.js.',
  },
];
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

// ---- Module boundaries: what each layer may not import. The layers below know nothing of those above.

const ABOVE = {
  kit: {regex: '/vendor/|/fragment-config\\.mjs$', message: 'This layer works without the kit.'},
  vendor: {regex: '/vendor/', message: 'Take the kit from src/fragment-config.mjs.'},
  kernels: {regex: '/kernels/', message: 'Reach the kernel through the session.'},
  formats: {regex: '/formats/', message: 'Formats read the model, not the reverse.'},
  ui: {regex: '/ui/', message: 'This layer has no page.'},
  app: {
    regex: '/(app|ask|router|session|sharing|hashbin|ai|test-api)\\.m?js$',
    message: 'This layer is given what it needs by app.js.',
  },
};
const LAYERS = {
  'src/model/**': ['kit', 'kernels', 'formats', 'ui', 'app'],
  'src/kernels/**': ['kit', 'formats', 'ui', 'app'],
  'src/formats/**': ['kit', 'kernels', 'ui', 'app'],
  'src/session.js': ['kit', 'ui', 'app'],
  'src/ui/**': ['vendor', 'kernels', 'app'],
  'src/*.{js,mjs}': ['vendor'],
};
const DYNAMIC_VENDOR = {
  selector: 'ImportExpression[source.value=/vendor/]',
  message: ABOVE.vendor.message,
};
const boundary = names => ({
  'no-restricted-imports': ['error', {patterns: names.map(name => ABOVE[name])}],
});
const syntax = (...rules) => ({'no-restricted-syntax': ['error', ...rules]});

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

  // Later entries replace a rule's whole setting for their files, so each lists all it keeps.
  {
    files: ['src/**'],
    rules: syntax(KIND_COMPARISON, DYNAMIC_VENDOR, ...POLICY_LITERALS, ...STATE_WRITES),
  },
  {
    // The model owns its state, and importers build new cells before the model takes them.
    files: ['src/model/**', 'src/formats/**'],
    rules: syntax(KIND_COMPARISON, DYNAMIC_VENDOR, ...POLICY_LITERALS),
  },
  {files: ['src/policy.js'], rules: {'no-restricted-syntax': 'off'}},
  ...Object.entries(LAYERS)
    .reverse()
    .map(([files, names]) => ({files: [files], rules: boundary(names)})),
  {
    // The app's doors to the vendored kit.
    files: ['src/fragment-config.mjs', 'src/ai.mjs', 'src/hashbin.mjs'],
    rules: {'no-restricted-imports': 'off'},
  },
  {
    files: ['src/kernels/python-sandbox.js'],
    rules: syntax(KIND_COMPARISON, ...POLICY_LITERALS, ...STATE_WRITES),
  },
  {files: ['src/offline-extras.js'], languageOptions: {globals: WORKER, sourceType: 'script'}},
  {
    // Runs inside the sandbox as text: it cannot import, and is given its limits as POLICY.
    files: ['src/kernels/python-worker.js'],
    languageOptions: {globals: {...WORKER, hashbinSandbox: 'readonly', POLICY: 'readonly'}},
    rules: syntax(...POLICY_LITERALS),
  },
];
