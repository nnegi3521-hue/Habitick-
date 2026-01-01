export type UserRole = 'customer' | 'admin';

export interface User {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  photoUrl?: string;
}

export enum HabitCategory {
  HEALTH = 'Health',
  FITNESS = 'Fitness',
  WORK = 'Work',
  STUDY = 'Study',
  MINDFULNESS = 'Mindfulness',
  CUSTOM = 'Custom',
}

export interface Habit {
  habitId: string;
  userId: string;
  title: string;
  category: HabitCategory;
  createdAt: string; // ISO Date String
  color: string;
  active: boolean;
}

export interface HabitLog {
  logId: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  status: 0 | 1;
  durationSeconds?: number; // Optional timer duration
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
  completionRate: number;
}

export interface DayActivity {
  date: string;
  count: number;
  intensity: number; // 0-4 scale for heatmap
}
