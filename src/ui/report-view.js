import {describeReport} from '../formats/report.js';
import {$, el} from './dom.js';
/** What an import or download kept, converted and dropped, until dismissed. */
export function showReport(report) {
  const container = $('report');
  container.hidden = false;
  container.replaceChildren(
    describeReport(report),
    ' ',
    el('button', {
      textContent: 'Dismiss',
      onclick: () => {
        container.hidden = true;
      },
    }),
  );
}
