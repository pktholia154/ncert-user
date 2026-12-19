import type { ContentMedium, MediumId, PageLanguageContext } from '@/lib/i18n/languages';

export type { ContentMedium, MediumId, PageLanguageContext };

export type ModuleSlug =
  | 'overview'
  | 'notes'
  | 'solutions'
  | 'important-questions'
  | 'quiz';

export type QuizTierId = 'foundation' | 'board' | 'competitive';

export interface ReviewerInfo {
  name: string;
  authorName?: string;
  credentials: string;
  institution: string;
  verifiedDate: string; // ISO-8601 with timezone
  reviewNote: string;
}

export interface EmblemSpec {
  code: string;
  palette:
    | 'indigo'
    | 'emerald'
    | 'amber'
    | 'sky'
    | 'rose'
    | 'violet'
    | 'teal'
    | 'slate';
  motif:
    | 'formula'
    | 'atom'
    | 'globe'
    | 'book'
    | 'compass'
    | 'dna'
    | 'prism'
    | 'flask';
}

export interface PlotCurve {
  label: string;
  color: string;
  points: Array<{ x: number; y: number }>;
  dashed?: boolean;
}

export interface PlotMarker {
  x: number;
  y: number;
  label: string;
}

export interface ExerciseQuestionItem {
  qId: string;
  anchorId?: string;
  questionNo: string;
  marks?: number;
  questionMd: string;
  answerBlocks: ContentBlock[];
}

export interface ImportantMcqItem {
  qId: string;
  anchorId?: string;
  mcqSubtype?: string;
  topic?: string;
  difficulty?: string;
  source?: string;
  stimulusBlocks?: ContentBlock[];
  questionMd: string;
  optionsMd: string[];
  answerIndex: number;
  explanationMd: string;
}

export interface ImportantSubjectiveItem {
  qId: string;
  anchorId?: string;
  marks: number;
  topic?: string;
  difficulty?: string;
  cognitiveProcess?: string;
  source?: string;
  questionMd: string;
  answerBlocks: ContentBlock[];
  cbseTip?: string;
}

export interface ImportantCaseStudyItem {
  qId: string;
  anchorId?: string;
  marks: number;
  topic?: string;
  difficulty?: string;
  source?: string;
  caseTitle: string;
  contextBlocks: ContentBlock[];
  subQuestions: Array<{
    subLabel?: string;
    questionMd: string;
    marks?: number;
    answerBlocks: ContentBlock[];
  }>;
}

