import Link from 'next/link';
import { ArrowRight, ArrowUpRight, ShieldCheck, UserRound, BriefcaseBusiness } from 'lucide-react';

const guides = {
  "for-individuals": [
    "For individuals",
    "Bring your records to your CA",
    "Keep documents, questions and return reviews together. Start with the financial year you want to file for.",
    "Create a client account",
    "/register/client",
    "Find a CA",
    "/find-ca",
    [
      [
        "Choose your accountant",
        "Browse practitioner profiles, compare service fees and agree on the work before sharing files.",
        "Browse practitioners",
        "/find-ca"
      ],
      [
        "Prepare your records",
        "Collect Form 16, bank interest statements and relevant investment proofs. Label files with the financial year and check the sharing choice on each upload.",
        "Open document vault",
        "/client/documents/upload"
      ],
      [
        "Review before approval",
        "Compare income, deductions and taxes with your records. Ask for changes or approve the draft. Keep the official acknowledgement after filing.",
        "Review my returns",
        "/client/tax-returns"
      ]
    ]
  ],
  "for-chartered-accountants": [
    "For chartered accountants",
    "Manage work across your practice",
    "Connect each client’s documents, due dates, requests and review decisions to their work in TaxMate.",
    "Create a CA account",
    "/register/ca",
    "Compare plans",
    "/pricing",
    [
      [
        "Set up your practice",
        "Complete your professional profile, check your public details and define services and fees. Share your availability before accepting meetings.",
        "Manage services",
        "/ca/services"
      ],
      [
        "Organise client work",
        "Add a client, confirm their linked account and assign the next step. Use the task board to track pending and completed work.",
        "View task board",
        "/ca/tasks/kanban"
      ],
      [
        "Check records and request review",
        "Reconcile purchases with GSTR-2B, review differences and request client feedback on a prepared return. Retain evidence of submission separately.",
        "Open reconciliation",
        "/ca/gst/reconciliation"
      ]
    ]
  ],
  "security": [
    "Security",
    "Protect your TaxMate account",
    "Check who has access before sharing tax documents, starting a consultation or approving a return.",
    "Account settings",
    "/login",
    "Privacy policy",
    "/privacy-policy",
    [
      [
        "Keep access private",
        "Use a unique password. Never give anyone an OTP, password or verification link. If you lose a device, reset your password and sign out other devices in settings.",
        "Reset password",
        "/forgot-password"
      ],
      [
        "Check each recipient",
        "Use the document vault for records, check the linked CA and share only what the engagement needs. Avoid putting identity numbers or tax files in public contact forms.",
        "Read the privacy policy",
        "/privacy-policy"
      ],
      [
        "Report suspicious activity",
        "Send the date, the page and a short description of what happened. Leave passwords, identity numbers and copies of returns out of your report.",
        "Contact support",
        "/contact"
      ]
    ]
  ]
} as const;

export function Guide({slug}: {slug: keyof typeof guides}) {
  const [label, title, description, action, href, secondary, alt, steps] = guides[slug];
  const Icon = slug === 'security' ? ShieldCheck : slug === 'for-individuals' ? UserRound : BriefcaseBusiness;
  return <article className="bg-background text-foreground">
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-32 sm:pt-40">
      <div className="grid items-start gap-10 lg:grid-cols-[.95fr_1.05fr] lg:gap-20">
        <header className="lg:sticky lg:top-32">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><Icon size={18}/>{label}</span>
          <h1 className="mt-5 text-balance text-4xl font-bold tracking-tight sm:text-5xl lg:leading-[1.1]">{title}</h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-muted-foreground">{description}</p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Link href={href} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800">{action}<ArrowRight size={16}/></Link>
            <Link href={alt} className="text-sm font-semibold hover:underline">{secondary}</Link>
          </div>
        </header>
        <ol className="divide-y divide-border rounded-2xl border border-border bg-card px-6 sm:px-9">
          {steps.map(([heading,body,link,path],index) => <li key={heading} className="flex gap-5 py-7">
            <span aria-hidden className="pt-1 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">0{index+1}</span>
            <div><h2 className="text-lg font-semibold tracking-tight">{heading}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
            <Link href={path} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-400">{link}<ArrowUpRight size={15}/></Link></div>
          </li>)}
        </ol>
      </div>
    </div>
  </article>
}
