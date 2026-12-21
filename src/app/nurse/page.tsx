'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { GOTICKET_SESSION_KEY, StaffSession, StageCode } from '@/lib/goticket-types';

interface QueueRow {
  ticket_id: string;
  visit_id: string;
  visit_type: 'WALK_IN' | 'APPOINTMENT';
  appointment_ref_code: string | null;
  effective_priority_time: string;
  is_priority: boolean;
  panel_verified: boolean;
  ticket_no: string;
  status: string;
  is_emergency: boolean;
  reentry_count: number;
  soft_hold_expires_at: string | null;
  issued_at: string;
  called_at: string | null;
}

interface CounterOption {
  counter_id: string;
  room_name: string;
  status: string;
  ema_avg_sec: number;
}

const STAGES: { code: StageCode; label: string }[] = [
  { code: 'REG', label: '1. Registration' },
  { code: 'CLN', label: '2. Consultation' },
  { code: 'PHM', label: '3. Pharmacy' },
];

export default function NurseConsolePage() {
  const router = useRouter();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [activeBranch, setActiveBranch] = useState<string>('KS-SETIA');
  const [activeStage, setActiveStage] = useState<StageCode>('CLN');
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [counters, setCounters] = useState<CounterOption[]>([]);
  const [selectedCounter, setSelectedCounter] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Assisted Walk-In Modal state (for elderly / no-phone patients)
  const [showWalkinModal, setShowWalkinModal] = useState(false);
  const [assistPriority, setAssistPriority] = useState(false);
  const [assistPanel, setAssistPanel] = useState(false);

  useEffect(() => {
    const raw = localStorage.getItem(GOTICKET_SESSION_KEY);
    if (!raw) {
      router.replace('/login');
      return;
    }
    const parsed: StaffSession = JSON.parse(raw);
    setSession(parsed);
    if (parsed.branch_code) {
      setActiveBranch(parsed.branch_code);
    }
  }, [router]);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const loadCounters = useCallback(async () => {
    const { data } = await supabase
      .from('counters')
      .select('counter_id, room_name, status, ema_avg_sec, departments!inner(dept_code, branches!inner(branch_code))')
      .eq('departments.dept_code', activeStage)
      .eq('departments.branches.branch_code', activeBranch)
      .eq('status', 'ACTIVE');

    if (data) {
      const list = data as unknown as CounterOption[];
      setCounters(list);
      if (list.length > 0 && !list.some((c) => c.counter_id === selectedCounter)) {
        setSelectedCounter(list[0].counter_id);
      }
    }
  }, [activeBranch, activeStage, selectedCounter]);

  const loadQueue = useCallback(async () => {
    const { data } = await supabase.rpc('get_department_queue', {
      p_branch_code: activeBranch,
      p_dept_code: activeStage,
    });
    if (data) setQueue(data as QueueRow[]);
  }, [activeBranch, activeStage]);

  useEffect(() => {
    if (!session) return;
    loadCounters();
    loadQueue();

    const channel = supabase
      .channel(`staff-console-${activeBranch}-${activeStage}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queue_pulse' }, () => {
        loadQueue();
        loadCounters();
      })
      .subscribe();

    const poll = setInterval(() => {
      loadQueue();
    }, 2500);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
    };
  }, [session, activeBranch, activeStage, loadCounters, loadQueue]);

  const runDispatch = async (action: string, ticketId: string | null = null) => {
    if (!session) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('nurse_dispatch_action', {
      p_action: action,
      p_branch_code: activeBranch,
      p_dept_code: activeStage,
      p_counter_id: selectedCounter || null,
      p_ticket_id: ticketId,
      p_staff_id: session.staff_id,
    });
    setBusy(false);

    if (error) {
      showNotice(`Error: ${error.message}`);
      return;
    }
    if (!data) {
      showNotice('No eligible ticket for that action.');
      return;
    }
    await loadQueue();
    await loadCounters();
  };

  const handleToggleBadge = async (visitId: string, ticketId: string, badgeType: 'PRIORITY' | 'PANEL') => {
    if (!session) return;
    setBusy(true);
    await supabase.rpc('toggle_visit_badges', {
      p_visit_id: visitId,
      p_badge_type: badgeType,
      p_ticket_id: ticketId,
      p_staff_id: session.staff_id,
    });
    setBusy(false);
    await loadQueue();
  };

  const handleAssistedWalkIn = async () => {
    if (!session) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('join_walkin_queue', {
      p_branch_code: activeBranch,
      p_is_priority: assistPriority,
      p_panel_verified: assistPanel,
      p_staff_id: session.staff_id,
    });
    setBusy(false);

    if (error) {
      showNotice(`Walk-in failed: ${error.message}`);
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.success) {
      showNotice(`Issued ${row.ticket_no} -> Stage ${row.first_stage_code}`);
      setShowWalkinModal(false);
      setAssistPriority(false);
      setAssistPanel(false);
      setActiveStage(row.first_stage_code as StageCode);
      await loadQueue();
    }
  };

  if (!session) return null;

  const inConsultation = queue.filter((q) => q.status === 'IN_CONSULTATION');
  const waitingList = queue.filter((q) => q.status !== 'IN_CONSULTATION');

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Enterprise Header */}
        <header className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-teal-500/15 text-teal-400 border border-teal-500/30">
                {session.plan_tier}
              </span>
              <span className="text-xs text-slate-400">{session.org_name}</span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1">
              Counter Dispatch Terminal • {activeBranch}
            </h1>
            <p className="text-xs text-slate-400">
              Logged in as <span className="font-mono text-slate-200">{session.staff_code}</span> ({session.role})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {session.role === 'HQ_ADMIN' && (
              <select
                value={activeBranch}
                onChange={(e) => setActiveBranch(e.target.value)}
                className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="KS-SETIA">KS-SETIA (Setia Alam)</option>
                <option value="KS-SUBANG">KS-SUBANG (SS15 Subang)</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowWalkinModal(true)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
            >
              + Issue Assisted Walk-In
            </button>

            <Link
              href="/admin"
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
            >
              Admin / Analytics →
            </Link>

            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(GOTICKET_SESSION_KEY);
                router.push('/login');
              }}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs text-slate-400"
            >
              Sign Out
            </button>
          </div>
        </header>

        {toast && (
          <div className="rounded-xl bg-teal-500/15 border border-teal-500/40 px-4 py-2.5 text-xs text-teal-200 font-medium">
            {toast}
          </div>
        )}

        {/* 3-Stage Switcher + Room Selector + Primary Dispatch Actions */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {STAGES.map((st) => (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => setActiveStage(st.code)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                    activeStage === st.code
                      ? 'bg-teal-600 text-white shadow'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-400">Active Room:</label>
              <select
                value={selectedCounter}
                onChange={(e) => setSelectedCounter(e.target.value)}
                className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white"
              >
                {counters.map((c) => (
                  <option key={c.counter_id} value={c.counter_id}>
                    {c.room_name} (EMA: {Math.round(c.ema_avg_sec / 60)}m)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={busy}
              onClick={() => runDispatch('CALL_NEXT')}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white transition"
            >
              ▶ Call Next Patient ({activeStage})
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => runDispatch('EXPIRE_HOLDS')}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-300 transition"
            >
              Expire Overdue Soft-Holds
            </button>
          </div>
        </section>

        {/* Currently Serving / In Consultation */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Currently Serving in {activeStage} ({inConsultation.length})
          </h2>

          {inConsultation.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-5 text-xs text-slate-500">
              No patient currently inside {activeStage}. Click &ldquo;Call Next Patient&rdquo; to dispatch.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {inConsultation.map((item) => (
                <div
                  key={item.ticket_id}
                  className="rounded-2xl bg-slate-900 border border-emerald-500/40 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-2xl font-black text-white">{item.ticket_no}</span>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300">
                          {item.visit_type}
                        </span>
                        {item.is_emergency && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300">
                            EMERGENCY
                          </span>
                        )}
                        {item.is_priority && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300">
                            ★ PRIORITY
                          </span>
                        )}
                        {item.panel_verified && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-300">
                            ✓ PANEL
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runDispatch('COMPLETE_STAGE', item.ticket_id)}
                      className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white transition"
                    >
                      ✓ Complete Stage →
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runDispatch('SOFT_HOLD', item.ticket_id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[11px] font-semibold"
                    >
                      15m Soft-Hold (No-Show Grace)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleBadge(item.visit_id, item.ticket_id, 'PANEL')}
                      className="px-3 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 text-[11px] font-semibold"
                    >
                      Toggle Panel/GL
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Waiting & Soft-Hold Queue */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Waiting & Grace Hold Queue ({waitingList.length})
          </h2>

          {waitingList.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/60 border border-slate-800 p-5 text-xs text-slate-500">
              Queue is empty for {activeStage}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {waitingList.map((item) => (
                <div
                  key={item.ticket_id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-bold text-white">{item.ticket_no}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-teal-300">
                        {item.status}
                      </span>
                      <span className="text-xs text-slate-400">
                        {item.visit_type}
                        {item.appointment_ref_code ? ` (${item.appointment_ref_code})` : ''}
                      </span>
                      {item.is_emergency && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300">
                          EMERGENCY
                        </span>
                      )}
                      {item.is_priority && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300">
                          ★ PRIORITY
                        </span>
                      )}
                      {item.panel_verified && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-300">
                          ✓ PANEL
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy || item.is_emergency}
                      onClick={() => runDispatch('EMERGENCY_FLAG', item.ticket_id)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 text-rose-300 text-[11px] font-semibold"
                    >
                      🚨 Emergency
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleBadge(item.visit_id, item.ticket_id, 'PRIORITY')}
                      className="px-2.5 py-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 text-[11px] font-semibold"
                    >
                      ★ Priority
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleBadge(item.visit_id, item.ticket_id, 'PANEL')}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 text-[11px] font-semibold"
                    >
                      ✓ Panel
                    </button>

                    {item.status === 'SOFT_HOLD' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runDispatch('EXPIRE_HOLDS', item.ticket_id)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold"
                      >
                        Mark No-Show
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Assisted Walk-In Modal */}
      {showWalkinModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">
              Issue Assisted Walk-In ({activeBranch})
            </h3>
            <p className="text-xs text-slate-400">
              For elderly or walk-in visitors without a smartphone. Automatically routes to Stage 1.
            </p>

            <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={assistPriority}
                onChange={(e) => setAssistPriority(e.target.checked)}
                className="rounded border-slate-700"
              />
              <span>Senior Citizen (60+) / Pregnant / OKU Priority</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={assistPanel}
                onChange={(e) => setAssistPanel(e.target.checked)}
                className="rounded border-slate-700"
              />
              <span>Corporate Panel / Insurance GL Verified</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowWalkinModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleAssistedWalkIn}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white"
              >
                {busy ? 'Issuing...' : 'Issue Ticket Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

