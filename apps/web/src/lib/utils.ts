import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function hasPermission(
  permissions: readonly string[] | undefined,
  permission: string,
): boolean {
  if (!permissions) return false;
  return permissions.includes('*') || permissions.includes(permission);
}
