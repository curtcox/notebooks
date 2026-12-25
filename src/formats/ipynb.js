import {
  CELL_KINDS,
  isCode,
  isRendered,
  kindForKernelspec,
  nativeKind,
  splitMagic,
} from '../model/cell-kinds.js';
import {cell, newId} from '../model/notebook-markdown.js';
import {MAX_DOCUMENT_BYTES, mebibytes} from '../policy.js';
import {report} from './report.js';
const text = value =>
  Array.isArray(value) ? value.join('') : typeof value === 'string' ? value : '';
const clone = value => structuredClone(value ?? {});
export function importIpynb(input) {
  const value = typeof input === 'string' ? JSON.parse(input) : input,
    r = report('Jupyter .ipynb');
  if (value.nbformat !== 4 || !Array.isArray(value.cells))
    throw Error(
      'Only Jupyter nbformat 4 notebooks are supported. Convert nbformat 3 with Jupyter first.',
    );
  const metadata = clone(value.metadata),
    settings = {
      mode: metadata.notebook_online?.mode ?? 'linear',
      autorun: false,
      stdin: metadata.notebook_online?.stdin ?? '',
    };
  const kernelKind = kindForKernelspec(metadata.kernelspec);
  const dropOutputs = new TextEncoder().encode(JSON.stringify(value)).length > MAX_DOCUMENT_BYTES;
  const cells = value.cells.map((source, index) => {
    if (!['code', 'markdown', 'raw'].includes(source.cell_type))
      throw Error(`Unknown cell type at cell ${index + 1}.`);
    let magicOutput;
    let kind = source.cell_type === 'code' ? kernelKind : source.cell_type,
      src = text(source.source);
    const magic = kind === 'python' ? splitMagic(src) : null;
    if (magic) {
      const {args} = magic;
      ({kind, source: src} = magic);
      if (CELL_KINDS[kind].magicOutput && /^[A-Za-z_]\w*$/.test(args)) magicOutput = args;
      else if (args) r.dropped.push(`Cell ${index + 1}: unsupported magic options ${args}.`);
      r.converted.push(`Cell ${index + 1}: magic converted to ${kind}.`);
    }
    const id = /^[a-zA-Z0-9_-]{1,64}$/.test(source.id ?? '') ? source.id : newId();
    const options = {
      id,
      ...(magicOutput ? {output: magicOutput} : {}),
      ...(source.metadata?.notebook_online?.options ?? {}),
    };
    const next = cell(kind, src, options);
    next.metadata = clone(source.metadata);
    next.attachments = clone(source.attachments);
    next.executionCount = source.execution_count ?? null;
    next.outputs = dropOutputs
      ? []
      : Array.isArray(source.outputs)
        ? clone(source.outputs).map(output => ({
            ...output,
            imported: true,
            data: output.data
              ? Object.fromEntries(
                  Object.entries(output.data).map(([mime, value]) => [
                    mime,
                    mime === 'application/json' ? value : text(value),
                  ]),
                )
              : undefined,
            text: output.text !== undefined ? text(output.text) : undefined,
          }))
        : [];
    if (isRendered(kind) && source.attachments) {
      for (const [name, bundle] of Object.entries(source.attachments)) {
        const entry = Object.entries(bundle).find(([mime]) =>
          ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(mime),
        );
        if (entry)
          next.source = next.source.replaceAll(
            'attachment:' + name,
            `data:${entry[0]};base64,${text(entry[1])}`,
          );
      }
      next.originalSource = src;
    }
    return next;
  });
  r.kept.push('Cell kinds, ids, unknown notebook/cell metadata and attachments.');
  if (dropOutputs)
    r.dropped.push(
      `Embedded outputs omitted because the import exceeds ${mebibytes(MAX_DOCUMENT_BYTES)}.`,
    );
  else if (cells.some(c => c.outputs.length))
    r.kept.push('Outputs displayed as imported (not yet run).');
  r.converted.push('Auto-run off for imported code.');
  return {cells, frontMatter: '', metadata, settings, report: r};
}
export function exportIpynb(model, {outputs = true} = {}) {
  const r = report('Jupyter .ipynb'),
    kernelKind = nativeKind(model.cells),
    {kernelspec} = CELL_KINDS[kernelKind];
  const metadata = {
    ...clone(model.metadata),
    kernelspec: {...kernelspec},
    language_info: {...clone(model.metadata?.language_info), name: kernelspec.language},
    notebook_online: {
      ...clone(model.metadata?.notebook_online),
      mode: model.settings.mode,
      autorun: model.settings.autorun,
      stdin: model.settings.stdin,
    },
  };
  const cells = model.cells.map(c => {
    let source = c.source;
    for (const [name, bundle] of Object.entries(c.attachments ?? {}))
      for (const [mime, data] of Object.entries(bundle))
        source = source.replaceAll(`data:${mime};base64,${text(data)}`, 'attachment:' + name);
    const base = {
      cell_type: isCode(c.kind) ? 'code' : c.kind,
      id: /^[a-zA-Z0-9_-]{1,64}$/.test(c.id) ? c.id : newId(),
      metadata: {
        ...clone(c.metadata),
        notebook_online: {...clone(c.metadata?.notebook_online), options: clone(c.options)},
      },
      source,
    };
    if (isRendered(c.kind) && c.attachments && Object.keys(c.attachments).length)
      base.attachments = clone(c.attachments);
    if (base.cell_type === 'code') {
      const {magic, magicOutput} = CELL_KINDS[c.kind];
      if (magic && c.kind !== kernelKind) {
        const output = magicOutput && c.options.output ? ' ' + c.options.output : '';
        base.source = `%%${magic}${output}\n${source}`;
      }
      base.execution_count = c.executionCount ?? null;
      base.outputs = outputs
        ? (c.outputs ?? [])
            .filter(o =>
              ['stream', 'display_data', 'execute_result', 'error'].includes(o.output_type),
            )
            .map(o => {
              const result = clone(o);
              delete result.imported;
              if (result.output_type === 'stream')
                return {
                  output_type: 'stream',
                  name: result.name ?? 'stdout',
                  text: text(result.text),
                };
              if (result.output_type === 'error')
                return {
                  output_type: 'error',
                  ename: result.ename ?? 'Error',
                  evalue: result.evalue ?? '',
                  traceback: result.traceback ?? [],
                };
              return {
                output_type: result.output_type,
                data: result.data ?? {},
                metadata: result.metadata ?? {},
                ...(result.output_type === 'execute_result'
                  ? {execution_count: base.execution_count}
                  : {}),
              };
            })
        : [];
    }
    return base;
  });
  r.kept.push('Source, cell ids, metadata, settings and attachments.');
  if (outputs) r.kept.push('Current outputs.');
  else r.dropped.push('Outputs omitted by request.');
  if (model.frontMatter) r.dropped.push('Quarto front matter is not represented in .ipynb.');
  return {
    source: JSON.stringify({nbformat: 4, nbformat_minor: 5, metadata, cells}, null, 2) + '\n',
    report: r,
  };
}
