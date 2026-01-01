import React, { useState, useEffect, useMemo } from 'react';
import { 
  Habit, 
  HabitLog, 
  User, 
  HabitCategory,
  StreakStats,
  UserRole
} from './types';
import { 
  getTodayStr, 
  generateId, 
  calculateHabitStats, 
  generateHeatmapData, 
  formatDateStr,
  formatDisplayDate
} from './utils';
import { Icons } from './components/Icons';
import { WeeklyBarChart, ConsistencyLineChart, CompletionPieChart } from './components/Charts';
import { generateSmartInsights, analyzeNutrition } from './geminiService';
import { 
  format, 
  subDays, 
  addDays, 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  getDay, 
  parseISO, 
  isSameDay 
} from 'date-fns';

// --- Icon Helper ---

const getCategoryIcon = (category: HabitCategory) => {
  switch (category) {
    case HabitCategory.HEALTH: return Icons.Heart;
    case HabitCategory.FITNESS: return Icons.Fitness;
    case HabitCategory.WORK: return Icons.Work;
    case HabitCategory.STUDY: return Icons.Study;
    case HabitCategory.MINDFULNESS: return Icons.Mindfulness;
    case HabitCategory.CUSTOM: return Icons.Custom;
    default: return Icons.Activity;
  }
};

// --- Sub Components ---

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="flex justify-between items-center p-4 border-b dark:border-slate-700">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors">
            <Icons.X className="w-5 h-5 text-slate-500" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
};

interface HabitCardProps {
  habit: Habit;
  isCompleted: boolean;
  onToggle: () => void;
  stats: StreakStats;
  onDelete: () => void;
  viewDate: Date;
}

