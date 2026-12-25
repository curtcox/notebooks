import {$, el} from './dom.js';
/** The mode menu, Auto-run and program input, kept in step with the notebook. */
export function mountSettings(session, toolbar) {
  const {model} = session;
  const mode = el(
    'select',
    {id: 'mode', 'aria-label': 'Execution mode'},
    el('option', {value: 'reactive', textContent: 'Reactive'}),
    el('option', {value: 'linear', textContent: 'Linear'}),
  );
  mode.onchange = () => {
    if (!confirm('Changing execution mode restarts the kernel. Continue?')) {
      mode.value = model.settings.mode;
      return;
    }
    session.setMode(mode.value);
    if (confirm('Restart and run all cells now?')) void session.run();
  };
  const auto = el('input', {type: 'checkbox', id: 'autorun'});
  auto.onchange = () => session.updateSettings({autorun: auto.checked});
  const stdin = $('stdin');
  stdin.oninput = () => session.updateSettings({stdin: stdin.value});
  toolbar.insertBefore(mode, $('add-cell'));
  toolbar.insertBefore(el('label', {}, auto, 'Auto-run'), $('add-cell'));

  const show = () => {
    mode.value = model.settings.mode;
    auto.checked = model.settings.autorun;
    $('mode-badge').textContent = mode.selectedOptions[0].textContent;
    stdin.value = model.settings.stdin;
  };
  session.on('settings', show);
  session.on('opened', show);
  show();
}
