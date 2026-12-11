import type {
  Course,
  Section,
  Source,
  Turn,
  DailyCard,
  SourceGroup,
  SourceKind,
} from '../lib/types';

const now = new Date().toISOString();

const psy101Sections: Section[] = [
  {
    id: 'sec-1',
    title: 'Foundations of Psychology',
    titleAr: 'أسس علم النفس',
    order: 1,
    prerequisites: [],
    state: 'complete',
    sourceIds: ['src-1'],
    prompt:
      'In your own words, what does it mean to study behaviour scientifically? Name one assumption psychology makes about behaviour.',
    promptAr:
      'بأسلوبك الخاص، ماذا يعني دراسة السلوك علمياً؟ اذكر افتراضاً واحداً يعتمده علم النفس حول السلوك.',
  },
  {
    id: 'sec-2',
    title: 'Sensation and Perception',
    titleAr: 'الإحساس والإدراك',
    order: 2,
    prerequisites: ['sec-1'],
    state: 'not-started',
    sourceIds: ['src-1', 'src-2'],
    prompt:
      'Explain the difference between sensation and perception, using one example where the two diverge.',
    promptAr:
      'اشرح الفرق بين الإحساس والإدراك، مع ذكر مثال واحد يتمايزان فيه.',
  },
  {
    id: 'sec-3',
    title: 'Learning',
    titleAr: 'التعلّم',
    order: 3,
    prerequisites: ['sec-1'],
    state: 'complete',
    sourceIds: ['src-2'],
    prompt:
      'A dog learns to salivate at the sound of a bell. Identify the unconditioned stimulus, conditioned stimulus, and conditioned response.',
    promptAr:
      'يتعلّم كلب إفراز اللعاب عند سماع صوت الجرس. حدّد المثير غير الشرطي والمثير الشرطي والاستجابة الشرطية.',
  },
  {
    id: 'sec-4',
    title: 'Memory',
    titleAr: 'الذاكرة',
    order: 4,
    prerequisites: ['sec-3'],
    state: 'in-progress',
    sourceIds: ['src-3'],
    prompt:
      'Explain the difference between episodic and semantic memory. Use an example from your own experience to illustrate each.',
    promptAr:
      'اشرح الفرق بين الذاكرة العرضية والذاكرة الدلالية، واستخدم مثالاً من تجربتك لتوضيح كل منهما.',
  },
  {
    id: 'sec-5',
    title: 'Development',
    titleAr: 'النمو والتطور',
    order: 5,
    prerequisites: ['sec-3'],
    state: 'not-started',
    sourceIds: ['src-3'],
    prompt:
      'Describe one way Piaget and Vygotsky disagreed about how children learn. What evidence would distinguish their views?',
    promptAr:
      'صف وجهاً واحداً اختلف فيه بياجيه وفيغوتسكي حول كيفية تعلّم الأطفال، وما الدليل الذي يميز بين رأييهما.',
  },
  {
    id: 'sec-6',
    title: 'Social Psychology',
    titleAr: 'علم النفس الاجتماعي',
    order: 6,
    prerequisites: ['sec-4'],
    state: 'not-started',
    sourceIds: ['src-4'],
    prompt:
      'What is the difference between conformity and obedience? Give one classic study for each.',
    promptAr:
      'ما الفرق بين الامتثال والطاعة؟ اذكر دراسة كلاسيكية لكل منهما.',
  },
];