export type ContentBlock =
  | {
      id: string;
      type: 'answerBox';
      heading: string;
      summary: string;
      keyFormula?: string;
    }
  | {
      id: string;
      type: 'heading';
      level: 2 | 3 | 4;
      text: string;
    }
  | {
      id: string;
      type: 'paragraph';
      text: string;
    }
  | {
      id: string;
      type: 'list';
      ordered: boolean;
      items: string[];
    }
  | {
      id: string;
      type: 'leadinList';
      ordered: boolean;
      items: Array<{ leadin: string; text: string }>;
    }
  | {
      id: string;
      type: 'callout';
      variant: 'exam_trap' | 'tip' | 'note' | 'warning' | 'activity' | 'theorem' | 'example';
      title: string;
      text: string;
    }
  | {
      id: string;
      type: 'chart';
      title: string;
      chartType: 'bar' | 'line' | 'area' | 'scatter';
      xAxisKey: string;
      xLabel: string;
      yLabel: string;
      series: Array<{ key: string; label: string }>;
      data: Array<Record<string, string | number>>;
    }
  | {
      id: string;
      type: 'plot';
      title: string;
      caption?: string;
      xDomain: [number, number];
      yDomain: [number, number];
      xLabel?: string;
      yLabel?: string;
      expressions: Array<{ fn: string; label?: string; color?: string }>;
    }
  | {
      id: string;
      type: 'flow';
      title: string;
      steps: Array<{ label: string; detail: string; condition?: string }>;
    }
  | {
      id: string;
      type: 'mermaid';
      title: string;
      caption?: string;
      data: string;
    }
  | {
      id: string;
      type: 'inlineSvg';
      title: string;
      caption?: string;
      svgMarkup: string;
    }
  | {
      id: string;
      type: 'smiles';
      title: string;
      caption?: string;
      data: string;
    }
  | {
      id: string;
      type: 'html5';
      title: string;
      caption?: string;
      height: number;
      data: string;
    }
  | {
      id: string;
      type: 'glossaryList';
      title: string;
      items: Array<{ term: string; slug: string; definitionPlain: string }>;
    }
  | {
      id: string;
      type: 'exerciseGroup';
      groupTitle: string;
      groupType?: string;
      pageNumber?: number;
      questions: ExerciseQuestionItem[];
    }
  | {
      id: string;
      type: 'importantMcqGroup';
      title: string;
      items: ImportantMcqItem[];
    }
  | {
      id: string;
      type: 'importantSubjectiveGroup';
      title: string;
      marksLabel: string;
      items: ImportantSubjectiveItem[];
    }
  | {
      id: string;
      type: 'importantCaseGroup';
      title: string;
      items: ImportantCaseStudyItem[];
    }
  | {
      id: string;
      type: 'math';
      title: string;
      latex: string;
      explanation: string;
    }
  | {
      id: string;
      type: 'formulaGrid';
      title: string;
      items: Array<{ label: string; latex: string; note: string }>;
    }
  | {
      id: string;
      type: 'svgPlot';
      title: string;
      caption: string;
      xLabel: string;
      yLabel: string;
      xDomain: [number, number];
      yDomain: [number, number];
      curves: PlotCurve[];
      markers?: PlotMarker[];
    }
  | {
      id: string;
      type: 'svgDiagram';
      title: string;
      caption: string;
      diagramKind:
        | 'quadratic-roots'
        | 'ray-optics'
        | 'carbon-bonding'
        | 'cell-respiration'
        | 'circuit-ohms-law'
        | 'trig-unit-circle';
      annotations: Array<{ label: string; detail: string }>;
    }
  | {
      id: string;
      type: 'workedExample';
      title: string;
      problem: string;
      problemLatex?: string;
      steps: Array<{ stepTitle: string; text: string; latex?: string }>;
      finalAnswer: string;
    }
  | {
      id: string;
      type: 'solutionList';
      exerciseTitle: string;
      items: Array<{
        qNumber: string;
        question: string;
        questionLatex?: string;
        solutionSteps: string[];
        answerLatex?: string;
        finalAnswer: string;
      }>;
    }
  | {
      id: string;
      type: 'qaList';
      sectionTitle: string;
      items: Array<{
        marks: number;
        frequency: string;
        question: string;
        modelAnswer: string;
        formulaLatex?: string;
      }>;
    }
  | {
      id: string;
      type: 'keyTakeaways';
      title: string;
      points: string[];
    }
  | {
      id: string;
      type: 'comparisonTable';
      title: string;
      headers: string[];
      headerRows?: string[][];
      rows: string[][];
    };

export interface QuizQuestion {
  id: string;
  tier: QuizTierId;
  tierLabel?: string;
  quizId?: string;
  quizNumber?: number;
  quizTitle?: string;
  prompt: string;
  latex?: string;
  stimulusBlocks?: ContentBlock[];
  options: string[];
  correctIndex: number;
  explanation: string;
  conceptTag: string;
  bloomLevel?: string;
}

export interface QuizSetDTO {
  quizId: string;
  quizNumber: number;
  title: string;
  difficultyTier: string;
  mappedTier: QuizTierId;
  focusTopics: string[];
  estimatedMinutes: number;
  questionCount: number;
}

export interface ModuleSeoMeta {
  metaTitle?: string;
  metaDescription?: string;
  h1?: string;
  canonicalUrl?: string;
}

export interface ChapterSummaryDTO {
  id: string;
  chapterKey: string;
  conceptKey: string;
  number: number;
  chapterSlug: string;
  title: string;
  shortDescription: string;
  estimatedMinutes: number;
  quizCount: number;
  availableTiers: QuizTierId[];
  availableModules?: string[];
  medium: ContentMedium;
  contentLanguage?: string;
  subjectGeneric?: string;
  classSlug: string;
  className: string;
  subjectSlug: string;
  subjectName: string;
  bookTitle: string;
  bookCode?: string;
  updatedAt: string;
}

export interface ChapterFullDTO extends ChapterSummaryDTO {
  board?: string;
  examWeightageHint?: string;
  conceptTags?: string[];
  sourcePdf?: {
    downloadUrl: string;
    pageCount?: number;
    fileSizeKb?: number;
  };
  reviewer: ReviewerInfo;
  moduleSeo?: Partial<Record<ModuleSlug, ModuleSeoMeta>>;
  modules: {
    overview: ContentBlock[];
    notes: ContentBlock[];
    solutions: ContentBlock[];
    'important-questions': ContentBlock[];
  };
  quizSets: QuizSetDTO[];
  quizQuestions: QuizQuestion[];
}

