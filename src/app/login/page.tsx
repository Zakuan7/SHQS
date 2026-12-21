// 'use client';

// import React, { useState } from 'react';
// import { useRouter } from 'next/navigation';
// import Link from 'next/link';
// import { supabase } from '@/lib/supabase';

// export default function StaffLoginPage() {
//   const router = useRouter();
//   const [staffCode, setStaffCode] = useState('');
//   const [password, setPassword] = useState('');
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState<string | null>(null);

//   const handleLogin = async (e: React.FormEvent) => {
//     e.preventDefault();
//     setLoading(true);
//     setError(null);

//     const { data, error: rpcErr } = await supabase.rpc('authenticate_staff', {
//       p_staff_code: staffCode.trim(),
//       p_password: password,
//     });

//     setLoading(false);

//     if (rpcErr || !data || data.length === 0 || !data[0].success) {
//       setError('Invalid Staff ID or Password. Please verify your KKM institutional credentials.');
//       return;
//     }

//     const user = data[0];
//     sessionStorage.setItem('shqs_staff', JSON.stringify(user));

//     if (user.role === 'CLINIC_NURSE') {
//       router.push('/nurse');
//     } else if (user.role === 'SYSTEM_ADMIN') {
//       router.push('/admin');
//     }
//   };

//   return (
//     <main className="min-h-screen bg-slate-100 text-slate-900 flex flex-col justify-between">
//       <header className="bg-[#0F2C59] text-white shadow">
//         <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
//           <div>
//             <p className="text-xs uppercase tracking-wider text-teal-300 font-bold">
//               KKM • Hospital Sultanah Aminah Johor Bahru
//             </p>
//             <h1 className="text-lg font-extrabold">SHQS Institutional Access</h1>
//           </div>
//           <Link href="/" className="text-xs font-bold bg-blue-900 hover:bg-blue-800 px-3 py-1.5 rounded-lg">
//             ← Patient View
//           </Link>
//         </div>
//       </header>

//       <div className="max-w-md w-full mx-auto px-4 py-8">
//         <form onSubmit={handleLogin} className="bg-white rounded-2xl shadow-md border border-slate-200 p-6 space-y-5">
//           <div>
//             <h2 className="text-xl font-extrabold text-[#0F2C59]">Staff Role Authentication</h2>
//             <p className="text-xs text-slate-500 mt-1">
//               Role-Based Access Control (CLINIC_NURSE / SYSTEM_ADMIN)
//             </p>
//           </div>

//           <div>
//             <label className="block text-sm font-bold text-slate-700 mb-1">Staff Code</label>
//             <input
//               type="text"
//               value={staffCode}
//               onChange={(e) => setStaffCode(e.target.value)}
//               placeholder="e.g. KKM-JHR-4092"
//               className="w-full px-3.5 py-2.5 border-2 border-slate-300 rounded-xl font-mono uppercase focus:border-teal-600 focus:outline-none"
//               required
//             />
//           </div>

//           <div>
//             <label className="block text-sm font-bold text-slate-700 mb-1">Password</label>
//             <input
//               type="password"
//               value={password}
//               onChange={(e) => setPassword(e.target.value)}
//               placeholder="••••••••••••"
//               className="w-full px-3.5 py-2.5 border-2 border-slate-300 rounded-xl focus:border-teal-600 focus:outline-none"
//               required
//             />
//           </div>

//           {error && (
//             <div role="alert" className="bg-red-50 border-l-4 border-red-600 text-red-800 p-3 rounded-r-xl text-xs font-semibold">
//               {error}
//             </div>
//           )}

//           <button
//             type="submit"
//             disabled={loading}
//             className="w-full bg-[#0F2C59] hover:bg-blue-950 text-white font-bold py-3 rounded-xl text-sm shadow transition"
//           >
//             {loading ? 'Authenticating...' : 'Sign In to Console'}
//           </button>

//           <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
//             <span className="text-slate-500">Clinic Entrance Display:</span>
//             <Link href="/kiosk" className="font-bold text-teal-700 hover:underline">
//               Open Door QR Kiosk (/kiosk) →
//             </Link>
//           </div>
//         </form>
//       </div>

//       <footer className="text-center text-xs text-slate-500 py-4">
//         SHQS Role-Based Access Control • PDPA 2010 Compliant
//       </footer>
//     </main>
//   );
// }

'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { GOTICKET_SESSION_KEY, StaffSession } from '@/lib/goticket-types';

const DEMO_ACCOUNTS = [
  { label: 'Branch Staff (Setia Alam)', code: 'GT-STF-SETIA', pass: 'Staff@GoTicket2026' },
  { label: 'Branch Admin (Setia Alam)', code: 'GT-ADM-SETIA', pass: 'BranchAdmin@GoTicket2026' },
  { label: 'Enterprise HQ Admin', code: 'GT-HQ-01', pass: 'HqAdmin@GoTicket2026' },
];

export default function StaffLoginPage() {
  const router = useRouter();
  const [staffCode, setStaffCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    const { data, error } = await supabase.rpc('authenticate_staff', {
      p_staff_code: staffCode.trim(),
      p_password: password,
    });

    setLoading(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !row.success) {
      setErrorMsg('Invalid Staff ID or Password. Please try again.');
      return;
    }

    const session: StaffSession = {
      staff_id: row.staff_id,
      staff_code: row.staff_code,
      role: row.role,
      org_id: row.org_id,
      org_name: row.org_name,
      plan_tier: row.plan_tier,
      branch_id: row.branch_id,
      branch_code: row.branch_code,
      branch_name: row.branch_name,
    };

    localStorage.setItem(GOTICKET_SESSION_KEY, JSON.stringify(session));

    if (session.role === 'BRANCH_STAFF') {
      router.push('/nurse');
    } else {
      router.push('/admin');
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-6">
        <div className="text-center space-y-1">
          <span className="inline-block px-3 py-1 text-xs font-semibold tracking-wider uppercase rounded-full bg-teal-500/10 text-teal-400 border border-teal-500/20">
            GoTicket Enterprise
          </span>
          <h1 className="text-2xl font-bold text-white">Staff & Admin Portal</h1>
          <p className="text-sm text-slate-400">
            Sign in with your clinic branch or HQ credentials
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Staff ID</label>
            <input
              type="text"
              required
              value={staffCode}
              onChange={(e) => setStaffCode(e.target.value)}
              placeholder="e.g. GT-STF-SETIA"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-teal-500"
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white transition"
          >
            {loading ? 'Authenticating...' : 'Sign In to GoTicket'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-800 space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Quick Demo Fill (Klinik Sihat Group)
          </p>
          <div className="grid grid-cols-1 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.code}
                type="button"
                onClick={() => {
                  setStaffCode(acc.code);
                  setPassword(acc.pass);
                }}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-xs text-left transition"
              >
                <span className="text-slate-200 font-medium">{acc.label}</span>
                <span className="font-mono text-teal-400">{acc.code}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
