import React, { useState } from 'react';
import { Personnel, LeaveRequest, Role } from '../types';
import { 
  Calendar, 
  FileText, 
  Clock, 
  Check, 
  X, 
  MessageSquare, 
  AlertCircle, 
  CheckCircle2, 
  XCircle, 
  ChevronRight, 
  ShieldAlert,
  Sparkles,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LeaveTabProps {
  currentPersonnel: Personnel | null;
  isSuperAdmin: boolean;
  personnelList: Personnel[];
  leaveRequests: LeaveRequest[];
  onApplyLeave: (leaveType: 'Casual Leave' | 'Annual Leave' | 'Medical Leave' | 'Other', startDate: string, endDate: string, reason: string) => void;
  onApproveLeave: (id: string, comment: string) => void;
  onRejectLeave: (id: string, comment: string) => void;
  onBulkApproveLeaves?: (ids: string[], comment: string) => void;
}

export default function LeaveTab({
  currentPersonnel,
  isSuperAdmin,
  personnelList,
  leaveRequests,
  onApplyLeave,
  onApproveLeave,
  onRejectLeave,
  onBulkApproveLeaves
}: LeaveTabProps) {
  // Application Form States
  const [leaveType, setLeaveType] = useState<'Casual Leave' | 'Annual Leave' | 'Medical Leave' | 'Other'>('Casual Leave');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState(false);

  // Approval action comment states
  const [actionComment, setActionComment] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null);
  const [actionType, setActionType] = useState<'Approve' | 'Reject' | null>(null);

  // Filters for admin list
  const [adminFilter, setAdminFilter] = useState<'Pending' | 'Approved' | 'Rejected' | 'All'>('Pending');

  // Bulk selections
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
  const [bulkActionComment, setBulkActionComment] = useState('');

  // Filter requests
  const filteredRequests = isSuperAdmin
    ? leaveRequests.filter(r => adminFilter === 'All' ? true : r.status === adminFilter)
    : leaveRequests.filter(r => r.personnelId === currentPersonnel?.id);

  // Clear bulk selections on filter change
  React.useEffect(() => {
    setSelectedRequestIds([]);
    setBulkActionComment('');
  }, [adminFilter]);

  const pendingFilteredRequests = filteredRequests.filter(r => r.status === 'Pending');
  const isAllPendingSelected = pendingFilteredRequests.length > 0 && pendingFilteredRequests.every(r => selectedRequestIds.includes(r.id));

  const handleSelectAllToggle = () => {
    if (isAllPendingSelected) {
      setSelectedRequestIds([]);
    } else {
      setSelectedRequestIds(pendingFilteredRequests.map(r => r.id));
    }
  };

  const handleApplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPersonnel) {
      setFormError('Please select a personnel session first to apply for leave.');
      return;
    }
    if (!startDate || !endDate || !reason) {
      setFormError('All fields are required.');
      return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    onApplyLeave(leaveType, startDate, endDate, reason);
    setFormSuccess(true);
    setStartDate('');
    setEndDate('');
    setReason('');
    setFormError('');

    setTimeout(() => {
      setFormSuccess(false);
    }, 4000);
  };

  const handleConfirmAction = () => {
    if (!selectedRequest || !actionType) return;
    if (actionType === 'Approve') {
      onApproveLeave(selectedRequest.id, actionComment);
    } else {
      onRejectLeave(selectedRequest.id, actionComment);
    }
    setSelectedRequest(null);
    setActionType(null);
    setActionComment('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8" id="leave-tab-root">
      {/* LEFT COLUMN: Apply Form (Personnel) OR Approvals List (Super Admin) (8 cols) */}
      <div className="lg:col-span-8 flex flex-col gap-6">
        {isSuperAdmin ? (
          // SUPER ADMIN: Approvals & Deciding panel
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-bold text-slate-800 text-sm">Leave Approvals Control Panel</h3>
                <p className="text-xs text-slate-400 mt-0.5">Manage leave and casual leave requests submitted by staff members.</p>
              </div>

              {/* Status Filter pill group */}
              <div className="flex gap-1.5 bg-slate-50 border border-slate-100 p-1 rounded-xl self-start">
                {(['Pending', 'Approved', 'Rejected', 'All'] as const).map((filter) => (
                  <button
                    key={filter}
                    onClick={() => setAdminFilter(filter)}
                    className={`py-1.5 px-3 rounded-lg text-[10px] font-bold transition-all ${
                      adminFilter === filter
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/50'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>

            {/* Leave Applications List */}
            <div className="flex flex-col gap-4">
              {filteredRequests.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-slate-50 rounded-2xl border border-slate-100 border-dashed">
                  <Clock className="h-10 w-10 text-slate-300 mb-2.5" />
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">No {adminFilter !== 'All' ? adminFilter.toLowerCase() : ''} requests</p>
                  <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                    There are currently no leave requests matching the selected filter.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Bulk Action Panel */}
                  {isSuperAdmin && pendingFilteredRequests.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-indigo-50/50 border border-indigo-100/60 p-3 rounded-xl">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="bulk-select-all"
                          checked={isAllPendingSelected}
                          onChange={handleSelectAllToggle}
                          className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                        />
                        <label htmlFor="bulk-select-all" className="text-xs font-bold text-slate-700 cursor-pointer select-none">
                          Select All Pending ({pendingFilteredRequests.length})
                        </label>
                      </div>

                      {selectedRequestIds.length > 0 && (
                        <div className="flex items-center gap-3 flex-wrap">
                          <input
                            type="text"
                            value={bulkActionComment}
                            onChange={(e) => setBulkActionComment(e.target.value)}
                            placeholder="Approval comment for all (optional)"
                            className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-700 w-44 sm:w-56"
                          />
                          <button
                            onClick={async () => {
                              if (onBulkApproveLeaves) {
                                onBulkApproveLeaves(selectedRequestIds, bulkActionComment);
                              } else {
                                for (const id of selectedRequestIds) {
                                  onApproveLeave(id, bulkActionComment);
                                }
                              }
                              setSelectedRequestIds([]);
                              setBulkActionComment('');
                            }}
                            className="py-1 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 shadow-sm cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            Bulk Approve ({selectedRequestIds.length})
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="divide-y divide-slate-100">
                    {filteredRequests.map((req) => (
                      <div key={req.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-left">
                        <div className="flex gap-3 items-start">
                          {isSuperAdmin && req.status === 'Pending' && (
                            <div className="flex items-center justify-center shrink-0 pt-2.5">
                              <input
                                type="checkbox"
                                checked={selectedRequestIds.includes(req.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedRequestIds([...selectedRequestIds, req.id]);
                                  } else {
                                    setSelectedRequestIds(selectedRequestIds.filter(id => id !== req.id));
                                  }
                                }}
                                className="h-4 w-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500 cursor-pointer"
                              />
                            </div>
                          )}
                          {/* Profile initials bubble */}
                          <div className="h-10 w-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-xs shrink-0 text-slate-700">
                            {req.personnelName.split(' ').map(n => n[0]).join('')}
                          </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-bold text-slate-800">{req.personnelName}</h4>
                            <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono font-medium">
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

                          <p className="text-[11px] text-slate-600 mt-1.5 font-medium flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-indigo-500 shrink-0" />
                            {req.startDate} to {req.endDate}
                          </p>

                          <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5 mt-2 text-[11px] text-slate-500 italic max-w-lg">
                            "{req.reason}"
                          </div>

                          {req.adminComment && (
                            <p className="text-[10px] text-slate-500 mt-1.5 font-medium flex items-center gap-1 font-mono">
                              <MessageSquare className="h-3 w-3 text-slate-400 shrink-0" />
                              Comment: <span className="text-slate-600 font-sans italic">"{req.adminComment}"</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-end gap-2 shrink-0">
                        <span className="text-[9px] text-slate-400 font-mono self-start sm:self-end">
                          Applied {new Date(req.appliedAt).toLocaleDateString()}
                        </span>

                        {req.status === 'Pending' ? (
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                setSelectedRequest(req);
                                setActionType('Reject');
                              }}
                              className="py-1 px-2.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1"
                            >
                              <X className="h-3 w-3" />
                              Reject
                            </button>
                            <button
                              onClick={() => {
                                setSelectedRequest(req);
                                setActionType('Approve');
                              }}
                              className="py-1 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 shadow-sm"
                            >
                              <Check className="h-3 w-3" />
                              Approve
                            </button>
                          </div>
                        ) : (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            req.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {req.status === 'Approved' ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            {req.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          // PERSONNEL PORTAL: Form to Apply
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col gap-5">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Apply for Leave / Casual Leave</h3>
              <p className="text-xs text-slate-400 mt-0.5">Submit your request. It will be reviewed and approved/rejected by the Super Admin.</p>
            </div>

            {currentPersonnel ? (
              <form onSubmit={handleApplySubmit} className="flex flex-col gap-4 text-left">
                {formError && (
                  <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-700 font-medium text-xs flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {formSuccess && (
                  <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-700 font-semibold text-xs flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 animate-bounce" />
                    <span>Leave request submitted successfully! Awaiting Super Admin review.</span>
                  </div>
                )}

                {/* Displaying Current Profile detail */}
                <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-3 flex items-center gap-3">
                  <div className="p-1 rounded bg-indigo-600 text-white font-extrabold text-[10px] h-7 w-7 flex items-center justify-center">
                    {currentPersonnel.name.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-indigo-950">Applying as {currentPersonnel.name}</p>
                    <p className="text-[10px] text-indigo-700 font-semibold uppercase tracking-wider">{currentPersonnel.role}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Leave Category</label>
                    <select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as any)}
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none bg-white focus:ring-1 focus:ring-indigo-500 transition-all font-semibold"
                    >
                      <option value="Casual Leave">Casual Leave</option>
                      <option value="Annual Leave">Annual Leave</option>
                      <option value="Medical Leave">Medical Leave</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Start Date</label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none bg-white focus:ring-1 focus:ring-indigo-500 transition-all font-mono"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">End Date</label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none bg-white focus:ring-1 focus:ring-indigo-500 transition-all font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Reason for Leave</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Provide a clear description of the reason for this leave request..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="mt-2 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-100"
                >
                  <FileText className="h-4 w-4" />
                  Submit Leave Request
                </button>
              </form>
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-8 bg-slate-50 border border-slate-100 rounded-2xl">
                <ShieldAlert className="h-10 w-10 text-amber-500 mb-2" />
                <h4 className="text-xs font-bold text-slate-700 uppercase">Active Session Required</h4>
                <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                  Please select an active staff session from the switcher in the header to submit a leave request.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Leave Request History & Allowances (4 cols) */}
      <div className="lg:col-span-4 flex flex-col gap-6">
        {/* Personal Leave History */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex-1 flex flex-col text-left">
          <div className="border-b border-slate-100 pb-4 mb-4">
            <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-2">
              <Calendar className="h-4 w-4 text-indigo-600" />
              {isSuperAdmin ? 'All Historic Requests' : 'My Leave Status Logs'}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isSuperAdmin ? 'Full logs of leave decisions' : 'Track the review progress of your leave submissions.'}
            </p>
          </div>

          <div className="flex flex-col gap-3 flex-1 overflow-y-auto max-h-[400px] scrollbar-thin">
            {filteredRequests.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                <Clock className="h-12 w-12 text-slate-200 mb-2" />
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">No Leave History</p>
              </div>
            ) : (
              filteredRequests.map((req) => (
                <div key={req.id} className="p-3 bg-slate-50 border border-slate-100 rounded-xl flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-700">{req.type}</span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                      req.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' :
                      req.status === 'Rejected' ? 'bg-rose-50 text-rose-700' :
                      'bg-amber-50 text-amber-700'
                    }`}>
                      {req.status}
                    </span>
                  </div>

                  {isSuperAdmin && (
                    <span className="text-[9px] text-slate-400 block font-semibold">
                      Staff: {req.personnelName} ({req.personnelRole})
                    </span>
                  )}

                  <p className="text-[10px] text-slate-500 font-medium">
                    {req.startDate} to {req.endDate}
                  </p>

                  {req.adminComment && (
                    <div className="text-[9px] bg-white border border-slate-200/60 p-2 rounded-lg text-slate-500 font-medium mt-1 font-mono">
                      <span className="font-bold text-slate-600 block mb-0.5">Admin Comment:</span>
                      "{req.adminComment}"
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* CONFIRM ACTION DIALOG (Approve / Reject) */}
      <AnimatePresence>
        {selectedRequest && actionType && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 max-w-md w-full text-left"
            >
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="h-4.5 w-4.5 text-indigo-600" />
                  Confirm Leave Action: {actionType}
                </h3>
                <button
                  onClick={() => {
                    setSelectedRequest(null);
                    setActionType(null);
                  }}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-400 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-col gap-4">
                <div className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <p className="font-bold text-slate-700">Request from {selectedRequest.personnelName}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{selectedRequest.personnelRole} • {selectedRequest.type}</p>
                  <p className="text-[11px] font-semibold text-indigo-600 mt-2">Dates: {selectedRequest.startDate} to {selectedRequest.endDate}</p>
                  <p className="mt-2 text-[11px] italic text-slate-500">"{selectedRequest.reason}"</p>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Leave Decision Comment</label>
                  <input
                    type="text"
                    placeholder="e.g. Approved. Cover supervisor has been assigned."
                    value={actionComment}
                    onChange={(e) => setActionComment(e.target.value)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium"
                  />
                </div>

                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRequest(null);
                      setActionType(null);
                    }}
                    className="flex-1 py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold text-xs rounded-xl transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmAction}
                    className={`flex-1 py-2.5 font-bold text-xs rounded-xl transition-all shadow-md ${
                      actionType === 'Approve'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-100'
                        : 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-100'
                    }`}
                  >
                    Confirm {actionType}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
