'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { LiveQueueTicket } from '@/lib/goticket-types';

const COPY = {
  en: {
    subtitle: 'Zero-Install Smart Clinic & Pharmacy Queue',
    walkinTab: 'Walk-In Visit',
    apptTab: 'Appointment Code',
    priorityCheck: 'Senior Citizen (60+) / Pregnant / OKU Priority',
    joinWalkinBtn: 'Join Walk-In Queue Now',
    apptLabel: 'Appointment Reference Code',
    apptPlaceholder: 'e.g. GT-2002',
    verifyApptBtn: 'Check In with Appointment',
    stage1: 'Registration',
    stage2: 'Consultation',
    stage3: 'Pharmacy',
    aheadLabel: 'Ahead in Stage',
    stageEwt: 'Current Stage Est.',
    totalEwt: 'Total Visit Est.',
    mins: 'mins',
    priorityBadge: 'Priority Visit',
    panelBadge: 'Panel / GL Verified',
    emergencyBanner: 'Urgent clinical case prioritized — wait times adjusted automatically.',
    avalancheBanner: 'Queue moving faster than expected due to skipped turns — please stay nearby!',
    softHoldTitle: 'Turn Missed — 15-Min Grace Window Active',
    softHoldDesc: 'Tap below once to rejoin the queue safely without losing your visit.',
    rejoinBtn: 'Rejoin Queue Now (Priority-2)',
    shareBtn: 'Copy Caregiver Live Link',
    copied: 'Live link copied!',
    leaveBtn: 'Exit Tracker',
  },
  bm: {
    subtitle: 'Sistem Giliran Klinik & Farmasi Tanpa Muat Turun',
    walkinTab: 'Lawatan Walk-In',
    apptTab: 'Kod Janji Temu',
    priorityCheck: 'Keutamaan Warga Emas (60+) / Ibu Mengandung / OKU',
    joinWalkinBtn: 'Sertai Giliran Walk-In Sekarang',
    apptLabel: 'Kod Rujukan Janji Temu',
    apptPlaceholder: 'cth. GT-2002',
    verifyApptBtn: 'Daftar Masuk Janji Temu',
    stage1: 'Pendaftaran',
    stage2: 'Bilik Doktor',
    stage3: 'Farmasi',
    aheadLabel: 'Di Hadapan',
    stageEwt: 'Anggaran Tahap Ini',
    totalEwt: 'Jumlah Anggaran',
    mins: 'minit',
    priorityBadge: 'Giliran Keutamaan',
    panelBadge: 'Panel / GL Disahkan',
    emergencyBanner: 'Kes kecemasan diutamakan — masa menunggu dikemas kini secara automatik.',
    avalancheBanner: 'Giliran bergerak lebih pantas daripada jangkaan — sila bersedia berhampiran klinik!',
    softHoldTitle: 'Giliran Terlepas — Tempoh Tangguh 15 Minit Aktif',
    softHoldDesc: 'Tekan butang di bawah sekali untuk masuk semula ke barisan tanpa daftar baharu.',
    rejoinBtn: 'Masuk Semula Barisan (Keutamaan-2)',
    shareBtn: 'Salin Pautan Penjaga',
    copied: 'Pautan langsung disalin!',
    leaveBtn: 'Keluar',
  },
};

