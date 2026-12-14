import { create } from 'zustand';
import {
  checkConverterHealth,
  convertYouTubeToVault,
  type ConverterBitrate,
  type ConverterHealthResult,
  type ConverterJobSnapshot,
} from '../services/converterService';
import { parseYouTubeInput } from '../services/youtubeService';
import { useToastStore } from './useToastStore';
import type { Track } from '../types/music';

export interface ActiveConversionJob {
  videoId: string;
  stage: ConverterJobSnapshot['stage'];
  progress: number;
  title: string;
  error: string | null;
}

interface ConverterState {
  health: ConverterHealthResult | null;
  checkingHealth: boolean;
  jobsByVideoId: Record<string, ActiveConversionJob>;
  controllersByVideoId: Record<string, AbortController>;

  refreshHealth: (overrideUrl?: string) => Promise<ConverterHealthResult>;
  startConversion: (urlOrId: string, bitrate?: ConverterBitrate) => Promise<Track | null>;
  cancelConversion: (videoId: string) => void;
}

export const useConverterStore = create<ConverterState>((set, get) => ({
  health: null,
  checkingHealth: false,
  jobsByVideoId: {},
  controllersByVideoId: {},

  refreshHealth: async (overrideUrl) => {
    set({ checkingHealth: true });
    try {
      const result = await checkConverterHealth(overrideUrl);
      set({ health: result, checkingHealth: false });
      return result;
    } catch {
      set({ checkingHealth: false });
      return {
        configured: false,
        online: false,
        baseUrl: null,
        ytdlpVersion: null,
        ffmpegAvailable: false,
        message: 'Could not check converter status.',
      };
    }
  },

  startConversion: async (urlOrId, bitrate = '192k') => {
    const parsed = parseYouTubeInput(urlOrId);
    if (!parsed.videoId) {
      useToastStore.getState().pushToast('Invalid YouTube URL or video ID', 'error');
      return null;
    }

    const videoId = parsed.videoId;
    if (get().controllersByVideoId[videoId]) {
      useToastStore.getState().pushToast('This track is already converting', 'info');
      return null;
    }

    const controller = new AbortController();
    set((state) => ({
      controllersByVideoId: { ...state.controllersByVideoId, [videoId]: controller },
      jobsByVideoId: {
        ...state.jobsByVideoId,
        [videoId]: {
          videoId,
          stage: 'queued',
          progress: 2,
          title: `YouTube Track (${videoId})`,
          error: null,
        },
      },
    }));

    try {
      const saved = await convertYouTubeToVault({
        urlOrId,
        bitrate,
        signal: controller.signal,
        onProgress: (snap) => {
          set((state) => ({
            jobsByVideoId: {
              ...state.jobsByVideoId,
              [videoId]: {
                videoId,
                stage: snap.stage,
                progress: snap.progress,
                title: snap.title,
                error: snap.error,
              },
            },
          }));
        },
      });

      set((state) => {
        const nextControllers = { ...state.controllersByVideoId };
        delete nextControllers[videoId];
        const nextJobs = { ...state.jobsByVideoId };
        delete nextJobs[videoId];
        return { controllersByVideoId: nextControllers, jobsByVideoId: nextJobs };
      });
      return saved;
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const message = isAbort
        ? 'Conversion cancelled'
        : err instanceof Error
          ? err.message
          : 'MP3 conversion failed';

      if (!isAbort) {
        useToastStore.getState().pushToast(message, 'error', 6000);
      } else {
        useToastStore.getState().pushToast('Conversion cancelled', 'info');
      }

      set((state) => {
        const nextControllers = { ...state.controllersByVideoId };
        delete nextControllers[videoId];
        const nextJobs = { ...state.jobsByVideoId };
        if (isAbort) {
          delete nextJobs[videoId];
        } else {
          nextJobs[videoId] = {
            videoId,
            stage: 'error',
            progress: 0,
            title: state.jobsByVideoId[videoId]?.title ?? videoId,
            error: message,
          };
        }
        return { controllersByVideoId: nextControllers, jobsByVideoId: nextJobs };
      });
      return null;
    }
  },

  cancelConversion: (videoId) => {
    const controller = get().controllersByVideoId[videoId];
    if (controller) {
      controller.abort();
    }
  },
}));
