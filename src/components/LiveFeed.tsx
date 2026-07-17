import { LiveActivity } from '../types';
import { formatShortTime } from '../utils';
import { Fingerprint, QrCode, MapPin, Keyboard, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LiveFeedProps {
  activities: LiveActivity[];
}

export default function LiveFeed({ activities }: LiveFeedProps) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4" id="live-feed-root">
      <div>
        <h3 className="font-semibold text-slate-800 text-sm">Real-time Kiosk Activity</h3>
        <p className="text-xs text-slate-400">Live feed of personnel entry/exit</p>
      </div>

      <div className="flex-1 min-h-[300px] max-h-[460px] overflow-y-auto pr-1 flex flex-col gap-3">
        <AnimatePresence initial={false}>
          {activities.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <p className="text-xs text-slate-400">No activity recorded today yet.</p>
            </div>
          ) : (
            activities.map((activity, index) => {
              const isSignIn = activity.action === 'sign_in';
              const isLate = activity.isLate;

              return (
                <motion.div
                  key={activity.id}
                  initial={{ opacity: 0, x: -20, height: 0 }}
                  animate={{ opacity: 1, x: 0, height: 'auto' }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.35, type: "spring" }}
                  className={`p-3.5 rounded-xl border flex items-start gap-3 transition-all ${
                    isSignIn 
                      ? 'border-indigo-50/50 bg-indigo-50/10' 
                      : 'border-slate-100 bg-slate-50/20'
                  }`}
                >
                  {/* Circle profile acronym */}
                  <div className={`h-9 w-9 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${activity.avatarColor}`}>
                    {activity.personnelName.split(' ').map(n => n[0]).join('')}
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {activity.personnelName}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 font-semibold shrink-0">
                        {formatShortTime(activity.timestamp)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        isSignIn
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {isSignIn ? 'Signed In' : 'Signed Out'}
                      </span>

                      {isSignIn && isLate && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 inline-flex items-center gap-0.5">
                          <AlertCircle className="h-2.5 w-2.5 shrink-0" /> Late
                        </span>
                      )}

                      <span className="text-[10px] text-slate-400 truncate">• {activity.role}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 mt-1">
                      <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate">{activity.locationName}</span>
                    </div>
                  </div>

                  {/* Icon of Method */}
                  <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100 text-slate-500 shrink-0 self-center">
                    {activity.method === 'fingerprint' && <Fingerprint className="h-3.5 w-3.5 text-indigo-600" />}
                    {activity.method === 'qr' && <QrCode className="h-3.5 w-3.5 text-slate-700" />}
                    {activity.method === 'manual' && <Keyboard className="h-3.5 w-3.5 text-slate-500" />}
                  </div>
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
