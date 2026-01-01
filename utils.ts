import { format, subDays, isSameDay, parseISO, differenceInDays, startOfDay, endOfDay, eachDayOfInterval, subMonths } from 'date-fns';
import { Habit, HabitLog, StreakStats, DayActivity } from './types';

// --- Date Helpers ---

export const getTodayStr = (): string => format(new Date(), 'yyyy-MM-dd');
export const formatDateStr = (date: Date): string => format(date, 'yyyy-MM-dd');
export const formatDisplayDate = (dateStr: string): string => format(parseISO(dateStr), 'MMM d, yyyy');

// --- Statistics Engine ---

export const calculateHabitStats = (habit: Habit, logs: HabitLog[]): StreakStats => {
  const habitLogs = logs
    .filter(l => l.habitId === habit.habitId && l.status === 1)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (habitLogs.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalCompletions: 0, completionRate: 0 };
  }

  // Calculate Current Streak
  let currentStreak = 0;
  const today = new Date();
  const todayStr = formatDateStr(today);
  const yesterdayStr = formatDateStr(subDays(today, 1));
  
  // Check if completed today or yesterday to maintain streak
  const lastCompletion = habitLogs[0];
  const isActiveStreak = lastCompletion.date === todayStr || lastCompletion.date === yesterdayStr;
  
  if (isActiveStreak) {
    let checkDate = parseISO(lastCompletion.date);
    currentStreak = 1;
    
    for (let i = 1; i < habitLogs.length; i++) {
      const prevDate = parseISO(habitLogs[i].date);
      const diff = differenceInDays(checkDate, prevDate);
      if (diff === 1) {
        currentStreak++;
        checkDate = prevDate;
      } else {
        break;
      }
    }
  }

  // Calculate Longest Streak (O(N) pass)
  let longestStreak = 0;
  let tempStreak = 0;
  if (habitLogs.length > 0) {
    tempStreak = 1;
    longestStreak = 1;
    for (let i = 0; i < habitLogs.length - 1; i++) {
        // Since logs are sorted Descending, we compare current with next (which is older)
        const currentDate = parseISO(habitLogs[i].date);
        const nextDate = parseISO(habitLogs[i+1].date);
        const diff = differenceInDays(currentDate, nextDate);

        if (diff === 1) {
            tempStreak++;
        } else {
            tempStreak = 1;
        }
        if (tempStreak > longestStreak) longestStreak = tempStreak;
    }
  }

  // Completion Rate (Last 30 days)
  const startPeriod = subDays(today, 30);
  const completionsLast30 = habitLogs.filter(l => new Date(l.date) >= startPeriod).length;
  // Denominator is either days since creation or 30, whichever is smaller
  const daysSinceCreation = differenceInDays(today, parseISO(habit.createdAt)) + 1;
  const denominator = Math.min(daysSinceCreation, 30);
  const completionRate = denominator > 0 ? Math.round((completionsLast30 / denominator) * 100) : 0;

  return {
    currentStreak,
    longestStreak,
    totalCompletions: habitLogs.length,
    completionRate
  };
};

export const generateHeatmapData = (logs: HabitLog[]): DayActivity[] => {
  const today = new Date();
  const startDate = subMonths(today, 3); // Last 3 months
  const allDays = eachDayOfInterval({ start: startDate, end: today });

  const activityMap = new Map<string, number>();
  logs.forEach(log => {
      if(log.status === 1) {
          const count = activityMap.get(log.date) || 0;
          activityMap.set(log.date, count + 1);
      }
  });

  return allDays.map(day => {
    const dateStr = formatDateStr(day);
    const count = activityMap.get(dateStr) || 0;
    // Intensity 0-4 based on number of habits done that day
    // Assuming 5 habits is a "full" day for intensity scaling
    const intensity = Math.min(Math.ceil(count / 1.5), 4); 
    return {
      date: dateStr,
      count,
      intensity
    };
  });
};

// --- ID Generator ---
export const generateId = (): string => Math.random().toString(36).substring(2, 9);
