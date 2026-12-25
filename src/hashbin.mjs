import {SAVE_ELSEWHERE, kit, config, savesToHashBin, type} from './fragment-config.mjs';
import {loadContent} from '../vendor/fragment-kit-v0.12.1/src/core/content.js';
import {importNotebook, sniff} from './formats/formats.js';
export class NotebookStore extends kit.HashBinStore {
  constructor({kernel, ...options} = {}) {
    super({config, type, ...options});
    this.kernel = kernel;
  }
  /** Expected on the recovery site, so the dialog explains it and does not offer a bug report. */
  async init() {
    if (!savesToHashBin()) throw Object.assign(Error(SAVE_ELSEWHERE), {expected: true});
    return super.init();
  }
  async load(input) {
    const cid = this.cid(input);
    if (!cid) throw Error('Enter a valid HashBin CID or saved link.');
    return this.bounded(async signal => {
      const content = kit.text(
        await loadContent(cid, {maxBytes: config.maxBytes, fetchSource: this.fetchSource, signal}),
      );
      if (sniff(content) === 'document') return this.documents.parse(content);
      const imported = await importNotebook(content, {kernel: this.kernel});
      return {...imported.doc, _import: imported};
    });
  }
}
