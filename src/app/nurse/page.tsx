'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

interface QueueTicket {
  ticket_id: string;
  visit_id: string;
  appointment_ref_code: string;
  scheduled_slot: string;
  green_pass_verified: boolean;
  ticket_no: string;
  status: string;
  is_emergency: boolean;
  reentry_count: number;
  soft_hold_expires_at: string | null;
  issued_at: string;
  called_at: string | null;
}

export default function NurseConsolePage() {
  const [deptCode, setDeptCode] = useState<'CLN' | 'PHM'>('CLN');
  const [tickets, setTickets] = useState<QueueTicket[]>([]);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem('shqs_staff');
    if (!raw) {
      router.replace('/login');
      return;
    }
    const user = JSON.parse(raw);
    if (user.role !== 'CLINIC_NURSE') {
      router.replace('/login');
      return;
    }
    setAuthorized(true);
  }, [router]);

  const handleLogout = () => {
    sessionStorage.removeItem('shqs_staff');
    router.replace('/login');
  };

  const fetchQueue = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_department_queue', {
      p_dept_code: deptCode,
    });
    if (!error && data) {
      setTickets(data);
    }
  }, [deptCode]);

  const broadcastRef = React.useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    fetchQueue();

    const channel = supabase
      .channel('shqs-global-broadcast')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, () => {
        fetchQueue();
      })
      .subscribe();

    broadcastRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      broadcastRef.current = null;
    };
  }, [deptCode, fetchQueue]);


  const handleAction = async (
    action: 'CALL_NEXT' | 'EMERGENCY_FLAG' | 'COMPLETE_STAGE' | 'SOFT_HOLD' | 'EXPIRE_HOLDS',
    ticketId?: string
  ) => {
    setBusy(true);
    await supabase.rpc('nurse_dispatch_action', {
      p_action: action,
      p_dept_code: deptCode,
      p_ticket_id: ticketId ?? null,
    });
    await broadcastRef.current?.send({
      type: 'broadcast',
      event: 'queue_updated',
      payload: { ts: Date.now() },
    });
    await fetchQueue();
    setBusy(false);
  };

  const handleToggleGreenPass = async (visitId: string, ticketId: string) => {
    setBusy(true);
    await supabase.rpc('toggle_green_pass', {
      p_visit_id: visitId,
      p_ticket_id: ticketId,
    });
    await broadcastRef.current?.send({
      type: 'broadcast',
      event: 'queue_updated',
      payload: { ts: Date.now() },
    });
    await fetchQueue();
    setBusy(false);
  };

  const activeConsults = tickets.filter((t) => t.status === 'IN_CONSULTATION');
  const softHoldQueue = tickets.filter((t) => t.status === 'SOFT_HOLD');
  const waitingQueue = tickets.filter(
    (t) => t.status !== 'IN_CONSULTATION' && t.status !== 'SOFT_HOLD'
  );

  if (!authorized) return null;
  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-[#0F2C59] text-white shadow">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-teal-300 font-bold">
              KKM • Hospital Sultanah Aminah Johor Bahru
            </p>
            <h1 className="text-xl font-extrabold">SHQS Clinic Counter Terminal</h1>
          </div>

          <div className="flex items-center gap-2 bg-blue-950 p-1 rounded-xl border border-blue-800">
            <button
              type="button"
              onClick={() => setDeptCode('CLN')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition ${
                deptCode === 'CLN' ? 'bg-teal-600 text-white' : 'text-blue-200 hover:text-white'
              }`}
            >
              Specialist Clinic (CLN)
            </button>
            <button
              type="button"
              onClick={() => setDeptCode('PHM')}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition ${
                deptCode === 'PHM' ? 'bg-teal-600 text-white' : 'text-blue-200 hover:text-white'
              }`}
            >
              Pharmacy (PHM)
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Active Calls & 15-Min SOFT_HOLD Panel */}
        <section className="lg:col-span-1 space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#0F2C59]">Currently Serving</h2>
              <span className="text-xs font-bold bg-teal-100 text-teal-900 px-2.5 py-1 rounded-full">
                {activeConsults.length} Active
              </span>
            </div>

            <button
              type="button"
              disabled={busy || waitingQueue.length === 0}
              onClick={() => handleAction('CALL_NEXT')}
              className="w-full bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white font-bold py-3.5 rounded-xl shadow mb-4 transition"
            >
              Call Next Patient (Slot-Ordered)
            </button>

            {activeConsults.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6 bg-slate-50 rounded-xl">
                No active patient inside room.
              </p>
            ) : (
              <div className="space-y-3">
                {activeConsults.map((t) => (
                  <div
                    key={t.ticket_id}
                    className="border-2 border-teal-600 bg-teal-50/50 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-3xl font-black text-[#0F2C59]">{t.ticket_no}</span>
                      <span className="text-xs font-mono bg-white px-2 py-1 rounded border">
                        {t.appointment_ref_code}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('COMPLETE_STAGE', t.ticket_id)}
                        className="bg-[#0F2C59] hover:bg-blue-950 text-white font-bold py-2.5 px-2 rounded-lg text-xs transition"
                      >
                        {deptCode === 'CLN' ? 'Complete → Pharmacy' : 'Complete Dispensing'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction('SOFT_HOLD', t.ticket_id)}
                        className="bg-amber-600 hover:bg-amber-700 text-white font-bold py-2.5 px-2 rounded-lg text-xs transition"
                      >
                        No Response (Soft Hold)
                      </button>
                      <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleGreenPass(t.visit_id, t.ticket_id)}
                      className={`w-full font-bold py-2 px-2 rounded-lg text-xs border transition ${
                        t.green_pass_verified
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-400'
                      }`}
                    >
                      {t.green_pass_verified ? '✓ GREEN-PASS Verified (Undo)' : 'Verify GREEN-PASS (Senior/OKU)'}
                    </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 15-Minute SOFT_HOLD Grace Panel */}
          <div className="bg-white rounded-2xl shadow-sm border border-amber-300 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-extrabold text-amber-900">
                15-Min Soft Hold ({softHoldQueue.length})
              </h2>
            </div>

            {softHoldQueue.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4 bg-slate-50 rounded-xl">
                No tickets currently in grace hold.
              </p>
            ) : (
              <div className="space-y-2.5">
                {softHoldQueue.map((t) => (
                  <div
                    key={t.ticket_id}
                    className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-extrabold text-[#0F2C59]">{t.ticket_no}</p>
                      <p className="text-xs text-amber-900 font-mono">
                        Hold until:{' '}
                        {t.soft_hold_expires_at
                          ? new Date(t.soft_hold_expires_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '--:--'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction('EXPIRE_HOLDS', t.ticket_id)}
                      className="bg-red-600 hover:bg-red-700 text-white font-bold px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      Expire Hold
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Slot-Ordered Waiting Queue */}
        <section className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-extrabold text-[#0F2C59]">
              Waiting Queue ({waitingQueue.length})
            </h2>
            <span className="text-xs text-slate-500">
              Ordered by: Emergency → Scheduled Slot → Arrival
            </span>
          </div>

          {waitingQueue.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-10 bg-slate-50 rounded-xl">
              Queue is currently empty.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {waitingQueue.map((t, idx) => (
                <div
                  key={t.ticket_id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xl font-extrabold text-[#0F2C59]">{t.ticket_no}</span>
                        {t.is_emergency && (
                          <span className="bg-red-600 text-white text-xs font-bold px-2 py-0.5 rounded">
                            EMERGENCY
                          </span>
                        )}
                        {t.status === 'REINSERTED_P2' && (
                          <span className="bg-purple-700 text-white text-xs font-bold px-2 py-0.5 rounded">
                            P2 RE-ENTRY
                          </span>
                        )}
                        {t.green_pass_verified && (
                          <span className="bg-emerald-600 text-white text-xs font-bold px-2 py-0.5 rounded">
                            GREEN-PASS
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-mono">
                        Ref: {t.appointment_ref_code} • Slot:{' '}
                        {new Date(t.scheduled_slot).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        • {t.status}
                      </p>
                    </div>
                  </div>

                  {!t.is_emergency && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction('EMERGENCY_FLAG', t.ticket_id)}
                      className="border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 font-bold px-3 py-1.5 rounded-lg text-xs transition"
                    >
                      Flag Emergency
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

