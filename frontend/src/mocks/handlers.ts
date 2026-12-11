import { http, HttpResponse, delay } from 'msw';
import {
  fixtureCourses,
  fixtureSources,
  fixtureTurns,
  getCourse,
  getSources,
  getTurns,
  getDailyCard,
  inferGroupFromKindAndTitle,
} from './fixtures';
import { buildScopedSummary, getScopedQuestions } from './studyFixtures';
import type {
  Course,
  Section,
  Source,
  SourceChapter,
  SourceGroup,
  SourceKind,
  Turn,
  Citation,
  StreamEvent,
  DailyCard,
  StudyScope,
  SummaryMode,
  QuizQuestionType,
  Difficulty,
} from '../lib/types';

const COURSE_DELAY = 220;

function findSection(sectionId: string): { course: Course; section: Section } | undefined {
  for (const course of fixtureCourses) {
    const section = course.sections.find(s => s.id === sectionId);
    if (section) return { course, section };
  }
  return undefined;
}

function deriveCourseCode(title: string): string {
  const words = title
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'SUBJ 101';
  if (words.length === 1) return `${words[0].slice(0, 4).toUpperCase()} 101`;
  const initials = words
    .slice(0, 4)
    .map(w => w[0])
    .join('')
    .toUpperCase();
  return `${initials} 101`;
}

function inferKindFromFilename(filename: string, provided?: SourceKind): SourceKind {
  if (provided) return provided;
  const lower = filename.toLowerCase();
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'slides';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'notes';
  if (lower.includes('exam') || lower.includes('midterm') || lower.includes('final')) return 'past-exam';
  if (lower.includes('quiz') || lower.includes('question')) return 'question-set';
  if (lower.includes('book') || lower.includes('chapter') || lower.includes('reader')) return 'book';
  if (lower.includes('explain') || lower.includes('guide')) return 'explanation';
  return 'pdf';
}

const demoNote =
  "Good distinction. Episodic is autobiographical; semantic is general knowledge. Now: which system is impaired first in early Alzheimer's?";
const demoExplanation =
  "Episodic memory records personal events and depends heavily on the hippocampus. Semantic memory stores general facts and draws on wider temporal cortex. In early Alzheimer's, episodic memory is typically the first to fail while semantic memory is relatively spared — which is why a patient may forget this morning's appointment but still know the capital of France.";
const demoCitations: Citation[] = [
  {
    id: 'cit-1',
    sourceId: 'src-3',
    title: 'Chapter 7: Memory Systems',
    titleAr: 'الفصل ٧: أنظمة الذاكرة',
    page: 88,
    quote:
      "Episodic memory is typically the first system affected in Alzheimer's disease, while semantic memory remains relatively intact in the early stages.",
    quoteAr:
      'غالباً ما تكون الذاكرة العرضية أول نظام يتأثر في مرض ألزهايمر، بينما تبقى الذاكرة الدلالية سليمة نسبياً في المراحل المبكرة.',
  },
];

