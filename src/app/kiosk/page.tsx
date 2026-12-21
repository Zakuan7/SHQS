'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '@/lib/supabase';

interface BranchInfo {
  branch_code: string;
  branch_name: string;
  city: string | null;
  organizations: {
    org_name: string;
    brand_primary_hex: string;
    brand_accent_hex: string;
  } | null;
}

function ClinicDoorKioskContent() {
  const searchParams = useSearchParams();
  const branchParam = (searchParams.get('branch') || 'KS-SETIA').toUpperCase();

  const [branchInfo, setBranchInfo] = useState<BranchInfo | null>(null);
  const [timeBucket, setTimeBucket] = useState<number>(() => Math.floor(Date.now() / 60000));
  const [secondsLeft, setSecondsLeft] = useState<number>(60);
  const [origin, setOrigin] = useState<string>('');

  useEffect(() => {
    setOrigin(window.location.origin);

    const fetchBranch = async () => {
      const { data } = await supabase
        .from('branches')
        .select('branch_code, branch_name, city, organizations(org_name, brand_primary_hex, brand_accent_hex)')
        .eq('branch_code', branchParam)
        .eq('is_open', true)
        .single();

      if (data) setBranchInfo(data as unknown as BranchInfo);
    };

    fetchBranch();
  }, [branchParam]);

  useEffect(() => {
    const timer = setInterval(() => {
      const nowSec = Math.floor(Date.now() / 1000);
      setTimeBucket(Math.floor(nowSec / 60));
      setSecondsLeft(60 - (nowSec % 60));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const checkInPath = `/?branch=${encodeURIComponent(branchParam)}&gate=${timeBucket}`;
  const fullScanUrl = origin ? `${origin}${checkInPath}` : `http://localhost:3000${checkInPath}`;

  const primaryHex = branchInfo?.organizations?.brand_primary_hex || '#0F2C59';
  const accentHex = branchInfo?.organizations?.brand_accent_hex || '#0D9488';

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        {/* White-Label Top Banner */}
        <div
          className="px-6 py-5 text-white flex items-center justify-between"
          style={{ backgroundColor: primaryHex }}
        >
          <div>
            <p className="text-xs uppercase tracking-widest opacity-80">
              {branchInfo?.organizations?.org_name || 'GoTicket Enterprise'}
            </p>
            <h1 className="text-xl font-bold mt-0.5">
              {branchInfo?.branch_name || `Branch ${branchParam}`}
            </h1>
          </div>
          <span
            className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
            style={{ backgroundColor: accentHex }}
          >
            {branchParam}
          </span>
        </div>

        <div className="p-8 text-center space-y-6">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-white">
              Imbas untuk Sertai Giliran / Scan to Join Queue
            </h2>
            <p className="text-xs text-slate-400">
              Walk-In & Appointment Check-In • Tiada Muat Turun Aplikasi • Zero App Download
            </p>
          </div>

          {/* Local Instant SVG QR Code (Zero External API Dependency) */}
          <div className="inline-flex flex-col items-center p-5 bg-white rounded-2xl shadow-lg">
            <QRCodeSVG
              value={fullScanUrl}
              size={230}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
            />
            <span className="mt-2 font-mono text-[10px] text-slate-500">
              {branchParam} • GATE #{timeBucket}
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Dynamic QR refreshes in {secondsLeft}s (Anti-Remote Gate)</span>
            </div>

            {/* Branch Switcher for Multi-Branch Enterprise Testing */}
            <div className="flex items-center justify-center gap-2 pt-2">
              <Link
                href="/kiosk?branch=KS-SETIA"
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  branchParam === 'KS-SETIA'
                    ? 'bg-teal-600/20 border-teal-500 text-teal-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                KS-SETIA (Setia Alam)
              </Link>
              <Link
                href="/kiosk?branch=KS-SUBANG"
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  branchParam === 'KS-SUBANG'
                    ? 'bg-teal-600/20 border-teal-500 text-teal-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                KS-SUBANG (SS15)
              </Link>
            </div>
          </div>

          {/* 1-Click Laptop/Demo Simulation Link */}
          <div className="pt-4 border-t border-slate-800">
            <Link
              href={checkInPath}
              className="inline-flex items-center justify-center w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-sm font-semibold text-white transition"
            >
              Simulate Scanning This Branch QR →
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
export default function ClinicDoorKioskPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-xs">Loading Kiosk...</div>}>
      <ClinicDoorKioskContent />
    </Suspense>
  );
}

