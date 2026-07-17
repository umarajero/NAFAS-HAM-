import React, { useState } from 'react';
import { CenterLocation } from '../types';
import { Compass, Clock, MapPin, RefreshCw, Sliders, Check, RotateCcw, AlertTriangle } from 'lucide-react';
import { motion } from 'motion/react';

interface SettingsTabProps {
  centerLocation: CenterLocation;
  onUpdateLocation: (location: CenterLocation) => void;
  onResetDatabase: () => void;
}

export default function SettingsTab({
  centerLocation,
  onUpdateLocation,
  onResetDatabase
}: SettingsTabProps) {
  const [name, setName] = useState(centerLocation.name);
  const [lat, setLat] = useState(centerLocation.latitude);
  const [lng, setLng] = useState(centerLocation.longitude);
  const [radius, setRadius] = useState(centerLocation.allowedRadiusMeters);
  const [deadline, setDeadline] = useState(centerLocation.signInDeadline);

  const [saved, setSaved] = useState(false);
  const [isCalibrating, setIsCalibrating] = useState(false);

  // Synchronize component state with parent's updated configuration (e.g. from real-time database loads)
  React.useEffect(() => {
    setName(centerLocation.name);
    setLat(centerLocation.latitude);
    setLng(centerLocation.longitude);
    setRadius(centerLocation.allowedRadiusMeters);
    setDeadline(centerLocation.signInDeadline);
  }, [centerLocation]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateLocation({
      name,
      latitude: Number(lat),
      longitude: Number(lng),
      allowedRadiusMeters: Number(radius),
      signInDeadline: deadline
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleCalibrateHere = () => {
    setIsCalibrating(true);
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by this browser.");
      setIsCalibrating(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude);
        setLng(position.coords.longitude);
        setIsCalibrating(false);
        alert(`Calibrated center successfully to your coordinates: ${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}!`);
      },
      (error) => {
        alert("Unable to retrieve coordinates. Ensure browser location settings are enabled.");
        setIsCalibrating(false);
      },
      { enableHighAccuracy: true }
    );
  };

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-3xl p-8 border border-slate-200 shadow-sm" id="settings-tab-root">
      
      <div className="flex items-center gap-2.5 mb-6">
        <div className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-100">
          <Sliders className="h-5 w-5" />
        </div>
        <div>
          <h3 className="font-bold text-slate-800 text-sm">Center & Geofence Configurations</h3>
          <p className="text-xs text-slate-400">Configure geolocation coordinates, lateness timelines, and test sandbox resets</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-6">
        
        {/* Campus Parameters */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Tuition Center Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-700"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Center Latitude</label>
            <input
              type="number"
              step="any"
              required
              value={lat}
              onChange={(e) => setLat(Number(e.target.value))}
              className="px-3.5 py-2.5 font-mono text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-700"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Center Longitude</label>
            <input
              type="number"
              step="any"
              required
              value={lng}
              onChange={(e) => setLng(Number(e.target.value))}
              className="px-3.5 py-2.5 font-mono text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-700"
            />
          </div>
        </div>

        {/* GPS Quick Calibration tool */}
        <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Compass className="h-5 w-5 text-indigo-600 mt-0.5 shrink-0" />
            <div className="text-xs text-indigo-900">
              <p className="font-semibold">Auto-Calibrate Center Location</p>
              <p className="mt-0.5 leading-relaxed text-indigo-700/80">
                Instantly center the latitude and longitude parameters to your browser's physical device position to test proximity checks flawlessly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCalibrateHere}
            disabled={isCalibrating}
            className="py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-indigo-100 shrink-0 flex items-center justify-center gap-1"
          >
            <RefreshCw className={`h-3 w-3 ${isCalibrating ? 'animate-spin' : ''}`} />
            Calibrate to Here
          </button>
        </div>

        {/* Geofence and timing */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> Geofence Allowance (Meters)
            </label>
            <select
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-700"
            >
              <option value={30}>Calibrated (30 meters)</option>
              <option value={50}>Strict (50 meters)</option>
              <option value={100}>Standard (100 meters)</option>
              <option value={200}>Balanced (200 meters)</option>
              <option value={500}>Spacious (500 meters)</option>
              <option value={2000}>Extensive (2000 meters)</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> Sign-In Morning Deadline
            </label>
            <input
              type="time"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="px-3.5 py-2.5 font-mono text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-700"
            />
          </div>
        </div>

        {/* Form action */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[10px] text-slate-400 font-mono">Parameters are stored in browser memory</span>
          <button
            type="submit"
            className="py-3 px-6 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-indigo-100 flex items-center gap-1.5"
          >
            {saved ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                Config Saved!
              </>
            ) : (
              "Save Parameters"
            )}
          </button>
        </div>

      </form>

      {/* Danger sandbox reset panel */}
      <div className="mt-8 pt-8 border-t border-slate-200">
        <div className="p-4 bg-rose-50/50 rounded-2xl border border-rose-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-rose-500 mt-0.5 shrink-0" />
            <div className="text-xs text-rose-900">
              <p className="font-semibold">Reset Kiosk Registry Sandbox</p>
              <p className="mt-0.5 leading-relaxed text-rose-700/80">
                Restore defaults: clears all attendance history and custom personnel logs and sets them back to our standard initial templates.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (confirm("Are you sure you want to restore initial database defaults? All current check-in records will be wiped.")) {
                onResetDatabase();
                alert("Database sandbox reset successfully!");
              }
            }}
            className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl transition-all shrink-0 flex items-center justify-center gap-1"
          >
            <RotateCcw className="h-3 w-3" />
            Restore Factory Defaults
          </button>
        </div>
      </div>

    </div>
  );
}
