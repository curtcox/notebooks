export const $ = id => document.getElementById(id);
/** An element with its properties, `aria-*` attributes and children. */
export function el(tag, properties = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(properties))
    if (name.startsWith('aria-')) node.setAttribute(name, value);
    else node[name] = value;
  node.append(...children);
  return node;
}
