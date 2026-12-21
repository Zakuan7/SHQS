'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { GOTICKET_SESSION_KEY, StaffSession } from '@/lib/goticket-types';

interface BranchAnalytics {
  branch_code: string;
  branch_name: string;
  total_visits_today: number;
  walkin_count: number;
  appointment_count: number;
  active_waiting_count: number;
  completed_visits_count: number;
  no_show_count: number;
  no_show_rate_pct: number;
  reg_avg_wait_mins: number;
  cln_avg_wait_mins: number;
  phm_avg_wait_mins: number;
  reg_avg_service_mins: number;
  cln_avg_service_mins: number;
  phm_avg_service_mins: number;
  bottleneck_stage_code: string;
}

interface HqBranchRow {
  branch_id: string;
  branch_code: string;
  branch_name: string;
  city: string | null;
  is_open: boolean;
  total_visits_today: number;
  active_waiting_count: number;
  completed_visits_count: number;
  no_show_rate_pct: number;
  avg_total_wait_mins: number;
  bottleneck_stage_code: string;
}

interface StageConfigRow {
  dept_id: string;
  dept_code: string;
  dept_name_en: string;
  stage_order: number;
  is_open: boolean;
  ema_alpha: number;
  default_slot_sec: number;
  counters: {
    counter_id: string;
    room_name: string;
    status: string;
    ema_avg_sec: number;
  }[];
}

interface DemoSeedRow {
  appointment_ref_code: string | null;
  visit_type: string;
  visit_qr_token: string;
  ticket_no: string;
  stage_code: string;
  status: string;
}

