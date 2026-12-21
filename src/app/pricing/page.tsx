'use client';

import React, { useState } from 'react';
import Link from 'next/link';

interface Tier {
  code: 'STARTER' | 'GROWTH' | 'ENTERPRISE';
  name: string;
  tagline: string;
  monthlyPrice: string;
  annualPrice: string;
  unit: string;
  highlight?: boolean;
  badge?: string;
  ctaLabel: string;
  ctaHref: string;
  features: string[];
}

const TIERS: Tier[] = [
  {
    code: 'STARTER',
    name: 'Starter',
    tagline: 'For solo GP clinics & dental practices eliminating paper tickets.',
    monthlyPrice: 'RM 149',
    annualPrice: 'RM 119',
    unit: '/ branch / month',
    ctaLabel: 'Try Live Clinic Demo',
    ctaHref: '/?branch=KS-SETIA',
    features: [
      'RM 0 hardware setup (uses existing clinic PC/tablet)',
      'Rolling time-gated Door QR Kiosk (anti-remote spam)',
      'Walk-in patient check-in with live queue position',
      '2-stage clinic flow (Consultation → Pharmacy)',
      'Senior Citizen (60+) & OKU priority flagging',
      'Bilingual Bahasa Melayu & English patient UI',
    ],
  },
  {
    code: 'GROWTH',
    name: 'Growth',
    tagline: 'For high-volume clinics balancing walk-ins, appointments & panels.',
    monthlyPrice: 'RM 349',
    annualPrice: 'RM 279',
    unit: '/ branch / month',
    highlight: true,
    badge: 'Most Popular',
    ctaLabel: 'Launch Staff & Admin Demo',
    ctaHref: '/login',
    features: [
      'Everything in Starter, plus:',
      'Hybrid Walk-In + Appointment slot gate verification',
      'Full 3-stage routing (Registration → Consultation → Pharmacy)',
      'Self-calibrating EMA wait time + 3-min overrun buffer',
      '15-minute Soft-Hold grace window & Priority-2 re-entry',
      'Emergency clinical override & Corporate Panel/GL badges',
      'Stage bottleneck analytics & 1-click CSV export',
    ],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    tagline: 'For clinic chains, polyclinics & private healthcare groups.',
    monthlyPrice: 'RM 799',
    annualPrice: 'RM 649',
    unit: '/ starting / month',
    badge: 'Multi-Branch HQ',
    ctaLabel: 'Explore HQ Rollup Portal',
    ctaHref: '/login',
    features: [
      'Everything in Growth, plus:',
      'Multi-branch HQ Rollup Dashboard across all outlets',
      'Full white-label clinic branding (logo & custom hex palette)',
      'Multi-room active capacity balancing & stage bypass rules',
      'Role-based access (HQ Admin, Branch Admin, Branch Staff)',
      'Zero-PII PDPA-compliant audit logs & priority SLA support',
    ],
  },
];

export default function PricingPage() {
  const [annualBilling, setAnnualBilling] = useState(true);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Top Navigation Bar */}
        <nav className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-teal-600 text-xs font-black tracking-wider text-white">
              GOTICKET
            </span>
            <span className="text-xs text-slate-400">Zero-Install Clinic Queue SaaS</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <Link href="/?branch=KS-SETIA" className="text-slate-300 hover:text-teal-400 transition">
              Patient Tracker
            </Link>
            <Link href="/kiosk?branch=KS-SETIA" className="text-slate-300 hover:text-teal-400 transition">
              Door QR Kiosk
            </Link>
            <Link
              href="/login"
              className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold text-white transition"
            >
              Staff / HQ Login →
            </Link>
          </div>
        </nav>

        {/* Hero Section */}
        <header className="text-center max-w-2xl mx-auto space-y-4">
          <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-teal-500/15 text-teal-300 border border-teal-500/30">
            RM 0 Hardware Lock-In • Built for Malaysian Clinics
          </span>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            Replace RM 12,000 Kiosk Hardware with Smart Cloud Queuing
          </h1>
          <p className="text-sm text-slate-400">
            Deploy in under 10 minutes using your clinic&apos;s existing browser. Zero app downloads for patients, zero thermal paper rolls, and 100% PDPA-safe zero-PII architecture.
          </p>

          {/* Monthly vs Annual Billing Toggle */}
          <div className="inline-flex items-center gap-2 p-1 rounded-2xl bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => setAnnualBilling(false)}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition ${
                !annualBilling ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setAnnualBilling(true)}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition ${
                annualBilling ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Annual Billing (Save 20%)
            </button>
          </div>
        </header>

        {/* 3-Tier SaaS Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {TIERS.map((tier) => (
            <div
              key={tier.code}
              className={`rounded-3xl p-6 flex flex-col justify-between space-y-6 border transition ${
                tier.highlight
                  ? 'bg-slate-900 border-teal-500 shadow-2xl shadow-teal-950/40'
                  : 'bg-slate-900/70 border-slate-800'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-lg font-extrabold text-white">{tier.name}</span>
                  {tier.badge && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        tier.highlight
                          ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                          : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                      }`}
                    >
                      {tier.badge}
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">{tier.tagline}</p>

                <div className="pt-2 border-t border-slate-800">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-white">
                      {annualBilling ? tier.annualPrice : tier.monthlyPrice}
                    </span>
                    <span className="text-xs text-slate-400">{tier.unit}</span>
                  </div>
                  {annualBilling && (
                    <p className="text-[11px] text-teal-400 mt-0.5">
                      Billed annually (was {tier.monthlyPrice}/mo)
                    </p>
                  )}
                </div>

                <ul className="space-y-2.5 pt-2 text-xs text-slate-300">
                  {tier.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-teal-400 font-bold mt-0.5">✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={tier.ctaHref}
                className={`block text-center py-3 rounded-2xl text-xs font-bold transition ${
                  tier.highlight
                    ? 'bg-teal-600 hover:bg-teal-500 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                }`}
              >
                {tier.ctaLabel}
              </Link>
            </div>
          ))}
        </section>

        {/* ROI Comparison Footer Banner */}
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-white">
              Why Clinics Switch from Legacy Hardware Kiosks
            </h2>
            <p className="text-xs text-slate-400">
              Preventing just 3 walk-away consultations per week recovers ~RM 600–RM 1,200/month in retained clinic revenue—paying for GoTicket Growth 2x–3x over.
            </p>
          </div>
          <Link
            href="/login"
            className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white transition"
          >
            Test Enterprise Demo Now →
          </Link>
        </section>
      </div>
    </main>
  );
}
