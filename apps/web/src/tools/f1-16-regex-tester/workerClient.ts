import { fail, type ToolResult } from '@/core/contracts';
import { LIMITS } from '@/core/limits';
import {
  evaluateRegexSync,
  type RegexTesterInput,
  type RegexTesterOutput,
} from './engine';

export interface WorkerFactoryLike {
  (): {
    postMessage(msg: RegexTesterInput): void;
    terminate(): void;
    onmessage: ((ev: MessageEvent<ToolResult<RegexTesterOutput>>) => void) | null;
    onerror: ((err: ErrorEvent) => void) | null;
  };
}

export function evaluateRegexInWorker(
  input: RegexTesterInput,
  timeoutMs: number = LIMITS.DEFAULT_REGEX_TIMEOUT_MS,
  abortSignal?: AbortSignal,
  customWorkerFactory?: WorkerFactoryLike
): Promise<ToolResult<RegexTesterOutput>> {
  const canUseBrowserWorker =
    typeof customWorkerFactory === 'function' || typeof Worker !== 'undefined';

  if (!canUseBrowserWorker) {
    return Promise.resolve(evaluateRegexSync(input));
  }

  return new Promise((resolve) => {
    let settled = false;
    const worker = customWorkerFactory
      ? customWorkerFactory()
      : new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' });

    const cleanup = (timerId: ReturnType<typeof setTimeout>) => {
      clearTimeout(timerId);
      if (abortSignal) {
        abortSignal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      worker.terminate();
      clearTimeout(timer);
      resolve(fail('REGEX_CANCELLED', 'Evaluación Regex cancelada por el usuario.'));
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      if (abortSignal) {
        abortSignal.removeEventListener('abort', onAbort);
      }
      resolve(
        fail(
          'REGEX_TIMEOUT',
          `La evaluación excedió el límite de seguridad (${timeoutMs} ms) y el Web Worker fue terminado para evitar bloqueo (posible backtracking catastrófico).`
        )
      );
    }, timeoutMs);

    if (abortSignal) {
      if (abortSignal.aborted) {
        onAbort();
        return;
      }
      abortSignal.addEventListener('abort', onAbort, { once: true });
    }

    worker.onmessage = (ev: MessageEvent<ToolResult<RegexTesterOutput>>) => {
      if (settled) return;
      settled = true;
      cleanup(timer);
      worker.terminate();
      resolve(ev.data);
    };

    worker.onerror = (err: ErrorEvent) => {
      if (settled) return;
      settled = true;
      cleanup(timer);
      worker.terminate();
      resolve(fail('REGEX_WORKER_ERROR', err.message || 'Error en Web Worker de Regex.'));
    };

    worker.postMessage(input);
  });
}
