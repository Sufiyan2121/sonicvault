import { create } from 'zustand';
import {
  importAudioFiles,
  type ImportProgress,
  type ImportSummary,
} from '../services/importService';
import { useToastStore } from './useToastStore';

interface ImportState {
  progress: ImportProgress | null;
  lastSummary: ImportSummary | null;
  runImport: (files: FileList | File[]) => Promise<ImportSummary>;
  clearSummary: () => void;
}

export const useImportStore = create<ImportState>((set) => ({
  progress: null,
  lastSummary: null,

  runImport: async (files) => {
    const summary = await importAudioFiles(files, (p) => {
      set({ progress: p.active ? p : null });
    });
    set({ progress: null, lastSummary: summary });
    if (summary.relinked > 0) {
      useToastStore
        .getState()
        .pushToast(`Relinked ${summary.relinked} restored track(s) to Offline Vault`, 'success');
    }
    return summary;
  },

  clearSummary: () => set({ lastSummary: null }),
}));
