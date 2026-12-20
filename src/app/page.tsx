'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Language, translations } from '@/lib/i18n';
import DoorQrScanner from '@/components/DoorQrScanner';
import Link from 'next/link';

interface LiveQueueData {
  visit_id: string;
  appointment_ref_code: string;
  scheduled_slot: string;
  green_pass_verified: boolean;
  ticket_id: string;
  dept_code: string;
  dept_name_bm: string;
  dept_name_en: string;
  room_name: string | null;
  ticket_no: string;
  status: string;
  is_emergency: boolean;
  reentry_count: number;
  soft_hold_expires_at: string | null;
  patients_ahead: number;
  ewt_stage_mins: number;
  ewt_pharmacy_mins: number;
  ewt_total_mins: number;
  has_active_emergency: boolean;
  has_avalanche_alert: boolean;
}

function PatientCheckInContent() {
  const [lang, setLang] = useState<Language>('bm');
  const [refCode, setRefCode] = useState('');
  const [verifiedSlot, setVerifiedSlot] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reentering, setReentering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [visitToken, setVisitToken] = useState<string | null>(null);
  const [liveData, setLiveData] = useState<LiveQueueData | null>(null);
  const [visitClosed, setVisitClosed] = useState(false);
  const [holdSecsLeft, setHoldSecsLeft] = useState<number>(0);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(false);
  const [wsStatus, setWsStatus] = useState<'CONNECTING' | 'LIVE' | 'OFFLINE'>('CONNECTING');
  
  const searchParams = useSearchParams();
  const [copiedShare, setCopiedShare] = useState(false);
  
  const [earlySlotInfo, setEarlySlotInfo] = useState<{ ref: string; slot: string } | null>(null);
  const [localHistory, setLocalHistory] = useState<
    Array<{ ref: string; ticket: string; date: string; greenPass: boolean }>
  >([]);

  // Load patient's own device-local visit history on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('shqs_device_history');
      if (saved) setLocalHistory(JSON.parse(saved));
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Caregiver / Proxy Direct Token Access (?token=<UUIDv4>)
  useEffect(() => {
    const sharedToken = searchParams.get('token');
    if (sharedToken && !visitToken) {
      setVerifiedSlot('PROXY_SESSION');
      setVisitToken(sharedToken);
    }
  }, [searchParams, visitToken]);

  const handleShareCaregiverLink = async () => {
    if (!visitToken) return;
    const shareUrl = `${window.location.origin}/?token=${visitToken}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'SHQS Live Queue Tracker',
          text: `${t.ticketHeading}: ${liveData?.ticket_no ?? ''}`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 3000);
      }
    } catch {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 3000);
    }
  };

  const lastAlertKeyRef = useRef<string>('');
  const t = translations[lang];

  const playAlertChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Ignore if browser blocks autoplay audio before interaction
    }
  }, []);

  const triggerSystemAlert = useCallback(
    (key: string, title: string, body: string) => {
      if (lastAlertKeyRef.current === key) return;
      lastAlertKeyRef.current = key;
      playAlertChime();
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    },
    [playAlertChime]
  );

  const enableBrowserAlerts = async () => {
    playAlertChime();
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      setAlertsEnabled(perm === 'granted');
        } else {
      setAlertsEnabled(true);
    }
  };

  const fetchLiveEwt = useCallback(
    async (token: string) => {
      const { data, error } = await supabase.rpc('get_live_queue_ewt', {
        p_token: token,
      });
      if (error) {
        setErrorMsg(`Live EWT RPC Error: ${error.message}`);
        return;
      }
      if (data) {
        if (data.length === 0) {
          setLiveData((prev) => {
            if (prev) {
              const entry = {
                ref: prev.appointment_ref_code,
                ticket: prev.ticket_no,
                date: new Date().toLocaleDateString('en-MY', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }),
                greenPass: prev.green_pass_verified,
              };
              setLocalHistory((oldList) => {
                const updated = [entry, ...oldList.filter((x) => x.ref !== entry.ref)];
                try {
                  localStorage.setItem('shqs_device_history', JSON.stringify(updated));
                } catch {}
                return updated;
              });
            }
            return null;
          });
          setVisitClosed(true);
        } else {
          const row: LiveQueueData = data[0];
          setLiveData(row);
          setVisitClosed(false);

          if (row.has_avalanche_alert) {
            triggerSystemAlert(`avalanche-${row.ticket_id}`, 'SHQS Alert', t.avalancheBannerText);
          } else if (row.patients_ahead >= 1 && row.patients_ahead <= 3 && row.status === 'WAITING') {
            triggerSystemAlert(`near-${row.ticket_id}-${row.patients_ahead}`, 'SHQS Turn Approaching', t.turnNearBannerText);
          }
        }
      }
    },
    [t.avalancheBannerText, t.turnNearBannerText, triggerSystemAlert]
  );

    useEffect(() => {
    if (!visitToken) return;
    setWsStatus('CONNECTING');
    fetchLiveEwt(visitToken);

    const channel = supabase
      .channel('shqs-global-broadcast', {
        config: { broadcast: { self: true } },
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'queue_pulse' }, () => {
        fetchLiveEwt(visitToken);
      })
      .on('broadcast', { event: 'queue_updated' }, () => {
        fetchLiveEwt(visitToken);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setWsStatus('LIVE');
        else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setWsStatus('OFFLINE');
        } else {
          setWsStatus('CONNECTING');
        }
      });

    // Guarantee <= 2s sync resilience even on networks that throttle WebSockets
    const syncInterval = setInterval(() => {
      fetchLiveEwt(visitToken);
    }, 2000);

    const handleOnline = () => {
      setWsStatus('CONNECTING');
      fetchLiveEwt(visitToken);
    };
    const handleOffline = () => setWsStatus('OFFLINE');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(syncInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      supabase.removeChannel(channel);
    };
  }, [visitToken, fetchLiveEwt]);

  // Live 1-second countdown while ticket is in 15-minute SOFT_HOLD
  useEffect(() => {
    if (!liveData || liveData.status !== 'SOFT_HOLD' || !liveData.soft_hold_expires_at) {
      setHoldSecsLeft(0);
      return;
    }

    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(liveData.soft_hold_expires_at!).getTime() - Date.now()) / 1000)
      );
      setHoldSecsLeft(diff);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [liveData]);

  const handleVerifySlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refCode.trim()) return;

    setLoading(true);
    setErrorMsg(null);
    setEarlySlotInfo(null);

    const { data, error } = await supabase.rpc('verify_appointment_slot', {
      p_ref_code: refCode.trim(),
    });

    setLoading(false);

    if (error || !data || data.length === 0) {
      setErrorMsg(t.errGeneric);
      return;
    }

    const result = data[0];
    if (!result.success) {
      if (result.error_code === 'INVALID_REF_CODE') setErrorMsg(t.errInvalidRef);
      else if (result.error_code === 'TOO_EARLY_1HR_GATE') {
        const slotTime = new Date(result.scheduled_slot).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        setEarlySlotInfo({
          ref: refCode.trim().toUpperCase(),
          slot: result.scheduled_slot,
        });
        setErrorMsg(`${t.errTooEarly} ${slotTime}`);
      } else if (result.error_code === 'TOKEN_EXPIRED') setErrorMsg(t.errExpired);
      else setErrorMsg(t.errGeneric);
      return;
    }

    setVerifiedSlot(result.scheduled_slot);
    if (result.already_checked_in && result.visit_qr_token) {
      setVisitClosed(false);
      setVisitToken(result.visit_qr_token);
    }
  };

    const downloadCalendarReminder = (ref: string, slotIso: string) => {
    const start = new Date(slotIso);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SHQS HSAJB//Outpatient Reminder//EN',
      'BEGIN:VEVENT',
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:HSAJB Specialist Clinic Appointment (${ref})`,
      `DESCRIPTION:Appointment Ref: ${ref}. Check-in opens 1 hour before slot at clinic door kiosk.`,
      'LOCATION:Hospital Sultanah Aminah Johor Bahru (HSAJB)',
      'BEGIN:VALARM',
      'TRIGGER:-PT60M',
      'ACTION:DISPLAY',
      'DESCRIPTION:SHQS 1-Hour Check-In Window Open',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SHQS-${ref}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmDoorAttendance = async () => {
    setLoading(true);
    setErrorMsg(null);

    const { data, error } = await supabase.rpc('confirm_door_attendance', {
      p_ref_code: refCode.trim(),
      p_dept_code: 'CLN',
    });

    setLoading(false);

    if (error || !data || data.length === 0 || !data[0].success) {
      setErrorMsg(t.errGeneric);
      return;
    }

    setVisitClosed(false);
    setVisitToken(data[0].visit_qr_token);
  };

  const handleP2Reentry = async () => {
    if (!visitToken || !liveData) return;
    setReentering(true);
    await supabase.rpc('request_p2_reentry', {
      p_token: visitToken,
      p_ticket_id: liveData.ticket_id,
    });
        await fetchLiveEwt(visitToken);
    setReentering(false);
  };

  const resetAll = () => {
    setVisitToken(null);
    setLiveData(null);
    setVerifiedSlot(null);
    setVisitClosed(false);
    setRefCode('');
    setErrorMsg(null);
  };

  const getStatusLabel = (status: string) => {
    if (status === 'IN_CONSULTATION') return t.statusInConsult;
    if (status === 'CALLED') return t.statusCalled;
    if (status === 'SOFT_HOLD') return t.statusSoftHold;
    if (status === 'REINSERTED_P2') return t.statusReinsertedP2;
    if (status === 'PHARMACY_WAITING') return t.statusPharmacy;
    return t.statusWaiting;
  };

  const holdMins = Math.floor(holdSecsLeft / 60);
  const holdRemSecs = String(holdSecsLeft % 60).padStart(2, '0');

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-[#0F2C59] text-white shadow-md">
        <div className="max-w-xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-teal-300 font-semibold">
              {t.ministryBadge}
            </p>
            <h1 className="text-lg sm:text-xl font-bold leading-tight">{t.hospitalName}</h1>
          </div>

          <button
            type="button"
            onClick={() => setLang(lang === 'bm' ? 'en' : 'bm')}
            className="shrink-0 bg-teal-600 hover:bg-teal-500 text-white font-bold px-3.5 py-2 rounded-lg text-sm border border-teal-400 transition"
          >
            {lang === 'bm' ? 'BM | EN' : 'EN | BM'}
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-xl w-full mx-auto px-4 py-6">
        <div className="mb-5">
          <h2 className="text-2xl font-extrabold text-[#0F2C59]">{t.systemTitle}</h2>
          <p className="text-slate-600 text-base mt-1">{t.subtitle}</p>
        </div>

        {visitClosed ? (
          <section className="bg-white rounded-2xl shadow-sm border-2 border-emerald-600 p-6 text-center space-y-4">
            <h3 className="text-2xl font-extrabold text-emerald-800">{t.visitCompletedTitle}</h3>
            <p className="text-slate-600 text-base">{t.visitCompletedDesc}</p>
            <button
              type="button"
              onClick={resetAll}
              className="w-full bg-[#0F2C59] text-white font-bold py-3.5 rounded-xl text-base"
            >
              {t.newCheckInBtn}
            </button>
          </section>
        ) : !verifiedSlot ? (
          <>
            <form
              onSubmit={handleVerifySlot}
              className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-5"
            >
              <div>
                <label htmlFor="refCode" className="block text-base font-bold text-slate-800 mb-2">
                  {t.refCodeLabel}
                </label>
                <input
                  id="refCode"
                  type="text"
                  value={refCode}
                  onChange={(e) => setRefCode(e.target.value)}
                  placeholder={t.refCodePlaceholder}
                  className="w-full text-xl font-mono uppercase tracking-wider px-4 py-3.5 rounded-xl border-2 border-slate-300 focus:border-teal-600 focus:outline-none"
                  required
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="bg-red-50 border-l-4 border-red-600 text-red-800 p-4 rounded-r-xl text-base font-medium space-y-3"
                >
                  <p>{errorMsg}</p>
                  {earlySlotInfo && (
                    <button
                      type="button"
                      onClick={() => downloadCalendarReminder(earlySlotInfo.ref, earlySlotInfo.slot)}
                      className="w-full bg-[#0F2C59] hover:bg-blue-950 text-white font-bold py-2.5 px-3 rounded-lg text-xs transition"
                    >
                      📅 {t.addCalendarBtn}
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#0F2C59] hover:bg-blue-950 disabled:opacity-50 text-white text-lg font-bold py-4 rounded-xl shadow transition"
              >
                {loading ? t.checkingIn : t.verifySlotBtn}
              </button>

              <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 space-y-1.5 text-sm text-teal-950">
                <p className="font-semibold">• {t.gateRuleNote}</p>
                <p>• {t.privacyNote}</p>
              </div>
            </form>

            {localHistory.length > 0 && (
              <div className="mt-6 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#0F2C59]">{t.historyHeading}</h3>
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem('shqs_device_history');
                      setLocalHistory([]);
                    }}
                    className="text-xs text-red-600 hover:underline font-semibold"
                  >
                    {t.clearHistoryBtn}
                  </button>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {localHistory.map((item, idx) => (
                    <div key={`${item.ref}-${idx}`} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-bold font-mono text-slate-900">
                          {item.ref} • {item.ticket}
                        </p>
                        <p className="text-slate-500">{item.date}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {item.greenPass && (
                          <span className="bg-emerald-100 text-emerald-900 font-bold px-2 py-0.5 rounded">
                            GREEN-PASS
                          </span>
                        )}
                        <span className="bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded">
                          ✓ {t.receiptCompletedBadge}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>          
        ) : !visitToken || !liveData ? (
          <section className="bg-white rounded-2xl shadow-sm border-2 border-teal-600 p-6 space-y-5 text-center">
            <div className="inline-block bg-emerald-100 text-emerald-900 font-bold px-3.5 py-1.5 rounded-full text-xs">
              ✓ {t.slotVerifiedBadge} • {refCode.trim().toUpperCase()}
            </div>

            <h3 className="text-xl font-extrabold text-[#0F2C59]">{t.doorGateTitle}</h3>
            <p className="text-slate-600 text-base leading-relaxed">{t.doorGateDesc}</p>

            <DoorQrScanner
              onValidScan={handleConfirmDoorAttendance}
              openLabel={t.openCameraBtn}
              stopLabel={t.stopCameraBtn}
              invalidQrMsg={t.invalidDoorQrErr}
              cameraDeniedMsg={t.cameraDeniedErr}
            />

            <div className="pt-2 border-t border-slate-200 space-y-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleConfirmDoorAttendance}
                className="w-full bg-teal-700 hover:bg-teal-600 text-white font-bold py-3 rounded-xl text-sm transition"
              >
                {t.doorGateSimulateBtn}
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="w-full text-slate-500 hover:text-slate-800 text-xs font-semibold py-1"
              >
                {t.newCheckInBtn}
              </button>
            </div>
          </section>
        ) : (
          <section className="space-y-4">
            {/* Consecutive No-Show Avalanche Banner (TC-FUNC-05) */}
            {liveData.has_avalanche_alert && (
              <div
                role="alert"
                className="bg-amber-500 text-slate-950 p-4 rounded-2xl shadow font-extrabold text-sm border-2 border-amber-700"
              >
                ⚡ {t.avalancheBannerText}
              </div>
            )}

            {/* Emergency Delay Banner (TC-FUNC-03) */}
            {liveData.has_active_emergency && (
              <div
                role="alert"
                className="bg-red-600 text-white p-4 rounded-2xl shadow font-bold text-sm"
              >
                {t.emergencyBannerText}
              </div>
            )}

            {/* 2–3 Turns Away Approaching Banner */}
            {liveData.patients_ahead >= 1 &&
              liveData.patients_ahead <= 3 &&
              liveData.status === 'WAITING' && (
                <div className="bg-teal-700 text-white p-3.5 rounded-2xl shadow font-bold text-sm">
                  🔔 {t.turnNearBannerText}
                </div>
              )}

            {/* 15-Minute SOFT_HOLD Grace Window & One-Time Re-Entry Card (TC-FUNC-04) */}
            {liveData.status === 'SOFT_HOLD' && (
              <div className="bg-amber-50 border-2 border-amber-500 rounded-2xl p-5 space-y-3 text-center shadow">
                <h3 className="text-lg font-extrabold text-amber-950">{t.softHoldTitle}</h3>
                <div className="text-4xl font-mono font-black text-red-700">
                  {holdMins}:{holdRemSecs}
                </div>
                <p className="text-sm text-amber-900">{t.softHoldDesc}</p>
                {liveData.reentry_count === 0 && holdSecsLeft > 0 && (
                  <button
                    type="button"
                    disabled={reentering}
                    onClick={handleP2Reentry}
                    className="w-full bg-[#0F2C59] hover:bg-blue-950 text-white font-bold py-3.5 rounded-xl text-base shadow transition"
                  >
                    {reentering ? t.reenteringBtn : t.reenterQueueBtn}
                  </button>
                )}
              </div>
            )}

            <div className="bg-white rounded-2xl shadow-md border-2 border-teal-600 overflow-hidden">
              <div className="bg-teal-700 text-white px-5 py-3 flex items-center justify-between">
                <span className="text-sm font-bold uppercase tracking-wider">
                  {lang === 'bm' ? liveData.dept_name_bm : liveData.dept_name_en}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-mono font-bold px-2.5 py-1 rounded-full ${
                    wsStatus === 'LIVE'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-500'
                      : wsStatus === 'CONNECTING'
                      ? 'bg-amber-950 text-amber-300 border border-amber-500'
                      : 'bg-red-950 text-red-300 border border-red-500'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      wsStatus === 'LIVE'
                        ? 'bg-emerald-400 animate-pulse'
                        : wsStatus === 'CONNECTING'
                        ? 'bg-amber-400 animate-ping'
                        : 'bg-red-400'
                    }`}
                  />
                  {wsStatus} • {liveData.appointment_ref_code}
                </span>
              </div>

              <div className="p-6 text-center space-y-5">
                <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                  <div
                    className={`py-2 rounded-lg ${
                      liveData.dept_code === 'CLN'
                        ? 'bg-[#0F2C59] text-white'
                        : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    1. {lang === 'bm' ? 'Klinik Pakar' : 'Specialist Clinic'}
                  </div>
                  <div
                    className={`py-2 rounded-lg ${
                      liveData.dept_code === 'PHM'
                        ? 'bg-[#0F2C59] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    2. {lang === 'bm' ? 'Farmasi' : 'Pharmacy'}
                  </div>
                </div>

                <div>
                  <p className="text-xs uppercase font-bold text-slate-500">{t.ticketHeading}</p>
                  <div className="text-6xl font-black tracking-tight text-[#0F2C59] mt-1">
                    {liveData.ticket_no}
                  </div>
                </div>

                                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span
                    className={`inline-block font-bold px-4 py-1.5 rounded-full text-sm ${
                      liveData.status === 'IN_CONSULTATION'
                        ? 'bg-emerald-600 text-white'
                        : liveData.status === 'SOFT_HOLD'
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {getStatusLabel(liveData.status)}
                  </span>

                  {liveData.reentry_count >= 1 && (
                    <span className="inline-block bg-purple-100 text-purple-900 font-bold px-3 py-1.5 rounded-full text-xs">
                      {t.reentryUsedBadge}
                    </span>
                  )}
                </div>

                {liveData.room_name && (
                  <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 font-extrabold py-2 px-4 rounded-xl text-base">
                    {t.roomAssignedLabel}: {liveData.room_name}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-left">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <p className="text-xs text-slate-500 font-semibold">{t.patientsAheadLabel}</p>
                    <p className="text-2xl font-black text-[#0F2C59] mt-0.5">
                      {liveData.patients_ahead}
                    </p>
                  </div>

                  <div className="bg-teal-50 p-3.5 rounded-xl border border-teal-200">
                    <p className="text-xs text-teal-800 font-semibold">{t.stageEwtLabel}</p>
                    <p className="text-2xl font-black text-teal-900 mt-0.5">
                      ~{liveData.ewt_stage_mins} {t.minsUnit}
                    </p>
                  </div>

                  {liveData.dept_code === 'CLN' && (
                    <>
                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                        <p className="text-xs text-slate-500 font-semibold">{t.pharmacyEwtLabel}</p>
                        <p className="text-lg font-extrabold text-slate-800 mt-0.5">
                          ~{liveData.ewt_pharmacy_mins} {t.minsUnit}
                        </p>
                      </div>
                      <div className="bg-blue-50 p-3.5 rounded-xl border border-blue-200">
                        <p className="text-xs text-blue-900 font-semibold">{t.totalEwtLabel}</p>
                        <p className="text-lg font-extrabold text-[#0F2C59] mt-0.5">
                          ~{liveData.ewt_total_mins} {t.minsUnit}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {/* Statutory Billing Triage: GREEN-PASS vs. External KKM Payment Deep-Link (TC-FUNC-06) */}
                {liveData.green_pass_verified ? (
                  <div className="bg-emerald-50 border-2 border-emerald-600 rounded-2xl p-4 text-left space-y-1">
                    <p className="text-sm font-extrabold text-emerald-900">
                      ✓ {t.greenPassBadgeTitle}
                    </p>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      {t.greenPassBadgeDesc}
                    </p>
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-slate-300 rounded-2xl p-4 text-left space-y-2.5">
                    <div>
                      <p className="text-sm font-extrabold text-[#0F2C59]">{t.payExternalTitle}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{t.payExternalDesc}</p>
                    </div>
                    <a
                      href={`https://anm.gov.my{encodeURIComponent(
                        liveData.appointment_ref_code
                      )}&facility=HSAJB`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full text-center bg-[#0F2C59] hover:bg-blue-950 text-white font-bold py-2.5 px-3 rounded-xl text-xs transition"
                    >
                      {t.payExternalBtn}
                    </a>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleShareCaregiverLink}
                  className="w-full font-bold py-2.5 rounded-xl text-xs border border-blue-300 bg-blue-50 hover:bg-blue-100 text-[#0F2C59] transition"
                >
                  {copiedShare ? `✓ ${t.shareCopiedToast}` : `🔗 ${t.shareCaregiverBtn}`}
                </button>

                <button
                  type="button"
                  onClick={enableBrowserAlerts}
                  className={`w-full font-bold py-2.5 rounded-xl text-xs border transition ${
                    alertsEnabled
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                      : 'bg-amber-50 border-amber-400 text-amber-950 hover:bg-amber-100'
                  }`}
                >
                  {alertsEnabled ? `✓ ${t.alertsEnabledBadge}` : `🔔 ${t.enableAlertsBtn}`}
                </button>

                <p className="text-xs text-slate-600 bg-slate-100 p-3 rounded-lg">
                  {t.emergencyDisclaimer}
                </p>

                <button
                  type="button"
                  onClick={resetAll}
                  className="w-full border-2 border-slate-300 hover:bg-slate-100 text-slate-700 font-bold py-3 rounded-xl text-sm transition"
                >
                  {t.newCheckInBtn}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
      <footer className="max-w-xl w-full mx-auto px-4 py-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
        <span>SHQS • PDPA 2010 Zero-PII</span>
        <div className="flex items-center gap-3">
          <Link href="/kiosk" className="hover:text-[#0F2C59] font-semibold">
            Door Kiosk
          </Link>
          <span>•</span>
          <Link href="/login" className="hover:text-[#0F2C59] font-semibold">
            Staff Portal
          </Link>
        </div>
      </footer>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="p-6 text-center text-slate-600">Loading SHQS...</div>}>
      <PatientCheckInContent />
    </Suspense>
  );
}
