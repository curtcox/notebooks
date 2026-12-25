/**
 * `NotebookOnline`: all that browser tests may use besides the page itself. It copies state out and
 * calls the session as the controls do, so tests do not depend on how the app is built.
 */
export function createTestApi(session, cells) {
  const {model} = session;
  return {
    snapshot: () => session.snapshot(),
    setSource: source => session.setSource(source),
    /** Settings take effect at the next run or edit, without the mode menu's questions. */
    setSettings: settings => model.updateSettings(settings),
    /** Each cell's kind, status, execution count and error, in order. */
    cells: () =>
      model.cells.map(({id, kind, status, executionCount, error}) => ({
        id,
        kind,
        status,
        executionCount,
        error: error ?? null,
      })),
    /** Type into the nth cell. */
    editCell(index, source) {
      const {id} = model.cells[index];
      model.editCell(id, source);
      session.changed(id);
    },
    openEditor: index => cells.edit(model.cells[index].id),
    /** Editors that exist now; long notebooks keep only those near the viewport. */
    editorCount: () => cells.editors.size,
    /** Run everything, or the nth cell and what it needs. */
    run: index => session.run(index === undefined ? undefined : {ids: [model.cells[index].id]}),
    stop: () => session.stop(),
    isBusy: () => session.scheduler.busy,
  };
}