export default function AdminPortalPage() {
  const router = useRouter();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<string>('KS-SETIA');
  const [branchStats, setBranchStats] = useState<BranchAnalytics | null>(null);
  const [hqRows, setHqRows] = useState<HqBranchRow[]>([]);
  const [stages, setStages] = useState<StageConfigRow[]>([]);
  const [demoSeeds, setDemoSeeds] = useState<DemoSeedRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(GOTICKET_SESSION_KEY);
    if (!raw) {
      router.replace('/login');
      return;
    }
    const parsed: StaffSession = JSON.parse(raw);
    if (parsed.role === 'BRANCH_STAFF') {
      router.replace('/nurse');
      return;
    }
    setSession(parsed);
    if (parsed.branch_code) {
      setSelectedBranch(parsed.branch_code);
    }
  }, [router]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadAnalytics = useCallback(async () => {
    if (!session) return;

    const { data: bData } = await supabase.rpc('get_branch_analytics', {
      p_branch_code: selectedBranch,
    });
    const bRow = Array.isArray(bData) ? bData[0] : bData;
    if (bRow) setBranchStats(bRow as BranchAnalytics);

    if (session.role === 'HQ_ADMIN') {
      const { data: hData } = await supabase.rpc('get_hq_analytics', {
        p_org_code: 'KLINIK-SIHAT',
      });
      if (hData) setHqRows(hData as HqBranchRow[]);
    }

    const { data: deptData } = await supabase.rpc('get_branch_stage_config', {
      p_branch_code: selectedBranch,
    });

    if (deptData) setStages(deptData as StageConfigRow[]);
  }, [session, selectedBranch]);

  useEffect(() => {
    if (!session) return;
    loadAnalytics();
  }, [session, loadAnalytics]);

  const handleStageUpdate = async (
    deptCode: string,
    payload: {
      is_open?: boolean;
      ema_alpha?: number;
      default_slot_sec?: number;
      counter_id?: string;
      counter_status?: string;
    }
  ) => {
    if (!session) return;
    setBusy(true);
    const { error } = await supabase.rpc('update_branch_stage_config', {
      p_branch_code: selectedBranch,
      p_dept_code: deptCode,
      p_is_open: payload.is_open ?? null,
      p_ema_alpha: payload.ema_alpha ?? null,
      p_default_slot_sec: payload.default_slot_sec ?? null,
      p_counter_id: payload.counter_id ?? null,
      p_counter_status: payload.counter_status ?? null,
      p_staff_id: session.staff_id,
    });
    setBusy(false);

    if (error) {
      flash(`Config error: ${error.message}`);
      return;
    }
    flash(`Updated ${deptCode} settings at ${selectedBranch}.`);
    await loadAnalytics();
  };

  const handleDemoReset = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('reset_demo_visits', {
      p_branch_code: selectedBranch,
    });
    setBusy(false);

    if (error) {
      flash(`Reset error: ${error.message}`);
      return;
    }
    if (data) setDemoSeeds(data as DemoSeedRow[]);
    flash(`Demo queue reset for ${selectedBranch}!`);
    await loadAnalytics();
  };

  const handleExportCsv = () => {
    if (!branchStats) return;
    const headers = [
      'Branch Code',
      'Branch Name',
      'Total Visits',
      'Walk-Ins',
      'Appointments',
      'Active Waiting',
      'Completed',
      'No-Shows',
      'No-Show Rate (%)',
      'REG Avg Wait (m)',
      'CLN Avg Wait (m)',
      'PHM Avg Wait (m)',
      'Bottleneck Stage',
    ];
    const values = [
      branchStats.branch_code,
      `"${branchStats.branch_name}"`,
      branchStats.total_visits_today,
      branchStats.walkin_count,
      branchStats.appointment_count,
      branchStats.active_waiting_count,
      branchStats.completed_visits_count,
      branchStats.no_show_count,
      branchStats.no_show_rate_pct,
      branchStats.reg_avg_wait_mins,
      branchStats.cln_avg_wait_mins,
      branchStats.phm_avg_wait_mins,
      branchStats.bottleneck_stage_code,
    ];
    const csv = `${headers.join(',')}\n${values.join(',')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `goticket-${branchStats.branch_code}-analytics.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!session) return null;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Enterprise Header */}
        <header className="rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                {session.plan_tier} TIER
              </span>
              <span className="text-xs text-slate-400">{session.org_name}</span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1">
              {session.role === 'HQ_ADMIN'
                ? 'Enterprise HQ & Multi-Branch Operations'
                : `Branch Operations Portal • ${selectedBranch}`}
            </h1>
            <p className="text-xs text-slate-400">
              Admin: <span className="font-mono text-slate-200">{session.staff_code}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {session.role === 'HQ_ADMIN' && (
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="KS-SETIA">KS-SETIA (Setia Alam)</option>
                <option value="KS-SUBANG">KS-SUBANG (SS15 Subang)</option>
              </select>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
            >
              ↓ Export Branch CSV
            </button>

            <Link
              href="/nurse"
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-semibold text-white transition"
            >
              Counter Dispatch →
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

        {notice && (
          <div className="rounded-xl bg-teal-500/15 border border-teal-500/40 px-4 py-2.5 text-xs text-teal-200 font-medium">
            {notice}
          </div>
        )}

        {/* Enterprise HQ Multi-Branch Rollup Table (Visible to HQ_ADMIN) */}
        {session.role === 'HQ_ADMIN' && hqRows.length > 0 && (
          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Enterprise HQ Multi-Branch Rollup (Live)
              </h2>
              <span className="text-[11px] text-slate-400">Click any branch row to inspect</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-4">Branch</th>
                    <th className="py-2.5 px-3">Visits Today</th>
                    <th className="py-2.5 px-3">Active Queue</th>
                    <th className="py-2.5 px-3">Completed</th>
                    <th className="py-2.5 px-3">No-Show %</th>
                    <th className="py-2.5 px-3">Avg Total Wait</th>
                    <th className="py-2.5 pl-3">Bottleneck</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {hqRows.map((row) => (
                    <tr
                      key={row.branch_id}
                      onClick={() => setSelectedBranch(row.branch_code)}
                      className={`cursor-pointer transition hover:bg-slate-800/50 ${
                        selectedBranch === row.branch_code ? 'bg-indigo-500/10' : ''
                      }`}
                    >
                      <td className="py-3 pr-4 font-semibold text-white">
                        {row.branch_name}{' '}
                        <span className="font-mono text-[11px] text-slate-400">
                          ({row.branch_code})
                        </span>
                      </td>
                      <td className="py-3 px-3">{row.total_visits_today}</td>
                      <td className="py-3 px-3 text-teal-300 font-bold">
                        {row.active_waiting_count}
                      </td>
                      <td className="py-3 px-3">{row.completed_visits_count}</td>
                      <td className="py-3 px-3">{row.no_show_rate_pct}%</td>
                      <td className="py-3 px-3">{row.avg_total_wait_mins} mins</td>
                      <td className="py-3 pl-3">
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold text-[10px]">
                          {row.bottleneck_stage_code}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Branch KPI Summary + 3-Stage Bottleneck Breakdown */}
        {branchStats && (
          <section className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <p className="text-[11px] text-slate-400">Total Visits Today</p>
                <p className="text-2xl font-black text-white mt-1">
                  {branchStats.total_visits_today}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {branchStats.walkin_count} Walk-In • {branchStats.appointment_count} Appt
                </p>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <p className="text-[11px] text-slate-400">Active in Queue</p>
                <p className="text-2xl font-black text-teal-400 mt-1">
                  {branchStats.active_waiting_count}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <p className="text-[11px] text-slate-400">Completed Visits</p>
                <p className="text-2xl font-black text-emerald-400 mt-1">
                  {branchStats.completed_visits_count}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <p className="text-[11px] text-slate-400">No-Show Rate</p>
                <p className="text-2xl font-black text-rose-400 mt-1">
                  {branchStats.no_show_rate_pct}%
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {branchStats.no_show_count} expired holds
                </p>
              </div>

              <div className="rounded-2xl bg-slate-900 border border-amber-500/40 p-4">
                <p className="text-[11px] text-amber-300">Primary Bottleneck</p>
                <p className="text-2xl font-black text-amber-400 mt-1">
                  {branchStats.bottleneck_stage_code}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Highest stage wait</p>
              </div>
            </div>

            {/* Per-Stage Wait vs. Service Pace Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  code: 'REG',
                  title: '1. Registration',
                  wait: branchStats.reg_avg_wait_mins,
                  svc: branchStats.reg_avg_service_mins,
                },
                {
                  code: 'CLN',
                  title: '2. Doctor Consultation',
                  wait: branchStats.cln_avg_wait_mins,
                  svc: branchStats.cln_avg_service_mins,
                },
                {
                  code: 'PHM',
                  title: '3. Pharmacy Dispensing',
                  wait: branchStats.phm_avg_wait_mins,
                  svc: branchStats.phm_avg_service_mins,
                },
              ].map((st) => (
                <div
                  key={st.code}
                  className={`rounded-2xl bg-slate-900 border p-4 space-y-2 ${
                    branchStats.bottleneck_stage_code === st.code
                      ? 'border-amber-500/50'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{st.title}</span>
                    {branchStats.bottleneck_stage_code === st.code && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300">
                        BOTTLENECK
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-slate-400">
                      Avg Wait: <strong className="text-white">{st.wait} mins</strong>
                    </span>
                    <span className="text-slate-400">
                      Service Pace: <strong className="text-teal-300">{st.svc} mins</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Stage Routing & Adaptive EMA Configuration */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Branch Workflow Stages &amp; Adaptive EMA Controls ({selectedBranch})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Toggle optional stages (e.g., bypass Registration for express clinics), adjust EMA smoothing α, or open/pause rooms.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {stages.map((st) => (
              <div
                key={st.dept_id}
                className="rounded-2xl bg-slate-950 border border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white">
                      {st.stage_order}. {st.dept_name_en}
                    </span>
                    <span className="ml-2 font-mono text-[11px] text-slate-400">
                      ({st.dept_code})
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStageUpdate(st.dept_code, { is_open: !st.is_open })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      st.is_open
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {st.is_open ? 'ENABLED' : 'BYPASSED'}
                  </button>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">EMA Alpha (α):</span>
                    <select
                      disabled={busy}
                      value={Number(st.ema_alpha)}
                      onChange={(e) =>
                        handleStageUpdate(st.dept_code, { ema_alpha: parseFloat(e.target.value) })
                      }
                      className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
                    >
                      <option value={0.15}>0.15 (Smooth)</option>
                      <option value={0.3}>0.30 (Balanced)</option>
                      <option value={0.5}>0.50 (Fast Adapt)</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Default Slot:</span>
                    <select
                      disabled={busy}
                      value={st.default_slot_sec}
                      onChange={(e) =>
                        handleStageUpdate(st.dept_code, {
                          default_slot_sec: parseInt(e.target.value, 10),
                        })
                      }
                      className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white"
                    >
                      <option value={180}>3 mins (180s)</option>
                      <option value={300}>5 mins (300s)</option>
                      <option value={600}>10 mins (600s)</option>
                      <option value={900}>15 mins (900s)</option>
                    </select>
                  </div>
                </div>

                {/* Rooms / Counters Toggle List */}
                <div className="pt-2 border-t border-slate-800 space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-400">Rooms / Counters:</p>
                  {st.counters?.map((c) => (
                    <div
                      key={c.counter_id}
                      className="flex items-center justify-between text-xs bg-slate-900/80 px-2.5 py-1.5 rounded-lg"
                    >
                      <span className="text-slate-200">{c.room_name}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleStageUpdate(st.dept_code, {
                            counter_id: c.counter_id,
                            counter_status: c.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE',
                          })
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          c.status === 'ACTIVE'
                            ? 'bg-teal-500/20 text-teal-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {c.status}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Pitch & QA Demo Sandbox Reset Panel */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Pitch &amp; QA Demo Sandbox ({selectedBranch})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Resets {selectedBranch} visits &amp; logs and seeds 4 realistic test patients (In-Room, Priority Walk-In, Checked-In Appt, and Pending Appt GT-2002).
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleDemoReset}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-bold text-white transition"
            >
              ↻ Reset {selectedBranch} Demo Queue
            </button>
          </div>

          {demoSeeds.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              {demoSeeds.map((seed, idx) => (
                <div
                  key={`${seed.ticket_no}-${idx}`}
                  className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{seed.ticket_no}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-teal-300 font-bold">
                      {seed.stage_code}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {seed.visit_type}
                    {seed.appointment_ref_code ? ` (${seed.appointment_ref_code})` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500">{seed.status}</p>
                  {seed.visit_qr_token && seed.status !== 'PENDING_CHECKIN' && (
                    <Link
                      href={`/?token=${seed.visit_qr_token}`}
                      target="_blank"
                      className="inline-block pt-1 text-[11px] font-semibold text-teal-400 hover:underline"
                    >
                      Open Patient Live Tracker ↗
                    </Link>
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
