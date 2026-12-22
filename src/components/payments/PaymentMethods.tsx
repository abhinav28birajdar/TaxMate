import { Building2, CreditCard, Smartphone } from 'lucide-react';

const methods = [
  { name: 'UPI', Icon: Smartphone },
  { name: 'Credit or debit card', Icon: CreditCard },
  { name: 'Net banking', Icon: Building2 },
];

export function PaymentMethods() {
  return (
    <section aria-label="Payment methods" className="rounded-xl border border-white/10 bg-black/20 p-4 text-left">
      <h3 className="text-sm font-semibold text-white">Payment methods</h3>
      <ul className="my-3 flex flex-wrap gap-2">
        {methods.map(({ name, Icon }) => (
          <li key={name} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200">
            <Icon aria-hidden="true" className="h-4 w-4 text-emerald-400" />
            {name}
          </li>
        ))}
      </ul>
      <p className="text-xs leading-5 text-slate-400">
        Online payments are unavailable. Contact your CA for payment instructions.
      </p>
    </section>
  );
}
