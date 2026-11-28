import { Download, FileText, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchDocumentBlobUrl } from '../lib/api';
import type { SkpiDocument } from '../types/skpi';

interface DocumentViewerModalProps {
  document: SkpiDocument | null;
  onClose: () => void;
}

export function DocumentViewerModal({ document, onClose }: DocumentViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!document) {
      setBlobUrl(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError(null);

    fetchDocumentBlobUrl(document.id)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat dokumen.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [document]);

  if (!document) return null;

  const isPdf = document.mime_type === 'application/pdf';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{document.file_name}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {(document.file_size / 1024).toFixed(1)} KB
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {blobUrl && (
              <a
                href={blobUrl}
                download={document.file_name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 dark:bg-slate-950 flex items-center justify-center min-h-[420px] p-4 overflow-auto">
          {loading && (
            <div className="flex flex-col items-center gap-2 text-slate-600 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-blue-700 dark:text-blue-400" />
              <span className="text-sm">Memuat dokumen bukti kegiatan...</span>
            </div>
          )}
          {!loading && error && (
            <div className="text-center max-w-sm bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 rounded-lg p-5">
              <p className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
            </div>
          )}
          {!loading && !error && blobUrl && isPdf && (
            <iframe
              src={blobUrl}
              title={document.file_name}
              className="w-full h-[70vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
            />
          )}
          {!loading && !error && blobUrl && !isPdf && (
            <img
              src={blobUrl}
              alt={document.file_name}
              className="max-w-full max-h-[70vh] object-contain rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          )}
        </div>
      </div>
    </div>
  );
}
