import {
  createAi,
  createAskPanel,
  createAiSettings,
} from '../vendor/fragment-kit-v0.12.1/src/ai/index.js';
import {kit, config, type, urlState} from './fragment-config.mjs';
import {canRun} from './model/cell-kinds.js';
import {parse} from './model/notebook-markdown.js';
import {PythonClient} from './kernels/python-client.js';
import {buildGraph} from './kernels/graph.js';
import {PROBE_LIMIT_MS} from './policy.js';
export {handleAiCallback} from '../vendor/fragment-kit-v0.12.1/src/ai/index.js';
export function configureAiType() {
  type.ai = {
    describe:
      'Notebook Online: src is Notebook Markdown, with ```{python}, ```{sql}, ```{r}, ```{raw} executable fences and ordinary Markdown between them. Plain ```python is display-only. Cell options start #|. Reactive mode allows only one cell to define each public Python name, with no cycles; underscore-prefixed names are cell-local. R execution is disabled. marimo is a compatibility subset (mo.md, mo.ui native widgets, mo.sql, mo.stop, layouts, mo.state). Preserve all notebook settings. Never insert secrets. Source code has network access when explicitly run.',
    output: 'edits',
    paths: ['/src'],
    settingsKeys: [],
    validate: doc => {
      parse(doc.src);
      return true;
    },
    checks: {
      parses: async ({document}) => {
        parse(document.src);
        return true;
      },
      graphValid: async ({document, signal}) => graphValid(document, signal),
      runsAndOutputs: async ({document, expected, signal}) => probeRun(document, expected, signal),
    },
  };
  return type;
}
async function withProbe(work, signal) {
  const kernel = new PythonClient();
  const cancel = () => kernel.dispose();
  if (signal?.aborted) throw signal.reason;
  signal?.addEventListener('abort', cancel, {once: true});
  const timer = setTimeout(cancel, PROBE_LIMIT_MS);
  try {
    return await work(kernel);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    kernel.dispose();
  }
}
async function graphValid(doc, signal) {
  return withProbe(async kernel => {
    const cells = parse(doc.src).cells,
      analyses = await kernel.analyze(cells);
    return buildGraph(cells, analyses).errors.size === 0;
  }, signal);
}
async function probeRun(doc, expected, signal) {
  return withProbe(async kernel => {
    const cells = parse(doc.src).cells,
      graph = buildGraph(cells, await kernel.analyze(cells));
    if (graph.errors.size) return false;
    let stdout = '';
    kernel.onEvent = e => {
      if (e.type === 'output' && e.output.output_type === 'stream' && e.output.name === 'stdout')
        stdout += e.output.text;
    };
    await kernel.resetInput(doc.notebook.stdin);
    for (const id of graph.order) {
      const cell = graph.nodes.get(id).cell;
      if (!canRun(cell.kind)) return false;
      const result = await kernel.run(cell, {reactive: doc.notebook.mode === 'reactive'});
      if (!result.ok) return false;
    }
    return expected === undefined || stdout === expected;
  }, signal);
}
export async function mountAi({
  getSnapshot,
  getFingerprint,
  onApply,
  container,
  status,
  getSelected,
}) {
  configureAiType();
  type.ai.tryProposal = doc =>
    probeRun(doc).then(ok => {
      if (!ok) throw Error('The proposal failed in its temporary kernel.');
    });
  let proposed;
  type.ai.renderProposal = ({document: doc, container}) => {
    proposed = doc;
    const before = parse(getSnapshot().src).cells,
      after = parse(doc.src).cells;
    after.forEach((cell, i) => {
      if (before[i]?.source === cell.source && before[i]?.kind === cell.kind) return;
      const section = document.createElement('section'),
        title = document.createElement('h3'),
        pre = document.createElement('pre');
      title.textContent = `Cell ${i + 1} · ${cell.kind}`;
      pre.textContent = cell.source;
      section.append(title, pre);
      container.append(section);
    });
  };
  const ai = await createAi({
    config,
    type,
    storage: kit.createStorage({prefix: config.storagePrefix}),
  });
  if (!ai) return;
  const dialog = kit.createDialog('Ask about this notebook', {id: 'notebook-ai'}),
    ask = createAskPanel({
      ai,
      type,
      urlState,
      getSnapshot,
      getFingerprint,
      onApply,
      container: dialog.body,
    });
  const accept = dialog.body.querySelector('#ai-accept'),
    apply = accept.onclick;
  accept.onclick = async () => {
    if (!proposed) return;
    const fingerprint = getFingerprint();
    accept.disabled = true;
    status('Checking proposed dependencies…');
    try {
      if (proposed.notebook.mode === 'reactive' && !(await graphValid(proposed)))
        throw Error('Proposal has invalid dependencies. Refine it before accepting.');
      if (fingerprint !== getFingerprint())
        throw Error('The notebook changed during validation. Review the proposal again.');
      apply();
      status('AI change accepted. Use Run to execute it.');
    } catch (error) {
      status(error.message);
    } finally {
      accept.disabled = false;
    }
  };
  dialog.dialog.addEventListener('close', () => ask.cancel());
  createAiSettings({ai, container, onChange: ask.refreshModels});
  return {
    ai,
    ask,
    open(cell) {
      dialog.open();
      ask.open();
      const selected = cell ?? getSelected();
      if (selected) {
        const field = dialog.body.querySelector('textarea');
        field.value = `Help with cell ${getSelected(true)?.index ?? ''} (${selected.kind}). ${selected.error ? 'Explain and fix this error: ' + selected.error.slice(0, 5000) : 'Describe the change here.'}`;
        field.dispatchEvent(new Event('input'));
      }
    },
    cancel: () => ask.cancel(),
  };
}
