import mongoose from 'mongoose';
import { AuditLog, type AuditLogDoc } from '../../models/AuditLog.js';
import type { ListAuditLogsQuery } from './auditLogs.schemas.js';

export async function listAuditLogs(query: ListAuditLogsQuery) {
  const filter: Record<string, unknown> = {};
  if (query.action) {
    filter.action = query.action;
  }
  if (query.entityId) {
    filter.entityId = new mongoose.Types.ObjectId(query.entityId);
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean<AuditLogDoc[]>(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    items: docs.map((doc) => ({
      id: doc._id.toString(),
      action: doc.action,
      actor: {
        userId: doc.actor.userId.toString(),
        name: doc.actor.name,
        role: doc.actor.role,
      },
      entityType: doc.entityType,
      entityId: doc.entityId.toString(),
      entityLabel: doc.entityLabel,
      before: doc.before ?? null,
      after: doc.after ?? null,
      requestId: doc.requestId,
      createdAt: doc.createdAt.toISOString(),
    })),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}
