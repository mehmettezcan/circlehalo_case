import { Injectable } from '@nestjs/common';
import { MarketplaceEnum } from '@prisma/client';
import { ValidationResult } from './marketplace.types';

export type ValidationApiResult =
  | {
      rateLimited: true;
      validation: null;
    }
  | {
      rateLimited: false;
      validation: ValidationResult;
    };

@Injectable()
export class MockMarketplaceService {
  async validateReceipt(
    marketplace: MarketplaceEnum,
    receipt: string,
    currency: string,
  ): Promise<ValidationApiResult> {
    const target = this.resolveMockTarget(marketplace);
    const url = `${this.mockApiBaseUrl()}${target.path}`;
    const headers = {
      'content-type': 'application/json',
      authorization: this.basicAuthHeader(target.username, target.password),
    };

    const body =
      target.type === 'google'
        ? JSON.stringify({
            marketplace,
            receipt,
            currency,
          })
        : JSON.stringify({
            receipt,
            currency,
          });

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body,
    });

    if (response.status === 429) {
      return { rateLimited: true, validation: null };
    }

    if (!response.ok) {
      throw new Error(`Mock API request failed with status ${response.status}`);
    }

    const payload = (await response.json()) as ValidationResult;
    return {
      rateLimited: false,
      validation: payload,
    };
  }

  private resolveMockTarget(marketplace: MarketplaceEnum): {
    type: 'ios' | 'google';
    path: string;
    username: string;
    password: string;
  } {
    if (marketplace === MarketplaceEnum.etsy) {
      return {
        type: 'ios',
        path: '/mock/ios/receipt/verify',
        username: process.env.IOS_MOCK_USERNAME ?? 'ios',
        password: process.env.IOS_MOCK_PASSWORD ?? 'ios-secret',
      };
    }

    return {
      type: 'google',
      path: '/mock/google/receipt/verify',
      username: process.env.GOOGLE_MOCK_USERNAME ?? 'google',
      password: process.env.GOOGLE_MOCK_PASSWORD ?? 'google-secret',
    };
  }

  private mockApiBaseUrl(): string {
    const explicit = process.env.MOCK_API_BASE_URL;
    if (explicit) {
      return explicit.endsWith('/') ? explicit.slice(0, -1) : explicit;
    }
    const port = process.env.PORT ?? '3000';
    return `http://127.0.0.1:${port}`;
  }

  private basicAuthHeader(username: string, password: string): string {
    const token = Buffer.from(`${username}:${password}`).toString('base64');
    return `Basic ${token}`;
  }
}
