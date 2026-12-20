/**
 * Page renders, a few at a time. The engine renders one page after another anyway; queueing here
 * lets a page that scrolled out of view, or whose zoom changed, drop its render before it starts.
 */

type Job = { run: () => Promise<void>; cancelled: boolean; urgent: boolean };

const MAX_RUNNING = 2;
const queue: Job[] = [];
let running = 0;

function pump() {
  while (running < MAX_RUNNING) {
    const index = queue.findIndex((j) => j.urgent);
    const [job] = queue.splice(index >= 0 ? index : 0, 1);
    if (!job) return;
    if (job.cancelled) continue;
    running++;
    job
      .run()
      .catch(() => {})
      .finally(() => {
        running--;
        pump();
      });
  }
}

/** Queues `run`; `urgent` jobs (pages in view) go first. Returns a cancel function. */
export function schedule(run: () => Promise<void>, urgent: boolean): () => void {
  const job: Job = { run, cancelled: false, urgent };
  queue.push(job);
  pump();
  return () => {
    job.cancelled = true;
  };
}
