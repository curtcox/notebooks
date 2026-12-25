/** Opens what the address names: a notebook in the fragment, an example, or a saved content id. */
import {kit, urlState} from './fragment-config.mjs';
import {examples} from './examples.js';

export function createRouter({session, sharing, cells, suggestUrl, failed}) {
  const {model} = session;
  const open = {
    source({doc}) {
      session.open(doc);
      void sharing.recordOpened({kind: 'link'});
    },
    example({id}) {
      const example = examples.find(item => item.id === id);
      if (!example) throw Error('Unknown example.');
      session.open({src: example.src, notebook: example.settings});
      urlState.write(session.snapshot());
      void sharing.recordOpened({record: false});
    },
    none: () => void sharing.recordOpened({record: false}),
    cid: ({cid}) => sharing.loadCid(cid),
    async publish() {
      const result = await sharing.finishPublish(location.hash);
      if (result?.error) sharing.showAddress();
    },
  };
  // popstate and hashchange both fire for one fragment navigation (hashchange later, possibly after
  // a handler already replaced the address), so handle each navigated-to address once.
  let handled = null;
  async function openLocation() {
    handled = location.href;
    try {
      sharing.cancelLibraryLoad();
      const intent = urlState.parse(location.href);
      await open[intent.kind]?.(intent);
      kit.recordStep('opened a notebook', {
        from: intent.kind,
        cells: model.cells.length,
        mode: model.settings.mode,
      });
      if (!intent.run) session.holdAutorun();
      const {searchParams} = new URL(location.href);
      const suggested = searchParams.get('open');
      if (suggested) suggestUrl(suggested);
      else if (model.settings.autorun) void session.scheduler.run({automatic: true});
      const selected = searchParams.get('cell');
      if (selected && cells.nodes.has(selected)) {
        cells.select(selected);
        cells.nodes.get(selected).node.scrollIntoView();
      }
    } catch (error) {
      failed(error, 'Opening the link');
    }
  }
  const navigated = href => {
    if (href !== handled) void openLocation();
  };
  return {
    openLocation,
    listen() {
      window.addEventListener('popstate', () => navigated(location.href));
      window.addEventListener('hashchange', event => navigated(event.newURL));
    },
  };
}
