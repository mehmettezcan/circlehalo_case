import { Injectable, UnauthorizedException } from '@nestjs/common';
import { MarketplaceEnum } from '@prisma/client';
import { deriveAmount, formatUtc } from '../common/marketplace.types';

@Injectable()
export class MockApiService {
  verifyIosAuth(authorizationHeader?: string) {
    this.verifyBasicAuth(
      authorizationHeader,
      process.env.IOS_MOCK_USERNAME ?? '',
      process.env.IOS_MOCK_PASSWORD ?? '',
    );
  }

  verifyGoogleAuth(authorizationHeader?: string) {
    this.verifyBasicAuth(
      authorizationHeader,
      process.env.GOOGLE_MOCK_USERNAME ?? '',
      process.env.GOOGLE_MOCK_PASSWORD ?? '',
    );
  }

  verifyReceipt(
    marketplace: MarketplaceEnum,
    receipt: string,
    currency: string,
  ): {
    status: boolean;
    orderId?: string;
    amount?: number;
    currency?: string;
    importedAt?: string;
    error?: string;
  } {
    if (this.isRateLimited(receipt)) {
      return {
        status: false,
        error: 'rate_limited',
      };
    }

    const lastChar = receipt.slice(-1);
    const lastNumber = Number.parseInt(lastChar, 10);

    if (!Number.isNaN(lastNumber) && lastNumber % 2 === 1) {
      const now = new Date();
      return {
        status: true,
        orderId: `${marketplace}-${receipt.slice(0, 8)}-${Math.floor(now.getTime() / 1000)}`,
        amount: deriveAmount(receipt),
        currency,
        importedAt: formatUtc(now),
      };
    }

    return { status: false };
  }

  private isRateLimited(receipt: string): boolean {
    if (receipt.length < 2) {
      return false;
    }
    const [a, b] = receipt
      .slice(-2)
      .split('')
      .map((digit) => Number.parseInt(digit, 10));
    return !Number.isNaN(a) && !Number.isNaN(b) && (a + b) % 6 === 0;
  }

  private verifyBasicAuth(
    authorizationHeader: string | undefined,
    username: string,
    password: string,
  ) {
    if (!authorizationHeader?.startsWith('Basic ')) {
      throw new UnauthorizedException('Missing Basic Authorization');
    }
    const encoded = authorizationHeader.slice(6).trim();
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    const [user, pass] = decoded.split(':');
    if (user !== username || pass !== password) {
      throw new UnauthorizedException(
        'Invalid Basic Authorization credentials',
      );
    }
  }
}
