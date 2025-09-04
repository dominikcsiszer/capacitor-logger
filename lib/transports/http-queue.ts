import { Transport, LogRecord, LogLevel, meetsLevel } from '../types';
import { Filesystem, Directory } from '@capacitor/filesystem';

export interface HttpQueueTransportOptions {
  url: string;                         // batch endpoint (POST)
  headers?: Record<string,string>;
  minLevel?: LogLevel;                 // minimum szint a sorba tételhez
  batchSize?: number;                  // max rekord / batch (default 25)
  flushIntervalMs?: number;            // időzített flush (default 5000)
  maxRetries?: number;                 // összes próbálkozás (default 5)
  backoffMsBase?: number;              // expo backoff alap (default 500)
  backoffMsMax?: number;               // max backoff (default 30000)
  persist?: boolean;                   // queue perzisztálása (default true mobilon)
  persistDirectory?: keyof typeof Directory | Directory; // default 'Data'
  persistPath?: string;                // default 'logs/http-queue.json'
  networkEvents?: boolean;             // online/offline figyelés (default true)
  payloadMapper?: (entries: LogRecord[]) => any; // testreszabható payload
}

interface QItem { entry: LogRecord; attempts: number; }

function now() { return Date.now(); }

export function createHttpQueueTransport(opts: HttpQueueTransportOptions): Transport & { flush: () => Promise<void>, size: () => number, dispose: () => void } {
  const min = opts.minLevel ?? 'info';
  const batchSize = opts.batchSize ?? 25;
  const flushEvery = opts.flushIntervalMs ?? 5000;
  const maxRetries = opts.maxRetries ?? 5;
  const base = opts.backoffMsBase ?? 500;
  const backoffMax = opts.backoffMsMax ?? 30000;
  const payload = opts.payloadMapper ?? ((entries: LogRecord[]) => ({ logs: entries.map(e => ({
    level: e.level,
    message: e.message,
    args: e.args,
    time: e.time.toISOString(),
    context: e.context,
  })) }));
  const persist = opts.persist ?? true;
  const pDir = (opts.persistDirectory ?? 'Data') as Directory;
  const pPath = opts.persistPath ?? 'logs/http-queue.json';
  const useNetworkEvents = opts.networkEvents ?? true;

  let queue: QItem[] = [];
  let timer: any = null;
  let nextAttemptAt = 0; // backoff miatt
  let flushing = false;

  async function saveQueue() {
    if (!persist) return;
    try {
      const data = JSON.stringify(queue);
      await Filesystem.writeFile({ directory: pDir, path: pPath, data, recursive: true });
    } catch {}
  }

  async function loadQueue() {
    if (!persist) return;
    try {
      const res = await Filesystem.readFile({ directory: pDir, path: pPath });
      const arr = JSON.parse(res.data as string) as QItem[];
      if (Array.isArray(arr)) queue = arr.map(q => ({ ...q, entry: { ...q.entry, time: new Date(q.entry.time as any) } }));
    } catch {}
  }

  function schedule() {
    if (flushEvery > 0 && !timer) timer = setInterval(() => { void flush(); }, flushEvery);
  }

  function dispose() { if (timer) { clearInterval(timer); timer = null; } }

  function size() { return queue.length; }

  function backoffDelay(attempts: number) {
    const exp = Math.min(backoffMax, base * Math.pow(2, attempts));
    return exp;
  }

  async function flush(): Promise<void> {
    if (flushing) return;
    if (queue.length === 0) return;
    if (now() < nextAttemptAt) return; // backoff ablak

    flushing = true;
    try {
      const batch = queue.slice(0, batchSize);
      const body = payload(batch.map(b => b.entry));
      const res = await fetch(opts.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        // siker -> távolítsuk el a batch-et
        queue.splice(0, batch.length);
        await saveQueue();
        // Ha maradt még, azonnal próbálkozzunk tovább (burst flush)
        if (queue.length > 0) {
          nextAttemptAt = 0;
          // recursive attempt – de engedjünk ki az event loop-ba
          setTimeout(() => { void flush(); }, 0);
        }
      } else {
        // hiba -> emeljük a próbálkozás számát és backoff
        for (let i = 0; i < batch.length; i++) batch[i].attempts += 1;
        // Ha túlléptük a maxRetries-t, dobjuk ezeket (ne blokkoljon a sor)
        const keep: QItem[] = [];
        const drop: QItem[] = [];
        for (let i = 0; i < queue.length; i++) {
          const item = queue[i];
          if (i < batch.length && item.attempts > maxRetries) drop.push(item); else keep.push(item);
        }
        queue = keep;
        await saveQueue();
        const attempts = Math.min(...batch.map(b => b.attempts));
        nextAttemptAt = now() + backoffDelay(attempts);
      }
    } catch {
      // hálózati kivétel -> backoff
      const batch = queue.slice(0, Math.min(batchSize, queue.length));
      for (let i = 0; i < batch.length; i++) batch[i].attempts += 1;
      queue = [...batch, ...queue.slice(batch.length)];
      await saveQueue();
      const attempts = Math.min(...batch.map(b => b.attempts));
      nextAttemptAt = now() + backoffDelay(attempts);
    } finally {
      flushing = false;
    }
  }

  function onOnline() { nextAttemptAt = 0; void flush(); }

  // Init
  void loadQueue().then(() => { schedule(); if (useNetworkEvents && typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
  }});

  return {
    async log(entry: LogRecord) {
      if (!meetsLevel(min, entry.level)) return;
      queue.push({ entry, attempts: 0 });
      await saveQueue();
      // gyorstüzelés: ha nincs backoff, próbáljunk flusholni
      if (nextAttemptAt <= now()) void flush();
    },
    flush,
    size,
    dispose,
  };
}