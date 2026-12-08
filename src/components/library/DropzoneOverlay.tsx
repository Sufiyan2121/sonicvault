import React, { useEffect, useState } from 'react';
import { CheckCircle2, UploadCloud, X } from 'lucide-react';
import { useImportStore } from '../../stores/useImportStore';
import { useUiStore } from '../../stores/useUiStore';

async function collectFilesFromDataTransfer(dt: DataTransfer): Promise<File[]> {
  const files: File[] = [];
  const items = dt.items;
  if (!items || items.length === 0) {
    return Array.from(dt.files);
  }

  const readEntry = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      await new Promise<void>((resolve) => {
        fileEntry.file(
          (f) => {
            files.push(f);
            resolve();
          },
          () => resolve()
        );
      });
    } else if (entry.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      await new Promise<void>((resolve) => {
        const readBatch = () => {
          reader.readEntries(
            async (entries) => {
              if (entries.length === 0) {
                resolve();
                return;
              }
              for (const child of entries) {
                await readEntry(child);
              }
              readBatch();
            },
            () => resolve()
          );
        };
        readBatch();
      });
    }
  };

  const entries: FileSystemEntry[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const webkitGetAsEntry = (item as DataTransferItem & {
      webkitGetAsEntry?: () => FileSystemEntry | null;
    }).webkitGetAsEntry;
    const entry = webkitGetAsEntry?.call(item);
    if (entry) entries.push(entry);
  }

  if (entries.length > 0) {
    for (const entry of entries) {
      await readEntry(entry);
    }
    return files;
  }

  return Array.from(dt.files);
}

export const DropzoneOverlay: React.FC = () => {
  const [draggingOver, setDraggingOver] = useState(false);
  const { progress, lastSummary, runImport, clearSummary } = useImportStore();
  const navigate = useUiStore((s) => s.navigate);

  useEffect(() => {
    let dragDepth = 0;

    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      setDraggingOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        setDraggingOver(false);
      }
    };

    const onDrop = async (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      setDraggingOver(false);
      if (!e.dataTransfer) return;
      const dropped = await collectFilesFromDataTransfer(e.dataTransfer);
      if (dropped.length > 0) {
        const summary = await runImport(dropped);
        if (summary.imported > 0) {
          navigate('library');
        }
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [runImport, navigate]);

  useEffect(() => {
    if (!lastSummary) return;
    const timer = window.setTimeout(() => clearSummary(), 5000);
    return () => window.clearTimeout(timer);
  }, [lastSummary, clearSummary]);

  return (
    <>
      {draggingOver && (
        <div
          role="dialog"
          aria-label="Drop audio files to import"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none"
        >
          <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[#121212] p-10 text-center shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto mb-4">
              <UploadCloud className="w-8 h-8" />
            </div>
            <div className="text-xl font-extrabold text-white">Drop to Add to Offline Vault</div>
            <p className="text-xs text-[var(--text-secondary)] mt-2">
              Supports MP3, FLAC, M4A, WAV, OGG, and OPUS folders. Duplicates are automatically skipped.
            </p>
          </div>
        </div>
      )}

      {/* Batch Import Progress Pill */}
      {progress && (
        <div className="fixed bottom-24 right-4 z-40 w-80 p-4 rounded-xl bg-[#282828] border border-white/10 shadow-2xl space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-white">
            <span>Importing to Offline Vault...</span>
            <span className="font-mono-tabular text-[var(--accent)]">
              {progress.processed}/{progress.total}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[#4d4d4d] overflow-hidden">
            <div
              style={{ width: `${Math.round((progress.processed / Math.max(1, progress.total)) * 100)}%` }}
              className="h-full bg-[var(--accent)] transition-all"
            />
          </div>
          {progress.currentFile && (
            <div className="text-[11px] text-[var(--text-secondary)] truncate">
              {progress.currentFile}
            </div>
          )}
        </div>
      )}

      {/* Import Summary Toast */}
      {!progress && lastSummary && lastSummary.total > 0 && (
        <div className="fixed bottom-24 right-4 z-40 max-w-sm p-3.5 rounded-xl bg-[#282828] border border-white/10 shadow-2xl flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
          <div className="text-xs text-white flex-1">
            <div className="font-bold">
              Imported {lastSummary.imported} track{lastSummary.imported === 1 ? '' : 's'}
            </div>
            {(lastSummary.skippedDuplicates > 0 || lastSummary.failed > 0) && (
              <div className="text-[var(--text-secondary)] mt-0.5">
                {lastSummary.skippedDuplicates > 0 && `${lastSummary.skippedDuplicates} duplicate(s) skipped`}
                {lastSummary.skippedDuplicates > 0 && lastSummary.failed > 0 && ' • '}
                {lastSummary.failed > 0 && `${lastSummary.failed} failed`}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={clearSummary}
            aria-label="Dismiss import summary"
            className="text-[var(--text-secondary)] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
};
