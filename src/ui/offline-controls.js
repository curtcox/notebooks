import {kit} from '../fragment-config.mjs';
import {el} from './dom.js';
/** The offline copy of the app, and the optional copy of Python packages. */
export function mountOffline({shell, keepDraft, status, failed}) {
  const drawer = shell.drawer.body;
  const offline = new kit.OfflineClient({
    onStatus: ({ready, error}) => {
      shell.offlineStatus.textContent = ready
        ? 'Available offline'
        : (error ?? 'Preparing offline copy…');
    },
    onUpdate: () =>
      drawer.append(
        el('button', {
          textContent: 'Update and reload',
          onclick: () => {
            keepDraft();
            navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
              once: true,
            });
            offline.activateUpdate();
          },
        }),
      ),
  });
  offline.init().catch(error => {
    kit.showFailure(shell.offlineStatus, error, {doing: 'Setting up the offline copy'});
  });

  const repair = el('button', {id: 'offline-repair', textContent: 'Repair offline copy'});
  repair.onclick = async () => {
    repair.disabled = true;
    try {
      await offline.repair();
    } catch (error) {
      failed(error, 'Repairing the offline copy');
    } finally {
      repair.disabled = false;
    }
  };

  const packages = el('button', {
    id: 'offline-packages',
    textContent: 'Make packages available offline',
  });
  packages.onclick = async () => {
    packages.disabled = true;
    try {
      await offline.init();
      const worker = offline.registration?.active;
      if (!worker) throw Error('Wait for offline installation to finish, then retry.');
      const channel = new MessageChannel();
      channel.port1.onmessage = ({data: {error, ready, progress, total}}) => {
        const news = ready
          ? 'Packages are available offline.'
          : `Caching packages… ${progress}/${total}`;
        status(error ?? news);
        if (!ready && !error) return;
        channel.port1.close();
        packages.disabled = false;
      };
      worker.postMessage({type: 'cache-packages'}, [channel.port2]);
    } catch (error) {
      status(error.message);
      packages.disabled = false;
    }
  };
  drawer.append(repair, packages);
}
