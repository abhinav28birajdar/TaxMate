'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, FileText, ArrowLeft, LockKeyhole } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/UnifiedAuthContext';
import { createClient } from '@/utils/supabase/client';

export default function DocumentUploadPage() {
  const router = useRouter();
  const [docCategory, setDocCategory] = useState('Bank Statement');
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();
  const supabase = createClient();

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      toast.error('Please sign in before uploading a document.');
      return;
    }
    if (!selectedFile) {
      toast.error('Choose a PDF, JPG, or PNG file first.');
      return;
    }
    if (selectedFile.size > 10 * 1024 * 1024) {
      toast.error('Files must be smaller than 10 MB.');
      return;
    }

    setUploading(true);
    try {
      const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '-');
      const storagePath = `${user.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(storagePath, selectedFile, { contentType: selectedFile.type, upsert: false });

      if (uploadError) throw uploadError;

      const record = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileKey: storagePath, fileName: selectedFile.name, mimeType: selectedFile.type,
          fileSize: selectedFile.size, documentType: docCategory, isSharedWithCa: false,
        }),
      });
      if (!record.ok) {
        await supabase.storage.from('documents').remove([storagePath]);
        throw Error('Could not save the document. Please try again.');
      }

      toast.success('Document saved to your vault.');
      router.push('/client/documents');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="ws-page-heading flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        <div>
          <h1>Upload document</h1>
          <p>Choose a PDF, JPG or PNG file up to 10 MB.</p>
        </div>
      </div>

      <form onSubmit={handleUpload} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">Document Category *</label>
          <select
            value={docCategory}
            onChange={(e) => setDocCategory(e.target.value)}
            className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="Form 16">Form 16 / Salary Certificate</option>
            <option value="Form 26AS">Form 26AS / AIS / TIS</option>
            <option value="Bank Statement">Bank Statement</option>
            <option value="Investment Proof">80C / 80D Investment Proof</option>
            <option value="GST Sales Invoice">GST Sales & Purchase Invoices</option>
            <option value="PAN / Aadhaar">PAN Card / Aadhaar Verification</option>
          </select>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          className="sr-only"
          onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-4 bg-slate-50/50 dark:bg-slate-800/40 hover:border-primary transition-all cursor-pointer"
        >
          <div className="w-12 h-12 rounded-full bg-emerald-600/10 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-600/20">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">{selectedFile?.name ?? 'Choose a document file'}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">PDF, JPG, or PNG up to 10 MB</p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 rounded-full text-[10px] font-bold">
            <LockKeyhole className="w-3 h-3" /> Share a link from your vault when ready
          </div>
        </button>

        <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={uploading || !selectedFile} className="font-semibold shadow-md shadow-primary/20">
            {uploading ? 'Uploading...' : 'Upload File to Vault'}
          </Button>
        </div>
      </form>
    </div>
  );
}
