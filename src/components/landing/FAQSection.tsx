"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, HelpCircle } from "lucide-react";

const faqs = [
  {
    question: "How secure is my clients' data?",
    answer:
      "TaxMate encrypts documents at rest and in transit with TLS 1.3 and PostgreSQL Row Level Security (RLS). Files are stored in private Supabase Storage buckets accessed exclusively via short-lived signed URLs after session and CA/client authorization checks.",
  },
  {
    question: "Can I migrate my existing clients to TaxMate?",
    answer:
      "Yes! You can bulk-add clients directly in your CA Client Roster or import historical GST/ITR records via CSV and APIs. Existing client portals can be invited with one click so historical filings and documents remain organized.",
  },
  {
    question: "Do you support digital signatures (DSC)?",
    answer:
      "Absolutely. TaxMate includes native E-Signature workflow requests tracking signer verification, OTP sign-off, signed file URLs, and full audit timestamps for statutory submissions.",
  },
  {
    question: "Can my staff have restricted access?",
    answer:
      "Yes. Role-Based Access Control (RBAC) across CA, STAFF, CLIENT, and SUPER_ADMIN roles strictly scopes data access so articled clerks and staff only access assigned practice clients and permitted workflows.",
  },
  {
    question: "Is there a white-label option for my firm?",
    answer:
      "Our Enterprise CA Practice tier supports custom firm branding, partner letterhead details on GST invoices, and custom workspace domains. Reach out via Talk to Sales for dedicated firm onboarding.",
  },
];

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleFaq = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  };

  return (
    <section id="faq" className="py-24 bg-[#0A0A0A] relative overflow-hidden text-white">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-emerald-600/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="container mx-auto px-6 lg:px-12 max-w-4xl relative z-10">
        <div className="text-center mb-14 space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
            <HelpCircle className="w-3.5 h-3.5" /> Answers &amp; Platform Details
          </div>
          <h2 className="font-sans text-4xl md:text-5xl font-bold tracking-tight text-white">
            Frequently Asked <span className="text-emerald-500">Questions</span>
          </h2>
          <p className="text-base sm:text-lg text-gray-400 font-light leading-relaxed">
            Everything you need to know about the platform and how it works.
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index;
            const buttonId = `landing-faq-btn-${index}`;
            const panelId = `landing-faq-panel-${index}`;

            return (
              <div
                key={faq.question}
                className={`rounded-2xl bg-[#111111] border transition-colors duration-200 ${
                  isOpen
                    ? "border-emerald-500/40 shadow-[0_6px_24px_-12px_rgba(16,185,129,0.35)]"
                    : "border-white/10 hover:border-white/20"
                }`}
              >
                <button
                  id={buttonId}
                  type="button"
                  onClick={() => toggleFaq(index)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-2xl"
                >
                  <span
                    className={`text-base sm:text-lg font-semibold tracking-tight transition-colors ${
                      isOpen ? "text-emerald-400" : "text-white"
                    }`}
                  >
                    {faq.question}
                  </span>

                  <span
                    className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center transition-all duration-200 ${
                      isOpen
                        ? "bg-emerald-500/15 text-emerald-400"
                        : "bg-[#1C1C1C] text-gray-400"
                    }`}
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : "rotate-0"
                      }`}
                    />
                  </span>
                </button>

                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="px-6 pb-6 pt-3 border-t border-white/10 text-gray-300 font-light leading-relaxed text-sm sm:text-base"
                  >
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-10 text-center text-xs text-gray-400">
          Still have questions?{" "}
          <Link href="/faq" className="text-emerald-400 hover:underline font-semibold">
            View full FAQ library
          </Link>{" "}
          or{" "}
          <Link href="/contact" className="text-emerald-400 hover:underline font-semibold">
            contact support
          </Link>
          .
        </div>
      </div>
    </section>
  );
}
