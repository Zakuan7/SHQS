'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function StaffLoginPage() {
  const router = useRouter();
  const [staffCode, setStaffCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { data, error: rpcErr } = await supabase.rpc('authenticate_staff', {
      p_staff_code: staffCode.trim(),
      p_password: password,
    });

    setLoading(false);

    if (rpcErr || !data || data.length === 0 || !data[0].success) {
      setError('Invalid Staff ID or Password. Please verify your KKM institutional credentials.');
      return;
    }

    const user = data[0];
    sessionStorage.setItem('shqs_staff', JSON.stringify(user));

    if (user.role === 'CLINIC_NURSE') {
      router.push('/nurse');
    } else if (user.role === 'SYSTEM_ADMIN') {
      router.push('/admin');
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900 flex flex-col justify-between">
      <header className="bg-[#0F2C59] text-white shadow">
        <div className="max-w-md mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-teal-300 font-bold">
              KKM • Hospital Sultanah Aminah Johor Bahru
            </p>
            <h1 className="text-lg font-extrabold">SHQS Institutional Access</h1>
          </div>
          <Link href="/" className="text-xs font-bold bg-blue-900 hover:bg-blue-800 px-3 py-1.5 rounded-lg">
            ← Patient View
          </Link>
        </div>
      </header>

      <div className="max-w-md w-full mx-auto px-4 py-8">
        <form onSubmit={handleLogin} className="bg-white rounded-2xl shadow-md border border-slate-200 p-6 space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F2C59]">Staff Role Authentication</h2>
            <p className="text-xs text-slate-500 mt-1">
              Role-Based Access Control (CLINIC_NURSE / SYSTEM_ADMIN)
            </p>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">Staff Code</label>
            <input
              type="text"
              value={staffCode}
              onChange={(e) => setStaffCode(e.target.value)}
              placeholder="e.g. KKM-JHR-4092"
              className="w-full px-3.5 py-2.5 border-2 border-slate-300 rounded-xl font-mono uppercase focus:border-teal-600 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full px-3.5 py-2.5 border-2 border-slate-300 rounded-xl focus:border-teal-600 focus:outline-none"
              required
            />
          </div>

          {error && (
            <div role="alert" className="bg-red-50 border-l-4 border-red-600 text-red-800 p-3 rounded-r-xl text-xs font-semibold">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#0F2C59] hover:bg-blue-950 text-white font-bold py-3 rounded-xl text-sm shadow transition"
          >
            {loading ? 'Authenticating...' : 'Sign In to Console'}
          </button>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500">Clinic Entrance Display:</span>
            <Link href="/kiosk" className="font-bold text-teal-700 hover:underline">
              Open Door QR Kiosk (/kiosk) →
            </Link>
          </div>
        </form>
      </div>

      <footer className="text-center text-xs text-slate-500 py-4">
        SHQS Role-Based Access Control • PDPA 2010 Compliant
      </footer>
    </main>
  );
}
