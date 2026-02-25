import { MarketplaceEnum } from '@prisma/client';

export type ValidationSuccessResult = {
  status: true;
  orderId: string;
  amount: number;
  currency: string;
  importedAt: string;
};

export type ValidationFailureResult = {
  status: false;
};

export type ValidationResult =
  | ValidationSuccessResult
  | ValidationFailureResult;

export type MarketplaceValidator = {
  validateReceipt(
    marketplace: MarketplaceEnum,
    receipt: string,
    currency: string,
  ): ValidationResult;
};

export function deriveAmount(receipt: string): number {
  const seed = receipt
    .split('')
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const cents = (seed % 500000) + 100;
  return Number((cents / 100).toFixed(2));
}

export function formatUtc(date: Date): string {
  const pad = (value: number) => value.toString().padStart(2, '0');
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());
  const seconds = pad(date.getUTCSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds} UTC`;
}
