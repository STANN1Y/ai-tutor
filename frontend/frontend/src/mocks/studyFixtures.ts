import type {
  Course,
  Difficulty,
  QuizQuestion,
  QuizQuestionType,
  Source,
  StudyScope,
  SummaryBlock,
  SummaryMode,
  SummaryResult,
} from '../lib/types';

export const fixtureStudyQuestions: QuizQuestion[] = [
  // PSY 101 - Foundations (sec-1 / src-1)
  {
    id: 'psy-q1',
    courseId: 'psy101',
    sectionId: 'sec-1',
    sourceId: 'src-1',
    topic: 'Foundations of Psychology',
    topicAr: 'أسس علم النفس',
    type: 'multiple-choice',
    difficulty: 'easy',
    prompt: 'What distinguishes a scientific psychological claim from everyday intuition?',
    promptAr: 'ما الذي يميّز الادعاء العلمي في علم النفس عن الحدس اليومي؟',
    options: [
      'Systematic empirical observation and testable hypotheses',
      'Reliance on personal anecdotes from practitioners',
      'Unchanging laws that never require revision',
      'Focusing exclusively on introspection without measurement',
    ],
    optionsAr: [
      'الملاحظة التجريبية المنظمة والفرضيات القابلة للاختبار',
      'الاعتماد على القصص الشخصية للممارسين',
      'قوانين ثابتة لا تحتاج أبداً إلى مراجعة',
      'التركيز على الاستبطان دون قياس',
    ],
    correctAnswer: 'Systematic empirical observation and testable hypotheses',
    correctAnswerAr: 'الملاحظة التجريبية المنظمة والفرضيات القابلة للاختبار',
    hint: 'Think about how scientific methods test ideas against measurable evidence.',
    hintAr: 'فكّر في كيفية اختبار المناهج العلمية للأفكار عبر أدلة قابلة للقياس.',
    explanation: 'Psychology studies behaviour scientifically by collecting systematic, measurable evidence to test falsifiable hypotheses.',
    explanationAr: 'يدرس علم النفس السلوك علمياً عبر جمع أدلة منظمة وقابلة للقياس لاختبار الفرضيات.',
    citation: {
      id: 'cit-psy-1',
      sourceId: 'src-1',
      title: 'Lecture 01: What Is Psychology?',
      titleAr: 'المحاضرة ٠١: ما هو علم النفس؟',
      page: 4,
      quote: 'Empirical inquiry pairs observable measurement with hypotheses that can be disconfirmed.',
      quoteAr: 'يربط البحث التجريبي بين القياس القابل للملاحظة والفرضيات القابلة للتفنيد.',
    },
  },
  {
    id: 'psy-q2',
    courseId: 'psy101',
    sectionId: 'sec-1',
    sourceId: 'src-1',
    topic: 'Foundations of Psychology',
    topicAr: 'أسس علم النفس',
    type: 'true-false',
    difficulty: 'medium',
    prompt: 'Operational definitions specify the exact procedures used to measure an abstract concept in an experiment.',
    promptAr: 'تحدد التعريفات الإجرائية الخطوات الدقيقة المستخدمة لقياس مفهوم مجرد في التجربة.',
    options: ['True', 'False'],
    optionsAr: ['صح', 'خطأ'],
    correctAnswer: 'True',
    correctAnswerAr: 'صح',
    hint: 'Consider how researchers turn constructs like "anxiety" or "attention" into measurable scores.',
    hintAr: 'فكّر كيف يحوّل الباحثون مفاهيم مثل «القلق» أو «الانتباه» إلى درجات قابلة للقياس.',
    explanation: 'Operational definitions translate theoretical constructs into concrete, repeatable measurements so studies can be replicated.',
    explanationAr: 'تترجم التعريفات الإجرائية المفاهيم النظرية إلى قياسات ملموسة قابلة للتكرار.',
    citation: {
      id: 'cit-psy-2',
      sourceId: 'src-1',
      title: 'Lecture 01: What Is Psychology?',
      titleAr: 'المحاضرة ٠١: ما هو علم النفس؟',
      page: 8,
      quote: 'An operational definition bridges theory and observation by naming the measurement rule.',
      quoteAr: 'يربط التعريف الإجرائي بين النظرية والملاحظة عبر تحديد قاعدة القياس.',
    },
  },
  // PSY 101 - Sensation & Perception (sec-2 / src-1, src-2)
  {
    id: 'psy-q3',
    courseId: 'psy101',
    sectionId: 'sec-2',
    sourceId: 'src-1',
    topic: 'Sensation and Perception',
    topicAr: 'الإحساس والإدراك',
    type: 'multiple-choice',
    difficulty: 'easy',
    prompt: 'Which process refers to sensory receptors detecting physical energy from the environment?',
    promptAr: 'أي عملية تشير إلى التقاط المستقبلات الحسية للطاقة الفيزيائية من البيئة؟',
    options: ['Sensation', 'Perception', 'Top-down expectation', 'Metacognition'],
    optionsAr: ['الإحساس', 'الإدراك', 'التوقع من الأعلى للأسفل', 'ما وراء المعرفة'],
    correctAnswer: 'Sensation',
    correctAnswerAr: 'الإحساس',
    hint: 'One happens at the receptor level; the other interprets and organizes the signal.',
    hintAr: 'إحداهما تحدث عند مستوى المستقبلات، والأخرى تفسّر الإشارة وتنظّمها.',
    explanation: 'Sensation is the raw detection of physical stimuli by sensory organs, whereas perception organizes and interprets those signals.',
    explanationAr: 'الإحساس هو الالتقاط الأولي للمثيرات الفيزيائية، بينما الإدراك ينظّمها ويفسّرها.',
    citation: {
      id: 'cit-psy-3',
      sourceId: 'src-1',
      title: 'Lecture 01: What Is Psychology?',
      titleAr: 'المحاضرة ٠١: ما هو علم النفس؟',
      page: 11,
      quote: 'Sensation converts physical energy into neural impulses; perception constructs meaning.',
      quoteAr: 'يحوّل الإحساس الطاقة الفيزيائية إلى إشارات عصبية، بينما يبني الإدراك المعنى.',
    },
  },
  {
    id: 'psy-q4',
    courseId: 'psy101',
    sectionId: 'sec-2',
    sourceId: 'src-2',
    topic: 'Sensation and Perception',
    topicAr: 'الإحساس والإدراك',
    type: 'short-answer',
    difficulty: 'hard',
    prompt: 'In signal detection theory, what happens when a researcher shifts a participant’s response criterion to be more liberal?',
    promptAr: 'في نظرية كشف الإشارة، ماذا يحدث عندما يغيّر الباحث معيار استجابة المشارك ليصبح أكثر تساهلاً؟',
    correctAnswer: 'Both hits and false alarms increase.',
    correctAnswerAr: 'يزداد كلٌّ من الإصابات الصحيحة والإنذارات الكاذبة.',
    acceptableKeywords: ['hit', 'false alarm', 'both', 'increase', 'إصابات', 'إنذار', 'كاذبة', 'تزداد'],
    hint: 'When someone says "yes" more readily, think about both true signals and noise trials.',
    hintAr: 'عندما يميل الشخص لقول «نعم» بسهولة أكبر، فكّر في محاولات الإشارة الحقيقية والضوضاء معاً.',
    explanation: 'A more liberal criterion lowers the threshold to report a signal, raising hits when the signal is present and false alarms when only noise is present.',
    explanationAr: 'المعيار المتساهل يخفض عتبة الإبلاغ عن الإشارة، فيرفع الإصابات الصحيحة والإنذارات الكاذبة معاً.',
    citation: {
      id: 'cit-psy-4',
      sourceId: 'src-2',
      title: 'Lecture 04: Classical Conditioning',
      titleAr: 'المحاضرة ٠٤: الإشراط الكلاسيكي',
      page: 5,
      quote: 'Lowering the response criterion trades fewer misses for more false alarms.',
      quoteAr: 'خفض معيار الاستجابة يقلل الإخفاقات مقابل زيادة الإنذارات الكاذبة.',
    },
  },
  // PSY 101 - Learning (sec-3 / src-2)
  {
    id: 'psy-q5',
    courseId: 'psy101',
    sectionId: 'sec-3',
    sourceId: 'src-2',
    topic: 'Learning',
    topicAr: 'التعلّم',
    type: 'multiple-choice',
    difficulty: 'medium',
    prompt: 'After classical conditioning extinction, the conditioned response briefly reappears after a rest period. What is this called?',
    promptAr: 'بعد انطفاء الاستجابة الشرطية في الإشراط الكلاسيكي، تعود الاستجابة لفترة وجيزة بعد فترة راحة. ماذا تُسمّى هذه الظاهرة؟',
    options: ['Spontaneous recovery', 'Stimulus generalization', 'Operant shaping', 'Sensory adaptation'],
    optionsAr: ['الاسترجاع التلقائي', 'تعميم المثير', 'التشكيل الإجرائي', 'التكيّف الحسي'],
    correctAnswer: 'Spontaneous recovery',
    correctAnswerAr: 'الاسترجاع التلقائي',
    hint: 'Extinction suppresses the association rather than erasing it completely.',
    hintAr: 'الانطفاء يكبح الارتباط مؤقتاً ولا يمحوه كلياً.',
    explanation: 'Spontaneous recovery demonstrates that extinction inhibits rather than erases the conditioned association.',
    explanationAr: 'يُظهر الاسترجاع التلقائي أن الانطفاء يثبط الارتباط الشرطي ولا يمحوه تماماً.',
    citation: {
      id: 'cit-psy-5',
      sourceId: 'src-2',
      title: 'Lecture 04: Classical Conditioning',
      titleAr: 'المحاضرة ٠٤: الإشراط الكلاسيكي',
      page: 16,
      quote: 'Following a pause after extinction, presenting the CS alone often revives a weaker CR.',
      quoteAr: 'بعد فترة توقف تلي الانطفاء، غالباً ما يعيد تقديم المثير الشرطي وحده استجابة شرطية أضعف.',
    },
  },
  {
    id: 'psy-q6',
    courseId: 'psy101',
    sectionId: 'sec-3',
    sourceId: 'src-2',
    topic: 'Learning',
    topicAr: 'التعلّم',
    type: 'true-false',
    difficulty: 'easy',
    prompt: 'In Pavlov’s experiment, food is the unconditioned stimulus because it triggers salivation without prior training.',
    promptAr: 'في تجربة بافلوف، يُعد الطعام مثيراً غير شرطي لأنه يثير إفراز اللعاب دون تدريب مسبق.',
    options: ['True', 'False'],
    optionsAr: ['صح', 'خطأ'],
    correctAnswer: 'True',
    correctAnswerAr: 'صح',
    hint: 'Unconditioned means unlearned or naturally occurring.',
    hintAr: '«غير شرطي» تعني فطرياً أو غير متعلَّم.',
    explanation: 'Food naturally elicits salivation without conditioning, making it the unconditioned stimulus (UCS).',
    explanationAr: 'الطعام يستدعي اللعاب طبيعياً دون إشراط، لذا فهو المثير غير الشرطي.',
    citation: {
      id: 'cit-psy-6',
      sourceId: 'src-2',
      title: 'Lecture 04: Classical Conditioning',
      titleAr: 'المحاضرة ٠٤: الإشراط الكلاسيكي',
      page: 9,
      quote: 'The UCS evokes an automatic biological reflex prior to any pairing.',
      quoteAr: 'يثير المثير غير الشرطي منعكساً بيولوجياً تلقائياً قبل أي اقتران.',
    },
  },
  // PSY 101 - Memory (sec-4 / src-3 + chapters)
  {
    id: 'psy-q7',
    courseId: 'psy101',
    sectionId: 'sec-4',
    sourceId: 'src-3',
    chapterId: 'ch-psy-7-2',
    topic: 'Memory',
    topicAr: 'الذاكرة',
    type: 'multiple-choice',
    difficulty: 'medium',
    prompt: 'Which memory system is typically impaired earliest in Alzheimer’s disease while general factual knowledge remains more intact?',
    promptAr: 'أي نظام ذاكرة يتأثر عادةً في المراحل الأولى من مرض ألزهايمر بينما تبقى المعرفة العامة بالحقائق أكثر تماسكاً؟',
    options: ['Episodic memory', 'Semantic memory', 'Procedural motor memory', 'Echoic sensory memory'],
    optionsAr: ['الذاكرة العرضية', 'الذاكرة الدلالية', 'الذاكرة الإجرائية الحركية', 'الذاكرة الحسية السمعية'],
    correctAnswer: 'Episodic memory',
    correctAnswerAr: 'الذاكرة العرضية',
    hint: 'Think of personal events tied to time and place.',
    hintAr: 'فكّر في الأحداث الشخصية المرتبطة بالزمان والمكان.',
    explanation: 'Episodic memory depends heavily on hippocampal networks and is typically affected before semantic memory.',
    explanationAr: 'تعتمد الذاكرة العرضية بشدة على الحُصين وغالباً ما تتأثر قبل الذاكرة الدلالية.',
    citation: {
      id: 'cit-psy-7',
      sourceId: 'src-3',
      title: 'Chapter 7: Memory Systems',
      titleAr: 'الفصل ٧: أنظمة الذاكرة',
      page: 88,
      quote: "Episodic memory is typically the first system affected in Alzheimer's disease, while semantic memory remains relatively intact in the early stages.",
      quoteAr: 'غالباً ما تكون الذاكرة العرضية أول نظام يتأثر في مرض ألزهايمر، بينما تبقى الذاكرة الدلالية سليمة نسبياً في المراحل المبكرة.',
    },
  },
  {
    id: 'psy-q8',
    courseId: 'psy101',
    sectionId: 'sec-4',
    sourceId: 'src-3',
    chapterId: 'ch-psy-7-1',
    topic: 'Memory',
    topicAr: 'الذاكرة',
    type: 'short-answer',
    difficulty: 'hard',
    prompt: 'Why does chunking increase the effective capacity of working memory even though the slot limit stays around 4–7 items?',
    promptAr: 'لماذا يزيد التجميع (Chunking) السعة الفعلية للذاكرة العاملة رغم بقاء حد الوحدات حول ٤ إلى ٧ عناصر؟',
    correctAnswer: 'It groups multiple pieces of information into single meaningful units using long-term knowledge.',
    correctAnswerAr: 'لأنه يدمج عدة معلومات في وحدة واحدة ذات معنى بالاعتماد على المعرفة طويلة المدى.',
    acceptableKeywords: ['group', 'unit', 'meaning', 'combine', 'وحدة', 'دمج', 'معنى', 'تجميع'],
    hint: 'Contrast storing individual digits (1-9-9-4) with storing one meaningful year (1994).',
    hintAr: 'قارن بين حفظ أرقام منفردة وحفظ سنة واحدة ذات معنى.',
    explanation: 'Working memory holds a small number of chunks; organizing smaller elements into meaningful chunks lets each slot carry far more information.',
    explanationAr: 'تستوعب الذاكرة العاملة عدداً محدوداً من الحزم، وتجميع العناصر الصغيرة في حزم ذات معنى يضاعف المعلومات في كل خانة.',
    citation: {
      id: 'cit-psy-8',
      sourceId: 'src-3',
      title: 'Chapter 7: Memory Systems',
      titleAr: 'الفصل ٧: أنظمة الذاكرة',
      page: 79,
      quote: 'Chunking compresses raw elements into familiar patterns retrieved from long-term memory.',
      quoteAr: 'يضغط التجميع العناصر الخام في أنماط مألوفة مستدعاة من الذاكرة طويلة المدى.',
    },
  },
  {
    id: 'psy-q9',
    courseId: 'psy101',
    sectionId: 'sec-4',
    sourceId: 'src-3',
    chapterId: 'ch-psy-7-3',
    topic: 'Memory',
    topicAr: 'الذاكرة',
    type: 'multiple-choice',
    difficulty: 'medium',
    prompt: 'What does the encoding specificity principle predict about recall?',
    promptAr: 'بماذا يتنبأ مبدأ خصوصية الترميز بشأن الاسترجاع؟',
    options: [
      'Retrieval is strongest when cues at test match cues present during encoding',
      'Repetition without context always beats elaborative rehearsal',
      'Recall is unaffected by environmental context',
      'Recognition never depends on retrieval cues',
    ],
    optionsAr: [
      'يكون الاسترجاع أقوى عندما تتطابق مفاتيح الاختبار مع مفاتيح لحظة الترميز',
      'التكرار دون سياق يتفوق دائماً على المعالجة العميقة',
      'لا يتأثر الاسترجاع بالسياق المحيط',
      'لا يعتمد التعرّف أبداً على مفاتيح الاسترجاع',
    ],
    correctAnswer: 'Retrieval is strongest when cues at test match cues present during encoding',
    correctAnswerAr: 'يكون الاسترجاع أقوى عندما تتطابق مفاتيح الاختبار مع مفاتيح لحظة الترميز',
    hint: 'Think about context-dependent memory.',
    hintAr: 'فكّر في الذاكرة المعتمدة على السياق.',
    explanation: 'Encoding specificity states that retrieval cues work best when they overlap with the context and associations formed when the memory was encoded.',
    explanationAr: 'ينص مبدأ خصوصية الترميز على أن مفاتيح الاسترجاع تكون أكثر فاعلية عندما تتطابق مع السياق المصاحب للترميز.',
    citation: {
      id: 'cit-psy-9',
      sourceId: 'src-3',
      title: 'Chapter 7: Memory Systems',
      titleAr: 'الفصل ٧: أنظمة الذاكرة',
      page: 101,
      quote: 'A cue aids recall to the extent that it reinstates the original encoding trace.',
      quoteAr: 'يساعد المفتاح على التذكر بقدر ما يعيد تفعيل أثر الترميز الأصلي.',
    },
  },
  // PSY 101 - Development & Social (sec-5, sec-6)
  {
    id: 'psy-q10',
    courseId: 'psy101',
    sectionId: 'sec-5',
    sourceId: 'src-3',
    topic: 'Development',
    topicAr: 'النمو والتطور',
    type: 'multiple-choice',
    difficulty: 'medium',
    prompt: 'How did Vygotsky’s view of cognitive development differ from Piaget’s?',
    promptAr: 'كيف اختلف تصور فيغوتسكي للنمو المعرفي عن تصور بياجيه؟',
    options: [
      'Vygotsky emphasized social interaction and scaffolding within the zone of proximal development',
      'Vygotsky claimed language plays no role in thought',
      'Piaget argued adults directly transmit all concepts without exploration',
      'Both argued development occurs in identical fixed universal stages',
    ],
    optionsAr: [
      'أكد فيغوتسكي على التفاعل الاجتماعي والسقالات التعليمية ضمن منطقة النمو القريب',
      'زعم فيغوتسكي أن اللغة لا دور لها في التفكير',
      'رأى بياجيه أن البالغين ينقلون كل المفاهيم دون استكشاف ذاتي',
      'اتفقا على أن النمو يحدث في مراحل ثابتة متطابقة',
    ],
    correctAnswer: 'Vygotsky emphasized social interaction and scaffolding within the zone of proximal development',
    correctAnswerAr: 'أكد فيغوتسكي على التفاعل الاجتماعي والسقالات التعليمية ضمن منطقة النمو القريب',
    hint: 'Recall the "zone of proximal development" and guided learning.',
    hintAr: 'تذكّر «منطقة النمو القريب» والتعلّم الموجّه.',
    explanation: 'Vygotsky viewed cognitive growth as socially mediated through dialogue and scaffolding, whereas Piaget focused more on self-directed stage discovery.',
    explanationAr: 'رأى فيغوتسكي أن النمو المعرفي يتشكل اجتماعياً عبر الحوار والدعم التدريجي، بينما ركز بياجيه على الاكتشاف الفردي عبر المراحل.',
    citation: {
      id: 'cit-psy-10',
      sourceId: 'src-3',
      title: 'Chapter 7: Memory Systems',
      titleAr: 'الفصل ٧: أنظمة الذاكرة',
      page: 106,
      quote: 'Guided participation bridges what a learner can do alone and with support.',
      quoteAr: 'تسد المشاركة الموجّهة الفجوة بين ما ينجزه المتعلم بمفرده وما ينجزه بدعم.',
    },
  },
  {
    id: 'psy-q11',
    courseId: 'psy101',
    sectionId: 'sec-6',
    sourceId: 'src-4',
    topic: 'Social Psychology',
    topicAr: 'علم النفس الاجتماعي',
    type: 'multiple-choice',
    difficulty: 'hard',
    prompt: 'What distinguishes obedience (Milgram) from conformity (Asch)?',
    promptAr: 'ما الذي يميّز الطاعة (ميلغرام) عن الامتثال (آش)؟',
    options: [
      'Obedience responds to a direct command from an authority figure, whereas conformity aligns with group norms',
      'Obedience only occurs among peers of equal rank',
      'Conformity requires explicit legal penalties',
      'Neither is influenced by social pressure',
    ],
    optionsAr: [
      'الطاعة استجابة لأمر مباشر من سلطة، بينما الامتثال موافقة لمعايير الجماعة',
      'الطاعة تحدث فقط بين الأقران المتساوين في المكانة',
      'الامتثال يتطلب عقوبات قانونية صريحة',
      'لا يتأثر أي منهما بالضغط الاجتماعي',
    ],
    correctAnswer: 'Obedience responds to a direct command from an authority figure, whereas conformity aligns with group norms',
    correctAnswerAr: 'الطاعة استجابة لأمر مباشر من سلطة، بينما الامتثال موافقة لمعايير الجماعة',
    hint: 'Compare an authority figure giving orders vs. a room of peers giving matching answers.',
    hintAr: 'قارن بين سلطة تصدر أوامر ومجموعة أقران تعطي إجابات متطابقة.',
    explanation: 'Asch studied conformity to implicit peer majority pressure; Milgram studied obedience to explicit commands from an authority.',
    explanationAr: 'درس آش الامتثال لضغط الأغلبية الضمني، بينما درس ميلغرام الطاعة لأوامر صريحة من سلطة.',
    citation: {
      id: 'cit-psy-11',
      sourceId: 'src-4',
      title: 'Lecture 12: Social Influence',
      titleAr: 'المحاضرة ١٢: التأثير الاجتماعي',
      page: 3,
      quote: 'Conformity tracks peer consensus; obedience follows hierarchical instruction.',
      quoteAr: 'يتبع الامتثال إجماع الأقران، بينما تتبع الطاعة توجيهات السلطة.',
    },
  },

  // HIST 110
  {
    id: 'hist-q1',
    courseId: 'hist110',
    sectionId: 'sec-h1',
    sourceId: 'src-h1',
    chapterId: 'ch-h1-1',
    topic: 'The Ancient World',
    topicAr: 'العالم القديم',
    type: 'multiple-choice',
    difficulty: 'easy',
    prompt: 'What was one primary administrative function of early cuneiform tablets in Mesopotamia?',
    promptAr: 'ما إحدى الوظائف الإدارية الأساسية للألواح المسمارية المبكرة في بلاد الرافدين؟',
    options: [
      'Recording grain rations, tribute, and temple accounts',
      'Drafting printed newspapers for rural villages',
      'Replacing spoken language in daily markets',
      'Encrypting maritime compass coordinates',
    ],
    optionsAr: [
      'تسجيل حصص الحبوب والضرائب وحسابات المعابد',
      'طباعة الصحف اليومية للقرى',
      'استبدال اللغة المنطوقة في الأسواق',
      'تشفير إحداثيات البوصلة البحرية',
    ],
    correctAnswer: 'Recording grain rations, tribute, and temple accounts',
    correctAnswerAr: 'تسجيل حصص الحبوب والضرائب وحسابات المعابد',
    hint: 'Early writing emerged alongside centralized storage and taxation.',
    hintAr: 'نشأت الكتابة المبكرة مع التخزين المركزي وجباية الموارد.',
    explanation: 'Early cuneiform served bureaucratic accounting—tracking grain surpluses, labour, and tribute across growing city-states.',
    explanationAr: 'خدمت المسمارية المبكرة المحاسبة البيروقراطية لتتبع فوائض الحبوب والعمل والضرائب.',
    citation: {
      id: 'cit-hist-1',
      sourceId: 'src-h1',
      title: 'Reader: Ancient Mesopotamia & Classical Law',
      titleAr: 'مرجع: بلاد الرافدين القديمة والقانون الكلاسيكي',
      page: 11,
      quote: 'Clay ledgers allowed state officials to audit tribute and labour across seasons.',
      quoteAr: 'مكّنت الألواح الطينية مسؤولي الدولة من تدقيق الضرائب والعمل عبر المواسم.',
    },
  },
  {
    id: 'hist-q2',
    courseId: 'hist110',
    sectionId: 'sec-h2',
    sourceId: 'src-h3',
    topic: 'Classical Civilizations',
    topicAr: 'الحضارات الكلاسيكية',
    type: 'true-false',
    difficulty: 'medium',
    prompt: 'Both Roman imperial ideology and the Han Mandate of Heaven linked legitimate rule to cosmic or divine order.',
    promptAr: 'ربطت كل من الأيديولوجية الإمبراطورية الرومانية و«تفويض السماء» في عهد هان شرعية الحكم بالنظام الكوني أو الإلهي.',
    options: ['True', 'False'],
    optionsAr: ['صح', 'خطأ'],
    correctAnswer: 'True',
    correctAnswerAr: 'صح',
    hint: 'Compare Augustus’s civic-religious titles with Han moral cosmology.',
    hintAr: 'قارن بين الألقاب الدينية المدنية لأغسطس والتصور الكوني الأخلاقي في عهد هان.',
    explanation: 'While differing in institutional form, both empires framed political stability and ruler legitimacy as tied to cosmic harmony and duty.',
    explanationAr: 'رغم اختلاف المؤسسات، ربطت الإمبراطوريتان الاستقرار السياسي وشرعية الحاكم بالانسجام الكوني والواجب.',
    citation: {
      id: 'cit-hist-2',
      sourceId: 'src-h3',
      title: 'Comparative Guide: Imperial Ideology',
      titleAr: 'شرح مقارن: أيديولوجية الإمبراطوريات',
      page: 2,
      quote: 'Legitimacy rested on presenting imperial order as an extension of moral and cosmic balance.',
      quoteAr: 'استندت الشرعية إلى تقديم النظام الإمبراطوري بوصفه امتداداً للتوازن الأخلاقي والكوني.',
    },
  },
  {
    id: 'hist-q3',
    courseId: 'hist110',
    sectionId: 'sec-h3',
    sourceId: 'src-h2',
    topic: 'Post-Classical Era',
    topicAr: 'العصر ما بعد الكلاسيكي',
    type: 'multiple-choice',
    difficulty: 'hard',
    prompt: 'How did Silk Road and Indian Ocean trade networks shape religious communities between 500 and 1500?',
    promptAr: 'كيف أثّرت شبكات تجارة طريق الحرير والمحيط الهندي في المجتمعات الدينية بين ٥٠٠ و١٥٠٠؟',
    options: [
      'Merchant diasporas carried beliefs along trade hubs, encouraging syncretism and shared commercial law',
      'Trade eliminated all local linguistic traditions within one generation',
      'Religious institutions banned long-distance caravans across Eurasia',
      'Only military conquests transmitted ideas across continents',
    ],
    optionsAr: [
      'نقلت جاليات التجار المعتقدات عبر المراكز التجارية مما شجع التمازج الثقافي والقواعد التجارية المشتركة',
      'قضت التجارة على كل اللغات المحلية خلال جيل واحد',
      'حظرت المؤسسات الدينية القوافل بعيدة المدى',
      'اقتصرت حركة الأفكار على الفتوحات العسكرية وحدها',
    ],
    correctAnswer: 'Merchant diasporas carried beliefs along trade hubs, encouraging syncretism and shared commercial law',
    correctAnswerAr: 'نقلت جاليات التجار المعتقدات عبر المراكز التجارية مما شجع التمازج الثقافي والقواعد التجارية المشتركة',
    hint: 'Consider oasis cities, port enclaves, and merchant trust networks.',
    hintAr: 'فكّر في مدن الواحات والموانئ وشبكات الثقة بين التجار.',
    explanation: 'Diasporic merchant communities anchored cross-cultural hubs where faiths, legal norms, and technologies blended with local traditions.',
    explanationAr: 'شكّلت جاليات التجار مراكز التقاء ثقافي امتزجت فيها الأديان والأعراف القانونية والتقنيات بالتقاليد المحلية.',
    citation: {
      id: 'cit-hist-3',
      sourceId: 'src-h2',
      title: 'Lecture: The Silk Road',
      titleAr: 'محاضرة: طريق الحرير',
      page: 18,
      quote: 'Caravanserais and port enclaves functioned simultaneously as markets, hostels, and centers of religious translation.',
      quoteAr: 'عملت الخانات والموانئ في آنٍ واحد كأسواق ونُزُل ومراكز للترجمة الدينية.',
    },
  },
  {
    id: 'hist-q4',
    courseId: 'hist110',
    sectionId: 'sec-h4',
    sourceId: 'src-h4',
    topic: 'Early Modern World',
    topicAr: 'العالم الحديث المبكر',
    type: 'short-answer',
    difficulty: 'medium',
    prompt: 'Name one global connection that distinguishes the early modern world (c. 1450–1750) from earlier eras.',
    promptAr: 'اذكر سمة ترابط عالمي واحدة تميّز العالم الحديث المبكر (حوالي ١٤٥٠–١٧٥٠) عن العصور السابقة.',
    correctAnswer: 'Sustained transoceanic exchange linking the Americas, Afro-Eurasia, and global silver flows.',
    correctAnswerAr: 'التبادل العابر للمحيطات الذي ربط الأمريكتين بأفرو-أوراسيا وتدفق الفضة العالمي.',
    acceptableKeywords: ['ocean', 'columbian', 'silver', 'america', 'global', 'محيط', 'فضة', 'أمريكا', 'تبادل'],
    hint: 'Think beyond regional Eurasian networks to transoceanic links.',
    hintAr: 'فكّر فيما يتجاوز الشبكات الإقليمية إلى الروابط العابرة للمحيطات.',
    explanation: 'Transoceanic voyages linked hemispheres permanently via the Columbian Exchange, global silver trade, and oceanic empires.',
    explanationAr: 'ربطت الرحلات العابرة للمحيطات نصفي الكرة الأرضية بشكل دائم عبر التبادل الكولومبي وتجارة الفضة العالمية.',
    citation: {
      id: 'cit-hist-4',
      sourceId: 'src-h4',
      title: 'World History Midterm Exam (2024)',
      titleAr: 'الامتحان النصفي لتاريخ العالم (٢٠٢٤)',
      page: 3,
      quote: 'For the first time, silver mined in the Andes financed commerce across both the Atlantic and Pacific.',
      quoteAr: 'لأول مرة، موّلت الفضة المستخرجة من الأنديز التجارة عبر المحيطين الأطلسي والهادئ.',
    },
  },
];

