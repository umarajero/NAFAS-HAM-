import { Personnel, AttendanceRecord } from '../types';
import { Users, UserCheck, Clock, Award } from 'lucide-react';
import { motion } from 'motion/react';

interface StatsGridProps {
  personnelList: Personnel[];
  recordsList: AttendanceRecord[];
}

export default function StatsGrid({ personnelList, recordsList }: StatsGridProps) {
  const todayStr = new Date().toISOString().split('T')[0];
  const todayRecords = recordsList.filter((r) => r.date === todayStr);

  // Stats calculation
  const totalPersonnelCount = personnelList.length;
  
  const activeOnSiteCount = todayRecords.filter((r) => r.status === 'Active' || (r.signInTime && !r.signOutTime)).length;
  
  const presentTodayCount = todayRecords.filter((r) => r.signInTime !== null).length;
  
  const attendanceRate = totalPersonnelCount > 0 
    ? Math.round((presentTodayCount / totalPersonnelCount) * 100) 
    : 0;

  const lateTodayCount = todayRecords.filter((r) => r.status === 'Late' || r.latenessMinutes > 0).length;
  const latenessRate = presentTodayCount > 0 
    ? Math.round((lateTodayCount / presentTodayCount) * 100) 
    : 0;

  const stats = [
    {
      id: "stat-1",
      title: "Total Personnel",
      value: totalPersonnelCount,
      sub: "Active in Directory",
      colorClass: "bg-indigo-500",
      bgClass: "bg-indigo-50/40 text-indigo-600 border-indigo-100",
      icon: Users
    },
    {
      id: "stat-2",
      title: "Active On-Site",
      value: activeOnSiteCount,
      sub: "Signed in right now",
      colorClass: "bg-emerald-500",
      bgClass: "bg-emerald-50/40 text-emerald-600 border-emerald-100",
      icon: UserCheck
    },
    {
      id: "stat-3",
      title: "Present Today",
      value: `${presentTodayCount} (${attendanceRate}%)`,
      sub: `${lateTodayCount} late arrivals`,
      colorClass: "bg-amber-500",
      bgClass: "bg-amber-50/40 text-amber-600 border-amber-100",
      icon: Clock
    },
    {
      id: "stat-4",
      title: "Lateness Rate",
      value: `${latenessRate}%`,
      sub: latenessRate > 20 ? "Attention required" : "Healthy attendance",
      colorClass: "bg-rose-500",
      bgClass: "bg-rose-50/40 text-rose-600 border-rose-100",
      icon: Award
    }
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" id="stats-grid-root">
      {stats.map((stat, i) => {
        const Icon = stat.icon;
        return (
          <motion.div
            key={stat.id}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1, duration: 0.4 }}
            className={`bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex items-start justify-between relative overflow-hidden`}
          >
            {/* Color accent line */}
            <div className={`absolute top-0 left-0 w-1.5 h-full ${stat.colorClass}`} />

            <div className="flex flex-col gap-1.5 pl-2">
              <span className="text-xs font-semibold text-slate-400">{stat.title}</span>
              <span className="text-xl lg:text-2xl font-bold text-slate-800 tracking-tight">{stat.value}</span>
              <span className="text-[10px] font-medium text-slate-400">{stat.sub}</span>
            </div>

            <div className={`p-2.5 rounded-xl border shrink-0 ${stat.bgClass}`}>
              <Icon className="h-5 w-5" />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
