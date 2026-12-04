export type DataErrorCode = 'ABORTED' | 'TIMEOUT' | 'UNAVAILABLE' | 'NOT_FOUND' | 'MOCK_ERROR' | 'UNKNOWN';

export class DataSourceError extends Error {
  readonly code: DataErrorCode;
  readonly retryable: boolean;

  constructor(code: DataErrorCode, message: string, retryable = true) {
    super(message);
    this.name = 'DataSourceError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException) return error.name === 'AbortError';
  if (error instanceof DataSourceError) return error.code === 'ABORTED';
  return error instanceof Error && error.name === 'AbortError';
}

export function toUserMessage(error: unknown): string {
  if (error instanceof DataSourceError) {
    if (error.code === 'MOCK_ERROR' || error.code === 'UNAVAILABLE') {
      return '数据加载失败，请稍后重试';
    }
    if (error.code === 'TIMEOUT') return '数据加载超时，请稍后重试';
    if (error.code === 'NOT_FOUND') return '未找到对应数据';
  }
  return '数据加载失败，请稍后重试';
}

/** 可取消的等待，用于模拟适配层延迟并演示快速切换 range 的取消逻辑。 */
export function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = globalThis.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const cleanup = () => {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
