import { floridaDate } from "./formatters.js";

// One retrieval cycle at a time. A location change aborts its predecessor;
// the queued cycle begins only after the old cycle has settled.
export function createRefreshController(run, { intervalMs = 15 * 60 * 1000, clock = () => new Date(), setIntervalFn = setInterval, clearIntervalFn = clearInterval, onDateChange = () => {} } = {}) {
  let active = null;
  let queued = false;
  let generation = 0;
  let day = floridaDate(clock());
  let timer;
  const start = () => {
    if (active) { queued = true; return active.promise; }
    queued = false;
    const controller = new AbortController();
    const version = ++generation;
    const date = day;
    const promise = Promise.resolve().then(() => run({ signal: controller.signal, generation: version, date, isCurrent: () => version === generation && !controller.signal.aborted })).finally(() => {
      if (active?.version === version) active = null;
      if (queued) start();
    });
    active = { controller, version, promise };
    return promise;
  };
  const request = ({ replace = false } = {}) => {
    const next = floridaDate(clock());
    if (next !== day) { day = next; onDateChange(next); }
    if (replace && active) { generation++; active.controller.abort(); }
    return start();
  };
  const checkDay = () => { const next = floridaDate(clock()); if (next !== day) { request({ replace: true }); return true; } return false; };
  return {
    start() { request(); timer = setIntervalFn(() => { if (!checkDay()) request(); }, intervalMs); },
    refresh: () => request({ replace: true }),
    locationChanged: () => request({ replace: true }),
    checkDay,
    stop() { clearIntervalFn(timer); queued = false; generation++; active?.controller.abort(); },
  };
}
