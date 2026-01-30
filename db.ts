
import { User, Job, Enrollment, WithdrawalRequest, CMSPage, UserRole, JobStatus, WithdrawalStatus } from './types';

const STORAGE_KEYS = {
  USERS: 'mpcrew_users',
  JOBS: 'mpcrew_jobs',
  ENROLLMENTS: 'mpcrew_enrollments',
  WITHDRAWALS: 'mpcrew_withdrawals',
  CMS: 'mpcrew_cms'
};

// Start with only the Admin account. Workers must register via the Signup flow.
const DEFAULT_USERS: User[] = [
  { 
    id: 'admin_1', 
    name: 'MPcrew Admin', 
    email: 'crewmp54@gmail.com', 
    phone: '+15550000', 
    role: UserRole.ADMIN, 
    balance: 0 
  }
];

// All initial data structures are now empty as requested.
const DEFAULT_JOBS: Job[] = [];
const DEFAULT_ENROLLMENTS: Enrollment[] = [];
const DEFAULT_WITHDRAWALS: WithdrawalRequest[] = [];

const DEFAULT_CMS: CMSPage[] = [
  { slug: 'about', title: 'About MPcrew', content: 'Welcome to MPcrew Staffing Management.' },
  { slug: 'terms', title: 'Terms of Service', content: 'Standard staffing terms apply.' }
];

export const db = {
  getUsers: (): User[] => {
    const data = localStorage.getItem(STORAGE_KEYS.USERS);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
      return DEFAULT_USERS;
    }
    return JSON.parse(data);
  },
  saveUsers: (users: User[]) => localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users)),
  
  getJobs: (): Job[] => {
    const data = localStorage.getItem(STORAGE_KEYS.JOBS);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.JOBS, JSON.stringify(DEFAULT_JOBS));
      return DEFAULT_JOBS;
    }
    return JSON.parse(data);
  },
  saveJobs: (jobs: Job[]) => localStorage.setItem(STORAGE_KEYS.JOBS, JSON.stringify(jobs)),

  getEnrollments: (): Enrollment[] => {
    const data = localStorage.getItem(STORAGE_KEYS.ENROLLMENTS);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.ENROLLMENTS, JSON.stringify(DEFAULT_ENROLLMENTS));
      return DEFAULT_ENROLLMENTS;
    }
    return JSON.parse(data);
  },
  saveEnrollments: (enrollments: Enrollment[]) => localStorage.setItem(STORAGE_KEYS.ENROLLMENTS, JSON.stringify(enrollments)),

  getWithdrawals: (): WithdrawalRequest[] => {
    const data = localStorage.getItem(STORAGE_KEYS.WITHDRAWALS);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.WITHDRAWALS, JSON.stringify(DEFAULT_WITHDRAWALS));
      return DEFAULT_WITHDRAWALS;
    }
    return JSON.parse(data);
  },
  saveWithdrawals: (withdrawals: WithdrawalRequest[]) => localStorage.setItem(STORAGE_KEYS.WITHDRAWALS, JSON.stringify(withdrawals)),

  getCMS: (): CMSPage[] => {
    const data = localStorage.getItem(STORAGE_KEYS.CMS);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.CMS, JSON.stringify(DEFAULT_CMS));
      return DEFAULT_CMS;
    }
    return JSON.parse(data);
  },
  saveCMS: (pages: CMSPage[]) => localStorage.setItem(STORAGE_KEYS.CMS, JSON.stringify(pages))
};
