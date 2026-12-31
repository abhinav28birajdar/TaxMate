import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServiceClient } from '@/lib/backend/supabase';
import { checkRateLimit } from '@/lib/api/auth-middleware';
import { getResolvedClientIdsForUser, getSessionUser, type ServerAuthContext } from '@/lib/api/server-auth';

export const dynamic = 'force-dynamic';

const inputSchema = z.object({
  message: z.string().trim().min(1).max(2500).optional(),
  prompt: z.string().trim().min(1).max(2500).optional(),
  requestId: z.string().uuid().optional(),
  mode: z.enum(['gemini', 'workspace']).default('gemini'),
}).refine(value => value.mode === 'workspace' || value.message || value.prompt);

const fields = 'id, request_id, prompt, reply, source, created_at';
const historySize = 30;
type Source = 'gemini' | 'workspace';
type Database = ReturnType<typeof getServiceClient>;
type Turn = { id: string; request_id: string; prompt: string; reply: string; source: Source; created_at: string };

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

async function recentTurns(db: Database, owner: string, limit = historySize, source?: Source) {
  let query = db.from('ai_chat_turns').select(fields).eq('owner_id', owner);
  if (source) query = query.eq('source', source);
  const { data, error } = await query.order('created_at', { ascending: false })
    .order('id', { ascending: false }).limit(limit).returns<Turn[]>();
  if (error) throw error;
  return (data || []).reverse();
}

async function existingTurn(db: Database, owner: string, requestId: string) {
  const { data, error } = await db.from('ai_chat_turns').select(fields)
    .eq('owner_id', owner).eq('request_id', requestId).maybeSingle().returns<Turn | null>();
  if (error) throw error;
  return data;
}

async function workspaceSummary(auth: ServerAuthContext, db: Database) {
  const clientIds = auth.role === 'CLIENT' ? await getResolvedClientIdsForUser(auth.userId) : null;
  const tasks = db.from('tasks').select('id', { count: 'exact', head: true })
    .not('status', 'in', '(COMPLETED,DONE,CANCELLED)');
  const filings = db.from('tax_filings').select('id', { count: 'exact', head: true })
    .not('status', 'in', '(COMPLETED,CANCELLED)');
  const invoices = db.from('invoices').select('id', { count: 'exact', head: true })
    .in('status', ['SENT', 'VIEWED', 'PARTIALLY_PAID', 'OVERDUE']);
  const deadlines = db.from('compliance_deadlines').select('title,due_date')
    .in('status', ['pending', 'in_progress', 'overdue'])
    .not('due_date', 'is', null).order('due_date').limit(5);
  const [taskResult, filingResult, invoiceResult, deadlineResult] = await Promise.all(clientIds ? [
    tasks.in('client_id', clientIds), filings.in('client_id', clientIds),
    invoices.in('client_id', clientIds), deadlines.in('client_id', clientIds),
  ] : [
    tasks.or(`ca_id.eq.${auth.userId},assigned_to.eq.${auth.userId}`),
    filings.eq('ca_id', auth.userId), invoices.eq('ca_id', auth.userId), deadlines.eq('ca_id', auth.userId),
  ]);
  const error = taskResult.error || filingResult.error || invoiceResult.error || deadlineResult.error;
  if (error) throw error;

  const due = (deadlineResult.data || []).map(row => '• ' + (row.title || 'Compliance item') + ' (' + row.due_date + ')');
  return [
    'Open tasks: ' + taskResult.count,
    'Pending filings: ' + filingResult.count,
    'Unpaid issued invoices: ' + invoiceResult.count,
    '',
    ...(due.length ? ['Open compliance deadlines', ...due] : ['No open compliance deadlines with a due date.']),
  ].join('\n');
}

async function geminiReply(apiKey: string, prompt: string) {
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite';
  if (!/^[a-z0-9][a-z0-9.-]{0,79}$/.test(model)) throw new Error('Invalid Gemini model configuration');
  const turn = (role: 'model' | 'user', text: string) => ({ role, parts: [{ text }] });
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: [
        'You are the TaxMate assistant for general Indian tax and accounting questions.',
        'Distinguish guidance from verified facts, ask for the applicable assessment year and jurisdiction when needed,',
        'and recommend verification of time-sensitive rates, obligations, and dates with official sources.',
        'You have no access to financial records or filing systems. Do not claim to have read a document or completed a filing.',
      ].join(' ') }] },
      contents: [
        turn('user', prompt),
      ],
      generationConfig: { temperature: 0.25, maxOutputTokens: 2048 },
    }),
  });
  if (!response.ok) {
    console.warn('Gemini returned HTTP status', response.status);
    return null;
  }
  const result = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
  };
  const text = result.candidates?.[0]?.content?.parts?.filter(part => !part.thought)
    .map(part => part.text ?? '').join('').trim();
  return text ? Array.from(text).slice(0, 12000).join('') : null;
}

function replyResponse(turn: Turn) {
  return NextResponse.json({ success: true, turn, reply: turn.reply, source: turn.source });
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return fail('Unauthorized', 401);
    const db = getServiceClient();
    const turns = await recentTurns(db, auth.userId);
    return NextResponse.json({ success: true, turns, geminiConfigured: !!process.env.GEMINI_API_KEY?.trim() });
  } catch (error) {
    console.error('AI history lookup failed:', (error as { code?: string })?.code || 'unexpected');
    return fail('Chat history is unavailable.', 503);
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return fail('Unauthorized', 401);

    const input = inputSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return fail('Enter a message of up to 2,500 characters.', 400);
    const { mode, requestId = randomUUID() } = input.data;
    const prompt = mode === 'workspace' ? 'Show my workspace summary' : (input.data.message || input.data.prompt)!;
    const db = getServiceClient();
    const previous = await existingTurn(db, auth.userId, requestId);
    if (previous) {
      return previous.prompt === prompt && previous.source === mode
        ? replyResponse(previous) : fail('This request was already used for a different question.', 409);
    }
    if (!checkRateLimit('ai:' + auth.userId, 8, 60_000)) return fail('Try again in a minute.', 429);

    let reply;
    if (mode === 'workspace') {
      reply = await workspaceSummary(auth, db);
    } else {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) return fail('Gemini is unavailable. Workspace summaries are available here.', 503);
      // Free-tier prompts must not include client identifiers or document content.
      if (/\b[A-Z]{5}\d{4}[A-Z]\b|\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b|(?:\d[ -]?){9,}|[^\s@]+@[^\s@]+\.[^\s@]+|\b[A-Z]{4}0[A-Z0-9]{6}\b/i.test(prompt)) {
        return fail('Remove personal, bank or tax identifiers. Ask a general question instead.', 400);
      }
      try {
        reply = await geminiReply(apiKey, prompt);
      } catch {
        return fail('Gemini is temporarily unavailable. Try again shortly.', 503);
      }
      if (!reply) return fail('Gemini could not answer this request.', 503);
    }

    const { data, error } = await db.from('ai_chat_turns')
      .insert({ owner_id: auth.userId, request_id: requestId, prompt, reply, source: mode })
      .select(fields).single().returns<Turn>();
    if (error?.code === '23505') {
      const saved = await existingTurn(db, auth.userId, requestId);
      return saved?.prompt === prompt && saved.source === mode
        ? replyResponse(saved) : fail('This request was already used for a different question.', 409);
    }
    if (error) throw error;
    return replyResponse(data);
  } catch (error) {
    console.error('AI chat failed:', (error as { code?: string })?.code || 'unexpected');
    return fail('Unable to complete this chat request.', 503);
  }
}