const hist110Sections: Section[] = [
  {
    id: 'sec-h1',
    title: 'The Ancient World',
    titleAr: 'العالم القديم',
    order: 1,
    prerequisites: [],
    state: 'not-started',
    sourceIds: ['src-h1'],
    prompt:
      'What role did writing play in the consolidation of early states? Use one example from the reading.',
    promptAr:
      'ما الدور الذي لعبته الكتابة في ترسيخ الدول المبكرة؟ استخدم مثالاً واحداً من القراءة.',
  },
  {
    id: 'sec-h2',
    title: 'Classical Civilizations',
    titleAr: 'الحضارات الكلاسيكية',
    order: 2,
    prerequisites: ['sec-h1'],
    state: 'not-started',
    sourceIds: ['src-h1', 'src-h3'],
    prompt:
      'Compare how two classical empires legitimised rule. Where did their ideologies overlap?',
    promptAr:
      'قارن بين كيفية إضفاء الشرعية على الحكم في إمبراطوريتين كلاسيكيتين، وأين تداخلت أفكارهما؟',
  },
  {
    id: 'sec-h3',
    title: 'Post-Classical Era',
    titleAr: 'العصر ما بعد الكلاسيكي',
    order: 3,
    prerequisites: ['sec-h2'],
    state: 'not-started',
    sourceIds: ['src-h2'],
    prompt:
      'How did trade networks reshape religious and cultural life between 500 and 1500?',
    promptAr:
      'كيف أعادت شبكات التجارة تشكيل الحياة الدينية والثقافية بين عامي ٥٠٠ و١٥٠٠؟',
  },
  {
    id: 'sec-h4',
    title: 'Early Modern World',
    titleAr: 'العالم الحديث المبكر',
    order: 4,
    prerequisites: ['sec-h3'],
    state: 'not-started',
    sourceIds: ['src-h2', 'src-h4'],
    prompt:
      'What made the early modern world "early modern"? Choose two features and defend them.',
    promptAr:
      'ما الذي جعل العالم الحديث المبكر «حديثاً مبكراً»؟ اختر سمتين ودافع عنهما.',
  },
];

export const fixtureCourses: Course[] = [
  {
    id: 'psy101',
    code: 'PSY 101',
    title: 'Introduction to Psychology',
    titleAr: 'مدخل إلى علم النفس',
    term: 'Fall 2024',
    termAr: 'خريف ٢٠٢٤',
    cover: 'cobalt',
    sections: psy101Sections,
    createdAt: now,
    dailyCard: {
      id: 'card-1',
      sectionId: 'sec-3',
      prompt:
        'In classical conditioning, what is the difference between extinction and spontaneous recovery?',
      promptAr:
        'في الإشراط الكلاسيكي، ما الفرق بين الانطفاء والاسترجاع التلقائي؟',
      date: new Date().toISOString().split('T')[0],
      answered: false,
    },
  },
  {
    id: 'hist110',
    code: 'HIST 110',
    title: 'World History',
    titleAr: 'تاريخ العالم',
    term: 'Fall 2024',
    termAr: 'خريف ٢٠٢٤',
    cover: 'oxblood',
    sections: hist110Sections,
    createdAt: now,
    dailyCard: {
      id: 'card-h1',
      sectionId: 'sec-h1',
      prompt:
        'Name one technology and one idea that moved along the Silk Road. Explain how each changed a receiving society.',
      promptAr:
        'اذكر تقنية واحدة وفكرة واحدة انتقلتا عبر طريق الحرير، واشرح كيف غيّرت كل منهما المجتمع المستقبِل.',
      date: new Date().toISOString().split('T')[0],
      answered: false,
    },
  },
];

