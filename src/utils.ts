// Haversine formula to calculate distance between two coordinates in meters
export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth's radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c); // returns distance in meters
}

export function formatTimeString(isoString: string | null): string {
  if (!isoString) return '--:--';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
}

export function formatShortTime(isoString: string | null): string {
  if (!isoString) return '--:--';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDateString(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

// Check if a time is late compared to a deadline "HH:MM"
export function checkLateness(isoString: string, deadline: string): { isLate: boolean; minutes: number } {
  const checkTime = new Date(isoString);
  const [deadlineHour, deadlineMinute] = deadline.split(':').map(Number);
  
  const deadlineTime = new Date(checkTime);
  deadlineTime.setHours(deadlineHour, deadlineMinute, 0, 0);

  if (checkTime.getTime() > deadlineTime.getTime()) {
    const diffMs = checkTime.getTime() - deadlineTime.getTime();
    const minutes = Math.floor(diffMs / 60000);
    return { isLate: minutes > 0, minutes };
  }

  return { isLate: false, minutes: 0 };
}

// Generate human-friendly reverse geocoding approximation using open Nominatim (async or quick client mock if it fails)
export async function getReverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'TuitionCenterAttendanceSystem/1.0'
        }
      }
    );
    if (!response.ok) throw new Error();
    const data = await response.json();
    return data.display_name || `${lat.toFixed(5)}° N, ${lng.toFixed(5)}° E`;
  } catch {
    return `Zone near ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }
}
