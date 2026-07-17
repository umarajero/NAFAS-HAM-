import { useState, useRef, useEffect } from 'react';
import { Personnel, AttendanceRecord, LeaveRequest, CenterLocation } from '../types';
import { 
  Sparkles, 
  Send, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle, 
  Bot, 
  User, 
  Loader2, 
  Activity, 
  FileCheck, 
  TrendingUp, 
  ShieldAlert,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AICopilotTabProps {
  personnelList: Personnel[];
  attendanceRecords: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  centerLocation: CenterLocation;
  isSuperAdmin: boolean;
}

interface AuditData {
  healthScore: number;
  summary: string;
  activeRate: number;
  latenessInsights: Array<{
    personnelName: string;
    frequency: number;
    insight: string;
  }>;
  leaveConflicts: string[];
  actionableRecommendations: string[];
}

interface ChatMessage {
  sender: 'user' | 'ai';
  text: string;
  timestamp: Date;
}

export default function AICopilotTab({
  personnelList,
  attendanceRecords,
  leaveRequests,
  centerLocation,
  isSuperAdmin
}: AICopilotTabProps) {
  // Audit States
  const [audit, setAudit] = useState<AuditData | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditStep, setAuditStep] = useState('');
  const [auditError, setAuditError] = useState<string | null>(null);

  // Chat States
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: 'ai',
      text: "Hello Musa, I am your NAFAS-HAM SmartAttend AI Co-Pilot. I have full real-time context of today's attendance logs, leave schedules, and personnel registry. Ask me anything about center operations or run an audit above!",
      timestamp: new Date()
    }
  ]);
  const [isSending, setIsSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const runAudit = async () => {
    setIsAuditing(true);
    setAuditError(null);
    setAudit(null);

    const steps = [
      'Accessing NAFAS-HAM SmartAttend personnel database...',
      'Mapping geographical geofence coordinates...',
      'Auditing historic lateness matrices...',
      'Reconciling active leave overlap logs...',
      'Generating operational intelligence report...'
    ];

    let stepIdx = 0;
    setAuditStep(steps[0]);
    const interval = setInterval(() => {
      if (stepIdx < steps.length - 1) {
        stepIdx++;
        setAuditStep(steps[stepIdx]);
      }
    }, 1200);

    try {
      const response = await fetch('/api/ai/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personnelList,
          attendanceRecords,
          leaveRequests,
          centerLocation
        })
      });

      clearInterval(interval);

      if (!response.ok) {
        throw new Error('Audit API returned an error status.');
      }

      const data = await response.json();
      setAudit(data);
    } catch (err: any) {
      clearInterval(interval);
      setAuditError('Failed to run operational audit. Please make sure the Gemini API key is configured correctly in Secrets.');
    } finally {
      setIsAuditing(false);
    }
  };

  const sendMessage = async (customPrompt?: string) => {
    const textToSend = customPrompt || chatInput;
    if (!textToSend.trim() || isSending) return;

    const userMsg: ChatMessage = {
      sender: 'user',
      text: textToSend,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMsg]);
    if (!customPrompt) setChatInput('');
    setIsSending(true);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToSend,
          personnelList,
          attendanceRecords,
          leaveRequests,
          centerLocation
        })
      });

      if (!response.ok) {
        throw new Error('Chat API returned an error.');
      }

      const data = await response.json();
      setMessages(prev => [...prev, {
        sender: 'ai',
        text: data.text || 'Co-Pilot experienced a connectivity drop.',
        timestamp: new Date()
      }]);
    } catch (err: any) {
      setMessages(prev => [...prev, {
        sender: 'ai',
        text: 'The AI assistant is temporarily offline. Please verify that your GEMINI_API_KEY is active and valid.',
        timestamp: new Date()
      }]);
    } finally {
      setIsSending(false);
    }
  };

  const suggestedQuestions = isSuperAdmin ? [
    "Who was late this week?",
    "Summarize pending leave applications",
    "Identify coverage issues on weekends",
    "Analyze the attendance method patterns"
  ] : [
    "What is my attendance status?",
    "Show my leave history",
    "Am I on-site or off-site?",
    "How can I register my fingerprint?"
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 text-left" id="ai-copilot-root">
      {/* LEFT COLUMN: Operations Audit Dashboard (7 cols) */}
      <div className="lg:col-span-7 flex flex-col gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-6">
          <div className="flex justify-between items-start border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Tuition Center Operational Audit</h3>
              <p className="text-xs text-slate-400 mt-0.5">Let AI scan the active registry, clock logs, and coordinates to identify efficiency gains.</p>
            </div>
            <button
              onClick={runAudit}
              disabled={isAuditing}
              className="py-2 px-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-xs cursor-pointer shrink-0"
            >
              {isAuditing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {isAuditing ? 'Auditing...' : 'Run Audit'}
            </button>
          </div>

          {/* LOADING STATE WITH STEP STATEMENTS */}
          {isAuditing && (
            <div className="flex flex-col items-center justify-center py-16 px-6 bg-indigo-50/30 rounded-2xl border border-indigo-100 border-dashed animate-pulse-short">
              <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin mb-3" />
              <p className="text-xs font-bold text-indigo-950 uppercase tracking-wider">AI Operations Analysis Active</p>
              <p className="text-[11px] text-indigo-600 mt-1.5 font-medium italic">{auditStep}</p>
            </div>
          )}

          {/* AUDIT RESULTS DISPLAY */}
          {audit && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-6"
            >
              {/* TOP BANNER: Score & Summary */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-slate-50 p-4.5 rounded-xl border border-slate-100">
                <div className="md:col-span-3 flex flex-col items-center justify-center text-center">
                  <div className={`w-18 h-18 rounded-full border-4 flex items-center justify-center font-extrabold text-lg shadow-sm ${
                    audit.healthScore >= 80 
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-700' 
                      : audit.healthScore >= 50 
                      ? 'border-amber-500 bg-amber-50 text-amber-700' 
                      : 'border-rose-500 bg-rose-50 text-rose-700'
                  }`}>
                    {audit.healthScore}/100
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-wider">Operations Score</span>
                </div>
                <div className="md:col-span-9 text-left">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Executive Summary</span>
                  <p className="text-xs text-slate-700 mt-1 leading-relaxed font-medium">"{audit.summary}"</p>
                </div>
              </div>

              {/* COVERAGE SPEEDOMETER */}
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-xs font-bold">
                  <span className="text-slate-500 uppercase tracking-wider text-[10px]">Staff Coverage Rate Today</span>
                  <span className="text-indigo-600">{audit.activeRate.toFixed(0)}%</span>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-indigo-600 h-full transition-all duration-1000" style={{ width: `${Math.min(100, Math.max(0, audit.activeRate))}%` }} />
                </div>
              </div>

              {/* SYSTEM INSIGHTS SECTIONS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Lateness pattern analyses */}
                <div className="flex flex-col gap-3">
                  <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Activity className="h-3.5 w-3.5 text-rose-500" />
                    Lateness Matrix Audit
                  </h4>
                  <div className="flex flex-col gap-2">
                    {audit.latenessInsights.length === 0 ? (
                      <div className="text-[11px] text-slate-500 italic p-3 bg-slate-50 rounded-lg">No chronic lateness detected in audit. Punctuality matches center protocols.</div>
                    ) : (
                      audit.latenessInsights.map((insight, idx) => (
                        <div key={idx} className="bg-rose-50/50 border border-rose-100 rounded-lg p-2.5 text-left">
                          <div className="flex items-center justify-between font-bold text-xs">
                            <span className="text-slate-800">{insight.personnelName}</span>
                            <span className="text-rose-600 text-[10px] bg-rose-50 px-1.5 py-0.5 rounded font-mono">{insight.frequency}x Late</span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{insight.insight}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Scheduling / Leave Overlaps */}
                <div className="flex flex-col gap-3">
                  <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <FileCheck className="h-3.5 w-3.5 text-amber-500" />
                    Leave Coverage Analysis
                  </h4>
                  <div className="flex flex-col gap-2">
                    {audit.leaveConflicts.length === 0 ? (
                      <div className="text-[11px] text-emerald-600 font-medium italic p-3 bg-emerald-50/30 border border-emerald-100 rounded-lg flex items-center gap-1.5">
                        <CheckCircle className="h-3.5 w-3.5" />
                        Staff roster shows zero overlapping resource conflicts.
                      </div>
                    ) : (
                      audit.leaveConflicts.map((conflict, idx) => (
                        <div key={idx} className="bg-amber-50/50 border border-amber-100 rounded-lg p-2.5 flex gap-2 items-start text-[11px] text-amber-900 leading-relaxed">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{conflict}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* ACTIONABLE ADVICE */}
              <div className="bg-indigo-50/40 border border-indigo-100 rounded-xl p-4 flex flex-col gap-2.5">
                <h4 className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4 text-indigo-600" />
                  Recommended Operational Actions
                </h4>
                <div className="flex flex-col gap-2 text-xs">
                  {audit.actionableRecommendations.map((rec, idx) => (
                    <div key={idx} className="flex gap-2 items-start text-slate-700 leading-relaxed font-medium">
                      <span className="w-5 h-5 bg-indigo-100 text-indigo-700 font-bold text-[10px] rounded-full flex items-center justify-center shrink-0 mt-0.5">{idx + 1}</span>
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* ERROR HANDLER */}
          {auditError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-950 text-xs">
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Operational Audit Offline</p>
                <p className="opacity-80 mt-0.5">{auditError}</p>
              </div>
            </div>
          )}

          {/* INITIAL STATE BANNER */}
          {!audit && !isAuditing && (
            <div className="flex flex-col items-center justify-center text-center py-16 px-6 bg-slate-50 border border-slate-100 rounded-2xl border-dashed">
              <Bot className="h-10 w-10 text-slate-300 mb-2.5 animate-pulse-short" />
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">No Active Audit Findings</p>
              <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                Click "Run Audit" above to run a Gemini operational analysis of staff clock-ins and scheduling logs.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: Interactive AI Assistant Chat (5 cols) */}
      <div className="lg:col-span-5 flex flex-col h-[600px] bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {/* Chat Header */}
        <div className="p-4.5 bg-slate-50 border-b border-slate-100 flex items-center gap-2.5 text-left">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white shrink-0 shadow-sm shadow-indigo-100">
            <Bot className="h-4.5 w-4.5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-800">Operational Co-Pilot Chat</h4>
            <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
              Live Database Integration Active
            </span>
          </div>
        </div>

        {/* Message Area */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex gap-2.5 max-w-[85%] text-left ${msg.sender === 'user' ? 'self-end flex-row-reverse' : 'self-start'}`}
            >
              <div className={`w-7.5 h-7.5 rounded-lg flex items-center justify-center shrink-0 ${
                msg.sender === 'user' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'
              }`}>
                {msg.sender === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>
              <div className={`p-3 rounded-2xl text-xs font-medium leading-relaxed shadow-xs ${
                msg.sender === 'user' 
                  ? 'bg-indigo-600 text-white rounded-tr-none' 
                  : 'bg-slate-50 text-slate-800 rounded-tl-none border border-slate-100'
              }`}>
                {msg.text.split('\n').map((line, i) => (
                  <p key={i} className={i > 0 ? 'mt-1.5' : ''}>{line}</p>
                ))}
              </div>
            </div>
          ))}
          {isSending && (
            <div className="flex gap-2.5 self-start items-center text-xs text-slate-400 font-semibold">
              <div className="w-7.5 h-7.5 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
              </div>
              <span>Co-Pilot is researching logs...</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Dynamic Prompt Suggestions */}
        <div className="p-3 bg-slate-50/50 border-t border-slate-100 flex flex-col gap-1.5">
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest text-left">Suggested Queries</span>
          <div className="flex flex-wrap gap-1.5">
            {suggestedQuestions.map((q, idx) => (
              <button
                key={idx}
                onClick={() => sendMessage(q)}
                disabled={isSending}
                className="py-1 px-2 bg-white hover:bg-indigo-50 border border-slate-100 text-slate-600 hover:text-indigo-700 font-medium text-[10px] rounded-lg transition-all text-left flex items-center gap-1 cursor-pointer"
              >
                {q}
                <ArrowRight className="h-2.5 w-2.5" />
              </button>
            ))}
          </div>
        </div>

        {/* Input Controls */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 bg-white border-t border-slate-100 flex gap-2"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            disabled={isSending}
            placeholder="Query clock logs, coverage, or leave audits..."
            className="flex-1 bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs font-semibold placeholder-slate-400 outline-none transition-all focus:ring-2 focus:ring-indigo-500/10"
          />
          <button
            type="submit"
            disabled={isSending || !chatInput.trim()}
            className="p-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 text-white disabled:text-slate-400 rounded-xl transition-all shadow-xs shrink-0 flex items-center justify-center cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