function HomeContent() {
  const searchParams = useSearchParams();
  const branchParam = (searchParams.get('branch') || 'KS-SETIA').toUpperCase();
  const tokenParam = searchParams.get('token');

  const [lang, setLang] = useState<'en' | 'bm'>('en');
  const [mode, setMode] = useState<'WALK_IN' | 'APPOINTMENT'>('WALK_IN');
  const [isPriorityReq, setIsPriorityReq] = useState(false);
  const [refCode, setRefCode] = useState('');
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [ticket, setTicket] = useState<LiveQueueTicket | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const t = COPY[lang];

  useEffect(() => {
    const saved = localStorage.getItem('goticket_visit_token');
    const resolved = tokenParam || saved;
    if (resolved) {
      setActiveToken(resolved);
      localStorage.setItem('goticket_visit_token', resolved);
    }
  }, [tokenParam]);

  const fetchLiveTicket = useCallback(async (token: string) => {
    const { data, error } = await supabase.rpc('get_live_queue_ewt', { p_token: token });
    if (error) return;
    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      setTicket(row as LiveQueueTicket);
    } else {
      setTicket(null);
      setActiveToken(null);
      localStorage.removeItem('goticket_visit_token');
    }
  }, []);

  useEffect(() => {
    if (!activeToken) return;
    fetchLiveTicket(activeToken);

    const channel = supabase
      .channel(`goticket-pulse-${activeToken}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queue_pulse' }, () => {
        fetchLiveTicket(activeToken);
      })
      .subscribe();

    const poll = setInterval(() => fetchLiveTicket(activeToken), 2500);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [activeToken, fetchLiveTicket]);

  const handleJoinWalkIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    const { data, error } = await supabase.rpc('join_walkin_queue', {
      p_branch_code: branchParam,
      p_is_priority: isPriorityReq,
      p_panel_verified: false,
      p_staff_id: null,
    });
    setLoading(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !row.success) {
      setErrorMsg(`Unable to join queue (${row?.error_code || 'UNKNOWN'}).`);
      return;
    }
    localStorage.setItem('goticket_visit_token', row.visit_qr_token);
    setActiveToken(row.visit_qr_token);
  };

  const handleAppointmentCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    const { data: verifyData, error: verifyErr } = await supabase.rpc('verify_appointment_slot', {
      p_ref_code: refCode.trim(),
      p_branch_code: branchParam,
    });

    if (verifyErr) {
      setLoading(false);
      setErrorMsg(verifyErr.message);
      return;
    }
    const vRow = Array.isArray(verifyData) ? verifyData[0] : verifyData;
    if (!vRow || !vRow.success) {
      setLoading(false);
      setErrorMsg(`Check-in blocked: ${vRow?.error_code || 'INVALID_REF_CODE'}`);
      return;
    }

    const { data: confirmData, error: confirmErr } = await supabase.rpc('confirm_door_attendance', {
      p_ref_code: refCode.trim(),
      p_branch_code: branchParam,
    });
    setLoading(false);

    if (confirmErr) {
      setErrorMsg(confirmErr.message);
      return;
    }
    const cRow = Array.isArray(confirmData) ? confirmData[0] : confirmData;
    if (!cRow || !cRow.success) {
      setErrorMsg(`Attendance failed: ${cRow?.error_code || 'ERROR'}`);
      return;
    }
    localStorage.setItem('goticket_visit_token', cRow.visit_qr_token);
    setActiveToken(cRow.visit_qr_token);
  };

  const handleP2Reentry = async () => {
    if (!activeToken || !ticket) return;
    setLoading(true);
    await supabase.rpc('request_p2_reentry', {
      p_token: activeToken,
      p_ticket_id: ticket.ticket_id,
    });
    await fetchLiveTicket(activeToken);
    setLoading(false);
  };

  const handleCopyCaregiverLink = () => {
    if (!activeToken) return;
    const shareUrl = `${window.location.origin}/?token=${activeToken}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const primaryHex = ticket?.brand_primary_hex || '#0F2C59';
  const accentHex = ticket?.brand_accent_hex || '#0D9488';

  const stages = [
    { order: 1, code: 'REG', label: t.stage1 },
    { order: 2, code: 'CLN', label: t.stage2 },
    { order: 3, code: 'PHM', label: t.stage3 },
  ];

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center p-4 sm:p-6">
      <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        {/* White-Label Header + Bilingual Toggle */}
        <div
          className="px-6 py-5 text-white flex items-center justify-between"
          style={{ backgroundColor: primaryHex }}
        >
          <div>
            <p className="text-xs uppercase tracking-widest opacity-80">
              {ticket?.org_name || 'GoTicket Enterprise'}
            </p>
            <h1 className="text-lg font-bold">
              {ticket?.branch_name || `Branch ${branchParam}`}
            </h1>
            <p className="text-[11px] opacity-80">{t.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'bm' : 'en')}
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold tracking-wider transition"
          >
            {lang === 'en' ? 'BM | EN' : 'EN | BM'}
          </button>
        </div>

        {/* VIEW 1: HYBRID CHECK-IN (WALK-IN OR APPOINTMENT) */}
        {!ticket ? (
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('WALK_IN');
                  setErrorMsg(null);
                }}
                className={`py-2.5 rounded-xl text-xs font-semibold transition ${
                  mode === 'WALK_IN' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.walkinTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('APPOINTMENT');
                  setErrorMsg(null);
                }}
                className={`py-2.5 rounded-xl text-xs font-semibold transition ${
                  mode === 'APPOINTMENT' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.apptTab}
              </button>
            </div>

            {mode === 'WALK_IN' ? (
              <div className="space-y-4">
                <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPriorityReq}
                    onChange={(e) => setIsPriorityReq(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 text-teal-500 focus:ring-teal-500"
                  />
                  <span className="text-xs text-slate-300 leading-relaxed">{t.priorityCheck}</span>
                </label>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleJoinWalkIn}
                  className="w-full py-3.5 rounded-2xl font-semibold text-sm text-white shadow-lg transition disabled:opacity-50"
                  style={{ backgroundColor: accentHex }}
                >
                  {loading ? '...' : t.joinWalkinBtn}
                </button>
              </div>
            ) : (
              <form onSubmit={handleAppointmentCheckIn} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t.apptLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={refCode}
                    onChange={(e) => setRefCode(e.target.value)}
                    placeholder={t.apptPlaceholder}
                    className="w-full rounded-2xl bg-slate-950 border border-slate-700 px-4 py-3 text-sm text-white uppercase focus:outline-none focus:border-teal-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-2xl font-semibold text-sm text-white shadow-lg transition disabled:opacity-50"
                  style={{ backgroundColor: accentHex }}
                >
                  {loading ? '...' : t.verifyApptBtn}
                </button>
              </form>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <Link href={`/kiosk?branch=${branchParam}`} className="hover:text-teal-400 transition">
                Door QR Kiosk →
              </Link>
              <Link href="/login" className="hover:text-teal-400 transition">
                Staff / Admin Portal →
              </Link>
            </div>
          </div>
        ) : (
          /* VIEW 2: LIVE 3-STAGE QUEUE & EWT TRACKER */
          <div className="p-6 space-y-5">
            {ticket.has_active_emergency && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs text-amber-200">
                ⚠️ {t.emergencyBanner}
              </div>
            )}

            {ticket.has_avalanche_alert && (
              <div className="rounded-2xl bg-sky-500/15 border border-sky-500/40 p-3 text-xs text-sky-200">
                ⚡ {t.avalancheBanner}
              </div>
            )}

            {/* Ticket Number + Commercial Badges */}
            <div className="rounded-2xl bg-slate-950 border border-slate-800 p-5 text-center space-y-2">
              <p className="text-xs uppercase tracking-widest text-slate-400">
                {lang === 'bm' ? ticket.dept_name_bm : ticket.dept_name_en}
              </p>
              <div className="text-5xl font-black tracking-tight text-white">{ticket.ticket_no}</div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-teal-500/15 text-teal-300 border border-teal-500/30">
                  {ticket.status.replace('_', ' ')}
                </span>
                {ticket.room_name && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    {ticket.room_name}
                  </span>
                )}
                {ticket.is_priority && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    ★ {t.priorityBadge}
                  </span>
                )}
                {ticket.panel_verified && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                    ✓ {t.panelBadge}
                  </span>
                )}
              </div>
            </div>

            {/* 3-Stage Progress Bar (REG -> CLN -> PHM) */}
            <div className="grid grid-cols-3 gap-2">
              {stages.map((st) => {
                const isDone = st.order < ticket.stage_order;
                const isCurrent = st.order === ticket.stage_order;
                return (
                  <div
                    key={st.code}
                    className={`p-2.5 rounded-xl border text-center transition ${
                      isCurrent
                        ? 'bg-teal-600/20 border-teal-500 text-white'
                        : isDone
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-slate-950 border-slate-800 text-slate-500'
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase">
                      {isDone ? '✓ ' : `${st.order}. `}
                      {st.code}
                    </p>
                    <p className="text-xs font-medium truncate mt-0.5">{st.label}</p>
                  </div>
                );
              })}
            </div>

            {/* Live Stage & Total EWT Metrics */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 text-center">
                <p className="text-[11px] text-slate-400">{t.aheadLabel}</p>
                <p className="text-xl font-bold text-white mt-0.5">{ticket.patients_ahead}</p>
              </div>
              <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 text-center">
                <p className="text-[11px] text-slate-400">{t.stageEwt}</p>
                <p className="text-xl font-bold text-teal-400 mt-0.5">
                  ~{ticket.ewt_stage_mins} <span className="text-xs font-normal">{t.mins}</span>
                </p>
              </div>
              <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 text-center">
                <p className="text-[11px] text-slate-400">{t.totalEwt}</p>
                <p className="text-xl font-bold text-white mt-0.5">
                  ~{ticket.ewt_total_mins} <span className="text-xs font-normal">{t.mins}</span>
                </p>
              </div>
            </div>

            {/* 15-Minute SOFT_HOLD Grace Re-Entry Card */}
            {ticket.status === 'SOFT_HOLD' && ticket.reentry_count === 0 && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-4 space-y-3">
                <p className="text-sm font-bold text-rose-200">{t.softHoldTitle}</p>
                <p className="text-xs text-rose-300">{t.softHoldDesc}</p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleP2Reentry}
                  className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white transition"
                >
                  {t.rejoinBtn}
                </button>
              </div>
            )}

            {/* Caregiver Share & Exit Actions */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCaregiverLink}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition"
              >
                {copiedLink ? t.copied : t.shareBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('goticket_visit_token');
                  setActiveToken(null);
                  setTicket(null);
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-400 transition"
              >
                {t.leaveBtn}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-xs">Loading GoTicket...</div>}>
      <HomeContent />
    </Suspense>
  );
}