function formatScopeLabel(course: Course, sources: Source[], scope: StudyScope, lang: 'en' | 'ar'): string[] {
  const labels: string[] = [];
  for (const secId of scope.sectionIds) {
    const sec = course.sections.find(s => s.id === secId);
    if (sec) labels.push(lang === 'ar' && sec.titleAr ? sec.titleAr : sec.title);
  }
  for (const srcId of scope.sourceIds) {
    const src = sources.find(s => s.id === srcId);
    if (src) labels.push(lang === 'ar' && src.titleAr ? src.titleAr : src.title);
  }
  for (const chId of scope.chapterIds) {
    for (const src of sources) {
      const ch = src.chapters?.find(c => c.id === chId);
      if (ch) labels.push(lang === 'ar' && ch.titleAr ? ch.titleAr : ch.title);
    }
  }
  return Array.from(new Set(labels));
}

export function buildScopedSummary(
  course: Course,
  sources: Source[],
  scope: StudyScope,
  mode: SummaryMode
): SummaryResult {
  const selectedSources = sources.filter(src => {
    if (scope.sourceIds.includes(src.id)) return true;
    if (src.chapters?.some(c => scope.chapterIds.includes(c.id))) return true;
    if (src.sectionIds?.some(sId => scope.sectionIds.includes(sId))) return true;
    return false;
  });

  const selectedSections = course.sections.filter(s => scope.sectionIds.includes(s.id));
  const usedSources = selectedSources.length > 0 ? selectedSources : sources.slice(0, 2);

  const scopeLabelsEn = formatScopeLabel(course, sources, scope, 'en');
  const citations = usedSources.slice(0, 4).map((src, idx) => ({
    id: `sum-cit-${src.id}-${idx}`,
    sourceId: src.id,
    title: src.title,
    titleAr: src.titleAr,
    page: Math.min(src.pages ?? 12, 4 + idx * 5),
    quote:
      src.pastedText?.slice(0, 140) ||
      `Key excerpt from ${src.title} supporting the selected ${mode} study sheet.`,
    quoteAr:
      src.pastedText?.slice(0, 140) ||
      `مقتطف مرجعي من «${src.titleAr || src.title}» يدعم ورقة المراجعة المختارة.`,
  }));

  const blocks: SummaryBlock[] = [];

  if (mode === 'comprehensive') {
    if (selectedSections.length > 0) {
      selectedSections.forEach(sec => {
        blocks.push({
          heading: `${sec.order}. ${sec.title}`,
          headingAr: `${sec.order}. ${sec.titleAr || sec.title}`,
          body: `Core focus: ${sec.prompt || `Key definitions, mechanisms, and arguments in ${sec.title}.`}`,
          bodyAr: `المحور الأساسي: ${sec.promptAr || `التعريفات والآليات والحجج الرئيسية في ${sec.titleAr || sec.title}.`}`,
          bullets: [
            `Primary concept contrast and terminology in ${sec.title}`,
            'Supporting evidence and empirical or textual examples from the assigned readings',
            'Common pitfalls: confusing surface labels with underlying mechanisms',
          ],
          bulletsAr: [
            `تمييز المفاهيم والمصطلحات الأساسية في ${sec.titleAr || sec.title}`,
            'الأدلة الداعمة والأمثلة النصية أو التجريبية من المصادر المحددة',
            'أخطاء شائعة: الخلط بين التسمية الظاهرية والآلية الأساسية',
          ],
        });
      });
    }
    usedSources.forEach(src => {
      const activeChapters = src.chapters?.filter(c => scope.chapterIds.includes(c.id)) ?? [];
      blocks.push({
        heading: src.title,
        headingAr: src.titleAr || src.title,
        body:
          activeChapters.length > 0
            ? `Focused on ${activeChapters.map(c => c.title).join(', ')}. Synthesizes core claims, terminology, and study checkpoints.`
            : src.pastedText
              ? `From your notes: "${src.pastedText.slice(0, 180)}${src.pastedText.length > 180 ? '…' : ''}"`
              : `Comprehensive synthesis of ${src.title} (${src.kind}) organized into definitions, evidence, and takeaways.`,
        bodyAr:
          activeChapters.length > 0
            ? `يركّز على ${activeChapters.map(c => c.titleAr || c.title).join('، ')}. يلخص الأفكار المحورية والمصطلحات ونقاط المراجعة.`
            : src.pastedText
              ? `من ملاحظاتك: «${src.pastedText.slice(0, 180)}${src.pastedText.length > 180 ? '…' : ''}»`
              : `ملخص شامل لمصدر «${src.titleAr || src.title}» منظم في تعريفات وأدلة واستنتاجات.`,
      });
    });
  } else if (mode === 'formulas') {
    blocks.push({
      heading: 'Decision & Problem-Solving Procedure',
      headingAr: 'منهجية التحليل وحل المسائل',
      body: `Structured method across ${scopeLabelsEn.slice(0, 3).join(', ') || course.title}:`,
      bodyAr: `خطوات منظمة لحل الأسئلة التطبيقية ضمن النطاق المحدد في ${course.titleAr || course.title}:`,
      formulaOrMethod:
        '1. Identify given variables / conditions -> 2. Select matching rule, law, or model -> 3. Verify boundary conditions -> 4. Interpret result against source evidence.',
      formulaOrMethodAr:
        '١. تحديد المعطيات والشروط ← ٢. اختيار القاعدة أو النموذج المناسب ← ٣. التحقق من شروط التطبيق ← ٤. تفسير النتيجة وربطها بالمصدر.',
      bullets: usedSources.map(
        src => `Apply structured checkpoints from "${src.title}" before locking in a final answer.`
      ),
      bulletsAr: usedSources.map(
        src => `طبّق خطوات التحقق المستخلصة من «${src.titleAr || src.title}» قبل اعتماد الإجابة النهائية.`
      ),
    });

    if (course.id === 'psy101') {
      blocks.push({
        heading: 'Experimental & Conditioning Models',
        headingAr: 'نماذج التجريب والإشراط والذاكرة',
        body: 'Key operational formulas and analytical pairings from your selected Psychology sources:',
        bodyAr: 'النماذج التحليلية الأساسية من مصادر علم النفس المحددة:',
        formulaOrMethod:
          'Classical Conditioning: UCS -> UCR | (NS + UCS) -> UCR | CS -> CR\nSignal Detection: Sensitivity (d′) vs. Response Criterion (β)',
        formulaOrMethodAr:
          'الإشراط الكلاسيكي: مثير غير شرطي ← استجابة غير شرطية | (محايد + غير شرطي) ← غير شرطية | مثير شرطي ← استجابة شرطية',
      });
    } else if (course.id === 'hist110') {
      blocks.push({
        heading: 'Historical Source-Analysis Rubric',
        headingAr: 'منهجية تحليل المصادر التاريخية',
        body: 'Step-by-step comparative framework for primary sources and essay questions:',
        bodyAr: 'إطار خطوة بخطوة لتحليل النصوص التاريخية وأسئلة المقارنة:',
        formulaOrMethod:
          'Context (When/Where) + Audience/Purpose + Mechanism of Legitimacy or Exchange -> Causal Continuity vs. Change.',
        formulaOrMethodAr:
          'السياق (الزمان/المكان) + الجمهور والغرض + آلية الشرعية أو التبادل ← تحديد الاستمرارية مقابل التغيّر.',
      });
    }
  } else {
    // theory
    blocks.push({
      heading: 'Conceptual Principles & Core Debates',
      headingAr: 'المبادئ النظرية والنقاشات المحورية',
      body: `Underlying theoretical framework connecting ${scopeLabelsEn.slice(0, 4).join(', ') || course.title}.`,
      bodyAr: `الإطار النظري الذي يربط العناصر المختارة في ${course.titleAr || course.title}.`,
      bullets: [
        'Core assumptions: what each framework treats as primary evidence or cause.',
        'Mechanism vs. description: why observed patterns behave consistently across cases.',
        'Edge cases and counter-arguments raised in the selected readings.',
      ],
      bulletsAr: [
        'الافتراضات الجوهرية: ما يعدّه كل إطار نظري دليلاً أو سبباً رئيسياً.',
        'الآلية مقابل الوصف: لماذا تتكرر الأنماط المرصودة عبر الحالات المختلفة.',
        'الحالات الحدية والانتقادات المطروحة في القراءات المختارة.',
      ],
    });
    usedSources.slice(0, 2).forEach(src => {
      blocks.push({
        heading: `Theoretical lens in ${src.title}`,
        headingAr: `البعد النظري في ${src.titleAr || src.title}`,
        body: `Examines why concepts in ${src.title} hold together and where competing explanations diverge.`,
        bodyAr: `يوضح كيف تترابط المفاهيم في «${src.titleAr || src.title}» وأين تتباين التفسيرات المتنافسة.`,
      });
    });
  }

  const titles: Record<SummaryMode, { en: string; ar: string }> = {
    comprehensive: {
      en: `Comprehensive Summary — ${course.code}`,
      ar: `ملخص شامل — ${course.code}`,
    },
    formulas: {
      en: `Formulas & Problem-Solving Methods — ${course.code}`,
      ar: `القوانين وطرق الحل — ${course.code}`,
    },
    theory: {
      en: `Theory & Conceptual Synthesis — ${course.code}`,
      ar: `النظريات والبناء المفاهيمي — ${course.code}`,
    },
  };

  return {
    mode,
    title: titles[mode].en,
    titleAr: titles[mode].ar,
    blocks,
    citations,
    generatedAt: new Date().toISOString(),
    scopeLabels: scopeLabelsEn,
  };
}

