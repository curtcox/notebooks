/**
 * What running does to a cell. Cells are plain data, so these are functions; nothing outside
 * src/model/ assigns a cell's status, error, outputs, execution count or analysis.
 */
export const Status = Object.freeze({
  /** Never run since it was opened. */
  IDLE: 'idle',
  /** Needs a run: edited, downstream of an edit, or held back by an ancestor. */
  STALE: 'stale',
  /** Linear mode: a cell it reads from ran again since. */
  POSSIBLY_STALE: 'possibly stale',
  QUEUED: 'queued',
  RUNNING: 'running',
  OK: 'ok',
  /** Ended early by mo.stop. */
  STOPPED: 'stopped',
  ERROR: 'error',
  /** Its kind does not run in this app. */
  DISABLED: 'disabled',
  /** Linear mode: its outputs came from a kernel that is gone. */
  PREVIOUS_KERNEL: 'previous kernel',
});

export const isCurrent = cell => cell.status === Status.OK;
export const hasFailed = cell => Boolean(cell.error) || cell.status === Status.ERROR;
/** What "Run stale" runs. */
export const needsRun = cell => [Status.STALE, Status.IDLE, Status.ERROR].includes(cell.status);

export function recordAnalysis(cell, analysis, error) {
  cell.analysis = analysis;
  cell.error = error;
  if (error) cell.status = Status.ERROR;
}
export function markStale(cell) {
  cell.status = Status.STALE;
}
export function markPossiblyStale(cell) {
  cell.status = Status.POSSIBLY_STALE;
}
export function markDisabled(cell, reason) {
  cell.status = Status.DISABLED;
  cell.error = reason;
}
/** Skipped in a batch because of its own graph error or a failed ancestor. */
export function markBlocked(cell, reason) {
  cell.status = Status.STALE;
  cell.error = reason;
}
export function markQueued(cell) {
  cell.outputs = [];
  cell.error = null;
  cell.status = Status.QUEUED;
}
export function markRunning(cell) {
  cell.status = Status.RUNNING;
}
/** Record a kernel result; false when cells that depend on this one must not run. */
export function recordResult(cell, {ok, stopped, executionCount, error}) {
  cell.executionCount = executionCount;
  cell.status = ok ? (stopped ? Status.STOPPED : Status.OK) : Status.ERROR;
  cell.error = error;
  return Boolean(ok && !stopped);
}
export function recordFailure(cell, message) {
  cell.status = Status.ERROR;
  cell.error = message;
}
export function markKernelGone(cell, mode) {
  cell.status = mode === 'reactive' ? Status.STALE : Status.PREVIOUS_KERNEL;
}

/**
 * Apply one kernel output event to the cell that produced it. Returns the cells whose outputs
 * changed: a display update can reach outputs that other cells hold.
 */
export function applyOutput(cells, id, output) {
  const cell = cells.find(item => item.id === id);
  if (!cell) return [];
  if (output.output_type === 'clear_output') cell.outputs = [];
  else if (output.output_type === 'update_display_data')
    return [...updateDisplay(cells, output), cell];
  else cell.outputs.push(output);
  return [cell];
}
function updateDisplay(cells, output) {
  const displayId = output.transient?.display_id;
  if (!displayId) return [];
  const shows = item => item.transient?.display_id === displayId;
  const holders = cells.filter(cell => cell.outputs.some(shows));
  for (const cell of holders)
    cell.outputs = cell.outputs.map(item =>
      shows(item) ? {...output, output_type: item.output_type} : item,
    );
  return holders;
}
