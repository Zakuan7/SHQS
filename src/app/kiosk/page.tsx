'use client';

import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Language, translations } from '@/lib/i18n';

export default function ClinicDoorKioskPage() {
  const [lang, setLang] = useState<Language>('bm');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState<number>(300);

  const t = translations[lang];

  useEffect(() => {
    const updateTimeGatedQr = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const windowSec = 300; // 5-minute rolling time gate
      const timeBucket = Math.floor(nowSec / windowSec);
      const remaining = windowSec - (nowSec % windowSec);

      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
      setQrUrl(`${origin}/?dept=CLN&gate=${timeBucket}`);
      setSecondsLeft(remaining);
    };

    updateTimeGatedQr();
    const timer = setInterval(updateTimeGatedQr, 1000);
    return () => clearInterval(timer);
  }, []);

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <main className="min-h-screen bg-[#0F2C59] text-white flex flex-col justify-between p-6">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between border-b border-blue-800 pb-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-teal-300 font-bold">
            {t.ministryBadge}
          </p>
          <h1 className="text-2xl font-extrabold">{t.hospitalName}</h1>
        </div>
        <button
          type="button"
          onClick={() => setLang(lang === 'bm' ? 'en' : 'bm')}
          className="bg-teal-600 hover:bg-teal-500 text-white font-bold px-4 py-2 rounded-lg text-sm border border-teal-400"
        >
          {lang === 'bm' ? 'BM | EN' : 'EN | BM'}
        </button>
      </header>

      <section className="max-w-xl w-full mx-auto bg-white text-slate-900 rounded-3xl shadow-2xl p-8 text-center space-y-6 my-8">
        <div>
          <span className="inline-block bg-teal-100 text-teal-900 text-xs font-bold uppercase px-3 py-1 rounded-full mb-2">
            Klinik Pakar Perubatan (CLN)
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F2C59]">{t.kioskTitle}</h2>
          <p className="text-slate-600 mt-2 text-base">{t.kioskSubtitle}</p>
        </div>

        <div className="inline-flex p-5 bg-white border-4 border-[#0F2C59] rounded-2xl shadow-inner">
          {qrUrl && <QRCodeSVG value={qrUrl} size={240} level="H" />}
        </div>

        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl py-3 px-4 font-semibold text-sm">
          {t.kioskGateBadge} — <span className="font-mono font-bold">{mins}:{secs}</span>
        </div>
      </section>

      <footer className="text-center text-xs text-blue-200">
        SHQS Time-Gated Physical Presence Kiosk • Zero PII Stored
      </footer>
    </main>
  );
}
