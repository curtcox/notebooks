/**
 * How the app tells that something finished too late. Asynchronous work takes a token when it
 * starts; once the epoch has advanced, the token says so and the work drops its result.
 *
 *   const isCurrent = epoch.advance();   // or epoch.token(), to join the present epoch
 *   const result = await work();
 *   if (!isCurrent()) return;
 *
 * Four lifetimes use it, each advanced by one owner:
 *
 * - Kernel.life: one worker. Ends when the kernel is killed. Outputs and widgets carry its number,
 *   so messages from an earlier kernel are ignored.
 * - Scheduler.batch: one run. Ends on an edit, Stop, or the next run.
 * - Notebook.changes: one version of the cells. Ends when their graph may differ. Settings that
 *   leave the graph alone do not end it.
 * - `opening` in app.js: one attempt to open a notebook. Ends on any edit or another open, so that
 *   a slow download never replaces newer work.
 */
export class Epoch {
  number = 0;
  advance() {
    this.number++;
    return this.token();
  }
  token() {
    const start = this.number;
    return () => start === this.number;
  }
}