export const fixtureSources: Record<string, Source[]> = {
  psy101: [
    {
      id: 'src-1',
      title: 'Lecture 01: What Is Psychology?',
      titleAr: 'المحاضرة ٠١: ما هو علم النفس؟',
      kind: 'pdf',
      group: 'lectures',
      autoGroup: 'lectures',
      processingState: 'ready',
      pages: 12,
      originalFileName: 'lecture-01-what-is-psychology.pdf',
      originalSize: 245_000,
      sectionIds: ['sec-1', 'sec-2'],
      addedAt: now,
    },
    {
      id: 'src-2',
      title: 'Lecture 04: Classical Conditioning',
      titleAr: 'المحاضرة ٠٤: الإشراط الكلاسيكي',
      kind: 'slides',
      group: 'lectures',
      autoGroup: 'lectures',
      processingState: 'ready',
      pages: 24,
      originalFileName: 'lecture-04-classical-conditioning.pptx',
      originalSize: 1_120_000,
      sectionIds: ['sec-2', 'sec-3'],
      addedAt: now,
    },
    {
      id: 'src-3',
      title: 'Chapter 7: Memory Systems',
      titleAr: 'الفصل ٧: أنظمة الذاكرة',
      kind: 'book',
      group: 'books',
      autoGroup: 'books',
      processingState: 'ready',
      pages: 36,
      originalFileName: 'cognitive-textbook-ch7-memory.pdf',
      originalSize: 3_400_000,
      chapters: [
        {
          id: 'ch-psy-7-1',
          number: 1,
          title: '7.1 Sensory & Working Memory',
          titleAr: '٧.١ الذاكرة الحسية والعاملة',
          pageRange: 'pp. 74–82',
        },
        {
          id: 'ch-psy-7-2',
          number: 2,
          title: '7.2 Episodic vs. Semantic Memory',
          titleAr: '٧.٢ الذاكرة العرضية والدلالية',
          pageRange: 'pp. 83–94',
        },
        {
          id: 'ch-psy-7-3',
          number: 3,
          title: '7.3 Retrieval Cues & Forgetting',
          titleAr: '٧.٣ مفاتيح الاسترجاع والنسيان',
          pageRange: 'pp. 95–109',
        },
      ],
      sectionIds: ['sec-4', 'sec-5'],
      addedAt: now,
    },
    {
      id: 'src-4',
      title: 'Lecture 12: Social Influence',
      titleAr: 'المحاضرة ١٢: التأثير الاجتماعي',
      kind: 'notes',
      group: 'needs-review',
      autoGroup: 'needs-review',
      needsReview: true,
      reviewReason: 'Contains both lecture notes and sample exam questions — confirm its main group.',
      reviewReasonAr: 'يحتوي على ملاحظات محاضرة وأسئلة تدريبية معاً — يُرجى تأكيد التصنيف الأنسب.',
      processingState: 'ready',
      pages: 8,
      originalFileName: 'wk12_social_influence_notes_and_qs.md',
      originalSize: 42_000,
      sectionIds: ['sec-6'],
      addedAt: now,
    },
  ],
  hist110: [
    {
      id: 'src-h1',
      title: 'Reader: Ancient Mesopotamia & Classical Law',
      titleAr: 'مرجع: بلاد الرافدين القديمة والقانون الكلاسيكي',
      kind: 'book',
      group: 'books',
      autoGroup: 'books',
      processingState: 'ready',
      pages: 45,
      originalFileName: 'hist110-ancient-reader.pdf',
      chapters: [
        {
          id: 'ch-h1-1',
          number: 1,
          title: 'Ch. 1: Cuneiform & Early Administration',
          titleAr: 'الفصل ١: المسمارية والإدارة المبكرة',
          pageRange: 'pp. 1–19',
        },
        {
          id: 'ch-h1-2',
          number: 2,
          title: 'Ch. 2: Imperial Legitimacy & Law Codes',
          titleAr: 'الفصل ٢: الشرعية الإمبراطورية وشرائع القانون',
          pageRange: 'pp. 20–45',
        },
      ],
      sectionIds: ['sec-h1', 'sec-h2'],
      addedAt: now,
    },
    {
      id: 'src-h2',
      title: 'Lecture: The Silk Road',
      titleAr: 'محاضرة: طريق الحرير',
      kind: 'slides',
      group: 'lectures',
      autoGroup: 'lectures',
      processingState: 'ready',
      pages: 30,
      originalFileName: 'silk-road-slides.pptx',
      sectionIds: ['sec-h3', 'sec-h4'],
      addedAt: now,
    },
    {
      id: 'src-h3',
      title: 'Comparative Guide: Imperial Ideology',
      titleAr: 'شرح مقارن: أيديولوجية الإمبراطوريات',
      kind: 'explanation',
      group: 'explanations',
      autoGroup: 'explanations',
      processingState: 'ready',
      pages: 6,
      pastedText: 'Key comparison between Roman civic legitimacy and Han Mandate of Heaven.',
      sectionIds: ['sec-h2'],
      addedAt: now,
    },
    {
      id: 'src-h4',
      title: 'World History Midterm Exam (2024)',
      titleAr: 'الامتحان النصفي لتاريخ العالم (٢٠٢٤)',
      kind: 'past-exam',
      group: 'exams',
      autoGroup: 'exams',
      examYear: '2024',
      examType: 'Midterm',
      examTypeAr: 'امتحان نصفي',
      processingState: 'ready',
      pages: 5,
      originalFileName: 'hist110-midterm-2024.pdf',
      sectionIds: ['sec-h1', 'sec-h2', 'sec-h4'],
      addedAt: now,
    },
    {
      id: 'src-h5',
      title: 'Digital Archive: Silk Road Trade Maps',
      titleAr: 'أرشيف رقمي: خرائط تجارة طريق الحرير',
      kind: 'link',
      group: 'other',
      autoGroup: 'other',
      url: 'https://example.edu/silk-road-archive',
      processingState: 'ready',
      sectionIds: ['sec-h3'],
      addedAt: now,
    },
  ],
};

