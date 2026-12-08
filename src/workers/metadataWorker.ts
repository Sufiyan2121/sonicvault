import { parseSingleAudioFile, type ParsedAudioResult } from '../services/parseAudioMetadata';

export interface WorkerParseRequest {
  id: number;
  file: File;
}

export interface WorkerParseResponse {
  id: number;
  ok: boolean;
  result?: ParsedAudioResult;
  error?: string;
}

self.onmessage = async (event: MessageEvent<WorkerParseRequest>) => {
  const { id, file } = event.data;
  try {
    const result = await parseSingleAudioFile(file);
    const payload: WorkerParseResponse = { id, ok: true, result };
    self.postMessage(payload);
  } catch (err) {
    const payload: WorkerParseResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to parse audio metadata',
    };
    self.postMessage(payload);
  }
};