export const handlers = [
  http.get('/api/courses', async () => {
    await delay(COURSE_DELAY);
    return HttpResponse.json(fixtureCourses);
  }),

  http.get('/api/courses/:id', async ({ params }) => {
    await delay(COURSE_DELAY);
    const course = getCourse(params.id as string);
    if (!course) return HttpResponse.json({ message: 'Course not found' }, { status: 404 });
    return HttpResponse.json(course);
  }),

  http.post('/api/courses', async ({ request }) => {
    await delay(COURSE_DELAY);
    const data = (await request.json()) as {
      code?: string;
      title: string;
      term?: string;
      cover: Course['cover'];
    };
    const newCourse: Course = {
      code: data.code?.trim() ? data.code.trim().toUpperCase() : deriveCourseCode(data.title),
      title: data.title.trim(),
      term: data.term?.trim() || undefined,
      cover: data.cover || 'cobalt',
      id: `course-${Date.now()}`,
      createdAt: new Date().toISOString(),
      sections: [],
    };
    fixtureCourses.push(newCourse);
    fixtureSources[newCourse.id] = [];
    return HttpResponse.json(newCourse, { status: 201 });
  }),

  http.get('/api/courses/:id/sources', async ({ params }) => {
    await delay(COURSE_DELAY);
    return HttpResponse.json(getSources(params.id as string));
  }),

  http.post('/api/courses/:id/sources', async ({ params, request }) => {
    await delay(COURSE_DELAY * 2.5);
    const contentType = request.headers.get('content-type') || '';
    const courseId = params.id as string;
    const sources = fixtureSources[courseId] || [];

    if (contentType.includes('application/json')) {
      const payload = (await request.json()) as {
        title: string;
        kind: SourceKind;
        group?: SourceGroup;
        url?: string;
        pastedText?: string;
        examYear?: string;
        examType?: string;
        chapters?: SourceChapter[];
      };

      const inferred = inferGroupFromKindAndTitle(payload.kind, payload.title);
      const chosenGroup = payload.group || inferred.group;
      const newSource: Source = {
        id: `src-${Date.now()}`,
        title: payload.title.trim(),
        kind: payload.kind,
        group: chosenGroup,
        autoGroup: inferred.group,
        needsReview: payload.group ? payload.group === 'needs-review' : inferred.needsReview,
        reviewReason: !payload.group && inferred.needsReview ? inferred.reason : undefined,
        reviewReasonAr: !payload.group && inferred.needsReview ? inferred.reasonAr : undefined,
        processingState: 'ready',
        url: payload.url,
        pastedText: payload.pastedText,
        examYear: payload.examYear || undefined,
        examType: payload.examType || undefined,
        chapters: payload.chapters,
        pages: payload.pastedText
          ? Math.max(1, Math.ceil(payload.pastedText.length / 1200))
          : undefined,
        addedAt: new Date().toISOString(),
      };
      sources.push(newSource);
      fixtureSources[courseId] = sources;
      return HttpResponse.json(newSource, { status: 201 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const kindOverride = (formData.get('kind') as SourceKind | null) || undefined;
    const groupOverride = (formData.get('group') as SourceGroup | null) || undefined;
    const examYear = (formData.get('examYear') as string | null) || undefined;
    const examType = (formData.get('examType') as string | null) || undefined;

    const kind = inferKindFromFilename(file.name, kindOverride);
    const inferred = inferGroupFromKindAndTitle(kind, file.name);
    const chosenGroup = groupOverride || inferred.group;

    const chapters: SourceChapter[] | undefined =
      kind === 'book' || chosenGroup === 'books'
        ? [
            {
              id: `ch-${Date.now()}-1`,
              number: 1,
              title: 'Chapter 1: Foundations',
              pageRange: 'pp. 1–18',
            },
            {
              id: `ch-${Date.now()}-2`,
              number: 2,
              title: 'Chapter 2: Core Methods',
              pageRange: 'pp. 19–40',
            },
          ]
        : undefined;

    const newSource: Source = {
      id: `src-${Date.now()}`,
      title: file.name,
      kind,
      group: chosenGroup,
      autoGroup: inferred.group,
      needsReview: groupOverride ? groupOverride === 'needs-review' : inferred.needsReview,
      reviewReason: !groupOverride && inferred.needsReview ? inferred.reason : undefined,
      reviewReasonAr: !groupOverride && inferred.needsReview ? inferred.reasonAr : undefined,
      processingState: 'ready',
      pages: Math.max(1, Math.ceil(file.size / 20_000)),
      originalFileName: file.name,
      originalSize: file.size,
      examYear: examYear || undefined,
      examType: examType || undefined,
      chapters,
      addedAt: new Date().toISOString(),
    };
    sources.push(newSource);
    fixtureSources[courseId] = sources;
    return HttpResponse.json(newSource, { status: 201 });
  }),

  http.patch('/api/courses/:id/sources/:sourceId', async ({ params, request }) => {
    await delay(180);
    const courseId = params.id as string;
    const sourceId = params.sourceId as string;
    const sources = fixtureSources[courseId] || [];
    const target = sources.find(s => s.id === sourceId);
    if (!target) {
      return HttpResponse.json({ message: 'Source not found' }, { status: 404 });
    }
    const patch = (await request.json()) as Partial<Source>;
    if (patch.title !== undefined) target.title = patch.title.trim() || target.title;
    if (patch.kind !== undefined) target.kind = patch.kind;
    if (patch.group !== undefined) {
      target.group = patch.group;
      target.needsReview = patch.group === 'needs-review';
    }
    if (patch.needsReview !== undefined) target.needsReview = patch.needsReview;
    if (patch.examYear !== undefined) target.examYear = patch.examYear || undefined;
    if (patch.examType !== undefined) target.examType = patch.examType || undefined;
    if (patch.chapters !== undefined) target.chapters = patch.chapters;
    return HttpResponse.json(target);
  }),

  http.post('/api/courses/:id/study/summary', async ({ params, request }) => {
    await delay(350);
    const course = getCourse(params.id as string);
    if (!course) return HttpResponse.json({ message: 'Course not found' }, { status: 404 });
    const sources = getSources(course.id);
    const { scope, mode } = (await request.json()) as {
      scope: StudyScope;
      mode: SummaryMode;
    };
    return HttpResponse.json(buildScopedSummary(course, sources, scope, mode));
  }),

  http.post('/api/courses/:id/study/quiz', async ({ params, request }) => {
    await delay(300);
    const course = getCourse(params.id as string);
    if (!course) return HttpResponse.json({ message: 'Course not found' }, { status: 404 });
    const sources = getSources(course.id);
    const { scope, count, type, difficulty } = (await request.json()) as {
      scope: StudyScope;
      count: number;
      type: QuizQuestionType;
      difficulty?: Difficulty;
    };
    return HttpResponse.json(
      getScopedQuestions(course, sources, scope, { count, type, difficulty })
    );
  }),

  http.get('/api/courses/:courseId/sections/:sectionId', async ({ params }) => {
    await delay(COURSE_DELAY);
    const course = getCourse(params.courseId as string);
    const section = course?.sections.find(s => s.id === params.sectionId);
    if (!section) return HttpResponse.json({ message: 'Section not found' }, { status: 404 });
    return HttpResponse.json(section);
  }),

  http.get('/api/sections/:sectionId/turns', async ({ params }) => {
    await delay(COURSE_DELAY);
    return HttpResponse.json(getTurns(params.sectionId as string));
  }),

  http.post('/api/sections/:sectionId/turns', async ({ params, request }) => {
    await delay(COURSE_DELAY);
    const { answer } = (await request.json()) as { answer: string };
    const found = findSection(params.sectionId as string);
    const newTurn: Turn = {
      id: `turn-${Date.now()}`,
      sectionId: params.sectionId as string,
      prompt: found?.section.prompt || 'Respond to the prompt.',
      answer,
      citations: [],
      createdAt: new Date().toISOString(),
    };
    const turns = fixtureTurns[params.sectionId as string] || [];
    turns.push(newTurn);
    fixtureTurns[params.sectionId as string] = turns;
    return HttpResponse.json(newTurn, { status: 201 });
  }),

  http.get('/api/sections/:sectionId/turns/:turnId/stream', async ({ params }) => {
    const turns = fixtureTurns[params.sectionId as string] || [];
    const turn = turns.find(t => t.id === params.turnId);
    const note =
      turn?.note ||
      (turns.length >= 3
        ? "That's the distinction. The hippocampus carries episodic recall; semantic memory leans on wider temporal cortex. Keep the concrete example; it is doing the work."
        : demoNote);
    const explanation = turn?.explanation || demoExplanation;
    const citations = turn?.citations.length ? turn.citations : demoCitations;

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let closed = false;
        const send = (event: StreamEvent) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          } catch {
            closed = true;
          }
        };

        send({ type: 'status', phase: 'reading' });
        await delay(450);

        send({ type: 'status', phase: 'marking' });
        await delay(300);

        const noteWords = note.split(' ');
        let noteText = '';
        for (const word of noteWords) {
          noteText += `${word} `;
          send({ type: 'note', text: noteText.trim() });
          await delay(45);
        }

        await delay(200);
        send({ type: 'citations', items: citations });

        const expWords = explanation.split(' ');
        let expText = '';
        for (const word of expWords) {
          expText += `${word} `;
          send({ type: 'explanation', text: expText.trim() });
          await delay(25);
        }

        if (turn) {
          turn.note = note;
          turn.explanation = explanation;
          turn.citations = citations;
          turn.outcome = 'partial';
        }

        const section = findSection(params.sectionId as string)?.section;
        const complete = turns.length >= 3;
        if (complete && section) section.state = 'complete';
        if (complete) {
          send({ type: 'section', sectionId: params.sectionId as string, state: 'complete' });
        }
        send({ type: 'done', turnId: params.turnId as string });
        try {
          controller.close();
        } catch {
          // The client may have closed the stream.
        }
      },
    });

    return new HttpResponse(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  }),

  http.get('/api/citations/:id', async ({ params }) => {
    await delay(COURSE_DELAY);
    const all = Object.values(fixtureTurns).flatMap(sectionTurns => sectionTurns.flatMap(t => t.citations));
    const citation = all.find(c => c.id === params.id);
    if (!citation) return HttpResponse.json({ message: 'Not found' }, { status: 404 });
    return HttpResponse.json(citation);
  }),

  http.get('/api/courses/:id/daily-card', async ({ params }) => {
    await delay(COURSE_DELAY);
    return HttpResponse.json(getDailyCard(params.id as string));
  }),

  http.post('/api/courses/:id/daily-card', async ({ params, request }) => {
    await delay(COURSE_DELAY);
    const { answer } = (await request.json()) as { answer: string };
    const course = getCourse(params.id as string);
    const card = course?.dailyCard;
    if (!card) return HttpResponse.json({ message: 'No card today' }, { status: 404 });
    card.answered = true;
    card.answer = answer;
    return HttpResponse.json(card as DailyCard);
  }),
];
