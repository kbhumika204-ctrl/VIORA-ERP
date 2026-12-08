import type { LucideIcon } from 'lucide-react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  ClipboardEdit,
  CreditCard,
  GraduationCap,
  HelpCircle,
  Home,
  Layers,
  LogOut,
  PhoneCall,
  Settings,
  Users,
} from 'lucide-react';
import type { TranslationDictionary } from '@/i18n/translations';

export type ErpNavId = keyof TranslationDictionary['nav'];

export interface NavItemConfig {
  id: ErpNavId;
  icon: LucideIcon;
  phaseBadge?: string;
  allowedRoles?: readonly string[];
}

export const ERP_NAV_ITEMS: readonly NavItemConfig[] = [
  { id: 'dashboard', icon: Home },
  {
    id: 'reports',
    icon: BarChart3,
    allowedRoles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'ACCOUNTANT',
      'FACULTY',
      'COUNSELOR',
    ],
  },
  {
    id: 'student_portal',
    icon: GraduationCap,
    allowedRoles: ['STUDENT'],
  },
  {
    id: 'lms',
    icon: BookOpen,
    allowedRoles: ['STUDENT'],
  },
  {
    id: 'branches',
    icon: Building2,
    allowedRoles: ['SUPER_ADMIN', 'BRANCH_ADMIN'],
  },
  { id: 'courses', icon: BookOpen },
  {
    id: 'batches',
    icon: Layers,
    allowedRoles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'COUNSELOR',
      'FACULTY',
      'STUDENT',
    ],
  },
  {
    id: 'faculty',
    icon: GraduationCap,
    allowedRoles: ['SUPER_ADMIN', 'BRANCH_ADMIN'],
  },
  {
    id: 'students',
    icon: Users,
    allowedRoles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'COUNSELOR',
      'FACULTY',
      'ACCOUNTANT',
    ],
  },
  {
    id: 'inquiries',
    icon: PhoneCall,
    allowedRoles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'COUNSELOR'],
  },
  {
    id: 'admissions',
    icon: ClipboardEdit,
    allowedRoles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'COUNSELOR', 'ACCOUNTANT'],
  },
  {
    id: 'fees',
    icon: CreditCard,
    allowedRoles: [
      'SUPER_ADMIN',
      'BRANCH_ADMIN',
      'ACCOUNTANT',
      'COUNSELOR',
      'STUDENT',
    ],
  },
  {
    id: 'attendance',
    icon: CalendarCheck,
    allowedRoles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'FACULTY', 'STUDENT'],
  },
  { id: 'notifications', icon: Bell },
  {
    id: 'certificates',
    icon: Award,
    allowedRoles: ['SUPER_ADMIN', 'BRANCH_ADMIN', 'FACULTY'],
  },
  { id: 'faqs', icon: HelpCircle },
  {
    id: 'settings',
    icon: Settings,
    allowedRoles: ['SUPER_ADMIN', 'BRANCH_ADMIN'],
  },
  { id: 'logout', icon: LogOut },
];

export function canAccessNavItem(navId: ErpNavId, roleCode?: string): boolean {
  const item = ERP_NAV_ITEMS.find((entry) => entry.id === navId);
  if (!item?.allowedRoles || !roleCode) return true;
  return item.allowedRoles.includes(roleCode);
}

export function getVisibleNavItems(roleCode?: string): NavItemConfig[] {
  return ERP_NAV_ITEMS.filter((item) => canAccessNavItem(item.id, roleCode));
}
