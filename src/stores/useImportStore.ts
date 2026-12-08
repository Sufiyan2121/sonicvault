import { create } from 'zustand';
import {
  importAudioFiles,
  type ImportProgress,
  type ImportSummary,
} from '../services/importService';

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
    return summary;
  },

  clearSummary: () => set({ lastSummary: null }),
}));
