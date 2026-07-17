import { Personnel, AttendanceRecord, CenterLocation, LiveActivity } from './types';

export const DEFAULT_CENTER_LOCATION: CenterLocation = {
  name: "Apex Tuition Center (Main Campus)",
  latitude: 51.5074, // Default London, but will provide dynamic update option
  longitude: -0.1278,
  allowedRadiusMeters: 30, // 30m calibration allowance
  signInDeadline: "08:30" // 8:30 AM
};

export const INITIAL_PERSONNEL: Personnel[] = [
  {
    id: "p_admin",
    name: "Musa Adamu Isa",
    role: "Super Admin",
    email: "musaadamuisa15@gmail.com",
    phone: "+234 803 000 0000",
    qrCodeValue: "APEX-SA-MUSA-001",
    fingerprintRegistered: true,
    avatarColor: "bg-purple-100 text-purple-800 border-purple-200",
    joinedDate: "2026-07-14",
    department: "Admin"
  }
];

export const getInitialRecords = (): AttendanceRecord[] => {
  return [];
};

export const getInitialActivities = (): LiveActivity[] => {
  return [];
};
