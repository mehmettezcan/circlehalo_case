import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReportingQueryDto } from './dto/create-reporting.dto';

type SyncReportingRow = {
  organizationId: string;
  day: Date;
  marketplace: string;
  started: bigint;
  completed: bigint;
  failed: bigint;
};

@Injectable()
export class ReportingService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ReportingQueryDto) {
    const conditions: Prisma.Sql[] = [];

    if (query.organizationId) {
      conditions.push(
        Prisma.sql`e.organization_id = ${query.organizationId}::uuid`,
      );
    }

    if (query.from) {
      conditions.push(Prisma.sql`e.created_at >= ${query.from}::timestamptz`);
    }

    if (query.to) {
      conditions.push(
        Prisma.sql`e.created_at < (${query.to}::date + INTERVAL '1 day')`,
      );
    }

    const whereSql =
      conditions.length > 0
        ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
        : Prisma.sql``;

    const rows = await this.prisma.$queryRaw<SyncReportingRow[]>(Prisma.sql`
      SELECT
        e.organization_id AS "organizationId",
        date_trunc('day', e.created_at) AS "day",
        COALESCE(e.payload->>'marketplace', s.marketplace::text) AS "marketplace",
        SUM(CASE WHEN e.event_type = 'sync.started' THEN 1 ELSE 0 END)::bigint AS "started",
        SUM(CASE WHEN e.event_type = 'sync.completed' THEN 1 ELSE 0 END)::bigint AS "completed",
        SUM(CASE WHEN e.event_type = 'sync.failed' THEN 1 ELSE 0 END)::bigint AS "failed"
      FROM sync_events e
      LEFT JOIN stores s ON s.id = e.store_id
      ${whereSql}
      GROUP BY
        e.organization_id,
        date_trunc('day', e.created_at),
        COALESCE(e.payload->>'marketplace', s.marketplace::text)
      ORDER BY "day" DESC, "organizationId", "marketplace"
    `);

    return rows.map((row) => ({
      organizationId: row.organizationId,
      day: row.day,
      marketplace: row.marketplace,
      started: Number(row.started),
      completed: Number(row.completed),
      failed: Number(row.failed),
    }));
  }
}
