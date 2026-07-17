import React, { useState } from 'react';
import { Personnel, Role } from '../types';
import { QRCodeSVG } from 'qrcode.react';
import { Plus, Search, Mail, Phone, Calendar, Fingerprint, QrCode, Trash2, X, Check, Save, Download, RefreshCw, Send, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface PersonnelTabProps {
  personnelList: Personnel[];
  onAddPersonnel: (person: Omit<Personnel, 'id' | 'qrCodeValue' | 'fingerprintRegistered' | 'avatarColor' | 'joinedDate'>) => void;
  onDeletePersonnel: (id: string) => void;
  onRegisterFingerprint: (id: string) => void;
  onGenerateQRCode?: (id: string) => void;
  isSuperAdmin?: boolean;
  currentUserId?: string;
}

export default function PersonnelTab({
  personnelList,
  onAddPersonnel,
  onDeletePersonnel,
  onRegisterFingerprint,
  onGenerateQRCode,
  isSuperAdmin = false,
  currentUserId = ''
}: PersonnelTabProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const selectedPerson = selectedPersonId ? personnelList.find(p => p.id === selectedPersonId) || null : null;

  // Form states
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('Assessor');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Fingerprint registration states
  const [isRegisteringFinger, setIsRegisteringFinger] = useState(false);
  const [registerProgress, setRegisterProgress] = useState(0);
  const [registerStep, setRegisterStep] = useState('Hold finger on sensor to begin...');

  // Email QR Pass states
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailProgress, setEmailProgress] = useState(0);
  const [emailStatus, setEmailStatus] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleOpenEmailModal = (person: Personnel) => {
    setEmailSubject(`Your TuitionSync Access Pass & QR Code - ${person.name}`);
    setEmailBody(`Hi ${person.name},

Please find attached your personal QR code access pass for the TuitionSync sign-in terminal.

You can display this QR code on your mobile device or print it out to sign in at the campus kiosk terminal (either inside or outside the geofence area).

Your Access Badge ID: ${person.qrCodeValue}
Registered Email: ${person.email}

Best regards,
Super Admin (Musa)
TuitionSync Pro Operations`);
    setEmailProgress(0);
    setEmailStatus('');
    setIsSendingEmail(false);
    setShowEmailModal(true);
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPerson) return;

    setIsSendingEmail(true);
    setEmailProgress(10);
    setEmailStatus('Connecting to secure SMTP relay...');

    const interval = setInterval(() => {
      setEmailProgress((prev) => {
        if (prev < 40) {
          setEmailStatus('Authenticating system credentials...');
          return prev + 15;
        } else if (prev < 75) {
          setEmailStatus(`Attaching badge QR (TuitionSync_QR_${selectedPerson.qrCodeValue}.png)...`);
          return prev + 15;
        } else if (prev < 90) {
          setEmailStatus('Encrypting payload and transmitting...');
          return prev + 5;
        }
        return prev;
      });
    }, 200);

    try {
      const response = await fetch('/api/email/send-qr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: selectedPerson.name,
          email: selectedPerson.email,
          qrCodeValue: selectedPerson.qrCodeValue,
          subject: emailSubject,
          body: emailBody,
        }),
      });

      clearInterval(interval);
      setEmailProgress(100);
      setEmailStatus('Email delivered successfully!');

      const data = await response.json();
      if (response.ok) {
        setTimeout(() => {
          setIsSendingEmail(false);
          setShowEmailModal(false);
          setToastMessage(`Success! Access pass email sent to ${selectedPerson.name}`);
          setTimeout(() => {
            setToastMessage(null);
          }, 4000);
        }, 800);
      } else {
        throw new Error(data.error || 'Server rejected mail request');
      }
    } catch (error: any) {
      clearInterval(interval);
      setIsSendingEmail(false);
      alert(`Mail Dispatch Failure: ${error.message || 'Check your internet connection and server status.'}`);
    }
  };

  const filteredPersonnel = personnelList.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !phone) return;
    onAddPersonnel({ name, role, email, phone });
    // Reset form
    setName('');
    setRole('Tutor');
    setEmail('');
    setPhone('');
    setShowAddModal(false);
  };

  const handleStartFingerprintRegistration = (personId: string) => {
    setIsRegisteringFinger(true);
    setRegisterProgress(0);
    setRegisterStep('Touch scanner below with your preferred finger...');
  };

  const simulateFingerprintRegistration = (personId: string) => {
    if (registerProgress > 0) return; // already in progress

    setRegisterStep('Scanning initial ridge patterns (30%)...');
    setRegisterProgress(30);

    setTimeout(() => {
      setRegisterStep('Analyzing minutiae delta points (60%)...');
      setRegisterProgress(60);

      setTimeout(() => {
        setRegisterStep('Encrypting security templates & tokens (90%)...');
        setRegisterProgress(90);

        setTimeout(() => {
          setRegisterStep('Fingerprint saved successfully! (100%)');
          setRegisterProgress(100);
          onRegisterFingerprint(personId);

          setTimeout(() => {
            setIsRegisteringFinger(false);
          }, 1200);
        }, 800);
      }, 800);
    }, 800);
  };

  const handleDownloadQR = (person: Personnel) => {
    const svgElement = document.getElementById(`qr-svg-${person.id}`);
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
        downloadLink.download = `${person.name.replace(/\s+/g, '_')}_QR_Pass.png`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
      }
    };
    image.src = blobURL;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 relative" id="personnel-tab-root">
      
      {/* Visual Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-6 right-6 z-50 bg-slate-900 border border-slate-800 text-white py-3 px-5 rounded-2xl shadow-xl flex items-center gap-3"
            id="toast-email-success"
          >
            <div className="bg-emerald-500/20 text-emerald-400 p-1 rounded-full">
              <Check className="h-4 w-4" />
            </div>
            <span className="text-xs font-semibold">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* LEFT: Search & Directory List (7 cols) */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        
        {/* Search & Actions Header */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search personnel by name, email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 transition-all"
            />
          </div>

          {isSuperAdmin ? (
            <button
              onClick={() => setShowAddModal(true)}
              className="w-full sm:w-auto py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-100"
            >
              <Plus className="h-4 w-4" />
              Register Personnel
            </button>
          ) : (
            <div className="w-full sm:w-auto py-2.5 px-4 bg-slate-100 border border-slate-200 text-slate-400 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-not-allowed select-none">
              <span>🔐 Super Admin Only (Privileged Action)</span>
            </div>
          )}
        </div>

        {/* Directory Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPersonnel.map((person) => (
            <motion.div
              layout
              key={person.id}
              onClick={() => setSelectedPersonId(person.id)}
              className={`p-5 rounded-2xl border cursor-pointer text-left flex flex-col justify-between transition-all ${
                selectedPersonId === person.id
                  ? 'border-indigo-600 bg-indigo-50/10 shadow-sm'
                  : 'bg-white border-slate-200 hover:border-indigo-200 shadow-sm'
              }`}
            >
              <div className="flex items-start gap-3">
                {/* Visual Avatar */}
                <div className={`h-10 w-10 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${person.avatarColor}`}>
                  {person.name.split(' ').map(n => n[0]).join('')}
                </div>
                
                <div className="flex-1 min-w-0">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block mb-1.5 ${
                    person.role === 'Tutor' 
                      ? 'bg-emerald-50 text-emerald-700' 
                      : person.role === 'Administrator'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-indigo-50 text-indigo-700'
                  }`}>
                    {person.role}
                  </span>
                  <h4 className="text-xs font-bold text-slate-800 truncate">{person.name}</h4>
                  
                  <div className="flex flex-col gap-1 mt-3">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                      <Mail className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{person.email}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                      <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                      <span>{person.phone}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-100 my-4" />

              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                  <Calendar className="h-3 w-3" />
                  Since {person.joinedDate}
                </span>

                <div className="flex gap-1.5">
                  <span className={`p-1 rounded ${person.fingerprintRegistered ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                    <Fingerprint className="h-3.5 w-3.5" />
                  </span>
                  <span className="p-1 rounded bg-indigo-50 text-indigo-600">
                    <QrCode className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

      </div>

      {/* RIGHT: Selected Personnel Badge & QR Manager (5 cols) */}
      <div className="lg:col-span-5 flex flex-col">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex-1 flex flex-col">
          {selectedPerson ? (
            <div className="flex-1 flex flex-col justify-between" id="personnel-detail-panel">
              <div className="flex flex-col items-center text-center">
                
                {/* Big Avatar */}
                <div className={`h-16 w-16 rounded-full border-2 flex items-center justify-center font-extrabold text-lg mb-4 ${selectedPerson.avatarColor}`}>
                  {selectedPerson.name.split(' ').map(n => n[0]).join('')}
                </div>

                <h3 className="text-base font-bold text-slate-800">{selectedPerson.name}</h3>
                <span className="text-xs text-slate-400 font-medium font-mono">{selectedPerson.role} • Staff Directory</span>

                <div className="h-px bg-slate-100 w-full my-5" />

                {/* Simulated ID Badge */}
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 w-full flex flex-col items-center max-w-[280px]">
                  <p className="text-[10px] font-bold text-indigo-600 tracking-widest uppercase mb-4">Apex Kiosk Pass</p>
                  
                  {/* Real QR code component */}
                  <div className="bg-white p-3 rounded-xl border border-slate-200 mb-4 shadow-2xs">
                    <QRCodeSVG
                      id={`qr-svg-${selectedPerson.id}`}
                      value={selectedPerson.qrCodeValue}
                      size={140}
                      level={"M"}
                      includeMargin={false}
                    />
                  </div>

                  <p className="font-mono text-[10px] text-slate-500 tracking-wider">
                    Badge ID: <span className="font-bold text-slate-700">{selectedPerson.qrCodeValue}</span>
                  </p>
                </div>

                {/* QR Code Action Buttons */}
                <div className="w-full mt-4 flex flex-col gap-2 max-w-[280px]">
                  <div className="flex gap-2.5 w-full">
                    <button
                      onClick={() => onGenerateQRCode && onGenerateQRCode(selectedPerson.id)}
                      disabled={!isSuperAdmin && selectedPerson.id !== currentUserId}
                      className="flex-1 py-2 px-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white font-bold text-[11px] rounded-xl transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      title={isSuperAdmin || selectedPerson.id === currentUserId ? "Generate new QR Code" : "Only Super Admin or profile owner can regenerate"}
                    >
                      <RefreshCw className="h-3.5 w-3.5 animate-spin-hover" />
                      Regenerate QR
                    </button>
                    <button
                      onClick={() => handleDownloadQR(selectedPerson)}
                      className="flex-1 py-2 px-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] rounded-xl transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PNG
                    </button>
                  </div>
                  {isSuperAdmin && (
                    <button
                      onClick={() => handleOpenEmailModal(selectedPerson)}
                      className="w-full py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-[11px] rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Send QR Code via Email
                    </button>
                  )}
                </div>

                {/* Fingerprint registration drawer/status in side panel */}
                <div className="w-full mt-6 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-100 p-3.5 rounded-xl">
                    <div className="flex items-center gap-2">
                      <Fingerprint className={`h-5 w-5 ${selectedPerson.fingerprintRegistered ? 'text-emerald-500' : 'text-slate-400'}`} />
                      <div className="text-left">
                        <span className="font-semibold block text-slate-700 text-xs">Fingerprint Template</span>
                        <span className="text-[10px] text-slate-400">
                          {selectedPerson.fingerprintRegistered ? 'Registered & Secure' : 'No biometric on file'}
                        </span>
                      </div>
                    </div>

                    {!selectedPerson.fingerprintRegistered && (
                      (isSuperAdmin || selectedPerson.id === currentUserId) ? (
                        <button
                          onClick={() => handleStartFingerprintRegistration(selectedPerson.id)}
                          className="py-1 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition-all shrink-0 cursor-pointer"
                        >
                          Register
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">🔐 Admin only</span>
                      )
                    )}
                  </div>
                </div>

              </div>

              {/* Danger Zone / Remove */}
              <div className="mt-8 flex items-center justify-between pt-4 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 font-mono">Date joined: {selectedPerson.joinedDate}</span>
                {isSuperAdmin ? (
                  <button
                    onClick={() => {
                      if (confirm(`Are you sure you want to de-register ${selectedPerson.name}? This will remove all directory passes.`)) {
                        onDeletePersonnel(selectedPerson.id);
                        setSelectedPersonId(null);
                      }
                    }}
                    className="py-1.5 px-3 bg-rose-50 hover:bg-rose-100 border border-rose-100 text-rose-600 rounded-xl text-[10px] font-bold transition-all flex items-center gap-1"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove Staff
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 font-semibold">
                    🔐 Privileges Restricted
                  </span>
                )}
              </div>

            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <QrCode className="h-16 w-16 text-slate-200 mb-3" />
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">No Profile Selected</h4>
              <p className="text-[11px] text-slate-400 mt-1 max-w-[200px]">
                Select a staff member from the left to view their QR badge pass or register fingerprints.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: ADD PERSONNEL */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 max-w-md w-full"
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-sm font-bold text-slate-800">Register New Personnel</h3>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-400 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Arthur Pendragon"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Staff Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as Role)}
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none bg-white focus:ring-1 focus:ring-indigo-500 transition-all font-semibold"
                    >
                      <option value="Assessor">Assessors</option>
                      <option value="Facilitator/Trainer">Facilitators/Trainers</option>
                      <option value="Safeguard Officer">Safeguard Officers</option>
                      <option value="Store Officer">Store Officer</option>
                      <option value="Finance Officer">Finance Officer</option>
                      <option value="Secretary">Secretary</option>
                      <option value="IT personnel">IT personnel</option>
                      <option value="Other">Others</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Mobile Phone</label>
                    <input
                      type="tel"
                      required
                      placeholder="+44 7700 900555"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Email Address</label>
                  <input
                    type="email"
                    required
                    placeholder="arthur.p@apextuition.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
                  />
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold text-xs rounded-xl transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-indigo-100"
                  >
                    Save & Create Badge
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: FINGERPRINT REGISTRATION SIMULATOR */}
      <AnimatePresence>
        {isRegisteringFinger && selectedPerson && (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 max-w-sm w-full flex flex-col items-center text-center"
            >
              <div className="flex items-center justify-between w-full mb-4">
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">Biometric Enrollment</span>
                <button
                  onClick={() => setIsRegisteringFinger(false)}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <h3 className="text-base font-bold text-slate-800">
                Enroll Fingerprint
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Registering biometric template for <span className="font-bold text-slate-600">{selectedPerson.name}</span>
              </p>

              {/* Fingerprint Interactive Pad */}
              <div className="my-8 relative">
                {registerProgress > 0 && registerProgress < 100 && (
                  <div className="absolute inset-0 rounded-full bg-indigo-500/10 animate-ping" />
                )}
                <button
                  onMouseDown={() => simulateFingerprintRegistration(selectedPerson.id)}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    simulateFingerprintRegistration(selectedPerson.id);
                  }}
                  className={`w-24 h-24 rounded-full border-4 flex items-center justify-center transition-all ${
                    registerProgress === 0
                      ? 'bg-slate-50 border-slate-200 text-slate-400 hover:border-slate-300 hover:text-indigo-600 cursor-pointer active:scale-95'
                      : registerProgress === 100
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-600'
                      : 'bg-indigo-950 border-indigo-400 text-cyan-400 shadow-[0_0_15px_rgba(99,102,241,0.4)]'
                  }`}
                >
                  {registerProgress === 100 ? (
                    <Check className="h-10 w-10 animate-bounce" />
                  ) : (
                    <Fingerprint className={`h-12 w-12 ${registerProgress > 0 && registerProgress < 100 ? 'animate-pulse' : ''}`} />
                  )}
                </button>
              </div>

              {/* Progress and status message */}
              <div className="w-full">
                <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden mb-2">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${registerProgress}%` }}
                  />
                </div>
                <p className="text-xs text-slate-600 font-mono min-h-[16px]">
                  {registerStep}
                </p>
              </div>

              {registerProgress === 0 && (
                <p className="text-[10px] text-slate-400 mt-4 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  Click and hold the fingerprint scanner icon above to initiate the hardware simulator scanner.
                </p>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: EMAIL QR CODE COMPOSER */}
      <AnimatePresence>
        {showEmailModal && selectedPerson && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-2xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 max-w-lg w-full flex flex-col"
              id="email-composer-modal"
            >
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
                    <Mail className="h-4 w-4" />
                  </div>
                  <div className="text-left">
                    <h3 className="text-sm font-bold text-slate-800">Email Attendance Pass</h3>
                    <p className="text-[10px] text-slate-400 font-medium">Secure digital delivery pipeline</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowEmailModal(false)}
                  disabled={isSendingEmail}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-400 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {!isSendingEmail ? (
                <form onSubmit={handleSendEmail} className="flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-3 text-left">
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Recipient Name</label>
                      <input
                        type="text"
                        disabled
                        value={selectedPerson.name}
                        className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-500 font-medium outline-none cursor-not-allowed"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label>
                      <input
                        type="email"
                        disabled
                        value={selectedPerson.email}
                        className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-500 font-medium outline-none cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 text-left">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Subject Line</label>
                    <input
                      type="text"
                      required
                      placeholder="Enter subject line..."
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      className="px-3 py-2 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-medium text-slate-700"
                    />
                  </div>

                  <div className="flex flex-col gap-1 text-left">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Content Message</label>
                    <textarea
                      required
                      rows={7}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="px-3 py-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:ring-1 focus:ring-indigo-500 transition-all font-mono leading-relaxed text-slate-600 bg-slate-50/30"
                    />
                  </div>

                  {/* Attachment Preview Section */}
                  <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-white rounded-lg border border-slate-100 shadow-2xs">
                        {/* Mini preview QR Code */}
                        <QRCodeSVG
                          value={selectedPerson.qrCodeValue}
                          size={32}
                          level={"M"}
                        />
                      </div>
                      <div className="text-left">
                        <span className="text-[11px] font-bold text-slate-700 block">TuitionSync_QR_{selectedPerson.qrCodeValue}.png</span>
                        <span className="text-[9px] font-mono text-slate-400">Inline High-Res PNG Attachment</span>
                      </div>
                    </div>
                    <span className="text-[9px] font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full uppercase">
                      Attached
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowEmailModal(false)}
                      className="flex-1 py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold text-xs rounded-xl transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-indigo-100 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Dispatch Email
                    </button>
                  </div>
                </form>
              ) : (
                <div className="py-8 flex flex-col items-center justify-center text-center">
                  <div className="relative mb-6">
                    <div className="absolute inset-0 rounded-full bg-indigo-500/10 animate-ping" />
                    <div className="w-16 h-16 rounded-full bg-indigo-50 border-4 border-indigo-500 flex items-center justify-center text-indigo-600 shadow-sm">
                      <Loader2 className="h-8 w-8 animate-spin" />
                    </div>
                  </div>

                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-widest mb-1.5">Transmitting Digital Pass</h4>
                  <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed mb-6">
                    Securing SMTP transport, establishing handshake, and uploading dynamic QR code asset payload...
                  </p>

                  <div className="w-full max-w-xs">
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mb-2.5">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-300 rounded-full"
                        style={{ width: `${emailProgress}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-mono text-slate-400">
                      <span>{emailStatus}</span>
                      <span className="font-bold text-slate-600">{emailProgress}%</span>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