export interface BookDTO {
  id: string;
  slug: string; // maps to [subjectSlug]
  medium: ContentMedium;
  contentLanguage?: string;
  subjectGeneric?: string;
  bookCode?: string;
  title: string;
  subjectName: string;
  subjectCategory: string;
  ncertCode: string;
  description: string;
  chapterCount: number;
  quizCount: number;
  emblem: EmblemSpec;
  chapters: ChapterSummaryDTO[];
  updatedAt: string;
}

export interface ClassDTO {
  id: string;
  slug: string; // e.g., class-6
  gradeNumber: number;
  name: string;
  tagline: string;
  overview: string;
  bookCount: number;
  chapterCount: number;
  quizCount: number;
  emblem: EmblemSpec;
  subjects: string[];
  books: BookDTO[];
  updatedAt: string;
}

export interface TaxonomyDTO {
  medium: MediumId;
  label: string;
  nativeLabel: string;
  locale: string;
  source: 'firestore-default' | 'curated-catalog';
  /** True when at least one non-'nil' taxonomy doc exists for this exact medium. */
  hasOwnMediumContent?: boolean;
  updatedAt: string;
  stats: {
    classes: number;
    books: number;
    chapters: number;
    quizzes: number;
  };
  classes: ClassDTO[];
}

export interface RouteRegistryEntry {
  fromPath: string;
  toPath?: string;
  statusCode: 301 | 410;
}

export interface SitemapImageEntry {
  loc: string;
}

export interface SitemapUrlEntry {
  loc: string;
  lastmod: string;
  alternates?: Array<{ hreflang: string; href: string }>;
  images?: SitemapImageEntry[];
}

export interface SitemapShardManifestItem {
  id: string;
  filename: string;
  loc: string;
  lastmod: string;
  urlCount: number;
}

export interface StudyProgressRecord {
  chapterKey: string;
  medium: ContentMedium;
  classSlug: string;
  subjectSlug: string;
  chapterSlug: string;
  chapterTitle: string;
  subjectName: string;
  className: string;
  lastModule: ModuleSlug;
  percentComplete: number;
  completed: boolean;
  updatedAtIso: string;
}

export interface QuizAttemptRecord {
  id: string;
  chapterKey: string;
  chapterTitle: string;
  quizId?: string;
  quizTitle?: string;
  tier: QuizTierId;
  score: number;
  total: number;
  wrongCount?: number;
  skippedCount?: number;
  durationSeconds?: number;
  accuracyPercent: number;
  createdAtIso: string;
}

export type BookmarkPriority = 'high' | 'normal' | 'low';

export interface BookmarkRecord {
  id: string;
  chapterKey: string;
  title: string;
  href: string;
  subjectName: string;
  className: string;
  priority?: BookmarkPriority;
  note?: string;
  createdAtIso: string;
}

export interface StudyGoalSettings {
  dailyTarget: number;
  focusClassSlug: string;
}

export interface UserAnalyticsSummary {
  currentStreak: number;
  longestStreak: number;
  totalStudyActions: number;
  todayDate: string;
  todayActionsCount: number;
  lastActiveDate: string;
  recentActivityDates: string[];
}

export interface ChapterReadingStatus {
  status: 'none' | 'reading' | 'completed';
  isCurrent: boolean;
  isRecent: boolean;
  percentComplete: number;
  lastModule?: ModuleSlug;
  updatedAtIso?: string;
}

export interface SearchHit {
  chapterKey: string;
  conceptKey?: string;
  title: string;
  shortDescription: string;
  medium: ContentMedium;
  classSlug: string;
  className: string;
  subjectSlug: string;
  subjectName: string;
  bookTitle: string;
  chapterSlug: string;
  number: number;
  href: string;
}

export interface CatalogManifestItem {
  chapterKey: string;
  conceptKey: string;
  medium: ContentMedium;
  classSlug: string;
  className: string;
  subjectSlug: string;
  subjectName: string;
  bookTitle: string;
  bookCode?: string;
  chapterSlug: string;
  number: number;
  title: string;
  availableModules?: string[];
  url: string;
}

export interface CatalogManifestResponse {
  version: string;
  updatedAt: string;
  availableMediums: MediumId[];
  classesByMedium: Partial<Record<MediumId, string[]>>;
  items: CatalogManifestItem[];
}
