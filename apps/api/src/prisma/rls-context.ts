export interface RlsContext {
  tenantId: string;
  userId?: string;
  branchId?: string | null;
  role?: string;
}

export interface SqlExecutor {
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>;
}

/**
 * Switches to the non-BYPASSRLS `erp_runtime` role for the current transaction
 * and applies transaction-local PostgreSQL RLS session variables (`SET LOCAL`).
 * Must be invoked inside an active database transaction.
 */
export async function applyRlsContext(
  tx: SqlExecutor,
  context: RlsContext,
): Promise<void> {
  await tx.$executeRawUnsafe(`SET LOCAL ROLE erp_runtime`);
  await tx.$executeRawUnsafe(
    `SELECT
      set_config('app.current_tenant_id', $1, true),
      set_config('app.current_user_id', $2, true),
      set_config('app.current_branch_id', $3, true),
      set_config('app.current_role', $4, true)`,
    context.tenantId,
    context.userId ?? '',
    context.branchId ?? '',
    context.role ?? '',
  );
}
