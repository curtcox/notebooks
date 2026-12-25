import {isCode, languageOf} from '../model/cell-kinds.js';
/** Build a language-local graph; disabled cells do not define names. */
export function buildGraph(cells, analyses) {
  const nodes = new Map(),
    owners = new Map(),
    errors = new Map();
  cells.forEach((cell, i) => {
    if (!isCode(cell.kind) || cell.options?.disabled) return;
    const analysis = analyses[i] ?? {defs: [], refs: [], deletes: []};
    nodes.set(cell.id, {cell, analysis, parents: new Set(), children: new Set()});
    if (analysis.error) errors.set(cell.id, analysis.error);
    for (const name of analysis.defs) {
      const key = `${languageOf(cell.kind)}:${name}`;
      if (!owners.has(key)) owners.set(key, []);
      owners.get(key).push(cell.id);
    }
  });
  for (const [name, ids] of owners)
    if (ids.length > 1)
      for (const id of ids) errors.set(id, `Multiple definitions: ${name.split(':')[1]}`);
  for (const [id, node] of nodes) {
    const prefix = languageOf(node.cell.kind);
    for (const ref of node.analysis.refs)
      for (const owner of owners.get(`${prefix}:${ref}`) ?? []) {
        if (owner === id) continue;
        node.parents.add(owner);
        nodes.get(owner).children.add(id);
      }
    for (const name of node.analysis.deletes ?? [])
      if ((owners.get(`${prefix}:${name}`) ?? []).some(owner => owner !== id))
        errors.set(id, `Cannot delete ${name}: defined by another cell.`);
    if (node.analysis.dynamic) {
      for (const [otherId, other] of nodes) {
        if (otherId === id) break;
        if (languageOf(other.cell.kind) === languageOf(node.cell.kind)) {
          node.parents.add(otherId);
          other.children.add(id);
        }
      }
    }
  }
  const indegree = new Map([...nodes].map(([id, node]) => [id, node.parents.size])),
    queue = [...nodes.keys()].filter(id => !indegree.get(id)),
    order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const child of nodes.get(id).children) {
      indegree.set(child, indegree.get(child) - 1);
      if (indegree.get(child) === 0) queue.push(child);
    }
  }
  for (const id of nodes.keys())
    if (!order.includes(id)) errors.set(id, 'Dependency cycle (or blocked by a cycle).');
  return {nodes, owners, errors, order};
}
export function descendants(graph, ids) {
  const result = new Set(ids);
  for (const id of result)
    for (const child of graph.nodes.get(id)?.children ?? []) result.add(child);
  return result;
}
