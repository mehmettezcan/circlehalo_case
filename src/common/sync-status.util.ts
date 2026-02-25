import { SyncStatusEnum } from '@prisma/client';

export type ImportCounters = {
  pending: number;
  success: number;
  failed: number;
  rate_limited: number;
};

export function deriveSyncStatus(counters: ImportCounters): SyncStatusEnum {
  const total =
    counters.pending +
    counters.success +
    counters.failed +
    counters.rate_limited;

  if (total === 0) {
    return SyncStatusEnum.pending;
  }

  if (counters.success === total) {
    return SyncStatusEnum.success;
  }

  if (
    counters.success === 0 &&
    counters.failed > 0 &&
    counters.pending === 0 &&
    counters.rate_limited === 0
  ) {
    return SyncStatusEnum.failed;
  }

  if (counters.success === 0) {
    return SyncStatusEnum.pending;
  }

  return SyncStatusEnum.partial;
}

export function defaultImportCounters(): ImportCounters {
  return {
    pending: 0,
    success: 0,
    failed: 0,
    rate_limited: 0,
  };
}
