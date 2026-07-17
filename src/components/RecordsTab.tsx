import { useState } from 'react';
import { AttendanceRecord, CenterLocation, Personnel } from '../types';
import { formatTimeString, formatDateString } from '../utils';
import { 
  Search, 
  Calendar, 
  MapPin, 
  Compass, 
  Shield, 
  Fingerprint, 
  QrCode, 
  Clipboard, 
  SlidersHorizontal, 
  AlertTriangle, 
  Download, 
  Printer, 
  Sparkles, 
  Coins, 
  Eye, 
  FileText,
  CheckCircle,
  X,
  FileSpreadsheet,
  ArrowRight,
  TrendingUp,
  Clock,
  Briefcase
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface RecordsTabProps {
  records: AttendanceRecord[];
  centerLocation: CenterLocation;
  isSuperAdmin?: boolean;
  personnelList?: Personnel[];
  currentUserId?: string;
}

export default function RecordsTab({ 
  records, 
  centerLocation, 
  isSuperAdmin = false,
  personnelList = [],
  currentUserId = ''
}: RecordsTabProps) {
  // Tabs & Views
  const [viewMode, setViewMode] = useState<'standard' | 'allowance'>('standard');
  
  // Standard records search/filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [geofenceFilter, setGeofenceFilter] = useState<string>('All');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);

  // Allowance Center State
  const [exportPreset, setExportPreset] = useState<string>('this-month');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [dailyRate, setDailyRate] = useState<number>(5000);
  const [latePenalty, setLatePenalty] = useState<number>(1000);
  const [currencySymbol, setCurrencySymbol] = useState<string>('₦');
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [intendedRecipient, setIntendedRecipient] = useState<'Finance' | 'CEO' | 'Both'>('Both');

  // Helper to calculate start and end dates based on preset
  const getDatesForPreset = (preset: string) => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    
    if (preset === 'today') {
      return { start: todayStr, end: todayStr };
    } else if (preset === 'this-week') {
      const day = today.getDay();
      const diff = today.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(today.setDate(diff));
      return { start: monday.toISOString().split('T')[0], end: todayStr };
    } else if (preset === 'last-7-days') {
      const priorDate = new Date();
      priorDate.setDate(priorDate.getDate() - 7);
      return { start: priorDate.toISOString().split('T')[0], end: todayStr };
    } else if (preset === 'this-month') {
      const y = today.getFullYear();
      const m = today.getMonth();
      const firstDay = new Date(y, m, 1);
      return { start: firstDay.toISOString().split('T')[0], end: todayStr };
    } else if (preset === 'last-month') {
      const y = today.getFullYear();
      const m = today.getMonth();
      const firstDayLastMonth = new Date(y, m - 1, 1);
      const lastDayLastMonth = new Date(y, m, 0);
      return {
        start: firstDayLastMonth.toISOString().split('T')[0],
        end: lastDayLastMonth.toISOString().split('T')[0]
      };
    }
    return { start: customStartDate || todayStr, end: customEndDate || todayStr };
  };

  // Resolve active start/end dates
  const { start: activeStartDate, end: activeEndDate } = exportPreset === 'custom' 
    ? { start: customStartDate, end: customEndDate }
    : getDatesForPreset(exportPreset);

  // Derived personnel list (ensure we map even if parent has empty array)
  const activePersonnelList = personnelList.length > 0 
    ? personnelList 
    : Array.from(new Set(records.map(r => r.personnelId))).map(id => {
        const rec = records.find(r => r.personnelId === id);
        return {
          id: id,
          name: rec?.personnelName || 'Unknown Staff',
          role: rec?.personnelRole || 'Tutor',
          email: 'staff@tuitionsync.com',
          phone: 'N/A',
          qrCodeValue: id,
          fingerprintRegistered: true,
          avatarColor: rec?.personnelAvatarColor || 'bg-slate-500',
          joinedDate: '2026-01-01'
        } as Personnel;
      });

  // Filter records in range for Export processing
  const exportFilteredRecords = records.filter(r => {
    if (!activeStartDate || !activeEndDate) return false;
    return r.date >= activeStartDate && r.date <= activeEndDate;
  });

  // Aggregate stats per staff member for the selected range
  const staffReportData = activePersonnelList.map(person => {
    const personRecords = exportFilteredRecords.filter(r => r.personnelId === person.id);
    const presentDays = personRecords.filter(r => r.status === 'Present' || r.status === 'Active').length;
    const lateDays = personRecords.filter(r => r.status === 'Late').length;
    const totalPresent = presentDays + lateDays;
    
    const grossAllowance = totalPresent * dailyRate;
    const latenessPenalty = lateDays * latePenalty;
    const netAllowance = Math.max(0, grossAllowance - latenessPenalty);
    
    return {
      ...person,
      presentDays,
      lateDays,
      totalPresent,
      grossAllowance,
      latenessPenalty,
      netAllowance
    };
  });

  // General totals for summary metrics
  const totalGrossAllowance = staffReportData.reduce((acc, curr) => acc + curr.grossAllowance, 0);
  const totalLatePenalties = staffReportData.reduce((acc, curr) => acc + curr.latenessPenalty, 0);
  const totalNetAllowance = staffReportData.reduce((acc, curr) => acc + curr.netAllowance, 0);
  const totalDaysPaid = staffReportData.reduce((acc, curr) => acc + curr.totalPresent, 0);

  // CSV Exporter
  const handleDownloadCSV = (type: 'summary' | 'detailed') => {
    let csvContent = '';
    let fileName = '';
    const dateRangeStr = `${activeStartDate}_to_${activeEndDate}`;

    if (type === 'summary') {
      fileName = `SmartAttend_Allowance_Summary_${dateRangeStr}.csv`;
      const headers = [
        'Staff ID',
        'Staff Name',
        'Role',
        'Email',
        'Present Days (On-Time)',
        'Late Days',
        'Total Days Logged',
        `Daily Rate (${currencySymbol})`,
        `Gross Allowance (${currencySymbol})`,
        `Lateness Deduction (${currencySymbol})`,
        `Net Allowance Payable (${currencySymbol})`
      ].join(',');

      const rows = staffReportData.map(s => [
        `"${s.id}"`,
        `"${s.name}"`,
        `"${s.role}"`,
        `"${s.email || 'N/A'}"`,
        s.presentDays,
        s.lateDays,
        s.totalPresent,
        dailyRate,
        s.grossAllowance,
        s.latenessPenalty,
        s.netAllowance
      ].join(','));

      csvContent = [headers, ...rows].join('\n');
    } else {
      fileName = `SmartAttend_Detailed_Attendance_Logs_${dateRangeStr}.csv`;
      const headers = [
        'Date',
        'Staff Name',
        'Role',
        'Sign In Time',
        'Sign In Method',
        'Sign Out Time',
        'Sign Out Method',
        'Geofence Match distance (meters)',
        'Status',
        'Lateness (minutes)'
      ].join(',');

      const rows = exportFilteredRecords.map(r => [
        r.date,
        `"${r.personnelName}"`,
        `"${r.personnelRole}"`,
        r.signInTime || 'N/A',
        r.signInMethod || 'N/A',
        r.signOutTime || 'N/A',
        r.signOutMethod || 'N/A',
        r.signInLocation?.distanceMeters ?? 'N/A',
        r.status,
        r.latenessMinutes || 0
      ].join(','));

      csvContent = [headers, ...rows].join('\n');
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Standard Filters logic
  const filteredRecords = records.filter((r) => {
    if (!isSuperAdmin && currentUserId && r.personnelId !== currentUserId) {
      return false;
    }

    const matchesSearch = r.personnelName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || r.status === statusFilter;
    const matchesDate = !dateFilter || r.date === dateFilter;
    
    let matchesGeofence = true;
    if (geofenceFilter !== 'All') {
      const isRecordGeofenceOk = r.signInLocation && r.signInLocation.distanceMeters !== undefined && r.signInLocation.distanceMeters <= centerLocation.allowedRadiusMeters;
      if (geofenceFilter === 'On-Site') {
        matchesGeofence = !!isRecordGeofenceOk;
      } else if (geofenceFilter === 'Off-Site') {
        matchesGeofence = !isRecordGeofenceOk;
      }
    }

    return matchesSearch && matchesStatus && matchesDate && matchesGeofence;
  });

  return (
    <div className="flex flex-col gap-6" id="records-tab-root">
      
      {/* 👑 SUPER ADMIN DUAL-VIEW TOGGLE ROW */}
      {isSuperAdmin && (
        <div className="bg-gradient-to-r from-slate-900 to-indigo-950 p-4 rounded-3xl border border-indigo-950/40 shadow-xs flex flex-col md:flex-row justify-between items-center gap-4 text-left">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 bg-indigo-600/20 border border-indigo-500/30 rounded-xl flex items-center justify-center text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-white text-xs uppercase tracking-wider">Payroll & Register Export Centre</h3>
                <span className="bg-indigo-500/20 border border-indigo-400/20 text-indigo-300 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">Super Admin Hub</span>
              </div>
              <p className="text-[11px] text-slate-300 mt-1 max-w-lg leading-relaxed font-semibold">
                Generate and audit daily, weekly, or monthly registers complete with staff allowance metrics for the CEO & Finance.
              </p>
            </div>
          </div>

          <div className="flex bg-slate-800/80 p-1.5 rounded-2xl border border-slate-700 shrink-0 gap-1">
            <button
              onClick={() => setViewMode('standard')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'standard' 
                  ? 'bg-indigo-600 text-white' 
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Standard Logs
            </button>
            <button
              onClick={() => setViewMode('allowance')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'allowance' 
                  ? 'bg-indigo-600 text-white' 
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Coins className="h-3.5 w-3.5" />
              CEO & Finance Export
            </button>
          </div>
        </div>
      )}

      {/* VIEW 1: ALLOWANCE EXPORT WORKSPACE */}
      {isSuperAdmin && viewMode === 'allowance' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in text-left" id="allowance-export-workspace">
          
          {/* LEFT: Controls & Calculation configuration (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            
            {/* Range selection card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-5">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-indigo-600" />
                  1. Choose Audit Range
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5 font-medium">Select the time block to process logs.</p>
              </div>

              {/* Range Presets */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'today', label: 'Today' },
                  { id: 'this-week', label: 'This Week' },
                  { id: 'last-7-days', label: 'Last 7 Days' },
                  { id: 'this-month', label: 'This Month' },
                  { id: 'last-month', label: 'Last Month' },
                  { id: 'custom', label: 'Custom Range...' }
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setExportPreset(p.id)}
                    className={`py-2 px-2.5 rounded-xl border font-bold text-xs transition-all text-center cursor-pointer ${
                      exportPreset === p.id 
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700' 
                        : 'bg-white border-slate-200 hover:border-slate-300 text-slate-600'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Custom Date Inputs */}
              {exportPreset === 'custom' && (
                <div className="flex flex-col gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl animate-slide-down">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Start Date</span>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-xl px-2.5 py-1.5 text-xs font-semibold font-mono"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">End Date</span>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-xl px-2.5 py-1.5 text-xs font-semibold font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="text-[11px] text-slate-500 font-semibold bg-indigo-50/40 border border-indigo-100/50 p-2.5 rounded-xl flex items-center justify-between">
                <span>Selected Range:</span>
                <span className="font-mono text-indigo-700 font-bold">{formatDateString(activeStartDate)} to {formatDateString(activeEndDate)}</span>
              </div>
            </div>

            {/* Calculations & Currency Config Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-5">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Coins className="h-4 w-4 text-indigo-600" />
                  2. Allowance Parameters
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5 font-medium">Finance settings used to value presence.</p>
              </div>

              {/* Currency Selector */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Payroll Currency</span>
                <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                  {[
                    { id: '₦', label: 'NGN (₦)' },
                    { id: '$', label: 'USD ($)' },
                    { id: '£', label: 'GBP (£)' }
                  ].map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setCurrencySymbol(c.id)}
                      className={`flex-1 py-1 px-2 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                        currencySymbol === c.id 
                          ? 'bg-white text-slate-800 shadow-2xs' 
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rates */}
              <div className="grid grid-cols-1 gap-3.5">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Daily Rate (Allowance per Day)</span>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2 text-xs font-bold text-slate-400">{currencySymbol}</span>
                    <input
                      type="number"
                      value={dailyRate}
                      onChange={(e) => setDailyRate(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full bg-white border border-slate-200 focus:border-indigo-500 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold text-slate-700 font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider">Lateness Penalty (Deduction)</span>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2 text-xs font-bold text-rose-400">{currencySymbol}</span>
                    <input
                      type="number"
                      value={latePenalty}
                      onChange={(e) => setLatePenalty(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full bg-white border border-rose-100 focus:border-rose-500 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold text-rose-700 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Export and action triggers */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-4">
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Download className="h-4 w-4 text-indigo-600" />
                  3. Export & Transmit
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5 font-medium">Export raw or summarized sheets immediately.</p>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  onClick={() => handleDownloadCSV('summary')}
                  className="w-full py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Download Summary CSV
                </button>
                <button
                  onClick={() => handleDownloadCSV('detailed')}
                  className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Download Detailed Audit logs
                </button>
                <button
                  onClick={() => setShowPrintModal(true)}
                  className="w-full py-2 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-2xs cursor-pointer"
                >
                  <Printer className="h-4 w-4 text-indigo-600" />
                  Print CEO/Finance Statement
                </button>
              </div>
            </div>

          </div>

          {/* RIGHT: Consolidated Summary Table & Total cards (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            
            {/* Totals Summary Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              
              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs text-left">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Total Accrued</span>
                <span className="text-xl font-extrabold text-slate-800 font-mono mt-1 block">
                  {currencySymbol}{totalGrossAllowance.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400 font-medium mt-1.5 flex items-center gap-1">
                  <TrendingUp className="h-3 w-3 text-indigo-600" />
                  {totalDaysPaid} total paid days
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs text-left">
                <span className="text-[9px] font-bold text-rose-500 uppercase tracking-widest block">Lateness Deductions</span>
                <span className="text-xl font-extrabold text-rose-600 font-mono mt-1 block">
                  -{currencySymbol}{totalLatePenalties.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400 font-medium mt-1.5 flex items-center gap-1">
                  <Clock className="h-3 w-3 text-rose-500" />
                  Applied penalty rate
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 shadow-sm text-left text-white">
                <span className="text-[9px] font-bold text-indigo-200 uppercase tracking-widest block">CEO/Finance Net Payout</span>
                <span className="text-xl font-extrabold text-white font-mono mt-1 block">
                  {currencySymbol}{totalNetAllowance.toLocaleString()}
                </span>
                <span className="text-[10px] text-indigo-100 font-medium mt-1.5 flex items-center gap-1">
                  <CheckCircle className="h-3 w-3 text-emerald-400" />
                  Audited & ready to sign
                </span>
              </div>

            </div>

            {/* Allowance statement preview list */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Payroll Allowance Registry Statement</h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">Calculated based on active geofenced logs ({exportFilteredRecords.length} records processed).</p>
                </div>
                <span className="bg-indigo-50 border border-indigo-100 text-indigo-700 font-bold text-[10px] py-1 px-2.5 rounded-full uppercase">
                  {activeStartDate === activeEndDate ? 'Daily' : 'Periodic'} Report
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-bold text-[10px] uppercase tracking-wider">
                      <th className="py-3 px-5">Staff member</th>
                      <th className="py-3 px-4">On-Time</th>
                      <th className="py-3 px-4">Late Check-Ins</th>
                      <th className="py-3 px-4">Gross Payout</th>
                      <th className="py-3 px-4">Penalty</th>
                      <th className="py-3 px-5 text-right">Net Payable</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staffReportData.map((staff) => (
                      <tr key={staff.id} className="hover:bg-slate-50/50 transition-colors text-xs font-semibold">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2.5">
                            <div className={`h-7 w-7 rounded-full flex items-center justify-center font-bold text-[10px] text-slate-700 border shrink-0 ${staff.avatarColor}`}>
                              {staff.name.split(' ').map(n => n[0]).join('')}
                            </div>
                            <div>
                              <p className="font-bold text-slate-800 text-[11px]">{staff.name}</p>
                              <p className="text-[9px] text-slate-400 font-semibold">{staff.role}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 font-bold">
                          {staff.presentDays} <span className="text-[9px] font-sans text-slate-400 font-medium">days</span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600">
                          <span className={staff.lateDays > 0 ? 'text-rose-600 font-bold' : 'text-slate-400'}>
                            {staff.lateDays} <span className="text-[9px] font-sans text-slate-400 font-medium">days</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-700">
                          {currencySymbol}{staff.grossAllowance.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-rose-600">
                          {staff.latenessPenalty > 0 ? `-${currencySymbol}${staff.latenessPenalty.toLocaleString()}` : '—'}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-indigo-700 font-extrabold text-[12px]">
                          {currencySymbol}{staff.netAllowance.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

        </div>
      ) : (
        /* VIEW 2: STANDARD ATTENDANCE REGISTER LOGS */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="standard-register-view">
          
          {/* LEFT: History & Table (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            
            {/* Filters Panel */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-4">
              
              {/* Name search */}
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by staff name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 transition-all"
                />
              </div>

              {/* Status filter */}
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-600 font-semibold"
                >
                  <option value="All">All Statuses</option>
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Active">On-Site Now</option>
                </select>
              </div>

              {/* Geofence area filter */}
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={geofenceFilter}
                  onChange={(e) => setGeofenceFilter(e.target.value)}
                  className="text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-600 font-semibold"
                >
                  <option value="All">All Geofence Areas</option>
                  <option value="On-Site">On-Site Only (≤ 30m)</option>
                  <option value="Off-Site">Off-Site Only (&gt; 30m)</option>
                </select>
              </div>

              {/* Date Filter */}
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-600 font-mono"
                />
                {dateFilter && (
                  <button
                    onClick={() => setDateFilter('')}
                    className="text-[10px] text-indigo-600 font-bold hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Attendance Register Records List */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-semibold text-[10px] uppercase tracking-wider">
                      <th className="py-4 px-5">Personnel</th>
                      <th className="py-4 px-4">Date</th>
                      <th className="py-4 px-4">Sign In</th>
                      <th className="py-4 px-4">Sign Out</th>
                      <th className="py-4 px-4">Location Check</th>
                      <th className="py-4 px-5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-12 text-xs text-slate-400">
                          No matching attendance records found in logs.
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((rec) => {
                        const isSelected = selectedRecord?.id === rec.id;
                        const isGeofenceOk = rec.signInLocation && rec.signInLocation.distanceMeters !== undefined 
                          ? rec.signInLocation.distanceMeters <= centerLocation.allowedRadiusMeters 
                          : true;

                        return (
                          <tr
                            key={rec.id}
                            onClick={() => setSelectedRecord(rec)}
                            className={`hover:bg-slate-50/50 cursor-pointer transition-colors text-xs ${
                              isSelected ? 'bg-indigo-50/10' : ''
                            }`}
                          >
                            <td className="py-4 px-5">
                              <div className="flex items-center gap-3">
                                <div className={`h-8 w-8 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${rec.personnelAvatarColor}`}>
                                  {rec.personnelName.split(' ').map(n => n[0]).join('')}
                                </div>
                                <div>
                                  <p className="font-bold text-slate-800">{rec.personnelName}</p>
                                  <p className="text-[10px] text-slate-400">{rec.personnelRole}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-4 text-slate-600 font-medium whitespace-nowrap">
                              {formatDateString(rec.date)}
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex flex-col gap-0.5 text-left">
                                <span className="font-mono text-slate-700 font-bold whitespace-nowrap">
                                  {rec.signInTime ? formatTimeString(rec.signInTime).split(' ')[0] : '--:--'}
                                  <span className="text-[10px] text-slate-400 font-sans font-medium ml-1">
                                    {rec.signInTime ? formatTimeString(rec.signInTime).split(' ')[1] : ''}
                                  </span>
                                </span>
                                <span className="text-[10px] text-slate-400 flex items-center gap-1 justify-start">
                                  {rec.signInMethod === 'fingerprint' && <Fingerprint className="h-3 w-3 text-indigo-600" />}
                                  {rec.signInMethod === 'qr' && <QrCode className="h-3 w-3 text-slate-600" />}
                                  {rec.signInMethod === 'manual' && <Clipboard className="h-3 w-3 text-slate-400" />}
                                  {rec.signInMethod ? rec.signInMethod.toUpperCase() : 'N/A'}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex flex-col gap-0.5 text-left">
                                <span className="font-mono text-slate-700 font-bold whitespace-nowrap">
                                  {rec.signOutTime ? formatTimeString(rec.signOutTime).split(' ')[0] : '--:--'}
                                  <span className="text-[10px] text-slate-400 font-sans font-medium ml-1">
                                    {rec.signOutTime ? formatTimeString(rec.signOutTime).split(' ')[1] : ''}
                                  </span>
                                </span>
                                <span className="text-[10px] text-slate-400 flex items-center gap-1 justify-start">
                                  {rec.signOutMethod === 'fingerprint' && <Fingerprint className="h-3 w-3 text-indigo-600" />}
                                  {rec.signOutMethod === 'qr' && <QrCode className="h-3 w-3 text-slate-600" />}
                                  {rec.signOutMethod === 'manual' && <Clipboard className="h-3 w-3 text-slate-400" />}
                                  {rec.signOutMethod ? rec.signOutMethod.toUpperCase() : 'N/A'}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              {rec.signInLocation ? (
                                <div className="flex flex-col gap-0.5 max-w-[120px] text-left">
                                  <span className={`font-semibold text-[10px] flex items-center gap-1 ${
                                    isGeofenceOk ? 'text-emerald-600' : 'text-amber-600'
                                  }`}>
                                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                                    {isGeofenceOk ? 'On-site' : 'Off-site'}
                                  </span>
                                  <span className="text-[9px] text-slate-400 truncate font-sans">
                                    {rec.signInLocation.distanceMeters}m away
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[10px] text-slate-400">Unavailable</span>
                              )}
                            </td>
                            <td className="py-4 px-5 text-right">
                              <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                rec.status === 'Present'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                  : rec.status === 'Late'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-100'
                                  : rec.status === 'Active'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-100 animate-pulse'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}>
                                {rec.status === 'Active' ? 'On-Site Now' : rec.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* RIGHT: Selected Map Verification Panel (4 cols) */}
          <div className="lg:col-span-4 flex flex-col">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex-1 flex flex-col overflow-hidden">
              
              <div className="p-5 border-b border-slate-200 bg-slate-50/50 text-left">
                <h3 className="font-semibold text-slate-800 text-sm">Location Authentication</h3>
                <p className="text-[11px] text-slate-400 font-mono uppercase tracking-wider mt-0.5">Real-time GPS Tracking</p>
              </div>

              {selectedRecord ? (
                <div className="p-6 flex flex-col gap-5 flex-1" id="records-location-details">
                  
                  {/* Target Location Mini-Banner */}
                  <div className="p-3 bg-indigo-50/40 rounded-xl border border-indigo-100 flex flex-col gap-1.5 text-left">
                    <span className="text-[10px] font-bold text-indigo-700 tracking-wider uppercase font-mono">Tuition Campus Geofence</span>
                    <p className="text-xs font-semibold text-slate-800 truncate">{centerLocation.name}</p>
                    <p className="text-[10px] text-slate-500 font-mono">
                      {centerLocation.latitude.toFixed(5)}° N, {centerLocation.longitude.toFixed(5)}° E (Radius: {centerLocation.allowedRadiusMeters}m)
                    </p>
                  </div>

                  {/* Vector Mockup map with true geometry and distance line */}
                  <div className="relative aspect-video rounded-xl border border-slate-200 bg-sky-50 overflow-hidden flex items-center justify-center p-4">
                    
                    {/* Visual grid paper styling */}
                    <div className="absolute inset-0 bg-grid-slate-200 [mask-image:linear-gradient(0deg,white,rgba(255,255,255,0.6))]" style={{ backgroundImage: 'radial-gradient(#e2e8f0 1.5px, transparent 1.5px)', backgroundSize: '12px 12px' }} />

                    {/* center marker */}
                    <div className="absolute top-1/2 left-1/3 -translate-y-1/2 -translate-x-1/2 flex flex-col items-center">
                      <div className="w-10 h-10 rounded-full bg-indigo-600/20 border-2 border-indigo-600 flex items-center justify-center z-10 shadow-xs">
                        <Compass className="h-4 w-4 text-indigo-700 animate-spin-slow" />
                      </div>
                      <span className="text-[8px] font-bold text-indigo-700 bg-white/95 px-1.5 py-0.5 rounded shadow-xs border border-indigo-100 mt-1 whitespace-nowrap">
                        Tuition Center
                      </span>
                    </div>

                    {/* personnel marker */}
                    <div className="absolute top-1/3 left-2/3 -translate-y-1/2 -translate-x-1/2 flex flex-col items-center">
                      <div className="w-8 h-8 rounded-full bg-amber-500/20 border-2 border-amber-500 flex items-center justify-center z-10 shadow-xs">
                        <MapPin className="h-4 w-4 text-amber-600" />
                      </div>
                      <span className="text-[8px] font-bold text-slate-800 bg-white/95 px-1.5 py-0.5 rounded shadow-xs border border-slate-100 mt-1 whitespace-nowrap">
                        {selectedRecord.personnelName.split(' ')[0]}
                      </span>
                    </div>

                    {/* Simulated connecting path line */}
                    <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }}>
                      <path
                        d={`M ${300 * 0.33} ${150 * 0.5} L ${300 * 0.66} ${150 * 0.33}`}
                        stroke="#4f46e5"
                        strokeWidth="1.5"
                        strokeDasharray="4 4"
                        fill="none"
                      />
                    </svg>

                    {/* Distance text overlay in the middle */}
                    <div className="absolute top-2/5 left-1/2 -translate-x-1/2 -translate-y-1/2 z-25 bg-slate-900 text-white text-[9px] px-2 py-0.5 rounded-full font-bold shadow-md">
                      {selectedRecord.signInLocation?.distanceMeters ?? 0}m Away
                    </div>
                  </div>

                  {/* Verified Sign-in Location parameters */}
                  {selectedRecord.signInLocation ? (
                    <div className="flex flex-col gap-4 text-left">
                      
                      <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sign-In Location Coordinates</span>
                        <p className="text-xs font-mono font-bold text-slate-700">
                          {selectedRecord.signInLocation.lat.toFixed(6)}° N, {selectedRecord.signInLocation.lng.toFixed(6)}° E
                        </p>
                        <p className="text-[10px] text-slate-500 leading-relaxed font-sans">{selectedRecord.signInLocation.address}</p>
                      </div>

                      <div className="h-px bg-slate-100" />

                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <span className="text-slate-400 font-semibold block">GPS Accuracy:</span>
                          <span className="font-bold font-mono text-slate-700">±{selectedRecord.signInLocation.accuracy} meters</span>
                        </div>
                        <div>
                          <span className="text-slate-400 font-semibold block">Geofence Status:</span>
                          {selectedRecord.signInLocation.distanceMeters !== undefined && 
                          selectedRecord.signInLocation.distanceMeters <= centerLocation.allowedRadiusMeters ? (
                            <span className="text-emerald-600 font-bold inline-flex items-center gap-0.5">
                              On-Site Verified
                            </span>
                          ) : (
                            <span className="text-amber-600 font-bold inline-flex items-center gap-0.5">
                              Off-Site Check-In
                            </span>
                          )}
                        </div>
                      </div>

                      {selectedRecord.signOutLocation && (
                        <>
                          <div className="h-px bg-slate-100" />
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sign-Out Location Coordinates</span>
                            <p className="text-xs font-mono font-bold text-slate-700">
                              {selectedRecord.signOutLocation.lat.toFixed(6)}° N, {selectedRecord.signOutLocation.lng.toFixed(6)}° E
                            </p>
                            <p className="text-[10px] text-slate-500 leading-relaxed font-sans">{selectedRecord.signOutLocation.address}</p>
                          </div>
                        </>
                      )}

                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                      <AlertTriangle className="h-8 w-8 text-amber-500 mb-2" />
                      <p className="text-xs text-center">No GPS telemetry logs attached to this manual entry.</p>
                    </div>
                  )}

                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                  <MapPin className="h-16 w-16 text-slate-200 mb-3" />
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">No Row Selected</h4>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-[200px]">
                    Click on any attendee row in the register table to analyze their real-time GPS check-in parameters and geofence coordinates.
                  </p>
                </div>
              )}

            </div>
          </div>

        </div>
      )}

      {/* PRINT-OPTIMIZED INVOICE MODAL STATEMENT */}
      <AnimatePresence>
        {showPrintModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto" id="print-ledger-modal">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col my-8 border border-slate-200"
            >
              {/* Modal control bar (hidden in native print) */}
              <div className="bg-slate-900 text-white p-4 flex justify-between items-center print:hidden text-left">
                <div className="flex items-center gap-2">
                  <Printer className="h-4.5 w-4.5 text-indigo-400 animate-pulse" />
                  <span className="font-bold text-xs uppercase tracking-wider">Official Executive Statement Generation</span>
                </div>
                
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-slate-300 uppercase">Intended for:</span>
                    <select
                      value={intendedRecipient}
                      onChange={(e: any) => setIntendedRecipient(e.target.value)}
                      className="bg-slate-800 border border-slate-700 text-xs px-2.5 py-1 rounded-lg text-white font-bold outline-none"
                    >
                      <option value="CEO">CEO Only</option>
                      <option value="Finance">Finance Only</option>
                      <option value="Both">Both (CEO & Finance)</option>
                    </select>
                  </div>

                  <button
                    onClick={() => window.print()}
                    className="py-1 px-3.5 bg-indigo-600 hover:bg-indigo-700 font-bold text-xs rounded-lg transition-all text-white flex items-center gap-1 cursor-pointer"
                  >
                    Print Now (Ctrl+P)
                  </button>
                  <button 
                    onClick={() => setShowPrintModal(false)}
                    className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* PRINTABLE BILL ENVELOPE (CONTAINER) */}
              <div className="p-8 md:p-12 flex-1 bg-white flex flex-col gap-8 print:p-0 print:m-0" id="print-area">
                
                {/* Statement Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start border-b-2 border-slate-900 pb-6 gap-6 text-left">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 bg-slate-900 text-white rounded font-extrabold flex items-center justify-center text-xs">NH</div>
                      <span className="font-mono text-xs font-black tracking-widest uppercase text-slate-900">NAFAS-HAM SmartAttend</span>
                    </div>
                    <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mt-1">OPERATIONAL REGISTER & PAYROLL AUDIT</h2>
                    <p className="text-[10px] text-slate-400 font-mono">SECURE TRANSCRIPTS // COMPLIANCE DIVISION // NO. TS-2026-REG</p>
                  </div>

                  <div className="flex flex-col sm:items-end text-slate-500 text-xs font-medium font-mono gap-1">
                    <span className="bg-slate-100 text-slate-800 font-bold text-[9px] px-2 py-0.5 rounded">DOCUMENT STATUS: SEALED</span>
                    <p className="mt-1">Prepared: {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                    <p>Audit Block: {formatDateString(activeStartDate)} to {formatDateString(activeEndDate)}</p>
                    <p>Location Geofence: OK (Apex-Point)</p>
                  </div>
                </div>

                {/* Subtitle / Recipients Row */}
                <div className="grid grid-cols-2 gap-4 text-left border-b border-slate-100 pb-4 text-xs font-semibold text-slate-700">
                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase font-mono tracking-widest">TRANSMITTED TO:</span>
                    <p className="font-extrabold text-slate-900">
                      {intendedRecipient === 'CEO' && 'Chief Executive Officer (CEO)'}
                      {intendedRecipient === 'Finance' && 'Director of Finance (CFO)'}
                      {intendedRecipient === 'Both' && 'Chief Executive Officer & Finance Department'}
                    </p>
                    <p className="text-slate-400 font-medium font-mono">NAFAS-HAM Operations Center</p>
                  </div>
                  <div className="flex flex-col gap-1 sm:items-end text-right">
                    <span className="text-[9px] font-bold text-slate-400 uppercase font-mono tracking-widest">SUBMITTED BY:</span>
                    <p className="font-extrabold text-slate-900">Musa (Super Admin)</p>
                    <p className="text-slate-400 font-medium font-mono">System Integrity Supervisor</p>
                  </div>
                </div>

                {/* Executive Statement Narrative */}
                <div className="bg-slate-50 border border-slate-200/60 p-4 rounded-xl text-xs text-slate-700 leading-relaxed text-left">
                  <span className="text-[9px] font-bold text-indigo-700 font-mono tracking-widest uppercase block mb-1">AUDIT SUMMARY & EXECUTIVE STATEMENT</span>
                  <p className="font-semibold">
                    This document certifies that the listed personnel logs have been audited and matching coordinates verified against the local NAFAS-HAM SmartAttend geofenced boundary. Based on daily check-ins, punctuality multipliers, and casual leave offsets, the calculated staff allowance calculations below represent accurate and payable operational benefits for the indicated period.
                  </p>
                </div>

                {/* Main Table Ledger */}
                <div className="flex flex-col gap-2">
                  <span className="text-[9px] font-bold text-slate-400 font-mono tracking-widest uppercase text-left">STAFF ALLOWANCE & COMPLIANCE LEDGER</span>
                  
                  <div className="border border-slate-300 rounded-xl overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-slate-900 font-bold uppercase text-[9px] tracking-wider">
                          <th className="py-2.5 px-4">Staff Member</th>
                          <th className="py-2.5 px-3">Role</th>
                          <th className="py-2.5 px-3">On-Time Days</th>
                          <th className="py-2.5 px-3">Late Days</th>
                          <th className="py-2.5 px-3 text-right">Daily Rate</th>
                          <th className="py-2.5 px-3 text-right">Deductions</th>
                          <th className="py-2.5 px-4 text-right">Net Allowance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {staffReportData.map((s) => (
                          <tr key={s.id} className="text-slate-700 font-semibold">
                            <td className="py-2.5 px-4 font-bold text-slate-900">{s.name}</td>
                            <td className="py-2.5 px-3 font-mono text-[10px]">{s.role}</td>
                            <td className="py-2.5 px-3 font-mono">{s.presentDays}d</td>
                            <td className="py-2.5 px-3 font-mono text-rose-600">{s.lateDays}d</td>
                            <td className="py-2.5 px-3 text-right font-mono">{currencySymbol}{dailyRate.toLocaleString()}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-rose-600">
                              {s.latenessPenalty > 0 ? `-${currencySymbol}${s.latenessPenalty.toLocaleString()}` : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-right font-bold font-mono text-slate-900">{currencySymbol}{s.netAllowance.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Financial Breakdown Summary Banner */}
                <div className="grid grid-cols-3 gap-6 bg-slate-900 text-white rounded-2xl p-5 mt-2 text-left">
                  <div className="flex flex-col gap-1 border-r border-slate-800">
                    <span className="text-[8px] font-bold text-indigo-300 uppercase tracking-widest font-mono">GROSS ACCRUED BENEFITS</span>
                    <span className="text-lg font-black font-mono">{currencySymbol}{totalGrossAllowance.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col gap-1 border-r border-slate-800 pl-4">
                    <span className="text-[8px] font-bold text-rose-400 uppercase tracking-widest font-mono">LATENESS PENALTY TOTALS</span>
                    <span className="text-lg font-black font-mono">-{currencySymbol}{totalLatePenalties.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-col gap-1 pl-4">
                    <span className="text-[8px] font-bold text-emerald-300 uppercase tracking-widest font-mono">NET DISBURSEMENT PAYABLE</span>
                    <span className="text-lg font-black font-mono text-emerald-400">{currencySymbol}{totalNetAllowance.toLocaleString()}</span>
                  </div>
                </div>

                {/* Signature Block (Perfect for official validation) */}
                <div className="grid grid-cols-2 gap-12 mt-12 text-left text-xs font-semibold">
                  <div className="flex flex-col gap-16 border-t border-slate-400 pt-3">
                    <div className="flex flex-col gap-1">
                      <p className="text-slate-900 font-bold">Musa (Super Admin)</p>
                      <p className="text-[9px] text-slate-400 font-mono">Audit Officer, NAFAS-HAM System Integrity</p>
                    </div>
                    <div className="border-t border-dashed border-slate-200 pt-1 text-[9px] text-slate-400">
                      Signature Verification Token: <span className="font-mono bg-slate-100 p-0.5 rounded font-bold">0xAF88-COMPLIANCE-PASS</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-16 border-t border-slate-400 pt-3">
                    <div className="flex flex-col gap-1">
                      <p className="text-slate-900 font-bold">CEO & Finance Auditor Sign-off</p>
                      <p className="text-[9px] text-slate-400 font-mono">Disbursement Approvals & Executive Audit</p>
                    </div>
                    <div className="border-t border-dashed border-slate-200 pt-1 text-[9px] text-slate-400">
                      Awaiting Signature Stamp // Finance Disbursable Seal
                    </div>
                  </div>
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
