'use client';

import { useState } from 'react';
import Link from 'next/link';
import { HelpCircle, ChevronDown, ArrowRight, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

const FAQS = [
  {
    q: 'Where can I find my invoices?',
    a: 'Sign in to the customer portal and open Invoices. Select an invoice to review the amount, tax and status.',
  },
  {
    q: 'How are client fees collected?',
    a: 'TaxMate shows UPI, cards and net banking for reference. Online payments are unavailable. Contact your CA for payment instructions.',
  },
  {
    q: 'Does a test payment settle an invoice?',
    a: 'No. The Stripe sandbox is for administrators to check the integration. It never changes an invoice or moves money.',
  },
  {
    q: 'Is TaxMate endorsed by ICAI?',
    a: 'TaxMate is an independent software platform. Check a professional’s credentials directly before engaging them.',
  },
  {
    q: 'How do I get help with my account?',
    a: 'Use Contact Support below and describe the issue. Keep passwords, tax identifiers and payment details out of your message.',
  },
];

export default function FAQPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white relative overflow-hidden py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff08_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none" />
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[640px] h-[300px] bg-emerald-600/10 rounded-full blur-[120px] pointer-events-none" />

      <main className="container mx-auto max-w-3xl space-y-10 relative z-10">
        <div className="text-center space-y-4">
          <span className="px-3.5 py-1.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 text-xs font-semibold rounded-full inline-flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" /> Frequently Asked Questions
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Everything You Need to Know
          </h1>
          <p className="text-sm sm:text-base text-gray-400 max-w-xl mx-auto">
            Find answers about your account, invoices and payment options.
          </p>
        </div>

        <div className="space-y-3.5">
          {FAQS.map((faq, i) => {
            const isOpen = openIndex === i;
            const btnId = `faq-page-btn-${i}`;
            const panelId = `faq-page-panel-${i}`;

            return (
              <div
                key={faq.q}
                className={`bg-[#111111] border rounded-2xl overflow-hidden transition-colors duration-200 ${
                  isOpen
                    ? 'border-emerald-500/40 shadow-[0_6px_24px_-12px_rgba(16,185,129,0.3)]'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                <button
                  id={btnId}
                  type="button"
                  onClick={() => setOpenIndex((prev) => (prev === i ? null : i))}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full p-5 text-left font-semibold text-sm sm:text-base flex items-center justify-between gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <span className={isOpen ? 'text-emerald-400' : 'text-white'}>{faq.q}</span>
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isOpen ? 'bg-emerald-500/15 text-emerald-400' : 'bg-[#1B1B1B] text-gray-400'
                    }`}
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : 'rotate-0'
                      }`}
                    />
                  </span>
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    className="px-5 pb-5 text-xs sm:text-sm text-gray-300 leading-relaxed border-t border-white/10 pt-3.5"
                  >
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-6 sm:p-8 rounded-3xl bg-[#111111] border border-emerald-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4" /> Need Direct Assistance?
            </div>
            <h2 className="text-base font-bold text-white">Need help with your account?</h2>
          </div>
          <div className="flex gap-2.5 shrink-0">
            <Link href="/contact">
              <Button variant="outline" className="border-white/10 text-gray-200 hover:bg-white/5 text-xs rounded-xl">
                Contact Support
              </Button>
            </Link>
            <Link href="/register">
              <Button className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl">
                Get Started <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
