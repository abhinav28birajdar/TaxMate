'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, ListChecks, Send, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type ChatMode = 'gemini' | 'workspace';
interface Turn {
  id: string;
  prompt: string;
  reply: string;
  source: ChatMode;
}
interface ChatData {
  success: boolean;
  turns?: Turn[];
  turn?: Turn;
  geminiConfigured?: boolean;
  error?: string;
}

async function readResponse(response: Response): Promise<ChatData> {
  const data: ChatData = await response.json();
  if (!response.ok || !data.success) throw new Error(data.error || 'The chat request failed.');
  return data;
}

export function TaxAssistant({ variant }: { variant: 'ca' | 'client' }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [waitingForHistory, setWaitingForHistory] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const retry = useRef<{ id: string; mode: ChatMode; prompt: string } | undefined>(undefined);
  const lastMessage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setHistoryError('');
    setWaitingForHistory(true);
    fetch('/api/ai/chat', { signal: controller.signal })
      .then(readResponse)
      .then(data => {
        if (controller.signal.aborted) return;
        setTurns(data.turns || []);
        setGeminiConfigured(!!data.geminiConfigured);
      })
      .catch(error => { if (!controller.signal.aborted) setHistoryError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setWaitingForHistory(false); });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => { lastMessage.current?.scrollIntoView({ block: 'nearest' }); }, [turns]);

  async function send(mode: ChatMode) {
    const prompt = mode === 'workspace' ? 'Show my workspace summary' : input.trim();
    if (!prompt || sending) return;
    if (retry.current?.mode !== mode || retry.current?.prompt !== prompt) {
      retry.current = { id: crypto.randomUUID(), mode, prompt };
    }
    setSending(true);
    setSendError('');
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, mode, requestId: retry.current.id }),
      });
      const data = await readResponse(response);
      const turn = data.turn;
      if (turn) setTurns(current => [...current.filter(item => item.id !== turn.id), turn].slice(-30));
      if (mode === 'gemini') setInput('');
      retry.current = undefined;
    } catch (error) {
      setSendError((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send('gemini');
  }

  const ready = !waitingForHistory && !historyError && !sending;

  return (
    <div className={cn('mx-auto space-y-4', variant === 'client' ? 'max-w-5xl p-6' : 'max-w-7xl')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Bot className="h-6 w-6 text-emerald-600 dark:text-emerald-400" /> AI Tax Assistant
          </h1>
          <p className="text-sm text-muted-foreground">Ask general tax questions or see a summary of your TaxMate workspace.</p>
        </div>
        <Button variant="outline" onClick={() => send('workspace')} disabled={!ready}>
          <ListChecks className="mr-2 h-4 w-4" /> Workspace summary
        </Button>
      </div>

      <Card className="flex min-h-[28rem] flex-col overflow-hidden">
        <div className="max-h-[55vh] min-h-72 flex-1 space-y-4 overflow-y-auto p-4" role="log" aria-label="Chat history">
          {waitingForHistory && <p className="text-sm text-muted-foreground">Loading chat history…</p>}
          {historyError && <div className="flex items-center gap-3">
            <p role="alert" className="text-sm text-destructive">{historyError}</p>
            <Button variant="outline" size="sm" onClick={() => setRefresh(current => current + 1)}>Retry</Button>
          </div>}
          {!waitingForHistory && !historyError && turns.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {geminiConfigured ? 'Start with a general tax question or a workspace summary.' : 'Start with a workspace summary.'}
            </p>
          )}
          {turns.map(turn => (
            <div key={turn.id} className="space-y-3">
              <div className="flex items-start justify-end gap-2">
                <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-none bg-emerald-600 p-3 text-sm font-medium text-slate-950">
                  {turn.prompt}
                </p>
                <User className="mt-2 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="flex items-start gap-2">
                <Bot className="mt-2 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <div className="max-w-[85%] rounded-2xl rounded-tl-none border bg-muted/40 p-3">
                  <p className="whitespace-pre-wrap break-words text-sm">{turn.reply}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{turn.source === 'gemini' ? 'Gemini' : 'TaxMate workspace'}</p>
                </div>
              </div>
            </div>
          ))}
          {sending && <p className="text-sm text-muted-foreground" role="status">Preparing your reply…</p>}
          <div ref={lastMessage} />
        </div>
        <form onSubmit={submit} className="space-y-2 border-t p-4">
          <div className="flex gap-2">
            <Input aria-label="Your tax question" placeholder="Ask a general tax question" value={input} maxLength={2500}
              onChange={event => setInput(event.target.value)} disabled={!ready || !geminiConfigured} />
            <Button type="submit" disabled={!ready || !geminiConfigured || !input.trim()} aria-label="Send question"
              className="bg-emerald-600 text-slate-950 hover:bg-emerald-500"><Send className="h-4 w-4" /></Button>
          </div>
          {!waitingForHistory && !historyError && <p className="text-xs text-muted-foreground">
            {geminiConfigured
              ? 'Google may review free-tier prompts. Ask general questions only. Leave out personal, financial and confidential information.'
              : 'Gemini is currently unavailable. You can still request a workspace summary.'}
          </p>}
          {sendError && <p role="alert" className="text-sm text-destructive">{sendError}</p>}
        </form>
      </Card>
    </div>
  );
}
