import { useState, useEffect } from 'react';
import { Personnel, AttendanceRecord, CenterLocation, LiveActivity, LeaveRequest, Role } from './types';
import { QRCodeSVG } from 'qrcode.react';
import {
  DEFAULT_CENTER_LOCATION,
  INITIAL_PERSONNEL,
  getInitialRecords,
  getInitialActivities
} from './mockData';
import { checkLateness } from './utils';
import { 
  collection, 
  onSnapshot, 
  setDoc, 
  doc, 
  deleteDoc, 
  updateDoc, 
  writeBatch,
  query,
  where
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';

// Icons
import {
  Fingerprint,
  Users,
  Calendar,
  Sliders,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  Building2,
  Shield,
  Activity,
  ChevronDown,
  FileText,
  Bell,
  UserCheck,
  LogOut,
  CheckCircle2,
  XCircle,
  Download,
  RefreshCw,
  Check,
  X,
  MessageSquare
} from 'lucide-react';

// Components
import CheckInKiosk from './components/CheckInKiosk';
import StatsGrid from './components/StatsGrid';
import AuthPage from './components/AuthPage';
import LiveFeed from './components/LiveFeed';
import PersonnelTab from './components/PersonnelTab';
import RecordsTab from './components/RecordsTab';
import SettingsTab from './components/SettingsTab';
import LeaveTab from './components/LeaveTab';
import AICopilotTab from './components/AICopilotTab';

export default function App() {
  const [activeTab, setActiveTab] = useState<'terminal' | 'dashboard' | 'directory' | 'records' | 'settings' | 'leave' | 'copilot'>('terminal');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Active Session state
  const [actingAsId, setActingAsId] = useState<string>('');

  // Firebase Auth states
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authChecking, setAuthChecking] = useState(true);

  // Load state from Firestore in real-time
  const [personnelList, setPersonnelList] = useState<Personnel[]>(INITIAL_PERSONNEL);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(getInitialRecords());
  const [activities, setActivities] = useState<LiveActivity[]>(getInitialActivities());
  const [centerLocation, setCenterLocation] = useState<CenterLocation>(DEFAULT_CENTER_LOCATION);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [dashboardComments, setDashboardComments] = useState<Record<string, string>>({});
  const [selectedDashboardIds, setSelectedDashboardIds] = useState<string[]>([]);
  const [dashboardBulkComment, setDashboardBulkComment] = useState<string>('');

  // Clock state for dynamic page header
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Sync Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthChecking(false);
    });
    return () => unsubscribe();
  }, []);

  // Derive logged-in personnel profile
  const loggedInPersonnel = personnelList.find(p => p.id === currentUser?.uid) || null;

  // Keep actingAsId aligned with user authorization
  useEffect(() => {
    if (currentUser) {
      const isMusa = currentUser.email?.toLowerCase() === 'musaadamuisa15@gmail.com';
      if (isMusa) {
        if (!actingAsId || actingAsId === '') {
          setActingAsId('super_admin');
        }
      } else {
        setActingAsId(currentUser.uid);
      }
    } else {
      setActingAsId('');
    }
  }, [currentUser, actingAsId]);

  // 1. Sync Personnel in Real-time from Firestore
  useEffect(() => {
    if (!currentUser) return;

    const isMusa = currentUser.email?.toLowerCase() === 'musaadamuisa15@gmail.com';
    const personnelRef = collection(db, 'personnel');
    const q = isMusa 
      ? personnelRef 
      : query(personnelRef, where('id', '==', currentUser.uid));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: Personnel[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as Personnel);
      });

      // Auto-purge old legacy dummy data if found in Firestore
      if (isMusa && list.some(p => p.id === 'p1')) {
        handleResetDatabase();
        return;
      }

      // Automatically demote non-musaadamuisa15@gmail.com Super Admins in DB and UI
      const sanitizedList = list.map(p => {
        if (p.role === 'Super Admin' && p.email?.toLowerCase() !== 'musaadamuisa15@gmail.com') {
          // Trigger silent DB update to correct database mismatch
          updateDoc(doc(db, 'personnel', p.id), { 
            role: 'IT personnel', 
            department: p.department || 'Academic' 
          }).catch(console.error);
          return { ...p, role: 'IT personnel' as Role };
        }
        return p;
      });

      if (sanitizedList.length > 0) {
        setPersonnelList(prev => {
          if (!isMusa) {
            // Non-admins only query themselves from Firestore.
            // If they are not in Firestore yet, they will use AuthPage setup.
            return sanitizedList;
          }
          return sanitizedList;
        });
      } else {
        if (isMusa) {
          // Seed database if completely empty to keep application state healthy
          INITIAL_PERSONNEL.forEach(async (p) => {
            try {
              await setDoc(doc(db, 'personnel', p.id), p);
            } catch (e) {
              console.error("Error seeding personnel:", e);
            }
          });
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'personnel');
    });
    return () => unsubscribe();
  }, [currentUser]);

  // 2. Sync Attendance Records in Real-time from Firestore
  useEffect(() => {
    if (!currentUser) return;

    const isMusa = currentUser.email?.toLowerCase() === 'musaadamuisa15@gmail.com';
    const recordsRef = collection(db, 'attendance_records');
    const q = isMusa 
      ? recordsRef 
      : query(recordsRef, where('personnelId', '==', currentUser.uid));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: AttendanceRecord[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as AttendanceRecord);
      });
      // Sort by date/time (most recent first)
      list.sort((a, b) => {
        const timeA = a.signInTime || a.signOutTime || '';
        const timeB = b.signInTime || b.signOutTime || '';
        return timeB.localeCompare(timeA);
      });
      setAttendanceRecords(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'attendance_records');
    });
    return () => unsubscribe();
  }, [currentUser]);

  // 3. Sync Live Activities in Real-time from Firestore
  useEffect(() => {
    if (!currentUser) return;

    const isMusa = currentUser.email?.toLowerCase() === 'musaadamuisa15@gmail.com';
    if (!isMusa) {
      setActivities([]);
      return;
    }

    const unsubscribe = onSnapshot(collection(db, 'live_activities'), (snapshot) => {
      const list: LiveActivity[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as LiveActivity);
      });
      // Sort by timestamp desc
      list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      setActivities(list.slice(0, 50));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'live_activities');
    });
    return () => unsubscribe();
  }, [currentUser]);

  // 4. Sync Center Settings/Location in Real-time from Firestore
  useEffect(() => {
    if (!currentUser) return;

    const unsubscribe = onSnapshot(doc(db, 'settings', 'center'), (docSnap) => {
      const isMusa = currentUser.email?.toLowerCase() === 'musaadamuisa15@gmail.com';
      if (docSnap.exists()) {
        const data = docSnap.data() as CenterLocation;
        if (data.allowedRadiusMeters !== 30 && isMusa) {
          const updated = { ...data, allowedRadiusMeters: 30 };
          setDoc(doc(db, 'settings', 'center'), updated)
            .catch(e => console.error("Error auto-updating center settings to 30m calibration:", e));
        } else {
          setCenterLocation(data);
        }
      } else {
        if (isMusa) {
          // Seed settings if completely empty
          setDoc(doc(db, 'settings', 'center'), DEFAULT_CENTER_LOCATION)
            .catch(e => console.error("Error seeding center settings:", e));
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings/center');
    });
    return () => unsubscribe();
  }, [currentUser]);

  // 5. Sync Leave Requests in Real-time from Firestore
  useEffect(() => {
    if (!currentUser) return;

    const isMusa = currentUser.email?.toLowerCase() === 'musaadamuisa15@gmail.com';
    const leaveRef = collection(db, 'leave_requests');
    const q = isMusa 
      ? leaveRef 
      : query(leaveRef, where('personnelId', '==', currentUser.uid));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: LeaveRequest[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as LeaveRequest);
      });
      // Sort by appliedAt desc
      list.sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
      setLeaveRequests(list);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'leave_requests');
    });
    return () => unsubscribe();
  }, [currentUser]);

  // Core Check-In Handlers using Firestore Mutations
  const handleCheckIn = async (
    personnelId: string,
    method: 'fingerprint' | 'qr' | 'manual',
    location: { lat: number; lng: number; address: string; accuracy: number; distanceMeters: number }
  ) => {
    const person = personnelList.find((p) => p.id === personnelId);
    if (!person) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const timestampISO = new Date().toISOString();
    const lateness = checkLateness(timestampISO, centerLocation.signInDeadline);

    // Check if an attendance record already exists for today
    const existingIndex = attendanceRecords.findIndex(
      (r) => r.personnelId === personnelId && r.date === todayStr
    );

    let recordId: string;
    let targetRecord: AttendanceRecord;

    if (existingIndex !== -1) {
      const existing = attendanceRecords[existingIndex];
      recordId = existing.id;
      targetRecord = {
        ...existing,
        signInTime: timestampISO,
        signInLocation: location,
        signInMethod: method,
        status: lateness.isLate ? 'Late' : 'Active',
        latenessMinutes: lateness.minutes
      };
    } else {
      recordId = `rec-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      targetRecord = {
        id: recordId,
        personnelId,
        personnelName: person.name,
        personnelRole: person.role,
        personnelAvatarColor: person.avatarColor,
        date: todayStr,
        signInTime: timestampISO,
        signOutTime: null,
        signInLocation: location,
        signOutLocation: null,
        signInMethod: method,
        signOutMethod: null,
        status: 'Active',
        latenessMinutes: lateness.minutes
      };
    }

    try {
      await setDoc(doc(db, 'attendance_records', recordId), targetRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `attendance_records/${recordId}`);
    }

    // Append to live activities
    const activityId = `act-${Date.now()}`;
    const newActivity: LiveActivity = {
      id: activityId,
      timestamp: timestampISO,
      personnelName: person.name,
      role: person.role,
      avatarColor: person.avatarColor,
      action: 'sign_in',
      method,
      locationName: `${location.address.split(',')[0]} (${location.distanceMeters <= centerLocation.allowedRadiusMeters ? 'On-site' : 'Remote'})`,
      isLate: lateness.isLate
    };

    try {
      await setDoc(doc(db, 'live_activities', activityId), newActivity);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `live_activities/${activityId}`);
    }
  };

  const handleCheckOut = async (
    personnelId: string,
    method: 'fingerprint' | 'qr' | 'manual',
    location: { lat: number; lng: number; address: string; accuracy: number; distanceMeters: number }
  ) => {
    const person = personnelList.find((p) => p.id === personnelId);
    if (!person) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const timestampISO = new Date().toISOString();

    // Find today's sign-in record
    const existingIndex = attendanceRecords.findIndex(
      (r) => r.personnelId === personnelId && r.date === todayStr
    );

    let recordId: string;
    let targetRecord: AttendanceRecord;

    if (existingIndex !== -1) {
      const originalRecord = attendanceRecords[existingIndex];
      recordId = originalRecord.id;
      const finalStatus = originalRecord.latenessMinutes > 0 ? 'Late' : 'Present';

      targetRecord = {
        ...originalRecord,
        signOutTime: timestampISO,
        signOutLocation: location,
        signOutMethod: method,
        status: finalStatus
      };
    } else {
      // Signed out without signing in - create a record
      recordId = `rec-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      targetRecord = {
        id: recordId,
        personnelId,
        personnelName: person.name,
        personnelRole: person.role,
        personnelAvatarColor: person.avatarColor,
        date: todayStr,
        signInTime: null,
        signOutTime: timestampISO,
        signInLocation: null,
        signOutLocation: location,
        signInMethod: null,
        signOutMethod: method,
        status: 'Present',
        latenessMinutes: 0
      };
    }

    try {
      await setDoc(doc(db, 'attendance_records', recordId), targetRecord);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `attendance_records/${recordId}`);
    }

    // Append to live activities
    const activityId = `act-${Date.now()}`;
    const newActivity: LiveActivity = {
      id: activityId,
      timestamp: timestampISO,
      personnelName: person.name,
      role: person.role,
      avatarColor: person.avatarColor,
      action: 'sign_out',
      method,
      locationName: `${location.address.split(',')[0]} (${location.distanceMeters <= centerLocation.allowedRadiusMeters ? 'On-site' : 'Remote'})`
    };

    try {
      await setDoc(doc(db, 'live_activities', activityId), newActivity);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `live_activities/${activityId}`);
    }
  };

  // Personnel Management
  const handleAddPersonnel = async (newPerson: Omit<Personnel, 'id' | 'qrCodeValue' | 'fingerprintRegistered' | 'avatarColor' | 'joinedDate'>) => {
    const randomColors = [
      "bg-emerald-100 text-emerald-800 border-emerald-200",
      "bg-sky-100 text-sky-800 border-sky-200",
      "bg-indigo-100 text-indigo-800 border-indigo-200",
      "bg-amber-100 text-amber-800 border-amber-200",
      "bg-rose-100 text-rose-800 border-rose-200",
      "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200",
      "bg-teal-100 text-teal-800 border-teal-200"
    ];

    const randomColor = randomColors[Math.floor(Math.random() * randomColors.length)];
    const uniqueId = `p-${Date.now()}`;
    const codeAbbreviation = newPerson.name.split(' ')[0].toUpperCase();
    const qrValue = `APEX-${newPerson.role[0]}-${codeAbbreviation}-${Math.floor(100 + Math.random() * 900)}`;

    const added: Personnel = {
      ...newPerson,
      id: uniqueId,
      qrCodeValue: qrValue,
      fingerprintRegistered: false,
      avatarColor: randomColor,
      joinedDate: new Date().toISOString().split('T')[0],
      department: newPerson.role === 'Super Admin' ? 'Admin' : 'Academic'
    };

    try {
      await setDoc(doc(db, 'personnel', uniqueId), added);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `personnel/${uniqueId}`);
    }
  };

  const handleDeletePersonnel = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'personnel', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `personnel/${id}`);
    }
  };

  const handleRegisterFingerprint = async (id: string) => {
    try {
      await updateDoc(doc(db, 'personnel', id), { fingerprintRegistered: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `personnel/${id}`);
    }
  };

  const handleGenerateQRCode = async (id: string) => {
    const person = personnelList.find((p) => p.id === id);
    if (!person) return;

    const codeAbbreviation = person.name.split(' ')[0].toUpperCase();
    const qrValue = `APEX-${person.role[0]}-${codeAbbreviation}-${Math.floor(100 + Math.random() * 900)}`;

    try {
      await updateDoc(doc(db, 'personnel', id), { qrCodeValue: qrValue });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `personnel/${id}`);
    }
  };

  // System Configurations
  const handleUpdateLocation = async (location: CenterLocation) => {
    try {
      await setDoc(doc(db, 'settings', 'center'), location);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/center');
    }
  };

  const handleApplyLeave = async (
    type: 'Casual Leave' | 'Annual Leave' | 'Medical Leave' | 'Other',
    startDate: string,
    endDate: string,
    reason: string
  ) => {
    const person = personnelList.find((p) => p.id === actingAsId);
    if (!person) return;

    const leaveId = `leave-${Date.now()}`;
    const newLeave: LeaveRequest = {
      id: leaveId,
      personnelId: person.id,
      personnelName: person.name,
      personnelRole: person.role,
      type,
      startDate,
      endDate,
      reason,
      status: 'Pending',
      appliedAt: new Date().toISOString(),
      notified: false
    };

    try {
      await setDoc(doc(db, 'leave_requests', leaveId), newLeave);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `leave_requests/${leaveId}`);
    }
  };

  const handleApproveLeave = async (id: string, comment: string) => {
    try {
      await updateDoc(doc(db, 'leave_requests', id), {
        status: 'Approved',
        adminComment: comment,
        notified: false
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${id}`);
    }
  };

  const handleBulkApproveLeaves = async (ids: string[], comment: string) => {
    try {
      const batch = writeBatch(db);
      ids.forEach((id) => {
        batch.update(doc(db, 'leave_requests', id), {
          status: 'Approved',
          adminComment: comment || 'Bulk approved by Super Admin',
          notified: false
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leave_requests/bulk-approve`);
    }
  };

  const handleRejectLeave = async (id: string, comment: string) => {
    try {
      await updateDoc(doc(db, 'leave_requests', id), {
        status: 'Rejected',
        adminComment: comment,
        notified: false
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${id}`);
    }
  };

  const handleDismissLeaveNotification = async (id: string) => {
    try {
      await updateDoc(doc(db, 'leave_requests', id), {
        notified: true
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `leave_requests/${id}`);
    }
  };

  async function handleResetDatabase() {
    try {
      const batch1 = writeBatch(db);
      
      // Clear personnel and add initial
      personnelList.forEach((p) => {
        batch1.delete(doc(db, 'personnel', p.id));
      });
      INITIAL_PERSONNEL.forEach((p) => {
        batch1.set(doc(db, 'personnel', p.id), p);
      });

      // Clear records and add initial
      attendanceRecords.forEach((r) => {
        batch1.delete(doc(db, 'attendance_records', r.id));
      });
      getInitialRecords().forEach((r) => {
        batch1.set(doc(db, 'attendance_records', r.id), r);
      });

      // Clear leave requests
      leaveRequests.forEach((req) => {
        batch1.delete(doc(db, 'leave_requests', req.id));
      });

      await batch1.commit();

      const batch2 = writeBatch(db);
      // Clear activities and add initial
      activities.forEach((a) => {
        batch2.delete(doc(db, 'live_activities', a.id));
      });
      getInitialActivities().forEach((a) => {
        batch2.set(doc(db, 'live_activities', a.id), a);
      });

      batch2.set(doc(db, 'settings', 'center'), DEFAULT_CENTER_LOCATION);
      await batch2.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'reset_database');
    }
  };



  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin" />
          <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Verifying Session...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthPage onAuthSuccess={(user) => setCurrentUser(user)} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900" id="tuition-attendance-app">
      
      {/* GLOBAL SYSTEM BAR (Professional Polish Theme) */}
      <header className="sticky top-0 z-40 h-auto min-h-20 py-3 sm:py-0 bg-white/95 backdrop-blur-md border-b border-slate-200 flex flex-col md:flex-row items-center justify-between px-8 shrink-0 gap-4">
        
        {/* Brand Header */}
        <div className="flex items-center gap-3 self-start md:self-auto">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shrink-0 shadow-md shadow-indigo-100">
            <Fingerprint className="h-5.5 w-5.5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              NAFAS-HAM <span className="text-indigo-600">SmartAttend</span>
            </h1>
            <p className="text-xs text-slate-500 uppercase tracking-widest font-semibold">
              Attendance Management System • {centerLocation.name}
            </p>
          </div>
        </div>

        {/* User Session & Control Hub */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          {currentUser?.email?.toLowerCase() === 'musaadamuisa15@gmail.com' ? (
            /* Super Admin Acting Session Switcher */
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-4 py-2 rounded-2xl shadow-xs">
              <UserCheck className="h-4.5 w-4.5 text-indigo-600 shrink-0" />
              <div className="flex flex-col text-left shrink-0">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Active Session</span>
                <select
                  value={actingAsId}
                  onChange={(e) => {
                    const targetId = e.target.value;
                    setActingAsId(targetId);
                    // Automatically switch tabs if they are on a privileged tab but are not admin
                    if (targetId !== 'super_admin' && !['terminal', 'leave', 'copilot'].includes(activeTab)) {
                      setActiveTab('terminal');
                    }
                  }}
                  className="bg-transparent font-semibold text-xs text-slate-800 outline-none pr-6 cursor-pointer"
                >
                  <option value="super_admin">🔐 Super Admin (All Privileges)</option>
                  {personnelList.map((p) => (
                    <option key={p.id} value={p.id}>
                      👤 {p.name} ({p.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            /* Regular Personnel Profile Pill */
            <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 px-4 py-2 rounded-2xl shadow-xs">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs ${loggedInPersonnel?.avatarColor || 'bg-indigo-100 text-indigo-800 border-indigo-200 border'}`}>
                {loggedInPersonnel?.name?.slice(0, 2).toUpperCase() || '??'}
              </div>
              <div className="flex flex-col text-left">
                <span className="text-[9px] font-bold text-indigo-600 uppercase tracking-wider">{loggedInPersonnel?.role || 'Staff Member'}</span>
                <span className="text-xs font-bold text-slate-800">{loggedInPersonnel?.name || currentUser?.email}</span>
              </div>
            </div>
          )}

          {/* Secure Log Out Button */}
          <button
            onClick={() => signOut(auth)}
            className="py-2 px-3.5 bg-rose-50 hover:bg-rose-100 border border-rose-100 text-rose-600 font-bold text-xs rounded-2xl flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>

        {/* Dynamic Live Clock */}
        <div className="text-right hidden lg:block">
          <div className="text-2xl font-mono font-medium text-slate-900" id="clock">
            {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
          </div>
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {currentTime.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
          </div>
        </div>
      </header>

      {/* VIEW SELECTION SHELF */}
      <nav className="bg-white border-b border-slate-200 px-4 sm:px-8 py-2 sticky top-20 z-30 shadow-sm" id="view-selection-shelf">
        {/* Mobile Dropdown View */}
        <div className="sm:hidden relative w-full">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-left flex items-center justify-between text-xs font-semibold text-slate-800 shadow-sm hover:border-slate-300 transition-all focus:ring-2 focus:ring-indigo-500/20"
          >
            <div className="flex items-center gap-2.5">
              {(() => {
                const tabs = [
                  { id: 'terminal', label: 'Check-In Terminal', icon: Fingerprint },
                  { id: 'dashboard', label: 'Live Dashboard', icon: Activity },
                  { id: 'directory', label: 'Personnel Passes', icon: Users },
                  { id: 'records', label: 'Attendance Registers', icon: Calendar },
                  { id: 'leave', label: 'Leave Manager', icon: FileText },
                  { id: 'copilot', label: 'AI Co-Pilot', icon: Sparkles },
                  { id: 'settings', label: 'System Settings', icon: Sliders }
                ].filter(tab => actingAsId === 'super_admin' || ['terminal', 'leave', 'copilot'].includes(tab.id));
                const currentTab = tabs.find(t => t.id === activeTab) || tabs[0];
                const Icon = currentTab.icon;
                return (
                  <>
                    <div className="p-1 rounded bg-indigo-50 text-indigo-600">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span>{currentTab.label}</span>
                  </>
                );
              })()}
            </div>
            <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${isMobileMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          {isMobileMenuOpen && (
            <>
              {/* Click outside overlay */}
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setIsMobileMenuOpen(false)} 
              />
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden divide-y divide-slate-100 animate-fade-in">
                {[
                  { id: 'terminal', label: 'Check-In Terminal', icon: Fingerprint },
                  { id: 'dashboard', label: 'Live Dashboard', icon: Activity },
                  { id: 'directory', label: 'Personnel Passes', icon: Users },
                  { id: 'records', label: 'Attendance Registers', icon: Calendar },
                  { id: 'leave', label: 'Leave Manager', icon: FileText },
                  { id: 'copilot', label: 'AI Co-Pilot', icon: Sparkles },
                  { id: 'settings', label: 'System Settings', icon: Sliders }
                ].filter(tab => actingAsId === 'super_admin' || ['terminal', 'leave', 'copilot'].includes(tab.id)).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id as any);
                        setIsMobileMenuOpen(false);
                      }}
                      className={`w-full py-3 px-4 text-left text-xs font-semibold flex items-center gap-2.5 transition-all ${
                        isActive
                          ? 'bg-indigo-50/50 text-indigo-600 font-bold'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                      <span className="flex-1">{tab.label}</span>
                      {isActive && (
                        <div className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Desktop View Selection Tabs */}
        <div className="hidden sm:flex gap-1.5 overflow-x-auto scrollbar-thin">
          {[
            { id: 'terminal', label: 'Check-In Terminal', shortLabel: 'Terminal', icon: Fingerprint },
            { id: 'dashboard', label: 'Live Dashboard', shortLabel: 'Dashboard', icon: Activity },
            { id: 'directory', label: 'Personnel Passes', shortLabel: 'Passes', icon: Users },
            { id: 'records', label: 'Attendance Registers', shortLabel: 'Registers', icon: Calendar },
            { id: 'leave', label: 'Leave Manager', shortLabel: 'Leaves', icon: FileText },
            { id: 'copilot', label: 'AI Co-Pilot', shortLabel: 'AI Co-Pilot', icon: Sparkles },
            { id: 'settings', label: 'System Settings', shortLabel: 'Settings', icon: Sliders }
          ].filter(tab => actingAsId === 'super_admin' || ['terminal', 'leave', 'copilot'].includes(tab.id)).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-2.5 px-4 rounded-lg font-semibold text-xs flex items-center gap-2 transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden md:inline">{tab.label}</span>
                <span className="inline md:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* CORE FRAMEWORK STAGE */}
      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full flex flex-col gap-8">
        
        {/* DYNAMIC LEAVE NOTIFICATIONS BANNER FOR LOGGED IN PERSONNEL */}
        {actingAsId !== 'super_admin' && (
          (() => {
            const unnotified = leaveRequests.filter(
              (r) => r.personnelId === actingAsId && r.status !== 'Pending' && !r.notified
            );
            if (unnotified.length === 0) return null;
            return (
              <div className="flex flex-col gap-3 animate-pulse-short" id="notification-banner-container">
                {unnotified.map((req) => (
                  <div 
                    key={req.id} 
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left shadow-md ${
                      req.status === 'Approved' 
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900' 
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-xl shrink-0 ${req.status === 'Approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        {req.status === 'Approved' ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider">Leave Application Review</p>
                        <p className="text-xs font-semibold mt-0.5">
                          Your leave request ({req.type}) for <span className="font-bold underline">{req.startDate} to {req.endDate}</span> has been <span className="font-extrabold uppercase">{req.status}</span> by Super Admin.
                        </p>
                        {req.adminComment && (
                          <p className="text-[11px] opacity-90 mt-1 font-mono bg-white/40 px-2 py-1 rounded-md inline-block">
                            Admin Comment: "{req.adminComment}"
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDismissLeaveNotification(req.id)}
                      className={`py-1.5 px-3 rounded-xl text-[10px] font-bold self-start sm:self-center transition-all cursor-pointer ${
                        req.status === 'Approved' 
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs' 
                          : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                      }`}
                    >
                      Acknowledge & Dismiss
                    </button>
                  </div>
                ))}
              </div>
            );
          })()
        )}

        {/* TAB 1: ATTENDANCE CHECK-IN KIOSK TERMINAL */}
        {activeTab === 'terminal' && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div className="border-l-4 border-indigo-600 pl-4">
              <h2 className="text-base font-bold text-slate-800">Check-In & Out Terminal</h2>
              <p className="text-xs text-slate-400 mt-1">Personnel scan fingerprint biometric pattern or place QR card pass to record sign-ins/outs.</p>
            </div>
            
            <CheckInKiosk
              personnelList={personnelList}
              centerLocation={centerLocation}
              onCheckIn={handleCheckIn}
              onCheckOut={handleCheckOut}
              onCalibrateCenter={(lat, lng) => {
                setCenterLocation({ ...centerLocation, latitude: lat, longitude: lng });
              }}
              currentUserId={actingAsId === 'super_admin' ? '' : actingAsId}
            />
          </div>
        )}

        {/* TAB 2: LIVE ADMINISTRATIVE DASHBOARD */}
        {activeTab === 'dashboard' && actingAsId === 'super_admin' && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div className="border-l-4 border-indigo-600 pl-4">
              <h2 className="text-base font-bold text-slate-800">Administrative Live Feed</h2>
              <p className="text-xs text-slate-400 mt-1 font-medium">Overview of today's attendance metrics, metrics summaries, and chronological logs.</p>
            </div>

            {/* Statistics Row */}
            <StatsGrid personnelList={personnelList} recordsList={attendanceRecords} />

            {/* STAFF QUICK ACCESS QR CODE CARD */}
            {(() => {
              const currentPersonnel = personnelList.find(p => p.id === actingAsId);
              if (!currentPersonnel) return null;
              return (
                <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex flex-col md:flex-row items-center gap-6">
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 flex flex-col items-center shrink-0 w-full sm:w-auto">
                    <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-2xs mb-2">
                      <QRCodeSVG
                        id={`dashboard-qr-svg-${currentPersonnel.id}`}
                        value={currentPersonnel.qrCodeValue}
                        size={110}
                        level={"M"}
                        includeMargin={false}
                      />
                    </div>
                    <span className="font-mono text-[9px] text-slate-500 font-semibold uppercase tracking-wider">Badge ID: {currentPersonnel.qrCodeValue}</span>
                  </div>
                  <div className="flex-1 text-left">
                    <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-2 py-1 rounded-md">My Daily Access Pass</span>
                    <h3 className="text-sm font-bold text-slate-800 mt-2.5">Instant Check-In QR Pass</h3>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-xl font-semibold">
                      This is your dynamic biometric access card. Scan this QR Code on your mobile phone or print it out to instantly sign in and sign out at the <span className="font-bold text-indigo-600">Check-In & Out Terminal</span> daily.
                    </p>
                    
                    <div className="flex flex-wrap gap-2 mt-4">
                      <button
                        onClick={() => handleGenerateQRCode(currentPersonnel.id)}
                        className="py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Regenerate Pass
                      </button>
                      <button
                        onClick={() => {
                          const svgElement = document.getElementById(`dashboard-qr-svg-${currentPersonnel.id}`);
                          if (!svgElement) return;
                          const svgString = new XMLSerializer().serializeToString(svgElement);
                          const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
                          const blobURL = URL.createObjectURL(svgBlob);
                          const image = new Image();
                          image.onload = () => {
                            const canvas = document.createElement('canvas');
                            canvas.width = 250;
                            canvas.height = 250;
                            const context = canvas.getContext('2d');
                            if (context) {
                              context.fillStyle = '#FFFFFF';
                              context.fillRect(0, 0, 250, 250);
                              context.drawImage(image, 25, 25, 200, 200);
                              const png = canvas.toDataURL('image/png');
                              const downloadLink = document.createElement('a');
                              downloadLink.href = png;
                              downloadLink.download = `${currentPersonnel.name.replace(/\s+/g, '_')}_QR_Pass.png`;
                              document.body.appendChild(downloadLink);
                              downloadLink.click();
                              document.body.removeChild(downloadLink);
                            }
                          };
                          image.src = blobURL;
                        }}
                        className="py-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PNG Pass
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* REAL-TIME STAFF PENDING APPLICATIONS (SUPER ADMIN DECISION CONTROL) */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex flex-col gap-5 text-left animate-fade-in" id="dashboard-pending-applications-card">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                    </span>
                    <h3 className="font-bold text-slate-800 text-sm">Staff Pending Applications</h3>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 font-medium">Real-time leave, casual leave, and duty exemption requests awaiting approval.</p>
                </div>
                <div className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-100 px-3 py-1.5 rounded-xl">
                  <FileText className="h-4 w-4 text-indigo-600" />
                  <span className="text-[11px] font-bold text-indigo-700">
                    {leaveRequests.filter(r => r.status === 'Pending').length} Pending Requests
                  </span>
                </div>
              </div>

              {leaveRequests.filter(r => r.status === 'Pending').length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-8 px-6 bg-slate-50/50 rounded-2xl border border-slate-100 border-dashed">
                  <CheckCircle2 className="h-9 w-9 text-indigo-500 mb-2" />
                  <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">All Applications Sorted</p>
                  <p className="text-[11px] text-slate-400 max-w-sm mt-1 font-medium">
                    There are no pending staff leave requests. Everything is processed and up to date!
                  </p>
                </div>
              ) : (() => {
                const pendingRequests = leaveRequests.filter(r => r.status === 'Pending');
                const isAllSelected = pendingRequests.length > 0 && pendingRequests.every(r => selectedDashboardIds.includes(r.id));
                const handleSelectAllToggle = () => {
                  if (isAllSelected) {
                    setSelectedDashboardIds([]);
                  } else {
                    setSelectedDashboardIds(pendingRequests.map(r => r.id));
                  }
                };

                return (
                  <div className="flex flex-col gap-4">
                    {/* Bulk Actions Header Bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-indigo-50/50 border border-indigo-100/60 p-3 rounded-xl">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="dashboard-bulk-select-all"
                          checked={isAllSelected}
                          onChange={handleSelectAllToggle}
                          className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                        />
                        <label htmlFor="dashboard-bulk-select-all" className="text-xs font-bold text-slate-700 cursor-pointer select-none">
                          Select All Pending ({pendingRequests.length})
                        </label>
                      </div>

                      {selectedDashboardIds.length > 0 && (
                        <div className="flex items-center gap-3 flex-wrap">
                          <input
                            type="text"
                            value={dashboardBulkComment}
                            onChange={(e) => setDashboardBulkComment(e.target.value)}
                            placeholder="Approval comment for all (optional)"
                            className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-700 w-44 sm:w-56"
                          />
                          <button
                            onClick={async () => {
                              await handleBulkApproveLeaves(selectedDashboardIds, dashboardBulkComment);
                              setSelectedDashboardIds([]);
                              setDashboardBulkComment('');
                            }}
                            className="py-1 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 shadow-sm cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            Bulk Approve ({selectedDashboardIds.length})
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-4 divide-y divide-slate-100">
                      {pendingRequests.map((req, idx) => {
                        const comment = dashboardComments[req.id] || '';
                        return (
                          <div key={req.id} className={`flex flex-col xl:flex-row xl:items-start justify-between gap-4 text-left ${idx > 0 ? 'pt-4' : ''}`}>
                            <div className="flex gap-3 flex-1 items-start">
                              <div className="flex items-center justify-center shrink-0 pt-2.5">
                                <input
                                  type="checkbox"
                                  checked={selectedDashboardIds.includes(req.id)}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedDashboardIds([...selectedDashboardIds, req.id]);
                                    } else {
                                      setSelectedDashboardIds(selectedDashboardIds.filter(id => id !== req.id));
                                    }
                                  }}
                                  className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                                />
                              </div>
                              <div className="h-9 w-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs shrink-0 text-slate-700">
                                {req.personnelName.split(' ').map(n => n[0]).join('')}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="text-xs font-bold text-slate-800">{req.personnelName}</h4>
                                  <span className="text-[9px] bg-slate-50 text-slate-500 border border-slate-200 px-1.5 py-0.5 rounded font-mono font-medium">
                                    {req.personnelRole}
                                  </span>
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                                    req.type === 'Casual Leave' ? 'bg-amber-50 text-amber-700 border border-amber-100' :
                                    req.type === 'Annual Leave' ? 'bg-indigo-50 text-indigo-700 border border-indigo-100' :
                                    req.type === 'Medical Leave' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                                    'bg-slate-50 text-slate-700 border border-slate-100'
                                  }`}>
                                    {req.type}
                                  </span>
                                </div>

                                <p className="text-[11px] text-slate-600 mt-1.5 font-semibold flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                                  {req.startDate} to {req.endDate}
                                </p>

                                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 mt-2 text-[11px] text-slate-500 italic max-w-2xl leading-relaxed">
                                  "{req.reason}"
                                </div>
                              </div>
                            </div>

                            {/* Actions block with Comment Input */}
                            <div className="flex flex-col gap-2.5 min-w-[240px] xl:w-72 shrink-0 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                              <div className="flex flex-col gap-1">
                                <label className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Decision Comment (Optional)</label>
                                <input
                                  type="text"
                                  value={comment}
                                  onChange={(e) => setDashboardComments({ ...dashboardComments, [req.id]: e.target.value })}
                                  placeholder="e.g. Approved. Cover provided."
                                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 outline-none bg-white focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-700"
                                />
                              </div>

                              <div className="flex gap-2">
                                <button
                                  onClick={() => {
                                    handleRejectLeave(req.id, comment);
                                    setDashboardComments(prev => {
                                      const copy = { ...prev };
                                      delete copy[req.id];
                                      return copy;
                                    });
                                    setSelectedDashboardIds(prev => prev.filter(id => id !== req.id));
                                  }}
                                  className="flex-1 py-1.5 px-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                  Reject
                                </button>
                                <button
                                  onClick={() => {
                                    handleApproveLeave(req.id, comment);
                                    setDashboardComments(prev => {
                                      const copy = { ...prev };
                                      delete copy[req.id];
                                      return copy;
                                    });
                                    setSelectedDashboardIds(prev => prev.filter(id => id !== req.id));
                                  }}
                                  className="flex-1 py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                                >
                                  <Check className="h-3 w-3" />
                                  Approve
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Live Ticker log */}
              <div className="lg:col-span-5 flex flex-col">
                <LiveFeed activities={activities} />
              </div>

              {/* Quick Visual Maps / Attendance overview summary card */}
              <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex flex-col justify-between">
                <div>
                  <h3 className="font-semibold text-slate-800 text-sm">Attendance Summary Statistics</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Statistical distributions of attendance methods</p>
                </div>

                <div className="grid grid-cols-3 gap-4 my-8 text-center">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Fingerprints Used</span>
                    <span className="text-xl font-bold text-indigo-600">
                      {attendanceRecords.filter((r) => r.signInMethod === 'fingerprint' || r.signOutMethod === 'fingerprint').length}
                    </span>
                    <span className="text-[9px] text-slate-400">Times matched</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">QR Cards Scanned</span>
                    <span className="text-xl font-bold text-slate-700">
                      {attendanceRecords.filter((r) => r.signInMethod === 'qr' || r.signOutMethod === 'qr').length}
                    </span>
                    <span className="text-[9px] text-slate-400">Badges verified</span>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Lateness Minutes</span>
                    <span className="text-xl font-bold text-rose-600">
                      {attendanceRecords.reduce((acc, curr) => acc + (curr.latenessMinutes || 0), 0)} min
                    </span>
                    <span className="text-[9px] text-slate-400">Cumulative delay</span>
                  </div>
                </div>

                <div className="p-4 bg-indigo-50/55 rounded-xl border border-indigo-100 flex items-center gap-3">
                  <Shield className="h-5 w-5 text-indigo-600 shrink-0" />
                  <div className="text-xs text-indigo-950">
                    <p className="font-semibold">Security Framework Active</p>
                    <p className="text-indigo-700/80 leading-relaxed mt-0.5 text-[11px]">
                      GPS coordinates and fingerprint minutiae tokens are verified against security policies at the moment of gate validation. No credentials can be logged without active location handshakes.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PERSONNEL MANAGER DIRECTORY */}
        {activeTab === 'directory' && actingAsId === 'super_admin' && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div className="border-l-4 border-indigo-600 pl-4">
              <h2 className="text-base font-bold text-slate-800">Personnel passes & Directory</h2>
              <p className="text-xs text-slate-400 mt-1">Register tuition center tutors or administrators, generate high-contrast printable QR badge passes, and configure fingerprint templates.</p>
            </div>

            <PersonnelTab
              personnelList={personnelList}
              onAddPersonnel={handleAddPersonnel}
              onDeletePersonnel={handleDeletePersonnel}
              onRegisterFingerprint={handleRegisterFingerprint}
              onGenerateQRCode={handleGenerateQRCode}
              isSuperAdmin={actingAsId === 'super_admin'}
              currentUserId={actingAsId === 'super_admin' ? '' : actingAsId}
            />
          </div>
        )}

        {/* TAB 4: HISTORICAL ATTENDANCE RECORDS */}
        {activeTab === 'records' && actingAsId === 'super_admin' && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div className="border-l-4 border-indigo-600 pl-4">
              <h2 className="text-base font-bold text-slate-800">Attendance Register Logs</h2>
              <p className="text-xs text-slate-400 mt-1">Audit historic records of sign-ins and sign-outs with detailed real-time GPS telemetry verification.</p>
            </div>

            <RecordsTab 
              records={attendanceRecords} 
              centerLocation={centerLocation} 
              isSuperAdmin={actingAsId === 'super_admin'}
              personnelList={personnelList}
              currentUserId={actingAsId === 'super_admin' ? '' : actingAsId}
            />
          </div>
        )}

        {/* TAB: LEAVE MANAGER */}
        {activeTab === 'leave' && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div className="border-l-4 border-indigo-600 pl-4">
              <h2 className="text-base font-bold text-slate-800">Leave & Casual Leave Manager</h2>
              <p className="text-xs text-slate-400 mt-1 font-medium">Apply for leave, casual leave, or review pending team leaves as Super Admin.</p>
            </div>

            <LeaveTab
              currentPersonnel={personnelList.find(p => p.id === actingAsId) || null}
              isSuperAdmin={actingAsId === 'super_admin'}
              personnelList={personnelList}
              leaveRequests={leaveRequests}
              onApplyLeave={handleApplyLeave}
              onApproveLeave={handleApproveLeave}
              onRejectLeave={handleRejectLeave}
              onBulkApproveLeaves={handleBulkApproveLeaves}
            />
          </div>
        )}

        {/* TAB: AI CO-PILOT */}
        {activeTab === 'copilot' && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div className="border-l-4 border-indigo-600 pl-4">
              <h2 className="text-base font-bold text-slate-800">AI Operational Co-Pilot & Insights</h2>
              <p className="text-xs text-slate-400 mt-1">Initiate instant Operational Audits or converse with your real-time data database Co-Pilot.</p>
            </div>

            <AICopilotTab
              personnelList={personnelList}
              attendanceRecords={attendanceRecords}
              leaveRequests={leaveRequests}
              centerLocation={centerLocation}
              isSuperAdmin={actingAsId === 'super_admin'}
            />
          </div>
        )}

        {/* TAB 5: SYSTEM CONFIGURATION SETTINGS */}
        {activeTab === 'settings' && (
          <div className="flex flex-col gap-6 animate-fade-in">
            <div className="border-l-4 border-indigo-600 pl-4">
              <h2 className="text-base font-bold text-slate-800">System Parameters Settings</h2>
              <p className="text-xs text-slate-400 mt-1">Configure campus coordinates, geofence radius allowances, lateness thresholds, and database sandboxes.</p>
            </div>

            {actingAsId === 'super_admin' ? (
              <SettingsTab
                centerLocation={centerLocation}
                onUpdateLocation={handleUpdateLocation}
                onResetDatabase={handleResetDatabase}
              />
            ) : (
              <div className="bg-white p-12 rounded-3xl border border-slate-200 shadow-xs text-center max-w-xl mx-auto flex flex-col items-center justify-center">
                <Shield className="h-14 w-14 text-indigo-600 mb-4" />
                <h3 className="font-bold text-slate-800 text-sm">Privileged Mode Required</h3>
                <p className="text-xs text-slate-400 max-w-sm mt-1.5 leading-relaxed">
                  Only the Super Admin is authorized to configure geographic settings, modify coordinates, or perform full system database resandboxing.
                </p>
                <div className="mt-6 flex items-center gap-1 bg-slate-50 border border-slate-100 py-1.5 px-3 rounded-xl">
                  <span className="text-[10px] font-mono text-slate-500 font-semibold">Active Session: {personnelList.find(p => p.id === actingAsId)?.name || actingAsId}</span>
                </div>
              </div>
            )}
          </div>
        )}

      </main>

      {/* Bottom Status Bar (Professional Polish Theme) */}
      <footer className="h-14 sm:h-12 bg-slate-900 text-white flex flex-col sm:flex-row items-center justify-between px-8 py-3 sm:py-0 text-[11px] font-medium shrink-0 gap-3">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 sm:gap-6">
          <div className="flex items-center gap-2 text-xs font-bold">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
            SYSTEM ONLINE
          </div>
          <div className="text-slate-400 font-mono text-[10px]">STATION ID: TSC-774-DTC</div>
          <div className="text-slate-400 font-mono text-[10px]">
            LAT: {centerLocation.latitude.toFixed(4)}° N | LONG: {centerLocation.longitude.toFixed(4)}° E
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-slate-400 text-[10px]">
            TOTAL TODAY: <span className="text-white font-bold">{attendanceRecords.length} PERSONS</span>
          </div>
          <div className="w-px h-3 bg-slate-700 hidden sm:block"></div>
          <div className="text-slate-400 text-[10px]">v2.4.1 STABLE</div>
        </div>
      </footer>

    </div>
  );
}
