'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, ArrowUpRight, MessageCircleMore, X } from 'lucide-react';
import { Portrait } from '@/components/landing/Portraits';
import { useAuth } from '@/hooks/UnifiedAuthContext';
import { topics, guideTopic, privateQuestion } from '@/lib/help-topics';

type Turn = { question: string; topic?: string };

export function HelpWidget() {
  const { user, role } = useAuth();
  const pathname = usePathname();
  if (/\/(calls|chat|ai-assistant)(\/|$)/.test(pathname)) return null;
  return <HelpPanel key={user?.id || 'guest'} role={role} path={pathname} />;
}

function HelpPanel({ role, path }: { role?: string | null; path: string }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [warning, setWarning] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const busy = turns.length > 0 && !turns[turns.length - 1].topic;
  const practice = role === 'CA' || role === 'STAFF';
  const client = role === 'CLIENT';
  const suggestions = practice ? ['clients', 'listing', 'calls'] : client ? ['directory', 'vault', 'meetings'] : ['directory', 'plans', 'email'];

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => { if (open) field.current?.focus(); }, [open]);
  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  async function ask(text: string, preset?: string) {
    const question = text.trim();
    if (!question || busy) return;
    if (privateQuestion(question)) {
      setWarning('Remove personal details, numbers, links and credentials before sending.');
      return;
    }
    setInput('');
    setWarning('');
    setTurns(previous => [...previous.slice(-9), { question, topic: preset }]);
    field.current?.focus();
    if (preset) return;
    let topic = guideTopic(question);
    try {
      const response = await fetch('/api/help', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'omit', signal: AbortSignal.timeout(9000), body: JSON.stringify({ question }),
      });
      if (response.ok) {
        const result = await response.json();
        if (typeof result.topic === 'string' && Object.hasOwn(topics, result.topic)) topic = result.topic;
      }
    } catch { /* The local guide remains available offline. */ }
    setTurns(previous => [...previous.slice(0, -1), { question, topic }]);
  }

  return <div className="tm-assistance" onKeyDown={event => { if (event.key === 'Escape' && open) close(); }}>
    <button className="tm-launch" aria-label={open ? 'Close TaxMate help' : 'Open TaxMate help'} ref={trigger}
      type="button" aria-expanded={open} aria-controls={open ? 'tm-help-panel' : undefined}
      onClick={() => open ? close() : setOpen(true)}>
      <Portrait client />
      <span><MessageCircleMore size={17} /></span>
    </button>
    {open && <section id="tm-help-panel" role="dialog" aria-label="TaxMate help">
      <header>
        <Portrait client />
        <div><strong>TaxMate help</strong><small>Quick answers about the app</small></div>
        <button type="button" aria-label="Close help panel" onClick={close}><X size={19}/></button>
      </header>
      <div className="tm-thread" ref={log} role="log" aria-live="polite">
        <p>Hi! What would you like to do in TaxMate?</p>
        <div className="tm-topics">{suggestions.map(key => <button key={key} type="button" disabled={busy}
          onClick={() => void ask(topics[key].title, key)}>{topics[key].title}<ArrowUpRight size={14}/></button>)}</div>
        {turns.map(({ question, topic }, index) => {
          const answer = topic ? topics[topic] : null;
          const link = (client ? answer?.client : practice ? answer?.ca : undefined) || answer?.public;
          const href = link || (!role ? '/login' : '/faq');
          return <div className="tm-turn" key={index}>
            <p className="tm-question">{question}</p>
            <p>{answer ? answer.answer : 'Looking up your question…'}
              {answer && <Link href={href} onClick={close}>
                {href === '/login' ? 'Sign in' : href === '/faq' ? 'Browse FAQs' : 'Open page'} <ArrowUpRight size={14}/>
              </Link>}
            </p>
          </div>;
        })}
      </div>
      <form onSubmit={event => { event.preventDefault(); void ask(input); }}>
        <div><input type="text" autoComplete="off" aria-label="Ask about TaxMate" ref={field} maxLength={320}
          placeholder="Ask about TaxMate…" value={input} onChange={event => { setWarning(''); setInput(event.target.value); }}/>
          <button type="submit" disabled={busy || !input.trim()} aria-label="Send question"><ArrowUp size={19}/></button>
        </div>
        {warning && <small role="alert">{warning}</small>}
        <small>Google Gemini may process and review typed questions. Leave out personal and financial details.</small>
      </form>
    </section>}
  </div>;
}
