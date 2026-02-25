export enum Marketplace {
  ETSY = 'etsy',
  SHOPIFY = 'shopify',
  AMAZON = 'amazon',
}

export enum SyncStatusEnum {
  PENDING = 'pending',
  SUCCESS = 'success',
  PARTIAL = 'partial',
  FAILED = 'failed',
}

export enum ImportStatusEnum {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed',
  RATELIMITED = 'ratelimited',
}

export enum SyncEventTypeEnum {
  SYNCSTARTED = 'sync.started',
  SYNC_COMPLETED = 'sync.completed',
  SYNC_FAILED = 'sync.failed',
}
