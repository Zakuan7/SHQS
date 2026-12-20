'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

interface DeptAnalytics {
  dept_code: string;
  dept_name_en: string;
  dept_name_bm: string;
  completed_count: number;
  avg_service_sec: number;
  current_ema_sec: number;
  soft_hold_count: number;
  no_show_count: number;
  active_waiting_count: number;
}

interface DeptConfig {
  dept_id: string;
  dept_code: string;
  dept_name_en: string;
  ema_alpha: number;
  default_slot_sec: number;
}

interface CounterRow {
  counter_id: string;
  dept_id: string;
  room_name: string;
  status: string;
  ema_avg_sec: number;
}

export default function AdminDashboardPage() {
  const [analytics, setAnalytics] = useState<DeptAnalytics[]>([]);
  const [depts, setDepts] = useState<DeptConfig[]>([]);
  const [counters, setCounters] = useState<CounterRow[]>([]);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem('shqs_staff');
    if (!raw) {
      router.replace('/login');
      return;
    }
    const user = JSON.parse(raw);
    if (user.role !== 'SYSTEM_ADMIN') {
      router.replace('/login');
      return;
    }
    setAuthorized(true);
  }, [router]);

  const handleLogout = () => {
    sessionStorage.removeItem('shqs_staff');
    router.replace('/login');
  };

  const [toast, setToast] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    const [anaRes, deptRes, cntRes] = await Promise.all([
      supabase.rpc('get_admin_analytics'),
      supabase.from('departments').select('dept_id, dept_code, dept_name_en, ema_alpha, default_slot_sec').order('dept_code'),
      supabase.from('counters').select('counter_id, dept_id, room_name, status, ema_avg_sec').order('room_name'),
    ]);

    if (anaRes.data) setAnalytics(anaRes.data);
    if (deptRes.data) setDepts(deptRes.data);
    if (cntRes.data) setCounters(cntRes.data);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSaveDept = async (dept: DeptConfig) => {
    setSaving(true);
    setToast(null);
    await supabase.rpc('update_clinic_config', {
      p_dept_code: dept.dept_code,
      p_ema_alpha: Number(dept.ema_alpha),
      p_default_slot_sec: Number(dept.default_slot_sec),
    });
    await loadDashboard();
    setSaving(false);
    setToast(`Updated ${dept.dept_code} EMA & cold-start parameters.`);
  };

  const handleToggleCounter = async (deptCode: string, dept: DeptConfig, counter: CounterRow) => {
    const nextStatus = counter.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setSaving(true);
    await supabase.rpc('update_clinic_config', {
      p_dept_code: deptCode,
      p_ema_alpha: Number(dept.ema_alpha),
      p_default_slot_sec: Number(dept.default_slot_sec),
      p_counter_id: counter.counter_id,
      p_counter_status: nextStatus,
    });
    await loadDashboard();
    setSaving(false);
    setToast(`${counter.room_name} set to ${nextStatus}.`);
  };

  const handleResetDemoVisits = async () => {
    setSaving(true);
    setToast(null);
    await supabase.rpc('reset_demo_visits');
    await loadDashboard();
    setSaving(false);
    setToast('Demo visits reset! Active codes: HSA-10001, HSA-10002, HSA-10003 (Too early: HSA-10004).');
  };

  if (!authorized) return null;
  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      <header className="bg-[#0F2C59] text-white shadow">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-teal-300 font-bold">
              KKM • Hospital Sultanah Aminah Johor Bahru
            </p>
            <h1 className="text-xl font-extrabold">SHQS Operational Analytics & Clinic Config</h1>
          </div>
          <button
              type="button"
              disabled={saving}
              onClick={handleResetDemoVisits}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white transition"
          >
              Reset / Seed Demo Visits
          </button>
          <span className="text-xs font-mono bg-blue-950 border border-blue-700 px-3 py-1.5 rounded-lg">
            PDPA Zero-PII Mode
          </span>
          <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition"
          >
              Logout
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {toast && (
          <div className="bg-emerald-600 text-white font-bold px-4 py-3 rounded-xl text-sm shadow">
            ✓ {toast}
          </div>
        )}

        {/* Section 1: Anonymized Stage Bottleneck Analytics (TC-FUNC-07) */}
        <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <h2 className="text-lg font-extrabold text-[#0F2C59] mb-4">
            Stage Bottleneck & Consultation Metrics (Anonymized)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {analytics.map((a) => (
              <div key={a.dept_code} className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-[#0F2C59]">{a.dept_name_en}</h3>
                  <span className="text-xs font-mono font-bold bg-teal-100 text-teal-900 px-2.5 py-1 rounded">
                    {a.dept_code}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-white p-2.5 rounded-lg border">
                    <p className="text-slate-500">Completed</p>
                    <p className="text-lg font-black text-emerald-700">{a.completed_count}</p>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border">
                    <p className="text-slate-500">Live EMA</p>
                    <p className="text-lg font-black text-[#0F2C59]">
                      {Math.round(a.current_ema_sec / 60)}m
                    </p>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border">
                    <p className="text-slate-500">Waiting</p>
                    <p className="text-lg font-black text-amber-700">{a.active_waiting_count}</p>
                  </div>
                </div>

                <div className="flex justify-between text-xs text-slate-600 pt-1 border-t border-slate-200">
                  <span>Observed Avg: {Math.round(a.avg_service_sec / 60)} mins</span>
                  <span>Soft Holds: {a.soft_hold_count}</span>
                  <span>No-Shows: {a.no_show_count}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: Clinic Parameter & Counter Configuration (TC-FUNC-08) */}
        <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-5">
          <h2 className="text-lg font-extrabold text-[#0F2C59]">
            Department EMA Parameters & Counter Status
          </h2>

          {depts.map((dept, idx) => {
            const deptCounters = counters.filter((c) => c.dept_id === dept.dept_id);
            return (
              <div key={dept.dept_id} className="border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h3 className="font-extrabold text-base text-[#0F2C59]">{dept.dept_name_en}</h3>
                    <p className="text-xs text-slate-500">Configure smoothing factor (α) & cold-start prior</p>
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        EMA Alpha (0.05–0.95)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.05"
                        max="0.95"
                        value={dept.ema_alpha}
                        onChange={(e) => {
                          const copy = [...depts];
                          copy[idx] = { ...dept, ema_alpha: Number(e.target.value) };
                          setDepts(copy);
                        }}
                        className="w-24 px-2.5 py-1.5 border rounded-lg text-sm font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Cold-Start (sec)
                      </label>
                      <input
                        type="number"
                        step="60"
                        min="60"
                        value={dept.default_slot_sec}
                        onChange={(e) => {
                          const copy = [...depts];
                          copy[idx] = { ...dept, default_slot_sec: Number(e.target.value) };
                          setDepts(copy);
                        }}
                        className="w-28 px-2.5 py-1.5 border rounded-lg text-sm font-mono"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveDept(dept)}
                      className="bg-[#0F2C59] hover:bg-blue-950 text-white font-bold px-4 py-2 rounded-lg text-xs"
                    >
                      Save Parameters
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                  {deptCounters.map((c) => (
                    <div
                      key={c.counter_id}
                      className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5 rounded-lg border"
                    >
                      <div>
                        <p className="font-bold text-sm text-slate-800">{c.room_name}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          EMA: {Math.round(c.ema_avg_sec / 60)}m • {c.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleToggleCounter(dept.dept_code, dept, c)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                          c.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                            : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                        }`}
                      >
                        {c.status === 'ACTIVE' ? 'Pause Room' : 'Activate Room'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}
