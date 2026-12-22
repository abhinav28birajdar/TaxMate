import { Metadata } from 'next';
import Link from 'next/link';
import { RegisterForm } from '@/components/auth/RegisterForm';

export const metadata: Metadata = {
  title: 'CA Professional Registration - TaxMate',
  description: 'Register as a verified Chartered Accountant on TaxMate.',
};

export default function CARegisterPage() {
  return (
    <div className="space-y-6 w-full">
      <div className="space-y-2 text-center lg:text-left">
        <h1 className="text-3xl font-extrabold tracking-tight text-white">
          CA Practice Registration
        </h1>
        <p className="text-sm text-slate-400">
          Create your verified ICAI Chartered Accountant practice account.
        </p>
      </div>

      <div className="bg-slate-950/60 p-6 rounded-2xl border border-slate-800/80 shadow-xl space-y-6">
        <RegisterForm initialRole="ca" />
      </div>

      <div className="space-y-3 text-center text-xs text-slate-400">
        <p className="px-4 leading-relaxed">
          By registering, you agree to our{' '}
          <Link href="/terms-of-service" className="text-slate-300 underline underline-offset-4 hover:text-emerald-400 transition-colors">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link href="/privacy-policy" className="text-slate-300 underline underline-offset-4 hover:text-emerald-400 transition-colors">
            Privacy Policy
          </Link>.
        </p>

        <div className="pt-2 border-t border-slate-800/60">
          <p className="text-slate-400">
            Already registered?{' '}
            <Link href="/login" className="text-emerald-400 font-bold hover:text-emerald-300 underline underline-offset-4 transition-colors">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
