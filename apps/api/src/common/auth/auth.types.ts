import { Request } from 'express';

export interface AuthenticatedUser {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  branchId: string | null;
  roleId: string;
  roleCode: string;
  permissions: string[];
  tokenVersion: number;
  email: string;
  fullName: string;
}

export interface AccessJwtPayload {
  sub: string;
  tenantId: string;
  branchId: string | null;
  roleCode: string;
  tokenVersion: number;
  type: 'access';
}

export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}
