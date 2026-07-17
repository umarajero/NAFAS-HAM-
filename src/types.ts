export type Role = 
  | 'Super Admin'
  | 'Assessor'
  | 'Facilitator/Trainer'
  | 'Safeguard Officer'
  | 'Store Officer'
  | 'Finance Officer'
  | 'Secretary'
  | 'IT personnel'
  | 'Other'
  | 'Tutor'
  | 'Administrator'
  | 'Support Staff';

export interface Personnel {
  id: string;
  name: string;
  role: Role;
  email: string;
  phone: string;
  qrCodeValue: string; // Unique string for QR check-in
  fingerprintRegistered: boolean;
  avatarColor: string; // Tailind bg class
  joinedDate: string;
  department?: string;
}

export interface AttendanceRecord {
  id: string;
  personnelId: string;
  personnelName: string;
  personnelRole: Role;
  personnelAvatarColor: string;
  date: string; // YYYY-MM-DD
  signInTime: string | null; // ISO string
  signOutTime: string | null; // ISO string
  signInLocation: {
    lat: number;
    lng: number;
    address?: string;
    accuracy?: number;
    distanceMeters?: number;
  } | null;
  signOutLocation: {
    lat: number;
    lng: number;
    address?: string;
    accuracy?: number;
    distanceMeters?: number;
  } | null;
  signInMethod: 'fingerprint' | 'qr' | 'manual' | null;
  signOutMethod: 'fingerprint' | 'qr' | 'manual' | null;
  status: 'Present' | 'Late' | 'Absent' | 'Active'; // Active = Signed In, Not Signed Out
  latenessMinutes: number; // 0 if on time or signed out on time
}

export interface CenterLocation {
  name: string;
  latitude: number;
  longitude: number;
  allowedRadiusMeters: number; // standard geo-fence radius
  signInDeadline: string; // "HH:MM" e.g., "08:30"
}

export interface LiveActivity {
  id: string;
  timestamp: string; // ISO string
  personnelName: string;
  role: Role;
  avatarColor: string;
  action: 'sign_in' | 'sign_out';
  method: 'fingerprint' | 'qr' | 'manual';
  locationName: string;
  isLate?: boolean;
}

export interface LeaveRequest {
  id: string;
  personnelId: string;
  personnelName: string;
  personnelRole: Role;
  type: 'Casual Leave' | 'Annual Leave' | 'Medical Leave' | 'Other';
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  appliedAt: string; // ISO string
  adminComment?: string;
  notified?: boolean; // track if user is notified of status change
}

