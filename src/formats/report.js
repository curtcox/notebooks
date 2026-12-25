export function report(format) {
  return {format, kept: [], converted: [], dropped: []};
}
export function describeReport(value) {
  return [
    `${value.format} — format report`,
    ...['kept', 'converted', 'dropped'].flatMap(key =>
      value[key].length
        ? [`${key[0].toUpperCase() + key.slice(1)}: ${value[key].join(' · ')}`]
        : [],
    ),
  ].join('\n');
}
/** Notes the outputs and notebook metadata that a Python file cannot hold. */
export function dropOutputsAndMetadata(value, model) {
  if (model.cells.some(c => c.outputs?.length)) value.dropped.push('Outputs.');
  if (model.frontMatter || Object.keys(model.metadata ?? {}).length)
    value.dropped.push('Notebook metadata and front matter.');
}