function buildDynamicQuestionForSource(
  course: Course,
  source: Source,
  idx: number,
  difficulty: Difficulty,
  type: 'multiple-choice' | 'short-answer' | 'true-false'
): QuizQuestion {
  const snippet = source.pastedText?.trim().slice(0, 90);
  const topic = source.title;
  const topicAr = source.titleAr || source.title;
  const citation = {
    id: `dyn-cit-${source.id}-${idx}`,
    sourceId: source.id,
    title: source.title,
    titleAr: source.titleAr,
    page: Math.min(source.pages ?? 6, 1 + idx * 2),
    quote: snippet || `Reference excerpt from ${source.title} (${source.kind}).`,
    quoteAr: snippet || `مقتطف مرجعي من «${topicAr}».`,
  };

  if (type === 'true-false') {
    return {
      id: `dyn-${course.id}-${source.id}-${difficulty}-tf-${idx}`,
      courseId: course.id,
      sourceId: source.id,
      sectionId: source.sectionIds?.[0],
      topic,
      topicAr,
      type: 'true-false',
      difficulty,
      prompt: `True or False: When studying "${source.title}", verifying the underlying conditions matters as much as memorizing definitions.`,
      promptAr: `صح أم خطأ: عند دراسة «${topicAr}»، لا يقل التحقق من الشروط والروابط أهميةً عن حفظ التعريفات.`,
      options: ['True', 'False'],
      optionsAr: ['صح', 'خطأ'],
      correctAnswer: 'True',
      correctAnswerAr: 'صح',
      hint: 'Think about applying concepts rather than rote recall.',
      hintAr: 'فكّر في تطبيق المفهوم لا مجرد استظهاره.',
      explanation: `Understanding boundary conditions and reasoning in "${source.title}" allows transfer to new problems.`,
      explanationAr: `فهم الشروط والاستدلال في «${topicAr}» يمكّنك من حل مسائل جديدة بثقة.`,
      citation,
    };
  }

  if (type === 'short-answer') {
    return {
      id: `dyn-${course.id}-${source.id}-${difficulty}-sa-${idx}`,
      courseId: course.id,
      sourceId: source.id,
      sectionId: source.sectionIds?.[0],
      topic,
      topicAr,
      type: 'short-answer',
      difficulty,
      prompt: snippet
        ? `Based on "${source.title}" ("${snippet}…"), summarize the central principle in one sentence.`
        : `In "${source.title}", what is one core principle or method a student should be able to explain without looking at notes?`,
      promptAr: snippet
        ? `استناداً إلى «${topicAr}» («${snippet}…»)، لخّص المبدأ المحوري في جملة واحدة.`
        : `في مصدر «${topicAr}»، ما أحد المبادئ أو الطرق الأساسية التي ينبغي إتقانها وشرحها بأسلوبك؟`,
      correctAnswer: `Identify the main concept, its supporting evidence, and when it applies in ${source.title}.`,
      correctAnswerAr: `تحديد المفهوم الرئيسي والدليل الداعم له وحالات تطبيقه في ${topicAr}.`,
      acceptableKeywords: ['concept', 'principle', 'evidence', 'method', 'explain', 'مفهوم', 'مبدأ', 'دليل', 'طريقة', 'لأن'],
      hint: 'Mention both what the concept claims and why or when it applies.',
      hintAr: 'اذكر الفكرة الأساسية ومتى أو لماذا تنطبق.',
      explanation: `A strong recall answer connects the core concept from "${source.title}" to its mechanism or evidence.`,
      explanationAr: `الإجابة القوية تربط المفهوم الأساسي في «${topicAr}» بالآلية أو الدليل المذكور في المصدر.`,
      citation,
    };
  }

  return {
    id: `dyn-${course.id}-${source.id}-${difficulty}-mcq-${idx}`,
    courseId: course.id,
    sourceId: source.id,
    sectionId: source.sectionIds?.[0],
    topic,
    topicAr,
    type: 'multiple-choice',
    difficulty,
    prompt: `Which approach best reflects active mastery of "${source.title}" (${difficulty} tier)?`,
    promptAr: `أي أسلوب يعكس الإتقان الفعلي لمصدر «${topicAr}»؟`,
    options: [
      'Connecting core claims to examples, boundary conditions, and source evidence',
      'Memorizing page numbers without checking how concepts relate',
      'Skipping explanations after an incorrect answer',
      'Treating every source as identical regardless of context',
    ],
    optionsAr: [
      'ربط الأفكار المحورية بالأمثلة وشروط التطبيق والأدلة المرجعية',
      'حفظ أرقام الصفحات دون فهم الروابط بين المفاهيم',
      'تجاوز الشرح بعد الإجابة الخاطئة',
      'معاملة كل المصادر بشكل متطابق دون مراعاة السياق',
    ],
    correctAnswer: 'Connecting core claims to examples, boundary conditions, and source evidence',
    correctAnswerAr: 'ربط الأفكار المحورية بالأمثلة وشروط التطبيق والأدلة المرجعية',
    hint: 'Active mastery links claims with evidence and conditions.',
    hintAr: 'الإتقان الحقيقي يربط الفكرة بالدليل والشرط.',
    explanation: `In "${source.title}", durable understanding comes from tying principles to evidence and concrete examples.`,
    explanationAr: `في «${topicAr}»، ينشأ الفهم الراسخ من ربط المبادئ بالأدلة والأمثلة التطبيقية.`,
    citation,
  };
}

