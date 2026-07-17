import { useState, useEffect, useRef } from 'react';
import { Personnel, CenterLocation } from '../types';
import { getDistanceMeters, formatTimeString, checkLateness, getReverseGeocode } from '../utils';
import { Fingerprint, QrCode, MapPin, Compass, AlertTriangle, CheckCircle, RefreshCw, X, ShieldAlert, Camera, CameraOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Html5Qrcode } from 'html5-qrcode';

interface CheckInKioskProps {
  personnelList: Personnel[];
  centerLocation: CenterLocation;
  onCheckIn: (
    personnelId: string,
    method: 'fingerprint' | 'qr' | 'manual',
    location: { lat: number; lng: number; address: string; accuracy: number; distanceMeters: number }
  ) => void;
  onCheckOut: (
    personnelId: string,
    method: 'fingerprint' | 'qr' | 'manual',
    location: { lat: number; lng: number; address: string; accuracy: number; distanceMeters: number }
  ) => void;
  onCalibrateCenter: (lat: number, lng: number) => void;
  currentUserId?: string;
}

export default function CheckInKiosk({
  personnelList,
  centerLocation,
  onCheckIn,
  onCheckOut,
  onCalibrateCenter,
  currentUserId
}: CheckInKioskProps) {
  const [selectedPersonnel, setSelectedPersonnel] = useState<Personnel | null>(null);
  const [verifyMethod, setVerifyMethod] = useState<'fingerprint' | 'qr'>('fingerprint');
  
  // Geolocation states
  const [geoCoords, setGeoCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [geoAddress, setGeoAddress] = useState<string>('Detecting location...');
  const [distance, setDistance] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Biometric scanning state
  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'matched' | 'failed'>('idle');
  const [scanProgress, setScanProgress] = useState(0);
  const [scanMessage, setScanMessage] = useState('Place your finger on the sensor');

  // QR scanning state
  const [qrInput, setQrInput] = useState('');
  const [qrScanState, setQrScanState] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
  const [qrScanMessage, setQrScanMessage] = useState('Hold your QR code in front of the scanner');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);

  // Global success modal
  const [successModal, setSuccessModal] = useState<{
    show: boolean;
    personnelName: string;
    action: 'Sign In' | 'Sign Out';
    time: string;
    isLate: boolean;
    distance: number;
    address: string;
    avatarColor: string;
    role: string;
  } | null>(null);

  // Trigger geolocation on mount
  useEffect(() => {
    detectLocation();
  }, []);

  // Auto-select the personnel profile if logged in user is a regular staff member
  useEffect(() => {
    if (currentUserId) {
      const match = personnelList.find(p => p.id === currentUserId);
      if (match) {
        setSelectedPersonnel(match);
      }
    }
  }, [currentUserId, personnelList]);

  // Sync distance whenever coordinates or center changes
  useEffect(() => {
    if (geoCoords) {
      const dist = getDistanceMeters(
        geoCoords.lat,
        geoCoords.lng,
        centerLocation.latitude,
        centerLocation.longitude
      );
      setDistance(dist);
    }
  }, [geoCoords, centerLocation]);

  // Handle toggling camera scan tab
  useEffect(() => {
    if (verifyMethod === 'qr') {
      setIsCameraActive(true);
      setCameraError(null);
    } else {
      setIsCameraActive(false);
    }
  }, [verifyMethod]);

  // Handle actual camera initialization and teardown
  useEffect(() => {
    let isActive = true;

    if (verifyMethod !== 'qr' || !isCameraActive) {
      if (html5QrCodeRef.current) {
        const qr = html5QrCodeRef.current;
        html5QrCodeRef.current = null;
        if (qr.isScanning) {
          qr.stop().catch(err => console.warn("Stop scanner warning:", err));
        }
      }
      return;
    }

    // Initialize html5-qrcode
    setQrScanState('scanning');
    setQrScanMessage('Initializing webcam sensor...');
    setCameraError(null);

    const html5QrCode = new Html5Qrcode("qr-reader-container");
    html5QrCodeRef.current = html5QrCode;

    // Wait slightly to make sure the container element exists in the DOM
    const timer = setTimeout(() => {
      if (!isActive || !isCameraActive || verifyMethod !== 'qr') return;

      html5QrCode.start(
        { facingMode: "environment" },
        {
          fps: 15,
          qrbox: (width, height) => {
            const size = Math.min(width, height) * 0.75;
            return { width: size, height: size };
          }
        },
        (decodedText) => {
          if (isActive) {
            handleRealQRScan(decodedText);
          }
        },
        (errorMessage) => {
          // Silent verbose scanner updates
        }
      ).then(() => {
        if (isActive) {
          setQrScanMessage('Camera scanner is running. Align your badge in the window.');
        }
      }).catch((err) => {
        console.error("Camera start failed:", err);
        if (isActive) {
          setCameraError(err.message || 'Could not access camera.');
          setQrScanState('error');
          setQrScanMessage('Camera permission denied or camera resource busy.');
          setIsCameraActive(false);
        }
      });
    }, 300);

    return () => {
      isActive = false;
      clearTimeout(timer);
      if (html5QrCodeRef.current) {
        const qr = html5QrCodeRef.current;
        html5QrCodeRef.current = null;
        if (qr.isScanning) {
          qr.stop().catch(err => console.warn("Cleanup stop scanner warning:", err));
        }
      }
    };
  }, [verifyMethod, isCameraActive]);

  const detectLocation = () => {
    setIsLocating(true);
    setGeoError(null);
    setGeoAddress('Detecting location coordinates...');

    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      setIsLocating(false);
      // Fallback coordinates close to default center to simulate successfully
      const fallbackLat = centerLocation.latitude + (Math.random() - 0.5) * 0.0005;
      const fallbackLng = centerLocation.longitude + (Math.random() - 0.5) * 0.0005;
      setGeoCoords({ lat: fallbackLat, lng: fallbackLng, accuracy: 10 });
      setGeoAddress('Apex Campus (Simulated Location - GPS Unavailable)');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const acc = Math.round(position.coords.accuracy);
        
        setGeoCoords({ lat, lng, accuracy: acc });
        setIsLocating(false);

        // Fetch address
        const address = await getReverseGeocode(lat, lng);
        setGeoAddress(address);
      },
      (error) => {
        console.warn('Geolocation error:', error);
        setGeoError('GPS signal weak. Using fallback coordinates.');
        setIsLocating(false);
        // Fallback to exactly center location so they can test easily
        setGeoCoords({
          lat: centerLocation.latitude,
          lng: centerLocation.longitude,
          accuracy: 15
        });
        setGeoAddress('Apex Campus Center (GPS Fallback)');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Play a beautiful synthesized tone using Web Audio API!
  const playBeep = (type: 'success' | 'fail' | 'scan') => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      
      if (type === 'success') {
        // High double beep
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(600, ctx.currentTime);
        osc1.frequency.setValueAtTime(800, ctx.currentTime + 0.1);
        
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
        
        osc1.connect(gain);
        gain.connect(ctx.destination);
        osc1.start();
        osc1.stop(ctx.currentTime + 0.25);
      } else if (type === 'fail') {
        // Flat buzz
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } else if (type === 'scan') {
        // Quick high blip
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1200, ctx.currentTime);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.05);
      }
    } catch (e) {
      // Audio context may be blocked before interaction, ignore
    }
  };

  // Calibrate center button helper
  const handleCalibrate = () => {
    if (geoCoords) {
      onCalibrateCenter(geoCoords.lat, geoCoords.lng);
      playBeep('success');
    }
  };

  // Simulate fingerprint scanning
  const handleFingerprintScan = () => {
    if (!selectedPersonnel) {
      playBeep('fail');
      alert("Please select a personnel first.");
      return;
    }

    if (!selectedPersonnel.fingerprintRegistered) {
      setScanState('failed');
      setScanMessage(`No fingerprint template found for ${selectedPersonnel.name}. Register it in the Directory tab.`);
      playBeep('fail');
      return;
    }

    setScanState('scanning');
    setScanProgress(0);
    setScanMessage('Initializing capacitive scanner...');
    playBeep('scan');

    const interval = setInterval(() => {
      setScanProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setScanState('matched');
          setScanMessage('Biometric fingerprint matched! Verification successful.');
          playBeep('success');
          return 100;
        }
        
        const next = prev + 10;
        if (next === 30) setScanMessage('Reading epidermal ridge patterns...');
        if (next === 60) setScanMessage('Analyzing minutiae point maps...');
        if (next === 85) setScanMessage('Generating cryptographic verification token...');
        return next;
      });
    }, 180);
  };

  // Live QR Code scanning from webcam
  const handleRealQRScan = (scannedValue: string) => {
    playBeep('scan');
    const match = personnelList.find(p => p.qrCodeValue === scannedValue);
    if (match) {
      setQrScanState('success');
      setSelectedPersonnel(match);
      setQrScanMessage(`Live Scan Matched: ${match.name}`);
      playBeep('success');
      setIsCameraActive(false); // Pause camera after successful match
    } else {
      setQrScanState('error');
      setQrScanMessage(`Unrecognized Badge ID: "${scannedValue}". Please try again.`);
      playBeep('fail');
    }
  };

  // Simulate QR Code scanning
  const handleQRScan = (scannedValue: string) => {
    setQrScanState('scanning');
    setQrScanMessage('Aligning QR markers...');
    playBeep('scan');

    setTimeout(() => {
      const match = personnelList.find(p => p.qrCodeValue === scannedValue);
      if (match) {
        setQrScanState('success');
        setSelectedPersonnel(match);
        setQrScanMessage(`QR Matched: ${match.name}`);
        playBeep('success');
      } else {
        setQrScanState('error');
        setQrScanMessage('Unknown QR code format. Please try again.');
        playBeep('fail');
      }
    }, 1200);
  };

  const executeAction = (action: 'Sign In' | 'Sign Out') => {
    if (!selectedPersonnel) return;
    
    // Fallback location values if GPS not fully loaded
    const lat = geoCoords?.lat ?? centerLocation.latitude;
    const lng = geoCoords?.lng ?? centerLocation.longitude;
    const accuracy = geoCoords?.accuracy ?? 10;
    const dist = distance ?? 0;
    const address = geoAddress || "Campus Vicinity";

    const locationObj = { lat, lng, address, accuracy, distanceMeters: dist };
    const methodUsed = verifyMethod;

    if (action === 'Sign In') {
      onCheckIn(selectedPersonnel.id, methodUsed, locationObj);
      const lateness = checkLateness(new Date().toISOString(), centerLocation.signInDeadline);
      
      setSuccessModal({
        show: true,
        personnelName: selectedPersonnel.name,
        action: 'Sign In',
        time: formatTimeString(new Date().toISOString()),
        isLate: lateness.isLate,
        distance: dist,
        address,
        avatarColor: selectedPersonnel.avatarColor,
        role: selectedPersonnel.role
      });
    } else {
      onCheckOut(selectedPersonnel.id, methodUsed, locationObj);
      setSuccessModal({
        show: true,
        personnelName: selectedPersonnel.name,
        action: 'Sign Out',
        time: formatTimeString(new Date().toISOString()),
        isLate: false,
        distance: dist,
        address,
        avatarColor: selectedPersonnel.avatarColor,
        role: selectedPersonnel.role
      });
    }

    // Reset kiosk scan states
    setScanState('idle');
    setScanProgress(0);
    setScanMessage('Place your finger on the sensor');
    setQrScanState('idle');
    setQrScanMessage('Hold your QR code in front of the scanner');
    setQrInput('');
  };

  const closeSuccessModal = () => {
    setSuccessModal(null);
    setSelectedPersonnel(null);
  };

  const isGeofenceOk = distance !== null && distance <= centerLocation.allowedRadiusMeters;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="attendance-kiosk-root">
      
      {/* LEFT: Quick Control & Setup */}
      <div className="lg:col-span-5 flex flex-col gap-6">
        
        {/* Step 1: Geolocation Check Card */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                <Compass className="h-5 w-5 animate-spin-slow" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-800 text-sm">Real-time Location</h3>
                <p className="text-xs text-slate-400">Verifying on-site credentials</p>
              </div>
            </div>
            <button
              onClick={detectLocation}
              disabled={isLocating}
              className="p-1.5 rounded-md hover:bg-slate-50 border border-slate-100 text-slate-500 hover:text-slate-800 transition-colors disabled:opacity-50"
              title="Refresh GPS Position"
            >
              <RefreshCw className={`h-4 w-4 ${isLocating ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <MapPin className={`h-5 w-5 mt-0.5 shrink-0 ${isGeofenceOk ? 'text-emerald-500' : 'text-amber-500'}`} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Current Coordinates</p>
                {geoCoords ? (
                  <p className="font-mono text-xs text-slate-700 mt-0.5">
                    {geoCoords.lat.toFixed(5)}° N, {geoCoords.lng.toFixed(5)}° E <span className="text-slate-400 font-sans">(±{geoCoords.accuracy}m accuracy)</span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 mt-0.5">Awaiting coordinates...</p>
                )}
                <p className="text-xs text-slate-600 mt-1 truncate font-sans">{geoAddress}</p>
              </div>
            </div>

            <div className="h-px bg-slate-200" />

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Distance to Center:</span>
              {distance !== null ? (
                <span className={`font-semibold ${isGeofenceOk ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {distance} meters ({isGeofenceOk ? 'On-site' : 'Off-site/Remote'})
                </span>
              ) : (
                <span className="text-slate-400">Calculating...</span>
              )}
            </div>
          </div>

          {/* Calibrate GPS assistance */}
          <div className="flex flex-col gap-2">
            {!isGeofenceOk && geoCoords && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                <div className="text-xs text-amber-800">
                  <p className="font-semibold">Simulating / Testing Off-Site?</p>
                  <p className="mt-0.5 leading-relaxed">
                    You are outside the {centerLocation.allowedRadiusMeters}m allowance. Click below to calibrate the Center location directly to your browser's current position so you can verify <strong>On-Site</strong> status.
                  </p>
                </div>
              </div>
            )}
            {geoCoords && (
              <button
                onClick={handleCalibrate}
                className="w-full py-2 px-3 border border-indigo-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-indigo-700 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
              >
                <Compass className="h-3.5 w-3.5" />
                Set Current Location as Tuition Center
              </button>
            )}
          </div>
        </div>

        {/* Step 2: Select Personnel Profile */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4">
          <div>
            <h3 className="font-semibold text-slate-800 text-sm">Personnel Profile</h3>
            <p className="text-xs text-slate-400">Identify who is checking in/out</p>
          </div>

          <div className="flex flex-col gap-3">
            <label className="text-xs font-semibold text-slate-500">
              {currentUserId ? "Your Active Profile" : "Choose Personnel"}
            </label>
            <div className="grid grid-cols-1 gap-2 max-h-[220px] overflow-y-auto pr-1">
              {personnelList
                .filter(p => !currentUserId || p.id === currentUserId)
                .map((person) => {
                  const isSelected = selectedPersonnel?.id === person.id;
                  return (
                    <button
                      key={person.id}
                      onClick={() => {
                        if (currentUserId) return; // Prevent clicking if locked
                        setSelectedPersonnel(person);
                        // Reset check actions
                        setScanState('idle');
                        setScanProgress(0);
                      }}
                    className={`p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/50 shadow-sm'
                        : 'border-slate-200 bg-slate-50/30 hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`h-8 w-8 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${person.avatarColor}`}>
                        {person.name.split(' ').map(n => n[0]).join('')}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-800">{person.name}</p>
                        <p className="text-[10px] text-slate-400">{person.role}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {person.fingerprintRegistered ? (
                        <span className="p-1 rounded bg-emerald-50 text-emerald-600" title="Fingerprint template registered">
                          <Fingerprint className="h-3 w-3" />
                        </span>
                      ) : (
                        <span className="p-1 rounded bg-slate-100 text-slate-400" title="No fingerprint registered">
                          <Fingerprint className="h-3 w-3" />
                        </span>
                      )}
                      <span className="p-1 rounded bg-slate-100 text-slate-600" title="QR Code enabled">
                        <QrCode className="h-3 w-3" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

      </div>

      {/* RIGHT: Biometric and QR scan actions terminal */}
      <div className="lg:col-span-7 flex flex-col">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex-1 flex flex-col overflow-hidden">
          
          {/* Method Toggles */}
          <div className="flex border-b border-slate-200 p-2">
            <button
              onClick={() => {
                setVerifyMethod('fingerprint');
                setScanState('idle');
              }}
              className={`flex-1 py-3 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-all ${
                verifyMethod === 'fingerprint'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Fingerprint className="h-4 w-4" />
              Fingerprint Terminal
            </button>
            <button
              onClick={() => {
                setVerifyMethod('qr');
                setQrScanState('idle');
              }}
              className={`flex-1 py-3 px-4 rounded-xl font-semibold text-xs flex items-center justify-center gap-2 transition-all ${
                verifyMethod === 'qr'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <QrCode className="h-4 w-4" />
              QR Code Scanner
            </button>
          </div>

          {/* Terminal Box Body */}
          <div className="flex-1 p-8 flex flex-col items-center justify-center min-h-[420px]">
            {verifyMethod === 'fingerprint' ? (
              /* FINGERPRINT TERMINAL SCREEN */
              <div className="flex flex-col items-center max-w-sm w-full text-center">
                
                {/* Visual Scanner Pad */}
                <div className="relative mb-6">
                  {/* Outer scan pulse circles */}
                  <AnimatePresence>
                    {scanState === 'scanning' && (
                      <>
                        <motion.div
                          initial={{ scale: 0.8, opacity: 0.5 }}
                          animate={{ scale: 1.5, opacity: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut" }}
                          className="absolute inset-0 rounded-full bg-indigo-500/30"
                        />
                        <motion.div
                          initial={{ scale: 0.8, opacity: 0.5 }}
                          animate={{ scale: 1.9, opacity: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut", delay: 0.5 }}
                          className="absolute inset-0 rounded-full bg-indigo-500/20"
                        />
                      </>
                    )}
                  </AnimatePresence>

                  {/* The fingerprint button reader pad */}
                  <button
                    onMouseDown={handleFingerprintScan}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      handleFingerprintScan();
                    }}
                    disabled={scanState === 'scanning'}
                    className={`relative z-10 w-32 h-32 rounded-full border-4 flex items-center justify-center transition-all duration-300 cursor-pointer outline-none focus:outline-none ${
                      scanState === 'idle'
                        ? 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300 hover:text-indigo-600 active:scale-95'
                        : scanState === 'scanning'
                        ? 'bg-indigo-900 border-indigo-400 text-cyan-400 shadow-[0_0_20px_rgba(99,102,241,0.5)]'
                        : scanState === 'matched'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-600 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                        : 'bg-rose-50 border-rose-500 text-rose-600'
                    }`}
                  >
                    <Fingerprint className={`w-16 h-16 ${scanState === 'scanning' ? 'animate-pulse' : ''}`} />
                    
                    {/* Horizontal laser scan-line overlay */}
                    {scanState === 'scanning' && (
                      <motion.div
                        initial={{ top: '10%' }}
                        animate={{ top: '80%' }}
                        transition={{ duration: 1, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
                        className="absolute left-[5%] right-[5%] h-0.5 bg-cyan-400 shadow-[0_0_8px_cyan]"
                      />
                    )}
                  </button>
                </div>

                {/* Scan Status Texts */}
                <div className="mb-6 w-full">
                  <h4 className={`text-base font-bold uppercase tracking-wider ${
                    scanState === 'matched' ? 'text-emerald-600' : scanState === 'failed' ? 'text-rose-600' : 'text-slate-800'
                  }`}>
                    {scanState === 'idle' && "Ready to Scan"}
                    {scanState === 'scanning' && "Biometric Verification..."}
                    {scanState === 'matched' && "Access Approved"}
                    {scanState === 'failed' && "Verification Refused"}
                  </h4>
                  <p className="text-xs text-slate-400 font-mono mt-1 min-h-[32px] px-4 leading-relaxed">
                    {scanMessage}
                  </p>
                </div>

                {/* Progress Bar */}
                {scanState === 'scanning' && (
                  <div className="w-48 h-1.5 bg-slate-100 rounded-full overflow-hidden mb-6">
                    <motion.div
                      className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                      initial={{ width: 0 }}
                      animate={{ width: `${scanProgress}%` }}
                      transition={{ duration: 0.1 }}
                    />
                  </div>
                )}

                {/* Instruction help banner */}
                {scanState === 'idle' && (
                  <div className="text-[11px] text-slate-400 bg-slate-50 border border-slate-100 py-1.5 px-3 rounded-full">
                    {selectedPersonnel 
                      ? "Click or touch above to simulate holding finger on scanner" 
                      : "Please choose a personnel profile from the left first"}
                  </div>
                )}

                {/* Action buttons once Matched successfully */}
                {scanState === 'matched' && selectedPersonnel && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex gap-3 w-full"
                  >
                    <button
                      onClick={() => executeAction('Sign In')}
                      className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-100 transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <CheckCircle className="h-4 w-4" />
                      SIGN IN
                    </button>
                    <button
                      onClick={() => executeAction('Sign Out')}
                      className="flex-1 py-4 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 shadow-sm transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <X className="h-4 w-4" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </div>
            ) : (
              /* QR CODE SCANNER SCREEN */
              <div className="flex flex-col items-center max-w-sm w-full text-center">
                
                {/* Stylized QR Camera Viewfinder Frame */}
                <div className="relative w-56 h-56 border-2 border-indigo-200 bg-slate-950 rounded-2xl flex items-center justify-center overflow-hidden mb-4 shadow-inner">
                  
                  {/* Camera scan brackets */}
                  <div className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-indigo-400 z-10" />
                  <div className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-indigo-400 z-10" />
                  <div className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-indigo-400 z-10" />
                  <div className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-indigo-400 z-10" />

                  {isCameraActive ? (
                    <div id="qr-reader-container" className="absolute inset-0 w-full h-full [&_video]:object-cover [&_video]:w-full [&_video]:h-full" />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-4">
                      {qrScanState === 'success' && selectedPersonnel ? (
                        <motion.div
                          initial={{ scale: 0.8 }}
                          animate={{ scale: 1 }}
                          className="flex flex-col items-center"
                        >
                          <CheckCircle className="h-12 w-12 text-emerald-500 mb-2" />
                          <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                            Code Authenticated
                          </span>
                        </motion.div>
                      ) : qrScanState === 'error' ? (
                        <div className="flex flex-col items-center">
                          <ShieldAlert className="h-12 w-12 text-rose-500 mb-2" />
                          <span className="text-xs font-semibold text-rose-600">Scan Failed</span>
                        </div>
                      ) : (
                        <>
                          <QrCode className="h-14 w-14 text-slate-600 mb-1" />
                          <span className="text-[11px] text-slate-500 font-medium">Camera standby</span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Scanning beam */}
                  {isCameraActive && qrScanState === 'scanning' && (
                    <motion.div
                      initial={{ top: '10%' }}
                      animate={{ top: '90%' }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute left-0 right-0 h-0.5 bg-red-500 shadow-[0_0_8px_rgba(239,68,68,1)] z-10"
                    />
                  )}
                </div>

                {/* Camera Scanner Activator/Toggle Button */}
                <button
                  onClick={() => {
                    setIsCameraActive(prev => !prev);
                    if (!isCameraActive) {
                      setQrScanState('scanning');
                    }
                  }}
                  className={`mb-6 py-2 px-4 rounded-xl text-xs font-bold flex items-center gap-2 border shadow-sm transition-all duration-200 active:scale-95 ${
                    isCameraActive
                      ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100/50'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-600 hover:bg-indigo-100/50'
                  }`}
                >
                  {isCameraActive ? (
                    <>
                      <CameraOff className="h-4 w-4" />
                      Turn Off Camera
                    </>
                  ) : (
                    <>
                      <Camera className="h-4 w-4" />
                      Turn On Camera Scanner
                    </>
                  )}
                </button>

                {/* Scan Status Texts */}
                <div className="mb-6 w-full">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                    QR Scan Monitor
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 min-h-[32px] leading-relaxed px-4">
                    {qrScanMessage}
                  </p>
                </div>

                {/* Instant QR Simulation Action Keys */}
                <div className="w-full flex flex-col gap-2.5 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider text-left">
                    Simulator: Quick Scan Badges
                  </span>
                  
                  <div className="grid grid-cols-2 gap-1.5 max-h-[110px] overflow-y-auto pr-1">
                    {personnelList.map((person) => (
                      <button
                        key={person.id}
                        onClick={() => handleQRScan(person.qrCodeValue)}
                        className="py-1.5 px-2 bg-white hover:bg-slate-100 border border-slate-100 text-[10px] text-slate-700 rounded-lg text-left truncate font-mono flex items-center gap-1 transition-all"
                      >
                        <QrCode className="h-2.5 w-2.5 text-slate-400 shrink-0" />
                        {person.name.split(' ')[0]}'s Badge
                      </button>
                    ))}
                  </div>

                  {/* Manual Code Input Option */}
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="text"
                      placeholder="Or enter Badge ID manually..."
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      className="flex-1 text-[11px] font-mono px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white placeholder-slate-400 focus:ring-1 focus:ring-indigo-500 outline-none"
                    />
                    <button
                      onClick={() => handleQRScan(qrInput)}
                      className="py-1.5 px-3 bg-slate-900 hover:bg-slate-800 text-white text-[11px] rounded-lg font-bold transition-all"
                    >
                      Verify
                    </button>
                  </div>
                </div>

                {/* QR Checked Action Trigger */}
                {qrScanState === 'success' && selectedPersonnel && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex gap-3 w-full mt-6"
                  >
                    <button
                      onClick={() => executeAction('Sign In')}
                      className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-100 transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <CheckCircle className="h-4 w-4" />
                      SIGN IN
                    </button>
                    <button
                      onClick={() => executeAction('Sign Out')}
                      className="flex-1 py-4 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 shadow-sm transition-all active:scale-95 flex items-center justify-center gap-2"
                    >
                      <X className="h-4 w-4" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RETAIL SUCCESS ANIMATION OVERLAY */}
      <AnimatePresence>
        {successModal?.show && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl relative border border-slate-100 flex flex-col items-center text-center"
            >
              {/* Top status header */}
              <div className="absolute top-4 right-4">
                <button
                  onClick={closeSuccessModal}
                  className="p-1.5 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-700 transition-all"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Verified Big Circle */}
              <div className="relative mb-6">
                <div className="w-20 h-20 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center border border-emerald-100">
                  <CheckCircle className="h-10 w-10 animate-bounce" />
                </div>
              </div>

              {/* Title feedback */}
              <h3 className="text-xl font-bold text-slate-800">
                Attendance Logged!
              </h3>
              <p className="text-xs font-semibold uppercase tracking-widest mt-1 text-slate-400">
                Tuition Center Register Gate
              </p>

              {/* Checked profile details */}
              <div className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-5 my-6 flex flex-col gap-3">
                
                <div className="flex items-center gap-3">
                  <div className={`h-11 w-11 rounded-full border flex items-center justify-center font-bold text-sm shrink-0 ${successModal.avatarColor}`}>
                    {successModal.personnelName.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-bold text-slate-800">{successModal.personnelName}</p>
                    <p className="text-xs text-slate-400 font-medium">{successModal.role}</p>
                  </div>
                </div>

                <div className="h-px bg-slate-200/60" />

                <div className="grid grid-cols-2 gap-3 text-xs text-left">
                  <div>
                    <span className="text-slate-400 font-medium block">Timestamp:</span>
                    <span className="font-mono font-bold text-slate-700 text-[13px]">{successModal.time}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block">Gate Status:</span>
                    <span className={`font-bold inline-flex items-center gap-1 ${
                      successModal.action === 'Sign In' ? 'text-indigo-600' : 'text-slate-700'
                    }`}>
                      {successModal.action === 'Sign In' ? 'Signed In' : 'Signed Out'}
                    </span>
                  </div>
                </div>

                <div className="h-px bg-slate-200/60" />

                <div className="grid grid-cols-2 gap-3 text-xs text-left">
                  <div>
                    <span className="text-slate-400 font-medium block">Lateness State:</span>
                    {successModal.isLate ? (
                      <span className="font-bold text-rose-600 inline-flex items-center gap-0.5">
                        <AlertTriangle className="h-3 w-3 shrink-0" /> Late Sign-in
                      </span>
                    ) : (
                      <span className="font-bold text-emerald-600">On Time</span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium block">Site Location:</span>
                    <span className={`font-bold ${successModal.distance <= centerLocation.allowedRadiusMeters ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {successModal.distance <= centerLocation.allowedRadiusMeters ? 'On-site' : 'Remote'} ({successModal.distance}m)
                    </span>
                  </div>
                </div>

                <div className="h-px bg-slate-200/60" />

                <div className="text-left">
                  <span className="text-slate-400 font-medium block text-xs">GPS Address Verified:</span>
                  <p className="text-[10px] text-slate-500 font-sans leading-relaxed mt-0.5 truncate">{successModal.address}</p>
                </div>
              </div>

              {/* Thank you note */}
              <p className="text-xs text-slate-500 italic">
                {successModal.action === 'Sign In' 
                  ? `"Welcome ${successModal.personnelName}, ${successModal.role} have a nice day."`
                  : `"Great effort! Have a delightful evening and safe travels."`}
              </p>

              {/* Action close button */}
              <button
                onClick={closeSuccessModal}
                className="w-full mt-6 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-semibold text-xs transition-all"
              >
                Done & Return to Terminal
              </button>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
