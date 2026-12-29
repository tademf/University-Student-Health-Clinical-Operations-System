import type { ActiveTab } from '../types/clinic';

export const ROLE_TABS: Record<string, ActiveTab[]> = {
  ADMIN: [
    'DASHBOARD', 'TRIAGE_QUEUE', 'CONSULTATION', 'EXAM_CERTIFICATES',
    'LABORATORY', 'PHARMACY', 'OBSERVATION_WARD', 'CAMPUS_SURVEILLANCE',
    'EMERGENCY_DISPATCH', 'STUDENT_PORTAL', 'ADMIN',
  ],
  DOCTOR: [
    'DASHBOARD', 'CONSULTATION', 'EXAM_CERTIFICATES', 'LABORATORY',
    'CAMPUS_SURVEILLANCE', 'STUDENT_PORTAL',
  ],
  NURSE: [
    'DASHBOARD', 'TRIAGE_QUEUE', 'OBSERVATION_WARD',
    'EMERGENCY_DISPATCH', 'CAMPUS_SURVEILLANCE', 'STUDENT_PORTAL',
  ],
  PHARMACIST: [
    'DASHBOARD', 'PHARMACY', 'STUDENT_PORTAL',
  ],
  LAB_TECH: [
    'DASHBOARD', 'LABORATORY', 'CAMPUS_SURVEILLANCE', 'STUDENT_PORTAL',
  ],
  RECEPTION: [
    'RECEPTION', 'DASHBOARD', 'TRIAGE_QUEUE', 'STUDENT_PORTAL',
  ],
  STUDENT: ['STUDENT_PORTAL'],
};

export function canAccessTab(role: string | null, tab: string): boolean {
  if (!role) return false;
  const tabs = ROLE_TABS[role];
  if (!tabs) return false;
  return tabs.includes(tab as ActiveTab);
}

export function getHomeTab(role: string | null): ActiveTab {
  if (role === 'ADMIN') return 'ADMIN';
  if (role === 'STUDENT') return 'STUDENT_PORTAL';
  if (role === 'PHARMACIST') return 'PHARMACY';
  if (role === 'LAB_TECH') return 'LABORATORY';
  if (role === 'DOCTOR') return 'CONSULTATION';
  if (role === 'RECEPTION') return 'RECEPTION';
  if (role === 'NURSE') return 'TRIAGE_QUEUE';
  return 'DASHBOARD';
}