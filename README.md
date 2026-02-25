# CircleHalo Case API

NestJS + PostgreSQL (Prisma) + Redis + BullMQ implementation.

## Hızlı Başlangıç

1. `.env` içine değerleri gir:

```env
DATABASE_URL=postgresql://user:pass@localhost:5432/circlehalo
REDIS_URL=redis://127.0.0.1:6379
PORT=3000
MOCK_API_BASE_URL=http://127.0.0.1:3000
IOS_MOCK_USERNAME=ios
IOS_MOCK_PASSWORD=ios-secret
GOOGLE_MOCK_USERNAME=google
GOOGLE_MOCK_PASSWORD=google-secret
LOG_LEVEL=log
```

2. Dependency + Prisma client:

```bash
npm install
npx prisma generate
npm run prisma:seed
```

3. Uygulamayı başlat:

```bash
npm run start:dev
```

4. Swagger:

`http://localhost:3000/swagger`

5. Bull Board:

`http://localhost:3000/queues`

## Endpointler

### 1) Organization

`POST /organizations`

```bash
curl -X POST http://localhost:3000/organizations \
  -H "Content-Type: application/json" \
  -d '{"name":"Acme Commerce"}'
```

`GET /organizations`

```bash
curl http://localhost:3000/organizations
```

### 2) Store Register

`POST /store/register`

```bash
curl -X POST http://localhost:3000/store/register \
  -H "Content-Type: application/json" \
  -d '{
    "organizationId": "5a8034d1-cdcf-4f3f-9f0d-c77d11f2f766",
    "marketplace": "etsy",
    "externalStoreId": "store_123",
    "storeName": "My Etsy Store",
    "accessToken": "token_v1",
    "currency": "USD"
  }'
```

Örnek response:

```json
{
  "storeId": "94f5b6b9-37b0-42c8-8f66-ae437df72f47",
  "syncToken": "4f2f7a57-012f-4251-bb9a-8e95f99f3ba1"
}
```

Not: Aynı `(organizationId, marketplace, externalStoreId)` tekrar register edilirse yeni store açılmaz, token alanları güncellenir, `200 OK` döner.

### 3) Order Import

`POST /order-import`

```bash
curl -X POST http://localhost:3000/order-import \
  -H "Content-Type: application/json" \
  -d '{
    "syncToken": "4f2f7a57-012f-4251-bb9a-8e95f99f3ba1",
    "receipt": "abc12345"
  }'
```

Örnek response:

```json
{
  "status": true,
  "orderId": "etsy-abc12345-1700000000",
  "amount": 123.45,
  "currency": "USD",
  "importedAt": "2026-02-21 22:00:00 UTC"
}
```

Mock kuralı:
- `receipt` son karakter tek sayıysa `status: true`
- değilse `status: false`

`GET /order-import` tüm kayıtları listeler.

```bash
curl "http://localhost:3000/order-import"
```

`GET /order-import?syncToken=...&receipt=...` tek doğrulama kaydı döner.

### 4) Sync Status

`GET /sync-status?syncToken=...`

```bash
curl "http://localhost:3000/sync-status?syncToken=4f2f7a57-012f-4251-bb9a-8e95f99f3ba1"
```

Örnek response:

```json
{
  "syncToken": "4f2f7a57-012f-4251-bb9a-8e95f99f3ba1",
  "lastSyncAt": "2026-02-21T22:05:00.000Z",
  "importedOrderCount": 10,
  "syncStatus": "partial"
}
```

### 5) Worker Trigger

`POST /worker/run`

```bash
curl -X POST http://localhost:3000/worker/run \
  -H "Content-Type: application/json" \
  -d '{"batchSize": 500}'
```

Amaç:
- `pending|failed|rate_limited` kayıtları batch işler
- store bazlı Redis lock uygular
- rate-limit olanları retry eder

### 6) Callback Endpoint Yönetimi

`POST /callback/organization`

```bash
curl -X POST http://localhost:3000/callback/organization \
  -H "Content-Type: application/json" \
  -d '{
    "organizationId": "5a8034d1-cdcf-4f3f-9f0d-c77d11f2f766",
    "callbackUrl": "http://localhost:4000/webhook/sync",
    "isActive": true
  }'
```

Sync event’lerinde gönderilen payload:

```json
{
  "organizationId": "5a8034d1-cdcf-4f3f-9f0d-c77d11f2f766",
  "storeId": "94f5b6b9-37b0-42c8-8f66-ae437df72f47",
  "event": "sync.completed"
}
```

Event tipleri:
- `sync.started`
- `sync.completed`
- `sync.failed`

## Bonus Raporlama

`GET /reporting?organizationId=<uuid>&from=2026-02-01&to=2026-02-21`

Gün + organization + marketplace bazında started/completed/failed sayılarını döner.

## Logging

- Global uygulama logger aktif.
- HTTP istekleri method/path/status/duration ile loglanır.
- Log seviyesi `.env` ile yönetilir:
  - `LOG_LEVEL=error|warn|log|debug|verbose`

## Teknik Uyum Checklist

- `Node.js + TypeScript + NestJS + Prisma + Redis + BullMQ` kullanıldı.
- Aynı organizasyon + aynı marketplace + aynı `externalStoreId` için yalnızca **tek aktif mağaza**:
  - `stores.is_active`
  - partial unique index: `(organization_id, marketplace, external_store_id) WHERE is_active = true`
- Farklı marketplace'lerde bir organizasyona birden fazla mağaza desteklenir.
- `sync_logs` tablosu milyonlarca kayıt için indekslendi:
  - `idx_sync_logs_status_retry`
  - `idx_sync_logs_store_created`
  - `idx_sync_logs_sync_token_created`
  - `idx_sync_logs_created_brin`
  - `idx_sync_logs_pending_retry_only` (partial)
- `stores` tablosu yüksek hacim için indekslendi:
  - `idx_stores_org_marketplace_external`
  - `uq_stores_active_org_marketplace_external` (partial unique)
- Mock API credential ayrımı ve Basic Auth zorunluluğu:
  - iOS(Etsy): `POST /mock/ios/receipt/verify`
  - Google(Shopify/Amazon): `POST /mock/google/receipt/verify`
  - Header: `Authorization: Basic base64(username:password)`
- API/Worker doğrulama çağrılarını bu mock HTTP endpoint’lerine yapar.

## Mock API Credentials

`.env` veya `.env.example`:

```env
MOCK_API_BASE_URL=http://127.0.0.1:3000
IOS_MOCK_USERNAME=ios
IOS_MOCK_PASSWORD=ios-secret
GOOGLE_MOCK_USERNAME=google
GOOGLE_MOCK_PASSWORD=google-secret
```
