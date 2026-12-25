import * as kit from '../vendor/fragment-kit-v0.12.1/src/index.js';
import appConfig from '../fragment-kit.config.json' with {type: 'json'};
import {normalize} from './model/notebook.js';
/**
 * HashBin knows this app only by its canonical return URL and refuses saves from the recovery site,
 * so there the app has no client ID and the kit offers no saving.
 */
export function savesToHashBin(href = globalThis.location?.href) {
  return !href || new URL(href).origin !== new URL(appConfig.recoveryOrigin).origin;
}
/** Why the recovery site does not save, and where saving works. */
export const SAVE_ELSEWHERE = `Saving to HashBin works only at ${appConfig.canonicalOrigin}, which is not live yet.`;
export const config = kit.createConfig(
  savesToHashBin() ? appConfig : {...appConfig, hashbinClientId: ''},
);
export const type = {
  type: 'notebook',
  settingsKeys: [],
  fileName: 'notebook.json',
  contentType: 'application/json',
  normalize,
  isDefault: doc => doc.notebook.mode === 'reactive' && doc.notebook.autorun && !doc.notebook.stdin,
};
export const urlState = kit.createUrlState({config, type});
export {kit};
