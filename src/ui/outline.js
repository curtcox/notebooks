import {isRendered} from '../model/cell-kinds.js';
import {headings} from '../model/headings.js';
import {$, el} from './dom.js';
/** The headings and failed cells of the notebook, and its title. */
export function renderOutline(model, cells) {
  const nav = $('outline');
  nav.replaceChildren();
  const link = (cell, text, onSelect) =>
    el('a', {
      textContent: text,
      href: `#cell-${cell.id}`,
      onclick: event => {
        event.preventDefault();
        onSelect(cells.nodes.get(cell.id)?.node);
      },
    });
  let title;
  model.cells.forEach((cell, index) => {
    for (const {level, text} of isRendered(cell.kind) ? headings(cell.source) : []) {
      title ??= text;
      const item = link(cell, text, node => {
        cells.select(cell.id);
        node.scrollIntoView({behavior: 'smooth'});
      });
      item.style.paddingLeft = `${(level - 1) * 8}px`;
      nav.append(item);
    }
    if (cell.error) nav.append(link(cell, `⚠ Cell ${index + 1}`, node => node?.scrollIntoView()));
  });
  title ??= 'Untitled notebook';
  $('title').textContent = title;
  document.title = `${title} · Notebook Online`;
}