export const fixtureTurns: Record<string, Turn[]> = {
  'sec-4': [
    {
      id: 'turn-1',
      sectionId: 'sec-4',
      prompt: psy101Sections[3].prompt!,
      answer:
        'Episodic memory is for personal events like my graduation. Semantic memory is for facts like knowing that Paris is the capital of France.',
      note:
        'Good distinction. Keep the graduation example concrete: what makes that memory episodic rather than just a fact you recall?',
      citations: [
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
      ],
      outcome: 'partial',
      createdAt: new Date(Date.now() - 3_600_000).toISOString(),
    },
  ],
};

export function inferGroupFromKindAndTitle(
  kind: SourceKind,
  title: string
): { group: SourceGroup; needsReview: boolean; reason?: string; reasonAr?: string } {
  const lower = title.toLowerCase();
  if (lower.includes('misc') || lower.includes('mixed') || lower.includes('draft') || lower.includes('scan')) {
    return {
      group: 'needs-review',
      needsReview: true,
      reason: 'Uncertain classification from filename/title — please confirm its study group.',
      reasonAr: 'تصنيف غير مؤكد من الاسم — يرجى تأكيد المجموعة المناسبة.',
    };
  }
  switch (kind) {
    case 'book':
      return { group: 'books', needsReview: false };
    case 'slides':
    case 'notes':
      return { group: 'lectures', needsReview: false };
    case 'explanation':
      return { group: 'explanations', needsReview: false };
    case 'past-exam':
    case 'question-set':
      return { group: 'exams', needsReview: false };
    case 'link':
    case 'pasted-text':
    case 'other':
      return { group: 'other', needsReview: false };
    case 'pdf':
      if (lower.includes('chapter') || lower.includes('textbook') || lower.includes('book') || lower.includes('reader')) {
        return { group: 'books', needsReview: false };
      }
      if (lower.includes('exam') || lower.includes('midterm') || lower.includes('final') || lower.includes('quiz')) {
        return { group: 'exams', needsReview: false };
      }
      if (lower.includes('explain') || lower.includes('guide') || lower.includes('summary')) {
        return { group: 'explanations', needsReview: false };
      }
      if (lower.includes('lecture') || lower.includes('week')) {
        return { group: 'lectures', needsReview: false };
      }
      return {
        group: 'needs-review',
        needsReview: true,
        reason: 'General PDF detected — confirm whether it belongs in Books, Lectures, Explanations, or Exams.',
        reasonAr: 'ملف PDF عام — يُرجى تحديد ما إذا كان كتاباً أم محاضرة أم شرحاً أم امتحاناً.',
      };
  }
}

export function getCourse(id: string): Course | undefined {
  return fixtureCourses.find(c => c.id === id);
}

export function getSources(courseId: string): Source[] {
  return fixtureSources[courseId] || [];
}

export function getTurns(sectionId: string): Turn[] {
  return fixtureTurns[sectionId] || [];
}

export function getDailyCard(courseId: string): DailyCard | null {
  return getCourse(courseId)?.dailyCard ?? null;
}