export function getScopedQuestions(
  course: Course,
  sources: Source[],
  scope: StudyScope,
  options: {
    count?: number;
    type?: QuizQuestionType;
    difficulty?: Difficulty;
  } = {}
): QuizQuestion[] {
  const { count = 5, type = 'mixed', difficulty } = options;

  const matchingBase = fixtureStudyQuestions.filter(q => {
    if (q.courseId !== course.id) return false;
    const inSection = q.sectionId ? scope.sectionIds.includes(q.sectionId) : false;
    const inSource = scope.sourceIds.includes(q.sourceId);
    const inChapter = q.chapterId ? scope.chapterIds.includes(q.chapterId) : false;
    return inSection || inSource || inChapter;
  });

  const scopedSources = sources.filter(src => {
    if (scope.sourceIds.includes(src.id)) return true;
    if (src.chapters?.some(c => scope.chapterIds.includes(c.id))) return true;
    if (src.sectionIds?.some(sId => scope.sectionIds.includes(sId))) return true;
    return false;
  });

  const pool: QuizQuestion[] = [...matchingBase];

  // Supplement dynamically for any newly added sources or custom courses, or to satisfy requested count
  const targetSources = scopedSources.length > 0 ? scopedSources : sources;
  const typesCycle: Array<'multiple-choice' | 'short-answer' | 'true-false'> =
    type === 'mixed' ? ['multiple-choice', 'true-false', 'short-answer'] : [type];
  const diffsCycle: Difficulty[] = difficulty ? [difficulty] : ['easy', 'medium', 'hard'];

  let safety = 0;
  while (pool.length < Math.max(count, 4) && targetSources.length > 0 && safety < 24) {
    const src = targetSources[safety % targetSources.length];
    const qType = typesCycle[safety % typesCycle.length];
    const qDiff = diffsCycle[safety % diffsCycle.length];
    const candidate = buildDynamicQuestionForSource(course, src, safety + 1, qDiff, qType);
    if (!pool.some(existing => existing.id === candidate.id)) {
      pool.push(candidate);
    }
    safety += 1;
  }

  let filtered = pool;
  if (type !== 'mixed') {
    const exactType = filtered.filter(q => q.type === type);
    if (exactType.length > 0) filtered = exactType;
  }

  if (difficulty) {
    const preferred = filtered.filter(q => q.difficulty === difficulty);
    const rest = filtered.filter(q => q.difficulty !== difficulty);
    filtered = [...preferred, ...rest];
  }

  return filtered.slice(0, count);
}
