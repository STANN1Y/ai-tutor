export type Cover = 'cobalt' | 'oxblood' | 'forest' | 'ochre';

export type Language = 'en' | 'ar';
export type Theme = 'light' | 'dark';

export interface Section {
  id: string;
  title: string;
  titleAr?: string;
  order: number;
  prerequisites: string[];
  state: 'not-started' | 'in-progress' | 'complete';
  sourceIds: string[];
  prompt?: string;
  promptAr?: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  titleAr?: string;
  term?: string;
  termAr?: string;
  cover: Cover;
  sections: Section[];
  createdAt: string;
  dailyCard?: DailyCard;
}

export type SourceKind =
  | 'book'
  | 'pdf'
  | 'slides'
  | 'notes'
  | 'explanation'
  | 'past-exam'
  | 'question-set'
  | 'link'
  | 'pasted-text'
  | 'other';

export type SourceGroup =
  | 'books'
  | 'lectures'
  | 'explanations'
  | 'exams'
  | 'other'
  | 'needs-review';

export interface SourceChapter {
  id: string;
  number: number;
  title: string;
  titleAr?: string;
  pageRange?: string;
}

export interface Source {
  id: string;
  title: string;
  titleAr?: string;
  kind: SourceKind;
  group: SourceGroup;
  autoGroup: SourceGroup;
  needsReview?: boolean;
  reviewReason?: string;
  reviewReasonAr?: string;
  processingState?: 'queued' | 'processing' | 'ready' | 'error';
  pages?: number;
  chapters?: SourceChapter[];
  examYear?: string;
  examType?: string;
  examTypeAr?: string;
  url?: string;
  pastedText?: string;
  originalFileName?: string;
  originalSize?: number;
  sectionIds?: string[];
  addedAt: string;
}

export interface Citation {
  id: string;
  sourceId: string;
  title: string;
  titleAr?: string;
  page: number;
  quote: string;
  quoteAr?: string;
  pageImageUrl?: string;
  bbox?: [number, number, number, number];
}

export interface Turn {
  id: string;
  sectionId: string;
  prompt: string;
  answer: string;
  note?: string;
  explanation?: string;
  citations: Citation[];
  outcome?: 'correct' | 'partial' | 'incorrect';
  createdAt: string;
}

export interface DailyCard {
  id: string;
  sectionId: string;
  prompt: string;
  promptAr?: string;
  date: string;
  answered: boolean;
  answer?: string;
}

export type StreamEvent =
  | { type: 'status'; phase: 'reading' | 'marking' }
  | { type: 'note'; text: string }
  | { type: 'explanation'; text: string }
  | { type: 'citations'; items: Citation[] }
  | { type: 'section'; sectionId: string; state: Section['state'] }
  | { type: 'error'; code: string; message: string; retryable: boolean }
  | { type: 'done'; turnId: string };

export interface StudyScope {
  sectionIds: string[];
  sourceIds: string[];
  chapterIds: string[];
}

export type SummaryMode = 'comprehensive' | 'formulas' | 'theory';

export interface SummaryBlock {
  heading: string;
  headingAr?: string;
  body: string;
  bodyAr?: string;
  bullets?: string[];
  bulletsAr?: string[];
  formulaOrMethod?: string;
  formulaOrMethodAr?: string;
}

export interface SummaryResult {
  mode: SummaryMode;
  title: string;
  titleAr?: string;
  blocks: SummaryBlock[];
  citations: Citation[];
  generatedAt: string;
  scopeLabels: string[];
}

export type QuizQuestionType = 'multiple-choice' | 'short-answer' | 'true-false' | 'mixed';
export type QuestionType = 'multiple-choice' | 'short-answer' | 'true-false';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface QuizQuestion {
  id: string;
  courseId: string;
  sectionId?: string;
  sourceId: string;
  chapterId?: string;
  topic: string;
  topicAr?: string;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  promptAr?: string;
  options?: string[];
  optionsAr?: string[];
  correctAnswer: string;
  correctAnswerAr?: string;
  acceptableKeywords?: string[];
  hint: string;
  hintAr?: string;
  explanation: string;
  explanationAr?: string;
  citation: Citation;
}

export type GameBonusType = 'shield' | 'power-strike' | 'heal';

export interface GameStage {
  id: string;
  title: string;
  titleAr?: string;
  kind: 'chapter' | 'final-challenge';
  sectionId?: string;
  maxHp: number;
  questions: QuizQuestion[];
}

export interface GameResult {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  difficulty: Difficulty;
  mode: 'stages' | 'quick';
  won: boolean;
  correctCount: number;
  totalAnswered: number;
  bestStreak: number;
  stagesCleared: number;
  totalStages: number;
  xpEarned: number;
  newlyMasteredCount: number;
  playedAt: string;
}

export interface TopicStat {
  topic: string;
  topicAr?: string;
  correct: number;
  attempts: number;
}

export interface SubjectProgress {
  courseId: string;
  xp: number;
  bestStreak: number;
  masteredQuestionIds: string[];
  masteredQuestionTiers: Record<string, Difficulty>;
  topicStats: Record<string, TopicStat>;
}

export interface StudentProgress {
  totalXp: number;
  bestStreak: number;
  subjects: Record<string, SubjectProgress>;
  gameHistory: GameResult[];
}
