import {mountAi} from '../ai.mjs';
/** Ask, set up on first use. */
export function createAsk({session, cells, container, status, failed}) {
  let panel;
  const cancel = () => panel?.cancel();
  session.on('changed', cancel);
  session.on('opening', cancel);
  return {
    async open(cell) {
      try {
        panel ??= await mountAi({
          getSnapshot: () => session.snapshot(),
          getFingerprint: () => session.fingerprint(),
          onApply: doc => session.accept(doc),
          container,
          status,
        });
        const about = cell ?? session.model.find(cells.selected);
        panel?.open(about, session.model.cells.indexOf(about) + 1);
      } catch (error) {
        failed(error, 'Opening Ask');
      }
    },
  };
}
