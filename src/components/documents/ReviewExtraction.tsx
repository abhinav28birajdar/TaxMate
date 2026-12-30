'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

type Extraction = { text: string; summary: string; fields: {label:string;value:string}[] };

export function ReviewExtraction({id}:{id:string}) {
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Extraction>();
  const [error,setError]=useState('');
  const [consent,setConsent]=useState(false);
  async function extract() {
    if (busy || !consent) return;
    setBusy(true);
    setError('');
    try {
      const response=await fetch('/api/ocr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentId:id,consent:true})});
      const data=await response.json();
      if (!response.ok || !data.extraction) throw new Error(data.error || 'Unable to read this file.');
      setResult(data.extraction);
    } catch(e) {setError(e instanceof Error ? e.message : 'Extraction unavailable.');}
    finally {setBusy(false);}
  }
  return <section className="space-y-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm">
    <h4 className="font-semibold">Document review</h4>
    {result ? <>
      <p className="text-amber-500">Check these suggestions against the original before using them. TaxMate has not changed your return.</p>
      <p className="whitespace-pre-line break-words">{result.summary}</p>
      <dl>{result.fields.map((f,i)=><div key={i} className="grid grid-cols-2 gap-3 border-t border-border py-2"><dt>{f.label}</dt><dd className="break-words">{f.value}</dd></div>)}</dl>
      <details><summary className="cursor-pointer">Extracted text</summary><p className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap">{result.text}</p></details>
    </> : <>
      <p>Extract text, a summary and suggested fields from a PDF or image up to 5 MB. Saved results are reused.</p>
      <label className="flex items-start gap-2"><input className="mt-1 accent-emerald-500" type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>I am authorised to send this file to Google Gemini for processing and save the results with the document.</label>
      <Button size="sm" disabled={!consent||busy} onClick={extract}>{busy?'Reading document…':'Extract and review'}</Button>
      {error && <p role="alert" className="text-rose-400">{error}</p>}
    </>}
  </section>
}
