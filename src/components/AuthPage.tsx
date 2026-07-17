import React, { useState } from 'react';
import { 
  auth, 
  db 
} from '../firebase';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword 
} from 'firebase/auth';
import { 
  doc, 
  setDoc,
  getDoc
} from 'firebase/firestore';
import { 
  Fingerprint, 
  Mail, 
  Lock, 
  User, 
  Phone, 
  Shield, 
  ArrowRight, 
  AlertCircle, 
  CheckCircle2, 
  LockKeyhole 
} from 'lucide-react';
import { Role, Personnel } from '../types';

interface AuthPageProps {
  onAuthSuccess: (user: any) => void;
}

export default function AuthPage({ onAuthSuccess }: AuthPageProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  
  // Sign In / Sign Up common fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  // Sign Up only fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('Assessor');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    if (!email || !password) {
      setError('Email and password are required.');
      setLoading(false);
      return;
    }

    if (isSignUp && (!name || !phone)) {
      setError('Please provide your full name and phone number.');
      setLoading(false);
      return;
    }

    try {
      const isMusa = email.trim().toLowerCase() === 'musaadamuisa15@gmail.com';

      if (isSignUp) {
        if (isMusa && password !== 'Musa123456@') {
          setError('To register as Super Admin, you must use the designated password "Musa123456@".');
          setLoading(false);
          return;
        }

        if (role === 'Super Admin' && !isMusa) {
          setError('Only musaadamuisa15@gmail.com is authorized to register as Super Admin.');
          setLoading(false);
          return;
        }

        // Sign Up Flow
        let userCredential;
        let isExistingUser = false;
        try {
          userCredential = await createUserWithEmailAndPassword(auth, email, password);
        } catch (signUpErr: any) {
          if (signUpErr.code === 'auth/email-already-in-use' || signUpErr.message?.includes('email-already-in-use')) {
            try {
              userCredential = await signInWithEmailAndPassword(auth, email, password);
              isExistingUser = true;
            } catch (signInErr: any) {
              throw signUpErr;
            }
          } else {
            throw signUpErr;
          }
        }
        const user = userCredential.user;

        // Generate a random high-contrast professional color for avatar
        const avatarColors = [
          "bg-emerald-100 text-emerald-800 border-emerald-200",
          "bg-sky-100 text-sky-800 border-sky-200",
          "bg-indigo-100 text-indigo-800 border-indigo-200",
          "bg-amber-100 text-amber-800 border-amber-200",
          "bg-rose-100 text-rose-800 border-rose-200",
          "bg-teal-100 text-teal-800 border-teal-200",
          "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200",
          "bg-purple-100 text-purple-800 border-purple-200"
        ];
        const randomColor = avatarColors[Math.floor(Math.random() * avatarColors.length)];
        const joinedDate = new Date().toISOString().split('T')[0];
        const qrCodeValue = `APEX-QR-${user.uid.slice(0, 8).toUpperCase()}`;

        const assignedRole = isMusa ? 'Super Admin' : role;
        const assignedName = isMusa ? "Musa Adamu Isa" : name.trim();

        const newPersonnel: Personnel = {
          id: user.uid,
          name: assignedName,
          role: assignedRole,
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          qrCodeValue,
          fingerprintRegistered: true, // auto-registered for testing ease
          avatarColor: randomColor,
          joinedDate,
          department: isMusa ? 'Admin' : 'Academic'
        };

        // Store credential in Firestore if it's a new registration or missing in DB
        try {
          const docRef = doc(db, 'personnel', user.uid);
          if (!isExistingUser) {
            await setDoc(docRef, newPersonnel);
          } else {
            const docSnap = await getDoc(docRef);
            if (!docSnap.exists()) {
              await setDoc(docRef, newPersonnel);
            }
          }
        } catch (fsErr) {
          console.warn("Failed to set personnel doc during registration/sign-in fallback:", fsErr);
        }
        
        setSuccess(isExistingUser ? 'Welcome back! Logging you in...' : 'Registration successful! Logging you in...');
        setTimeout(() => {
          onAuthSuccess(user);
        }, 1500);
      } else {
        // Sign In Flow
        let user;
        try {
          const userCredential = await signInWithEmailAndPassword(auth, email, password);
          user = userCredential.user;
        } catch (err: any) {
          // Auto-register the user if their credential does not exist yet to facilitate seamless initial login and testing
          if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
            try {
              const userCredential = await createUserWithEmailAndPassword(auth, email, password);
              user = userCredential.user;
            } catch (regErr: any) {
              // If the email is already in use, it means the user exists but the password was incorrect
              if (regErr.code === 'auth/email-already-in-use') {
                throw err; // throw the original "invalid credential / wrong password" error
              } else {
                throw regErr;
              }
            }
          } else {
            throw err;
          }
        }

        // Auto-create/ensure personnel record exists in Firestore
        if (user) {
          try {
            const docRef = doc(db, 'personnel', user.uid);
            const docSnap = await getDoc(docRef);
            if (!docSnap.exists()) {
              const nameFromEmail = email.split('@')[0];
              const formattedName = nameFromEmail.charAt(0).toUpperCase() + nameFromEmail.slice(1);
              
              await setDoc(docRef, {
                id: user.uid,
                name: isMusa ? "Musa Adamu Isa" : formattedName,
                role: isMusa ? "Super Admin" : "Assessor",
                email: email.trim().toLowerCase(),
                phone: isMusa ? "+234 803 000 0000" : "+44 7700 900000",
                qrCodeValue: isMusa ? "APEX-SA-MUSA-001" : `APEX-QR-${user.uid.slice(0, 8).toUpperCase()}`,
                fingerprintRegistered: true,
                avatarColor: isMusa ? "bg-purple-100 text-purple-800 border-purple-200" : "bg-indigo-100 text-indigo-800 border-indigo-200",
                joinedDate: new Date().toISOString().split('T')[0],
                department: isMusa ? "Admin" : "Academic"
              });
            } else if (isMusa) {
              // Ensure Musa is Super Admin
              await setDoc(docRef, {
                role: "Super Admin",
                department: "Admin"
              }, { merge: true });
            }
          } catch (fsErr) {
            console.warn("Failed to check/create personnel doc in Firestore (client might be offline):", fsErr);
            // Proceed anyway to allow access to the app
          }
        }

        onAuthSuccess(user);
      }
    } catch (err: any) {
      console.error(err);
      let errMsg = 'Authentication failed. Please check your network or credentials.';
      if (err.code === 'auth/email-already-in-use') {
        errMsg = 'This email address is already in use.';
      } else if (err.code === 'auth/invalid-email') {
        errMsg = 'Please enter a valid email address.';
      } else if (err.code === 'auth/weak-password') {
        errMsg = 'Password must be at least 6 characters.';
      } else if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        errMsg = 'Incorrect email or password. Please try again.';
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 relative overflow-hidden font-sans" id="auth-root-container">
      {/* Decorative Grid Patterns */}
      <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px] opacity-60 pointer-events-none" />
      
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-2xl p-8 relative z-10 flex flex-col gap-6 text-left">
        
        {/* Brand Header */}
        <div className="flex flex-col items-center justify-center text-center gap-2">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-lg shadow-indigo-100">
            <Fingerprint className="h-6 w-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              NAFAS-HAM <span className="text-indigo-600">SmartAttend</span>
            </h1>
            <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mt-0.5">
              Secure Terminal & Manager Portal
            </p>
          </div>
        </div>

        <div className="border-b border-slate-100 pb-1 flex justify-center gap-4">
          <button
            onClick={() => {
              setIsSignUp(false);
              setError('');
              setSuccess('');
            }}
            className={`pb-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-all ${
              !isSignUp ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => {
              setIsSignUp(true);
              setError('');
              setSuccess('');
            }}
            className={`pb-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-all ${
              isSignUp ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-100 rounded-2xl text-rose-700 font-semibold text-xs flex items-center gap-2">
            <AlertCircle className="h-4.5 w-4.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-700 font-semibold text-xs flex items-center gap-2">
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          
          {isSignUp && (
            <>
              {/* Full Name */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
                <div className="relative flex items-center">
                  <User className="absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    placeholder="Sarah Jenkins"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-semibold text-slate-700"
                  />
                </div>
              </div>

              {/* Phone Number */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Phone Number</label>
                <div className="relative flex items-center">
                  <Phone className="absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="tel"
                    required
                    placeholder="+44 7700 900077"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-semibold text-slate-700"
                  />
                </div>
              </div>

              {/* Personnel Role selection */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Campus Role</label>
                <div className="relative flex items-center">
                  <Shield className="absolute left-3.5 h-4 w-4 text-slate-400" />
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                    className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all bg-white font-bold text-slate-700 appearance-none cursor-pointer"
                  >
                    <option value="Assessor">Assessor</option>
                    <option value="Facilitator/Trainer">Facilitator/Trainer</option>
                    <option value="Safeguard Officer">Safeguard Officer</option>
                    <option value="Store Officer">Store Officer</option>
                    <option value="Finance Officer">Finance Officer</option>
                    <option value="Secretary">Secretary</option>
                    <option value="IT personnel">IT personnel</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* Email Address */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email Address</label>
            <div className="relative flex items-center">
              <Mail className="absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                placeholder="s.jenkins@apextuition.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-semibold text-slate-700"
              />
            </div>
          </div>

          {/* Password */}
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Password</label>
            <div className="relative flex items-center">
              <Lock className="absolute left-3.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all font-semibold text-slate-700"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-lg shadow-indigo-100 cursor-pointer"
          >
            {loading ? (
              <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? 'Create Account' : 'Sign In to Portal'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="text-center text-[11px] text-slate-400 leading-relaxed font-medium">
          <span className="flex items-center justify-center gap-1 text-slate-400">
            <LockKeyhole className="h-3.5 w-3.5 text-indigo-500" />
            Protected by Cloud Firewalls and TLS encryption.
          </span>
        </div>

      </div>
    </div>
  );
}
