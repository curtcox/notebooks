/** Everywhere a notebook is kept or sent: the address, local drafts and library, HashBin and QR. */
import {kit, config, type, urlState} from './fragment-config.mjs';
import {NotebookStore} from './hashbin.mjs';
import {KINDS, disabledReason} from './model/cell-kinds.js';
import {headings} from './model/headings.js';
import {el} from './ui/dom.js';

/** Previews and suggested names lead with the first heading, as the outline's title does. */
function describe(doc) {
  const source = String(doc?.src ?? '');
  const [first] = headings(source);
  return first ? `${first.text}\n${source}` : source;
}

export async function mountSharing({session, shell, status, failed}) {
  const drawer = shell.drawer.body;
  const access = {
    getSnapshot: () => session.snapshot(),
    getFingerprint: () => session.fingerprint(),
  };
  const canSave = Boolean(config.hashbinClientId);
  let library = null;
  /** Tell the library where the open notebook came from. */
  const recordOpened = origin => library?.opened(session.snapshot(), origin);
  const documentHref = () => urlState.build(session.snapshot()).href;
  const showAddress = (href = documentHref()) => history.replaceState(null, '', href);

  const drafts = new kit.LocalDrafts({
    storage: kit.createStorage({prefix: config.storagePrefix}),
    key: 'work',
    serialize: doc => urlState.documents.serialize(doc),
    parse: text => urlState.documents.parse(text),
  });
  const keepDraft = () => drafts.attempt(session.snapshot(), true);

  // A QR code of a long notebook needs it saved first: `onSave` waits for the panel.
  let saveWaiter = null;
  const answerSaveWaiter = href => {
    const resolve = saveWaiter;
    saveWaiter = null;
    resolve?.(href);
  };
  const store = new NotebookStore({kernel: session.kernel});
  const hashbin = new kit.HashBinPanel({
    ...access,
    store,
    urlState,
    container: drawer,
    onLoad: async (doc, cid) => {
      session.open(doc, doc._import);
      session.markSaved(cid);
      showAddress(cid ? urlState.link(location.href, cid) : undefined);
      shell.drawer.dialog.close();
      await recordOpened(cid ? {kind: 'cid', source: cid} : {record: false});
    },
    onDetached: result => void library?.published(result),
    onSaved: async (cid, fingerprint, href) => {
      session.markSaved(cid, fingerprint);
      urlState.cancel();
      showAddress(href);
      if (saveWaiter) {
        const waiter = saveWaiter;
        saveWaiter = null;
        hashbin.dialog.close();
        waiter(href);
      }
    },
  });
  hashbin.dialog.addEventListener('close', () => answerSaveWaiter(null));
  if (!canSave) {
    hashbin.saveButton.title = 'Saving requires a registered client ID; open for setup details.';
    const disabledKinds = KINDS.flatMap(kind => disabledReason(kind) ?? []);
    drawer.append(
      el('p', {
        id: 'hashbin-setup',
        textContent: [
          'Saving is disabled until Notebook Online is registered with HashBin.',
          'Load works without registration.',
          ...disabledKinds,
        ].join(' '),
      }),
    );
  }

  session.on('changed', () => {
    hashbin.cancelLoad();
    library?.cancelLoad();
    keepDraft();
    urlState.write(session.snapshot());
  });
  session.on('opened', () => drafts.opened());

  const share = kit.createShareDialog({
    urlState,
    getSnapshot: access.getSnapshot,
    onSave: canSave ? () => hashbin.openSave() : undefined,
  });
  const qr = kit.createQrDialog({
    config,
    urlState,
    onSave: canSave
      ? () =>
          new Promise(resolve => {
            saveWaiter = resolve;
            void hashbin.openSave();
          })
      : undefined,
    onLoad: async intent => {
      if (intent.kind === 'cid') {
        await hashbin.load(intent.cid);
        return;
      }
      const doc = intent.doc ?? intent.intent?.doc;
      if (!doc) throw Error('QR image does not contain a notebook.');
      session.open(doc);
      showAddress();
      void recordOpened({kind: 'link'});
    },
  });
  drafts.mount(drawer, doc => {
    session.open(doc);
    session.changed(undefined, {run: false});
    void recordOpened({record: false});
  });

  // Named notebooks with a history of explicit saves, in this browser only.
  const records = await kit.openLibrary({config, type, describe}).catch(error => {
    failed(error, 'Opening the library');
    return null;
  });
  if (records)
    library = kit.createLibraryPanel({
      ...access,
      library: records,
      store,
      urlState,
      container: shell.toolbar,
      drafts,
      onLoad: doc => {
        hashbin.cancelLoad();
        session.open(doc);
        showAddress();
        status('Library notebook opened. Use Run to execute.');
      },
    });

  return {
    keepDraft,
    recordOpened,
    showAddress,
    openShare: () => share.open(),
    openQr() {
      const cid = session.savedCid;
      qr.open(cid ? urlState.link(location.href, cid) : documentHref());
    },
    cancelLibraryLoad: () => library?.cancelLoad(),
    loadCid: cid => hashbin.load(cid),
    finishPublish: hash => hashbin.published(hash),
  };
}
