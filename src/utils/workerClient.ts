import type {WorkerRequest, WorkerResponse} from '../workers/bookmarkWorker';

let workerInstance: Worker | null = null;
let seq = 1;

interface PendingJob {
  resolve: (res: WorkerResponse) => void;
  reject: (err: Error) => void;
  onProgress?: (percent: number, processed: number) => void;
}

const pending = new Map<string, PendingJob>();

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('../workers/bookmarkWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const msg = e.data;
      const job = pending.get(msg.requestId);
      if (!job) return;
      if (msg.type === 'PROGRESS') {
        job.onProgress?.(msg.percent, msg.processed);
        return;
      }
      pending.delete(msg.requestId);
      if (msg.type === 'ERROR') {
        job.reject(new Error(msg.message));
      } else {
        job.resolve(msg);
      }
    };
    workerInstance.onerror = (err) => {
      const error = new Error(err.message || 'Worker error');
      pending.forEach((job) => job.reject(error));
      pending.clear();
      workerInstance?.terminate();
      workerInstance = null;
    };
  }
  return workerInstance;
}

type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;

export function runWorkerTask<T extends WorkerResponse>(
  payload: DistributiveOmit<WorkerRequest, 'requestId'>,
  onProgress?: (percent: number, processed: number) => void
): Promise<T> {
  const requestId = `job_${seq++}_${Date.now().toString(36)}`;
  const worker = getWorker();
  return new Promise<T>((resolve, reject) => {
    pending.set(requestId, {
      resolve: (res) => resolve(res as T),
      reject,
      onProgress,
    });
    worker.postMessage({...payload, requestId} as WorkerRequest);
  });
}