const HabitCard: React.FC<HabitCardProps> = ({ 
  habit, 
  isCompleted, 
  onToggle, 
  stats,
  onDelete,
  viewDate
}) => {
  const isToday = isSameDay(viewDate, new Date());
  const CategoryIcon = getCategoryIcon(habit.category);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-all duration-300 group">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 w-fit ${
               habit.category === HabitCategory.HEALTH ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
               habit.category === HabitCategory.WORK ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' :
               habit.category === HabitCategory.FITNESS ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' :
               habit.category === HabitCategory.STUDY ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400' :
               habit.category === HabitCategory.MINDFULNESS ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' :
               'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
            }`}>
              <CategoryIcon className="w-3 h-3" />
              {habit.category}
            </span>
            {stats.currentStreak > 2 && (
              <span className="flex items-center text-xs font-bold text-orange-500 animate-pulse-slow">
                <Icons.Zap className="w-3 h-3 mr-1" /> {stats.currentStreak} day streak!
              </span>
            )}
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{habit.title}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Success rate: {stats.completionRate}%
          </p>
        </div>

        <button 
          onClick={onToggle}
          className={`
            w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 ml-4
            ${isCompleted 
              ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 scale-105' 
              : 'bg-slate-100 dark:bg-slate-700 text-slate-300 dark:text-slate-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/20 hover:text-emerald-500'}
             ${!isToday && !isCompleted ? 'opacity-70' : ''} 
          `}
          title={isToday ? "Mark as Done" : "Mark past day"}
        >
          <Icons.Check className={`w-6 h-6 ${isCompleted ? 'animate-bounce-short' : ''}`} />
        </button>
      </div>
      
      {/* Quick Actions overlay on hover */}
      <div className="h-0 overflow-hidden group-hover:h-8 transition-all duration-300 flex justify-end items-center mt-0 group-hover:mt-2 opacity-0 group-hover:opacity-100">
         <button onClick={onDelete} className="text-xs text-red-400 hover:text-red-500 flex items-center">
            <Icons.Trash className="w-3 h-3 mr-1" /> Remove
         </button>
      </div>
    </div>
  );
};

// --- Main App Logic ---

function App() {
  // Authentication State
  const [user, setUser] = useState<User | null>(null);

  // Data State
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  
  // UI State
  const [view, setView] = useState<'dashboard' | 'calendar' | 'analytics' | 'nutrition'>('dashboard');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  
  // Day-wise Tracking State
  const [currentViewDate, setCurrentViewDate] = useState<Date>(new Date());
  
  // Habit Form State
  const [newHabitTitle, setNewHabitTitle] = useState('');
  const [newHabitCategory, setNewHabitCategory] = useState<HabitCategory>(HabitCategory.HEALTH);

  // Insights State
  const [insights, setInsights] = useState<string | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);

  // Nutrition AI State
  const [nutritionQuery, setNutritionQuery] = useState('');
  const [nutritionResult, setNutritionResult] = useState<string | null>(null);
  const [loadingNutrition, setLoadingNutrition] = useState(false);

  // --- Effects ---

  // Load Data
  useEffect(() => {
    const savedUser = localStorage.getItem('ht_user');
    const savedHabits = localStorage.getItem('ht_habits');
    const savedLogs = localStorage.getItem('ht_logs');
    const savedTheme = localStorage.getItem('ht_theme');

    if (savedUser) setUser(JSON.parse(savedUser));
    if (savedHabits) setHabits(JSON.parse(savedHabits));
    if (savedLogs) setLogs(JSON.parse(savedLogs));
    if (savedTheme === 'dark') {
      setIsDarkMode(true);
      document.documentElement.classList.add('dark');
    }
  }, []);

  // Save Data
  useEffect(() => {
    localStorage.setItem('ht_habits', JSON.stringify(habits));
    localStorage.setItem('ht_logs', JSON.stringify(logs));
  }, [habits, logs]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('ht_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('ht_theme', 'light');
    }
  }, [isDarkMode]);

  // --- Handlers ---

  const handleLogin = (role: UserRole) => {
    // Generate session based on role
    const mockUser: User = {
      userId: generateId(),
      name: role === 'admin' ? 'Administrator' : 'Customer',
      email: role === 'admin' ? 'admin@habittick.com' : 'user@example.com',
      role: role,
      photoUrl: 'https://picsum.photos/100/100'
    };
    
    setUser(mockUser);
    localStorage.setItem('ht_user', JSON.stringify(mockUser));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('ht_user');
  };

  const addHabit = () => {
    if (!newHabitTitle.trim()) return;
    const newHabit: Habit = {
      habitId: generateId(),
      userId: user!.userId,
      title: newHabitTitle,
      category: newHabitCategory,
      createdAt: new Date().toISOString(),
      color: 'emerald',
      active: true
    };
    setHabits([...habits, newHabit]);
    setNewHabitTitle('');
    setIsAddModalOpen(false);
  };

  const deleteHabit = (id: string) => {
    if (confirm('Are you sure? This will delete all history for this habit.')) {
      setHabits(habits.filter(h => h.habitId !== id));
      setLogs(logs.filter(l => l.habitId !== id));
    }
  };

  const toggleHabit = (habitId: string) => {
    const targetDateStr = formatDateStr(currentViewDate);
    const existingLog = logs.find(l => l.habitId === habitId && l.date === targetDateStr);

    if (existingLog) {
      // Toggle off
      setLogs(logs.filter(l => l.logId !== existingLog.logId));
    } else {
      // Toggle on
      const newLog: HabitLog = {
        logId: generateId(),
        habitId,
        date: targetDateStr,
        status: 1
      };
      setLogs([...logs, newLog]);
    }
  };

  const getSmartInsights = async () => {
    setLoadingInsights(true);
    const result = await generateSmartInsights(habits, logs);
    setInsights(result);
    setLoadingInsights(false);
  };

  const handleNutritionAnalysis = async () => {
    if(!nutritionQuery.trim()) return;
    setLoadingNutrition(true);
    setNutritionResult(null);
    const result = await analyzeNutrition(nutritionQuery);
    setNutritionResult(result);
    setLoadingNutrition(false);
  };
  
  // --- Date Navigation Handlers ---
  const goToPrevDay = () => setCurrentViewDate(d => subDays(d, 1));
  const goToNextDay = () => setCurrentViewDate(d => addDays(d, 1));
  const goToToday = () => setCurrentViewDate(new Date());

  // --- Computed Data ---
  const currentViewDateStr = formatDateStr(currentViewDate);
  const currentViewLogs = logs.filter(l => l.date === currentViewDateStr);
  const completionPercent = habits.length > 0 ? Math.round((currentViewLogs.length / habits.length) * 100) : 0;
  
  const allHabitStats = useMemo(() => habits.map(h => ({
    ...h,
    stats: calculateHabitStats(h, logs)
  })), [habits, logs]);

  const heatmapData = useMemo(() => generateHeatmapData(logs), [logs]);

  const chartDataLast7Days = useMemo(() => {
     const last7 = [];
     for(let i=6; i>=0; i--) {
        const d = subDays(new Date(), i);
        const dStr = formatDateStr(d);
        const count = logs.filter(l => l.date === dStr).length;
        const total = habits.length;
        const rate = total > 0 ? Math.round((count / total) * 100) : 0;
        last7.push({ name: format(d, 'EEE'), value: rate });
     }
     return last7;
  }, [logs, habits]);


  // --- Render Helpers ---

  // 1. Login Screen
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col items-center justify-center p-4">
        <div className="text-center space-y-6 max-w-md w-full">
          <div className="mx-auto w-20 h-20 bg-emerald-500 rounded-2xl flex items-center justify-center rotate-3 shadow-lg shadow-emerald-500/30">
            <Icons.Check className="text-white w-10 h-10" />
          </div>
          <div>
            <h1 className="text-4xl font-bold text-slate-900 dark:text-white tracking-tight">HabitTick</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Build better habits, one tick at a time.</p>
          </div>
          
          <div className="space-y-3 pt-6">
            <button 
                onClick={() => handleLogin('customer')}
                className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 font-medium py-3 px-4 rounded-xl shadow-sm hover:shadow-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-all flex items-center justify-center gap-3"
            >
                <Icons.User className="w-5 h-5 text-emerald-500" />
                Login as Customer
            </button>
            <button 
                onClick={() => handleLogin('admin')}
                className="w-full bg-slate-800 dark:bg-slate-700 text-white border border-transparent font-medium py-3 px-4 rounded-xl shadow-sm hover:shadow-md hover:bg-slate-700 dark:hover:bg-slate-600 transition-all flex items-center justify-center gap-3"
            >
                <Icons.Settings className="w-5 h-5 text-slate-300" />
                Login as Admin
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Admin Panel Render
  if (user.role === 'admin') {
      return (
          <div className="min-h-screen bg-slate-100 dark:bg-slate-900 p-8">
              <header className="flex justify-between items-center mb-8">
                  <div>
                      <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
                          <Icons.Settings className="w-8 h-8 text-indigo-500" /> 
                          Admin Portal
                      </h1>
                      <p className="text-slate-500 dark:text-slate-400 mt-1">Full access control and system monitoring.</p>
                  </div>
                  <div className="flex items-center gap-4">
                     <span className="text-sm font-medium px-3 py-1 bg-indigo-100 text-indigo-700 rounded-full dark:bg-indigo-900 dark:text-indigo-300">
                        Administrator
                     </span>
                     <button onClick={handleLogout} className="text-slate-500 hover:text-red-500 transition-colors">
                        <Icons.Logout className="w-6 h-6" />
                     </button>
                  </div>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
                      <h3 className="text-slate-500 text-sm font-semibold uppercase tracking-wider mb-2">Total Habits</h3>
                      <p className="text-4xl font-bold text-slate-900 dark:text-white">{habits.length}</p>
                  </div>
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
                      <h3 className="text-slate-500 text-sm font-semibold uppercase tracking-wider mb-2">Total Activity Logs</h3>
                      <p className="text-4xl font-bold text-slate-900 dark:text-white">{logs.length}</p>
                  </div>
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
                      <h3 className="text-slate-500 text-sm font-semibold uppercase tracking-wider mb-2">System Status</h3>
                      <p className="text-4xl font-bold text-emerald-500">Active</p>
                  </div>
              </div>

              <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <div className="p-6 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">Master Habit Database</h2>
                      <button onClick={() => { if(confirm("Delete ALL data?")) { setHabits([]); setLogs([]); } }} className="text-xs text-red-500 hover:underline">
                          Purge All Data
                      </button>
                  </div>
                  <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm text-slate-600 dark:text-slate-300">
                          <thead className="bg-slate-50 dark:bg-slate-700/50 text-xs uppercase font-semibold text-slate-500">
                              <tr>
                                  <th className="p-4">ID</th>
                                  <th className="p-4">Title</th>
                                  <th className="p-4">Category</th>
                                  <th className="p-4">Created</th>
                                  <th className="p-4">Stats</th>
                                  <th className="p-4 text-right">Actions</th>
                              </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                              {habits.map(h => {
                                  const stats = calculateHabitStats(h, logs);
                                  const CategoryIcon = getCategoryIcon(h.category);
                                  return (
                                      <tr key={h.habitId} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                                          <td className="p-4 font-mono text-xs">{h.habitId}</td>
                                          <td className="p-4 font-medium text-slate-900 dark:text-white">{h.title}</td>
                                          <td className="p-4">
                                              <span className="px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-xs flex items-center w-fit gap-1">
                                                  <CategoryIcon className="w-3 h-3" />
                                                  {h.category}
                                              </span>
                                          </td>
                                          <td className="p-4">{formatDisplayDate(h.createdAt)}</td>
                                          <td className="p-4">
                                              Streak: {stats.currentStreak} | Total: {stats.totalCompletions}
                                          </td>
                                          <td className="p-4 text-right">
                                              <button 
                                                  onClick={() => deleteHabit(h.habitId)}
                                                  className="text-red-500 hover:text-red-700 font-medium text-xs px-3 py-1.5 rounded hover:bg-red-50 dark:hover:bg-red-900/20"
                                              >
                                                  Delete
                                              </button>
                                          </td>
                                      </tr>
                                  )
                              })}
                              {habits.length === 0 && (
                                  <tr>
                                      <td colSpan={6} className="p-8 text-center text-slate-400">Database is empty.</td>
                                  </tr>
                              )}
                          </tbody>
                      </table>
                  </div>
              </div>
          </div>
      );
  }

  // 3. Customer Panel Render Logic
  const renderCustomerDashboard = () => (
    <div className="space-y-6">
      {/* Date Navigation */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-800 p-3 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
          <button onClick={goToPrevDay} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-500">
              <Icons.ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex flex-col items-center">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isSameDay(currentViewDate, new Date()) ? "Today" : format(currentViewDate, 'EEEE')}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                  {format(currentViewDate, 'MMMM d, yyyy')}
              </span>
          </div>
          <button 
            onClick={isSameDay(currentViewDate, new Date()) ? undefined : goToNextDay} 
            disabled={isSameDay(currentViewDate, new Date())} // Optional: Disable future days if wanted, currently enabled logic
            className={`p-2 rounded-lg text-slate-500 ${isSameDay(currentViewDate, new Date()) ? 'opacity-30 cursor-not-allowed' : 'hover:bg-slate-100 dark:hover:bg-slate-700'}`}
          >
              <Icons.ChevronRight className="w-5 h-5" />
          </button>
      </div>

      {/* Stats Cards for the Selected Day */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
          <p className="text-xs text-slate-500 uppercase font-semibold tracking-wider">Day Progress</p>
          <div className="flex items-end gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">{completionPercent}%</span>
            <span className="text-xs text-emerald-500 mb-1 font-medium">Done</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full transition-all duration-500" style={{ width: `${completionPercent}%` }}></div>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
           <p className="text-xs text-slate-500 uppercase font-semibold tracking-wider">Best Streak</p>
           <span className="text-2xl font-bold text-slate-900 dark:text-white">{Math.max(...allHabitStats.map(h => h.stats.longestStreak), 0)} <span className="text-sm font-normal text-slate-400">days</span></span>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
           <p className="text-xs text-slate-500 uppercase font-semibold tracking-wider">Completed</p>
           <span className="text-2xl font-bold text-slate-900 dark:text-white">{logs.length} <span className="text-sm font-normal text-slate-400">total</span></span>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
           <p className="text-xs text-slate-500 uppercase font-semibold tracking-wider">Active</p>
           <span className="text-2xl font-bold text-slate-900 dark:text-white">{habits.filter(h => h.active).length} <span className="text-sm font-normal text-slate-400">habits</span></span>
        </div>
      </div>

      {/* Habits List */}
      <div>
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-slate-800 dark:text-white">
              Habits for {format(currentViewDate, 'MMM d')}
          </h2>
          <button onClick={() => setIsAddModalOpen(true)} className="flex items-center gap-1 text-sm font-medium text-emerald-600 hover:text-emerald-700">
            <Icons.Plus className="w-4 h-4" /> Add New
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {allHabitStats.map(habit => (
            <HabitCard 
              key={habit.habitId}
              habit={habit}
              isCompleted={logs.some(l => l.habitId === habit.habitId && l.date === currentViewDateStr)}
              stats={habit.stats}
              onToggle={() => toggleHabit(habit.habitId)}
              onDelete={() => deleteHabit(habit.habitId)}
              viewDate={currentViewDate}
            />
          ))}
          {allHabitStats.length === 0 && (
             <div className="col-span-full py-12 text-center text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
                <p>No habits tracked yet. Start by adding one!</p>
             </div>
          )}
        </div>
      </div>
      
      {/* Mini Heatmap Preview (Mobile friendly) */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
        <h3 className="text-lg font-bold mb-4 text-slate-800 dark:text-white">Consistency Map (Last 90 Days)</h3>
        <div className="flex flex-wrap gap-1 justify-center">
            {heatmapData.map((day, i) => (
                <div 
                    key={i} 
                    title={`${day.date}: ${day.count} habits`}
                    className={`
                        w-2.5 h-2.5 rounded-sm 
                        ${day.intensity === 0 ? 'bg-slate-100 dark:bg-slate-700' : ''}
                        ${day.intensity === 1 ? 'bg-emerald-200 dark:bg-emerald-900/40' : ''}
                        ${day.intensity === 2 ? 'bg-emerald-300 dark:bg-emerald-800' : ''}
                        ${day.intensity === 3 ? 'bg-emerald-400 dark:bg-emerald-600' : ''}
                        ${day.intensity === 4 ? 'bg-emerald-500 dark:bg-emerald-500' : ''}
                    `}
                />
            ))}
        </div>
      </div>
    </div>
  );

  const renderCalendar = () => {
    // Basic Monthly Calendar Implementation
    const date = currentViewDate;
    const monthStart = startOfMonth(date);
    const monthEnd = endOfMonth(date);
    const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
    
    // Pad start logs
    const startDay = getDay(monthStart);
    const padding = Array(startDay).fill(null);

    return (
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700 overflow-hidden">
            <div className="p-4 border-b dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
                <h2 className="font-bold text-lg dark:text-white">{format(date, 'MMMM yyyy')}</h2>
                <div className="text-xs text-slate-500">Tap a day to track activities</div>
            </div>
            <div className="grid grid-cols-7 text-center border-b dark:border-slate-700">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                    <div key={d} className="py-2 text-xs font-medium text-slate-400 uppercase">{d}</div>
                ))}
            </div>
            <div className="grid grid-cols-7">
                {padding.map((_, i) => <div key={`pad-${i}`} className="h-24 bg-slate-50/50 dark:bg-slate-900/20" />)}
                {daysInMonth.map(day => {
                    const dStr = formatDateStr(day);
                    const dayLogs = logs.filter(l => l.date === dStr);
                    const isToday = isSameDay(day, new Date());
                    
                    return (
                        <div 
                            key={dStr} 
                            onClick={() => {
                                setCurrentViewDate(day);
                                setView('dashboard');
                            }}
                            className={`h-24 border-t border-r border-slate-100 dark:border-slate-700 p-1 relative hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer ${isToday ? 'bg-indigo-50/30' : ''}`}
                        >
                            <span className={`text-xs font-medium inline-block w-6 h-6 text-center leading-6 rounded-full ${isToday ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                                {format(day, 'd')}
                            </span>
                            <div className="flex flex-col gap-1 mt-1 overflow-y-auto max-h-[calc(100%-24px)] custom-scrollbar">
                                {dayLogs.map(l => {
                                    const h = habits.find(h => h.habitId === l.habitId);
                                    if(!h) return null;
                                    return (
                                        <div key={l.logId} className="w-full h-1.5 rounded-full bg-emerald-500" title={h.title} />
                                    )
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
  }

  const renderAnalytics = () => (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
         <div className="relative z-10">
            <h2 className="text-2xl font-bold mb-2">AI Smart Insights</h2>
            <p className="text-indigo-100 mb-4 text-sm max-w-lg">
                Get personalized analysis powered by Gemini AI on your habit consistency, drop-off points, and motivation.
            </p>
            {insights ? (
                <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 text-sm leading-relaxed border border-white/20 animate-in fade-in">
                    <pre className="whitespace-pre-wrap font-sans">{insights}</pre>
                </div>
            ) : (
                <button 
                    onClick={getSmartInsights}
                    disabled={loadingInsights}
                    className="bg-white text-indigo-600 px-4 py-2 rounded-lg font-semibold shadow-sm hover:bg-indigo-50 disabled:opacity-70 flex items-center gap-2"
                >
                    {loadingInsights ? <Icons.Refresh className="w-4 h-4 animate-spin"/> : <Icons.Zap className="w-4 h-4"/>}
                    {loadingInsights ? "Analyzing..." : "Generate Insights"}
                </button>
            )}
         </div>
         <Icons.TrendingUp className="absolute right-0 bottom-0 w-48 h-48 text-white/10 -mr-8 -mb-8" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
            <h3 className="font-semibold mb-4 text-slate-800 dark:text-white flex items-center gap-2"><Icons.Activity className="w-4 h-4"/> Last 7 Days Performance</h3>
            <WeeklyBarChart data={chartDataLast7Days} />
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700">
            <h3 className="font-semibold mb-4 text-slate-800 dark:text-white flex items-center gap-2"><Icons.Chart className="w-4 h-4"/> Completion Ratio</h3>
            <CompletionPieChart 
                completed={allHabitStats.reduce((acc, curr) => acc + curr.stats.totalCompletions, 0)} 
                missed={Math.max(0, (habits.length * 30) - allHabitStats.reduce((acc, curr) => acc + curr.stats.totalCompletions, 0))} // Rough estimate for visual
            />
        </div>
      </div>
    </div>
  );

  const renderNutrition = () => (
    <div className="space-y-6">
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 shadow-sm border border-slate-100 dark:border-slate-700">
            <h2 className="text-xl font-bold mb-4 text-slate-900 dark:text-white flex items-center gap-2">
                <Icons.Utensils className="w-5 h-5 text-emerald-500" />
                Nutrition Analyzer
            </h2>
            <p className="text-slate-500 dark:text-slate-400 mb-6 text-sm">
                Enter a food item, meal name, or diet type (e.g. "Keto Diet", "Oatmeal with Blueberries") to get an AI-powered nutritional breakdown.
            </p>
            
            <div className="flex gap-2 mb-6">
                <input 
                    type="text" 
                    value={nutritionQuery}
                    onChange={(e) => setNutritionQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleNutritionAnalysis()}
                    placeholder="e.g. Avocado Toast"
                    className="flex-1 rounded-xl border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white p-3 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                />
                <button 
                    onClick={handleNutritionAnalysis}
                    disabled={loadingNutrition || !nutritionQuery.trim()}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium px-6 rounded-xl shadow-sm transition-colors flex items-center gap-2"
                >
                    {loadingNutrition ? <Icons.Refresh className="w-4 h-4 animate-spin"/> : <Icons.Zap className="w-4 h-4"/>}
                    Analyze
                </button>
            </div>

            {nutritionResult && (
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-5 border border-slate-200 dark:border-slate-700 animate-in fade-in slide-in-from-bottom-2">
                     <h3 className="font-semibold text-lg text-slate-800 dark:text-white mb-3">Analysis Result</h3>
                     <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed whitespace-pre-wrap">
                        {nutritionResult}
                     </div>
                </div>
            )}
        </div>
    </div>
  );

  return (
    <div className={`min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-900 transition-colors duration-200`}>
      {/* Sidebar / Mobile Nav */}
      <nav className="sticky top-0 z-40 md:w-64 bg-white dark:bg-slate-800 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-700 flex-shrink-0">
         <div className="p-4 flex items-center justify-between md:block">
            <div className="flex items-center gap-2 mb-0 md:mb-8">
                <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center rotate-3">
                    <Icons.Check className="text-white w-5 h-5" />
                </div>
                <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">HabitTick</span>
            </div>
            
            <button onClick={() => setIsDarkMode(!isDarkMode)} className="md:hidden p-2 text-slate-500">
                {isDarkMode ? <Icons.Sun className="w-5 h-5"/> : <Icons.Moon className="w-5 h-5"/>}
            </button>
         </div>

         <div className="px-4 pb-4 md:block flex gap-2 overflow-x-auto no-scrollbar">
            <button 
                onClick={() => setView('dashboard')}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl w-full text-left transition-colors whitespace-nowrap ${view === 'dashboard' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
            >
                <Icons.Check className="w-5 h-5" /> Dashboard
            </button>
            <button 
                onClick={() => setView('calendar')}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl w-full text-left transition-colors whitespace-nowrap ${view === 'calendar' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
            >
                <Icons.Calendar className="w-5 h-5" /> Calendar
            </button>
            <button 
                onClick={() => setView('analytics')}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl w-full text-left transition-colors whitespace-nowrap ${view === 'analytics' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
            >
                <Icons.Chart className="w-5 h-5" /> Analytics
            </button>
            <button 
                onClick={() => setView('nutrition')}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl w-full text-left transition-colors whitespace-nowrap ${view === 'nutrition' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
            >
                <Icons.Utensils className="w-5 h-5" /> Nutrition
            </button>
         </div>

         <div className="hidden md:block absolute bottom-4 left-0 w-full px-4">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-700 mb-2">
                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs">
                    {user.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate dark:text-white">{user.name}</p>
                </div>
                <button onClick={() => setIsDarkMode(!isDarkMode)} className="text-slate-400 hover:text-slate-600">
                    {isDarkMode ? <Icons.Sun className="w-4 h-4"/> : <Icons.Moon className="w-4 h-4"/>}
                </button>
            </div>
            <button 
                onClick={handleLogout}
                className="flex items-center gap-2 text-sm text-slate-400 hover:text-red-500 px-2 transition-colors w-full"
            >
                <Icons.Logout className="w-4 h-4" /> Sign Out
            </button>
         </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8 overflow-y-auto max-h-screen">
        <div className="max-w-5xl mx-auto">
            <header className="mb-8 flex justify-between items-end">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white capitalize">
                        {view === 'dashboard' ? `Hello, ${user.name.split(' ')[0]}` : view}
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">
                        {view === 'dashboard' ? "Track your daily habits" : 
                         view === 'nutrition' ? 'Smart Food Analysis' : 'Analyze your progress'}
                    </p>
                </div>
            </header>

            <div className="animate-in fade-in duration-300 slide-in-from-bottom-4">
                {view === 'dashboard' && renderCustomerDashboard()}
                {view === 'calendar' && renderCalendar()}
                {view === 'analytics' && renderAnalytics()}
                {view === 'nutrition' && renderNutrition()}
            </div>
        </div>
      </main>

      {/* Add Habit Modal */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Create New Habit">
         <div className="space-y-4">
            <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Habit Title</label>
                <input 
                    type="text" 
                    value={newHabitTitle}
                    onChange={(e) => setNewHabitTitle(e.target.value)}
                    placeholder="e.g. Read 10 pages"
                    className="w-full rounded-lg border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white p-2.5 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                />
            </div>
            <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Category</label>
                <div className="grid grid-cols-2 gap-2">
                    {Object.values(HabitCategory).map(cat => {
                        const CatIcon = getCategoryIcon(cat);
                        return (
                            <button
                                key={cat}
                                onClick={() => setNewHabitCategory(cat)}
                                className={`flex items-center gap-2 p-3 rounded-xl border transition-all ${newHabitCategory === cat ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-500 text-emerald-700 dark:text-emerald-400 font-medium ring-1 ring-emerald-500' : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                            >
                                <CatIcon className="w-5 h-5" />
                                <span className="text-sm">{cat}</span>
                            </button>
                        )
                    })}
                </div>
            </div>
            <button 
                onClick={addHabit}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 rounded-lg shadow-sm transition-colors mt-4"
            >
                Create Habit
            </button>
         </div>
      </Modal>
    </div>
  );
}

export default App;