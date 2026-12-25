/**
 * Every cell kind, stated once. Code asks this table what a kind means instead of comparing kinds.
 *
 * - `language`: the namespace the cell's names live in. Kinds without one are not code.
 * - `disabled`: why this app does not run the kind, although its source is kept.
 * - `magic`: the `%%` line that marks the kind inside a notebook of another language.
 * - `magicOutput`: the magic's argument names the variable that receives the result.
 * - `kernelspec`: the Jupyter kernel for a notebook whose code is all of this kind.
 * - `rendered`: shown as rendered text, with the editor only while editing.
 */
export const CELL_KINDS = {
  python: {
    label: 'Python',
    language: 'python',
    aceMode: 'python',
    kernelspec: {name: 'python3', display_name: 'Python 3 (Pyodide)', language: 'python'},
  },
  markdown: {label: 'Markdown', aceMode: 'markdown', rendered: true},
  sql: {label: 'SQL', language: 'python', aceMode: 'sql', magic: 'sql', magicOutput: true},
  r: {
    label: 'R',
    language: 'r',
    aceMode: 'r',
    magic: 'R',
    kernelspec: {name: 'ir', display_name: 'R', language: 'R'},
    disabled: 'R execution is disabled in this build.',
  },
  raw: {label: 'Raw', aceMode: 'markdown'},
};

export const KINDS = Object.keys(CELL_KINDS);
export const languageOf = kind => CELL_KINDS[kind].language;
export const isCode = kind => Boolean(languageOf(kind));
export const isRendered = kind => Boolean(CELL_KINDS[kind].rendered);
export const disabledReason = kind => CELL_KINDS[kind].disabled;
export const canRun = kind => isCode(kind) && !disabledReason(kind);

/** Regular-expression alternatives, for the formats that name kinds in their text. */
export const CODE_KINDS = KINDS.filter(isCode);
export const PLAIN_KINDS = KINDS.filter(kind => !isCode(kind));
export const FENCED_KINDS = KINDS.filter(kind => !isRendered(kind));
export const MAGICS = KINDS.flatMap(kind => CELL_KINDS[kind].magic ?? []);

/** Split `%%sql name` or `%%R` off a cell's source; null when it does not start with a known magic. */
export function splitMagic(source) {
  const match = new RegExp(`^%%(${MAGICS.join('|')})(?!\\S)[^\\S\\n]*(.*)`).exec(source);
  if (!match) return null;
  return {
    kind: KINDS.find(kind => CELL_KINDS[kind].magic === match[1]),
    args: match[2].trim(),
    source: source.split('\n').slice(1).join('\n'),
  };
}

/** The kind that a Jupyter kernelspec runs. Unknown kernels are read as Python. */
export function kindForKernelspec(spec) {
  const matches = field =>
    KINDS.find(
      kind =>
        spec?.[field] !== undefined &&
        CELL_KINDS[kind].kernelspec?.[field].toLowerCase() === String(spec[field]).toLowerCase(),
    );
  return matches('language') ?? matches('name') ?? 'python';
}

/** The kind whose Jupyter kernel suits these cells: the only code kind present, else Python. */
export function nativeKind(cells) {
  const code = cells.map(cell => cell.kind).filter(isCode);
  const [first] = code;
  return first && CELL_KINDS[first].kernelspec && code.every(kind => kind === first)
    ? first
    : 'python';
}
