import { Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../../common/auth/auth.types';
import { Prisma, PrismaClient } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

export interface RecordAuditEntry {
  tenantId: string;
  branchId?: string | null;
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Writes an immutable audit event inside an existing transaction or RLS context. */
  async recordWithClient(
    tx: Pick<PrismaClient, 'auditLog'>,
    entry: RecordAuditEntry,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        tenantId: entry.tenantId,
        branchId: entry.branchId ?? null,
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId ?? null,
        metadata: entry.metadata ?? Prisma.JsonNull,
        ipAddress: entry.ipAddress ?? null,
      },
    });
  }

  async list(actor: AuthenticatedUser, query: ListAuditLogsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {
      tenantId: actor.tenantId,
      ...(query.action ? { action: query.action } : {}),
      ...(query.resourceType ? { resourceType: query.resourceType } : {}),
    };

    return this.prisma.withRlsContext(
      {
        tenantId: actor.tenantId,
        userId: actor.userId,
        branchId: actor.branchId,
        role: actor.roleCode,
      },
      async (tx) => {
        const items = await tx.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          select: {
            id: true,
            tenantId: true,
            branchId: true,
            actorUserId: true,
            action: true,
            resourceType: true,
            resourceId: true,
            metadata: true,
            ipAddress: true,
            createdAt: true,
          },
        });
        const total = await tx.auditLog.count({ where });

        return {
          items,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        };
      },
    );
  }
}
