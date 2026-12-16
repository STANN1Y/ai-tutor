import type {
  Course,
  Section,
  Source,
  SourceChapter,
  SourceGroup,
  SourceKind,
  Turn,
  StreamEvent,
  Citation,
  Cover,
  StudyScope,
  SummaryMode,
  SummaryResult,
  QuizQuestion,
  QuizQuestionType,
  Difficulty,
} from './types';

const API_BASE = '/api';

function errorMessageFromBody(data: unknown, fallback: string): string {
  if (typeof data === 'string' && data.trim()) return data.trim();
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    const detail = record.detail ?? record.message ?? record.error;
    if (typeof detail === 'string' && detail.trim()) return detail.trim();
    if (Array.isArray(detail)) {
      const messages = detail
        .map(item => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') {
            const msg = (item as { msg?: unknown }).msg;
            return typeof msg === 'string' ? msg : '';
          }
          return '';
        })
        .filter(Boolean);
      if (messages.length > 0) return messages.join('; ');
    }
  }
  return fallback;
}

async function readErrorResponse(res: Response, fallback: string): Promise<string> {
  const text = await res.text().catch(() => '');
  if (!text) return fallback;
  try {
    return errorMessageFromBody(JSON.parse(text), fallback);
  } catch {
    return text.trim() || fallback;
  }
}

async function fetchJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, options);
  if (!res.ok) {
    throw new Error(
      await readErrorResponse(res, `Request failed (HTTP ${res.status})`)
    );
  }
  return res.json() as Promise<T>;
}

export interface CreateCourseInput {
  code?: string;
  title: string;
  term?: string;
  cover: Cover;
}

export interface AddRichSourceInput {
  title: string;
  kind: SourceKind;
  group?: SourceGroup;
  url?: string;
  pastedText?: string;
  examYear?: string;
  examType?: string;
  chapters?: SourceChapter[];
}

export interface UpdateSourceInput {
  title?: string;
  kind?: SourceKind;
  group?: SourceGroup;
  needsReview?: boolean;
  examYear?: string;
  examType?: string;
  chapters?: SourceChapter[];
}

export const api = {
  courses: {
    list: () => fetchJson<Course[]>('/courses'),
    get: (id: string) => fetchJson<Course>(`/courses/${id}`),
    create: (data: CreateCourseInput) =>
      fetchJson<Course>('/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    listSources: (courseId: string) => fetchJson<Source[]>(`/courses/${courseId}/sources`),
    addSource: (
      courseId: string,
      files: File[],
      meta?: {
        kind?: SourceKind;
        group?: SourceGroup;
        examYear?: string;
        examType?: string;
      }
    ) => {
      const form = new FormData();
      for (const file of files) {
        form.append('files', file);
      }
      if (meta?.kind) form.append('kind', meta.kind);
      if (meta?.group) form.append('group', meta.group);
      if (meta?.examYear) form.append('examYear', meta.examYear);
      if (meta?.examType) form.append('examType', meta.examType);
      return fetchJson<Source[]>(`/courses/${courseId}/sources`, {
        method: 'POST',
        body: form,
      });
    },
    addRichSource: (courseId: string, data: AddRichSourceInput) =>
      fetchJson<Source>(`/courses/${courseId}/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    updateSource: (courseId: string, sourceId: string, patch: UpdateSourceInput) =>
      fetchJson<Source>(`/courses/${courseId}/sources/${sourceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      }),
  },

  study: {
    generateSummary: (courseId: string, scope: StudyScope, mode: SummaryMode) =>
      fetchJson<SummaryResult>(`/courses/${courseId}/study/summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, mode }),
      }),
    generateQuiz: (
      courseId: string,
      scope: StudyScope,
      options: { count: number; type: QuizQuestionType; difficulty?: Difficulty }
    ) =>
      fetchJson<QuizQuestion[]>(`/courses/${courseId}/study/quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, ...options }),
      }),
  },

  sections: {
    get: (courseId: string, sectionId: string) =>
      fetchJson<Section>(`/courses/${courseId}/sections/${sectionId}`),
  },

  turns: {
    list: (sectionId: string) => fetchJson<Turn[]>(`/sections/${sectionId}/turns`),
    create: (sectionId: string, answer: string) =>
      fetchJson<Turn>(`/sections/${sectionId}/turns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
      }),
    stream: function (sectionId: string, turnId: string, signal: AbortSignal): AsyncGenerator<StreamEvent> {
      return (async function* () {
        const res = await fetch(`${API_BASE}/sections/${sectionId}/turns/${turnId}/stream`, { signal });
        if (!res.ok) {
          throw new Error(
            await readErrorResponse(res, `Stream failed (HTTP ${res.status})`)
          );
        }
        if (!res.body) throw new Error('Stream failed');

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let finished = false;

        const parseFrame = (frame: string): StreamEvent | null => {
          const dataLines = frame
            .split('\n')
            .filter(line => line.startsWith('data:'))
            .map(line => line.slice(5).trim());
          if (dataLines.length === 0) return null;
          try {
            return JSON.parse(dataLines.join('\n')) as StreamEvent;
          } catch {
            return null;
          }
        };

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              finished = true;
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            const frames = buffer.split('\n\n');
            buffer = frames.pop() || '';
            for (const frame of frames) {
              const event = parseFrame(frame);
              if (event) yield event;
            }
          }
          buffer += decoder.decode();
          if (buffer.trim()) {
            const event = parseFrame(buffer);
            if (event) yield event;
          }
        } finally {
          if (!finished) {
            try {
              await reader.cancel();
            } catch {
              // Ignore cancellation failures on an already-closed stream.
            }
          }
          reader.releaseLock();
        }
      })();
    },
  },

  citations: {
    get: (citationId: string) => fetchJson<Citation>(`/citations/${citationId}`),
  },
};
