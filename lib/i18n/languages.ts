export const DEFAULT_LANG = 'en' as const;
export const NIL_MEDIUM = 'nil' as const;
export const LANG_STORAGE_KEY = 'ncert_lang';

export const SUPPORTED_MEDIUMS = [
  'en',
  'hi',
  'ta',
  'te',
  'kn',
  'ml',
  'mr',
  'gu',
  'bn',
  'pa',
  'ur',
  'or',
  'as',
] as const;

export type MediumId = (typeof SUPPORTED_MEDIUMS)[number];
export type ContentMedium = MediumId | typeof NIL_MEDIUM;

export const NON_DEFAULT_MEDIUMS: readonly Exclude<MediumId, 'en'>[] = [
  'hi',
  'ta',
  'te',
  'kn',
  'ml',
  'mr',
  'gu',
  'bn',
  'pa',
  'ur',
  'or',
  'as',
] as const;

export const ALL_QUERY_MEDIUMS: readonly ContentMedium[] = [
  ...SUPPORTED_MEDIUMS,
  NIL_MEDIUM,
];

export interface LanguageMeta {
  code: MediumId;
  label: string;
  mediumLabel: string;
  nativeLabel: string;
  shortCode: string;
  locale: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGE_META: Record<MediumId, LanguageMeta> = {
  en: {
    code: 'en',
    label: 'English',
    mediumLabel: 'English Medium',
    nativeLabel: 'English',
    shortCode: 'EN',
    locale: 'en-IN',
    dir: 'ltr',
  },
  hi: {
    code: 'hi',
    label: 'Hindi',
    mediumLabel: 'Hindi Medium',
    nativeLabel: 'हिन्दी',
    shortCode: 'हिं',
    locale: 'hi-IN',
    dir: 'ltr',
  },
  ta: {
    code: 'ta',
    label: 'Tamil',
    mediumLabel: 'Tamil Medium',
    nativeLabel: 'தமிழ்',
    shortCode: 'த',
    locale: 'ta-IN',
    dir: 'ltr',
  },
  te: {
    code: 'te',
    label: 'Telugu',
    mediumLabel: 'Telugu Medium',
    nativeLabel: 'తెలుగు',
    shortCode: 'తె',
    locale: 'te-IN',
    dir: 'ltr',
  },
  kn: {
    code: 'kn',
    label: 'Kannada',
    mediumLabel: 'Kannada Medium',
    nativeLabel: 'ಕನ್ನಡ',
    shortCode: 'ಕ',
    locale: 'kn-IN',
    dir: 'ltr',
  },
  ml: {
    code: 'ml',
    label: 'Malayalam',
    mediumLabel: 'Malayalam Medium',
    nativeLabel: 'മലയാളം',
    shortCode: 'മ',
    locale: 'ml-IN',
    dir: 'ltr',
  },
  mr: {
    code: 'mr',
    label: 'Marathi',
    mediumLabel: 'Marathi Medium',
    nativeLabel: 'मराठी',
    shortCode: 'म',
    locale: 'mr-IN',
    dir: 'ltr',
  },
  gu: {
    code: 'gu',
    label: 'Gujarati',
    mediumLabel: 'Gujarati Medium',
    nativeLabel: 'ગુજરાતી',
    shortCode: 'ગુ',
    locale: 'gu-IN',
    dir: 'ltr',
  },
  bn: {
    code: 'bn',
    label: 'Bengali',
    mediumLabel: 'Bengali Medium',
    nativeLabel: 'বাংলা',
    shortCode: 'বা',
    locale: 'bn-IN',
    dir: 'ltr',
  },
  pa: {
    code: 'pa',
    label: 'Punjabi',
    mediumLabel: 'Punjabi Medium',
    nativeLabel: 'ਪੰਜਾਬੀ',
    shortCode: 'ਪੰ',
    locale: 'pa-IN',
    dir: 'ltr',
  },
  ur: {
    code: 'ur',
    label: 'Urdu',
    mediumLabel: 'Urdu Medium',
    nativeLabel: 'اردو',
    shortCode: 'اُ',
    locale: 'ur-IN',
    dir: 'rtl',
  },
  or: {
    code: 'or',
    label: 'Odia',
    mediumLabel: 'Odia Medium',
    nativeLabel: 'ଓଡ଼ିଆ',
    shortCode: 'ଓ',
    locale: 'or-IN',
    dir: 'ltr',
  },
  as: {
    code: 'as',
    label: 'Assamese',
    mediumLabel: 'Assamese Medium',
    nativeLabel: 'অসমীয়া',
    shortCode: 'অ',
    locale: 'as-IN',
    dir: 'ltr',
  },
};

const SUPPORTED_MEDIUM_SET = new Set<string>(SUPPORTED_MEDIUMS);
const NON_DEFAULT_MEDIUM_SET = new Set<string>(NON_DEFAULT_MEDIUMS);

/**
 * Universal global language filter predicate:
 * Always include both the selected study medium AND language-agnostic ('nil') subjects.
 */
export function matchesLang(medium: string, lang: string = DEFAULT_LANG): boolean {
  const normalizedMedium = (medium || '').toLowerCase();
  const normalizedLang = (lang || DEFAULT_LANG).toLowerCase();
  return normalizedMedium === normalizedLang || normalizedMedium === NIL_MEDIUM;
}

export function isValidMedium(value: string): value is MediumId {
  return SUPPORTED_MEDIUM_SET.has(value.toLowerCase());
}

export function isNonDefaultMedium(value: string): value is Exclude<MediumId, 'en'> {
  return NON_DEFAULT_MEDIUM_SET.has(value.toLowerCase());
}

export function isContentMedium(value: string): value is ContentMedium {
  const v = value.toLowerCase();
  return v === NIL_MEDIUM || SUPPORTED_MEDIUM_SET.has(v);
}

/**
 * Safely normalizes any stored or user-provided medium value into a student MediumId.
 * Never returns `'nil'`; falls back to `'en'`.
 */
export function normalizePreferredLang(value: unknown): MediumId {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (isValidMedium(lower)) return lower;
  }
  return DEFAULT_LANG;
}

export function getLanguageMeta(lang: MediumId): LanguageMeta {
  return LANGUAGE_META[lang] ?? LANGUAGE_META[DEFAULT_LANG];
}

const RTL_LANG_BASES = new Set(['ur', 'ar', 'fa', 'he', 'ks', 'sd']);

const EXTRA_LANGUAGE_LOCALES: Record<string, string> = {
  sa: 'sa-IN',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  ar: 'ar-SA',
  fa: 'fa-IR',
  ks: 'ks-IN',
  sd: 'sd-IN',
  ne: 'ne-IN',
  kok: 'kok-IN',
  mai: 'mai-IN',
  doi: 'doi-IN',
  bo: 'bo-IN',
  mni: 'mni-IN',
  sat: 'sat-IN',
};

const SUBJECT_TO_LANG_RULES: ReadonlyArray<{ pattern: RegExp; lang: string }> = [
  { pattern: /\b(hindi|hindee)\b|हिन्दी|हिंदी/i, lang: 'hi' },
  { pattern: /\b(sanskrit|samskrit|samskritam)\b|संस्कृत/i, lang: 'sa' },
  { pattern: /\b(english)\b/i, lang: 'en' },
  { pattern: /\b(urdu)\b|اردو/i, lang: 'ur' },
  { pattern: /\b(tamil)\b|தமிழ்/i, lang: 'ta' },
  { pattern: /\b(telugu)\b|తెలుగు/i, lang: 'te' },
  { pattern: /\b(kannada)\b|ಕನ್ನಡ/i, lang: 'kn' },
  { pattern: /\b(malayalam)\b|മലയാളം/i, lang: 'ml' },
  { pattern: /\b(marathi)\b|मराठी/i, lang: 'mr' },
  { pattern: /\b(gujarati)\b|ગુજરાતી/i, lang: 'gu' },
  { pattern: /\b(bengali|bangla)\b|বাংলা/i, lang: 'bn' },
  { pattern: /\b(punjabi|panjabi)\b|ਪੰਜਾਬੀ/i, lang: 'pa' },
  { pattern: /\b(odia|oriya)\b|ଓଡ଼ିଆ/i, lang: 'or' },
  { pattern: /\b(assamese|asamiya)\b|অসমীয়া/i, lang: 'as' },
  { pattern: /\b(french|francais|français)\b/i, lang: 'fr' },
  { pattern: /\b(german|deutsch)\b/i, lang: 'de' },
  { pattern: /\b(spanish|espanol|español)\b/i, lang: 'es' },
  { pattern: /\b(arabic)\b|العربية/i, lang: 'ar' },
  { pattern: /\b(persian|farsi)\b|فارسی/i, lang: 'fa' },
  { pattern: /\b(nepali)\b|नेपाली/i, lang: 'ne' },
];

/**
 * Infers an ISO-639-1 / BCP-47 language code from a language subject's generic name or slug
 * (used when Firestore stores `medium: 'nil'` for language-agnostic curriculum subjects).
 */
export function inferFromSubject(subjectGeneric?: string): string {
  const raw = (subjectGeneric || '').trim();
  if (!raw) return DEFAULT_LANG;
  const normalized = raw.replace(/[-_]+/g, ' ');
  for (const rule of SUBJECT_TO_LANG_RULES) {
    if (rule.pattern.test(normalized)) {
      return rule.lang;
    }
  }
  return DEFAULT_LANG;
}

/**
 * Sanitizes an optional Firestore `contentLanguage` string (rejecting empty or `'nil'`).
 */
export function normalizeContentLangTag(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === NIL_MEDIUM) return undefined;
  // Normalize BCP-47 casing: `hi-in` -> `hi-IN`, `EN` -> `en`
  const parts = trimmed.replace(/_/g, '-').split('-').filter(Boolean);
  if (parts.length === 0) return undefined;
  const base = parts[0].toLowerCase();
  if (!/^[a-z]{2,3}$/.test(base)) return undefined;
  if (parts.length === 1) return base;
  const region = parts[1].length === 2 ? parts[1].toUpperCase() : parts[1];
  return `${base}-${region}`;
}

/**
 * Resolves the canonical HTML / SEO language tag for any chapter or textbook:
 * `chapter.contentLanguage || (chapter.medium !== 'nil' ? chapter.medium : inferFromSubject(chapter.subjectGeneric))`
 */
export function resolveContentHtmlLang(entity: {
  contentLanguage?: string;
  medium: ContentMedium;
  subjectGeneric?: string;
  subjectName?: string;
  subjectSlug?: string;
}): string {
  const explicit = normalizeContentLangTag(entity.contentLanguage);
  if (explicit) return explicit;
  if (entity.medium !== NIL_MEDIUM) return entity.medium;
  return inferFromSubject(entity.subjectGeneric || entity.subjectName || entity.subjectSlug);
}

export interface ContentLocaleMeta {
  htmlLang: string;
  baseLang: string;
  locale: string;
  ogLocale: string;
  dir: 'ltr' | 'rtl';
}

/**
 * Maps a resolved `htmlLang` tag (`en`, `hi`, `sa`, `ur`, `hi-IN`, ...) into
 * consistent HTML `lang`/`dir`, Schema.org `inLanguage`, and OpenGraph `og:locale` values.
 */
export function getContentLocaleMeta(rawHtmlLang: string): ContentLocaleMeta {
  const normalized = normalizeContentLangTag(rawHtmlLang) || DEFAULT_LANG;
  const baseLang = normalized.split('-')[0].toLowerCase();
  const hasRegion = normalized.includes('-');

  let locale: string;
  if (hasRegion) {
    locale = normalized;
  } else if (isValidMedium(baseLang)) {
    locale = LANGUAGE_META[baseLang].locale;
  } else if (EXTRA_LANGUAGE_LOCALES[baseLang]) {
    locale = EXTRA_LANGUAGE_LOCALES[baseLang];
  } else {
    locale = baseLang;
  }

  const dir: 'ltr' | 'rtl' = RTL_LANG_BASES.has(baseLang) ? 'rtl' : 'ltr';
  const ogLocale = locale.replace(/-/g, '_');

  return {
    htmlLang: normalized,
    baseLang,
    locale,
    ogLocale,
    dir,
  };
}

/**
 * Returns the permanent URL prefix for a given language/content medium:
 * - `'en'` and `'nil'` live at the root (`''`) — zero `/en` prefix, zero duplicate URLs.
 * - Non-English mediums live at `/${lang}` (e.g. `'/hi'`, `'/ta'`).
 */
export function getMediumPrefix(medium: ContentMedium): string {
  return medium === DEFAULT_LANG || medium === NIL_MEDIUM ? '' : `/${medium}`;
}

export function buildHomeUrl(lang: MediumId): string {
  return lang === DEFAULT_LANG ? '/' : `/${lang}`;
}

export function buildExploreUrl(lang: MediumId): string {
  return `${getMediumPrefix(lang)}/explore`;
}

export function buildSavedUrl(lang: MediumId): string {
  return `${getMediumPrefix(lang)}/saved`;
}

export function buildProfileUrl(lang: MediumId): string {
  return `${getMediumPrefix(lang)}/profile`;
}

export function buildClassUrl(classSlug: string, lang: MediumId): string {
  const cleanClass = classSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
  return `${getMediumPrefix(lang)}/${cleanClass}`;
}

/**
 * Canonical textbook/subject hub URL.
 * Language subjects (`medium: 'nil'`) ALWAYS link to their single root URL
 * (`/${classSlug}/${subjectSlug}`) from every medium hub to prevent duplicate CDN caches
 * and duplicate Googlebot indexing.
 */
export function buildBookUrl(
  classSlug: string,
  subjectSlug: string,
  contentMedium: ContentMedium,
): string {
  const cleanClass = classSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
  const cleanSubject = subjectSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
  return `${getMediumPrefix(contentMedium)}/${cleanClass}/${cleanSubject}`;
}

/**
 * Canonical chapter module URL.
 * Language subjects (`medium: 'nil'`) ALWAYS link to their single root URL
 * (`/${classSlug}/${subjectSlug}/${chapterSlug}/${moduleSlug}`) from every medium hub.
 */
export function buildChapterUrl(
  classSlug: string,
  subjectSlug: string,
  chapterSlug: string,
  moduleSlug: string,
  contentMedium: ContentMedium,
): string {
  const cleanClass = classSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
  const cleanSubject = subjectSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
  const cleanChapter = chapterSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
  const cleanModule = moduleSlug.replace(/^\/+|\/+$/g, '').toLowerCase();
  return `${getMediumPrefix(contentMedium)}/${cleanClass}/${cleanSubject}/${cleanChapter}/${cleanModule}`;
}

export const CANONICAL_MODULE_SLUGS = [
  'overview',
  'notes',
  'solutions',
  'important-questions',
  'quiz',
] as const;

export type CanonicalModuleSlug = (typeof CANONICAL_MODULE_SLUGS)[number];

const MODULE_ALIAS_LOOKUP: Record<string, CanonicalModuleSlug> = {
  overview: 'overview',
  notes: 'notes',
  'revision-notes': 'notes',
  solutions: 'solutions',
  'ncert-solutions': 'solutions',
  'important-questions': 'important-questions',
  quiz: 'quiz',
  'mcq-quiz': 'quiz',
};

/**
 * Resolves a chapter's published canonical module slugs in deterministic order.
 * Shared across XML sitemaps, hreflang reciprocity, and UI navigation links so
 * internal links and sitemaps never point to unpublished 404 modules.
 */
export function resolvePublishedModules(
  availableModules?: readonly string[],
): CanonicalModuleSlug[] {
  if (!Array.isArray(availableModules) || availableModules.length === 0) {
    return [...CANONICAL_MODULE_SLUGS];
  }
  const availableSet = new Set<CanonicalModuleSlug>(['overview']);
  for (const raw of availableModules) {
    const mapped = MODULE_ALIAS_LOOKUP[String(raw).toLowerCase()];
    if (mapped) availableSet.add(mapped);
  }
  return CANONICAL_MODULE_SLUGS.filter((mod) => availableSet.has(mod));
}

/**
 * Deterministic cross-medium chapter conceptKey matching live Firestore `chapters/{id}.conceptKey`
 * (e.g. `cbse_class-10_math_math_ch11`, `cbse_class-9_social-science_understanding-society-in_ch4`).
 * Allows 0-read sibling chapter resolution directly from `taxonomy` docs.
 */
export function deriveConceptKey(
  classSlug: string,
  subjectSlug: string,
  bookCode: string,
  chapterNumber: number,
): string {
  const cleanClass = classSlug.trim().toLowerCase();
  const cleanSubject = subjectSlug.trim().toLowerCase();
  const cleanBook = (bookCode || cleanSubject).trim().toLowerCase().replace(/_/g, '-');
  const num = Number.isFinite(chapterNumber) ? Math.max(1, Math.round(chapterNumber)) : 1;
  return `cbse_${cleanClass}_${cleanSubject}_${cleanBook}_ch${num}`;
}

export interface SwitcherCatalogItem {
  conceptKey: string;
  medium: ContentMedium;
  classSlug: string;
  subjectSlug: string;
  chapterSlug: string;
  url: string;
}

export interface SwitcherCatalogView {
  availableMediums: MediumId[];
  classesByMedium: Partial<Record<MediumId, string[]>>;
  items: SwitcherCatalogItem[];
}

export interface PageLanguageContext {
  kind: 'home' | 'explore' | 'saved' | 'profile' | 'class' | 'book' | 'chapter';
  routeMedium: MediumId;
  contentMedium?: ContentMedium;
  classSlug?: string;
  subjectSlug?: string;
  chapterSlug?: string;
  moduleSlug?: string;
  conceptKey?: string;
}

export interface LanguageSwitchResolution {
  /** Destination pathname to navigate to, or null when staying on the current page. */
  navigateTo: string | null;
  stayOnPage: boolean;
}

/**
 * Implements the deterministic Top-Bar Language Switcher Flow (0 Firestore reads):
 * 1. Home / Explore / Saved / Profile / Class Hub -> clean medium hub URL.
 * 2. Book / Chapter with `contentMedium === 'nil'` -> stay on page; update nav/sidebar locally.
 * 3. Non-`nil` Book Hub -> matching class+subject in `nextLang` if published, else class hub (or home).
 * 4. Non-`nil` Chapter -> find matching `conceptKey + nextLang` in cached catalog JSON (preserving
 *    current moduleSlug); if absent, navigate to `/${nextLang === 'en' ? '' : nextLang + '/'}${classSlug}`
 *    (or medium home if that class isn't published yet).
 */
export function resolveLanguageSwitchTarget(
  nextLang: MediumId,
  ctx: PageLanguageContext,
  catalog: SwitcherCatalogView | null,
): LanguageSwitchResolution {
  const classExistsInNext = (classSlug: string): boolean => {
    if (!catalog) return true;
    const list = catalog.classesByMedium[nextLang];
    if (!list || list.length === 0) return false;
    return list.includes(classSlug.toLowerCase());
  };

  switch (ctx.kind) {
    case 'home':
      return { navigateTo: buildHomeUrl(nextLang), stayOnPage: false };

    case 'explore':
      return { navigateTo: buildExploreUrl(nextLang), stayOnPage: false };

    case 'saved':
      return { navigateTo: buildSavedUrl(nextLang), stayOnPage: false };

    case 'profile':
      return { navigateTo: buildProfileUrl(nextLang), stayOnPage: false };

    case 'class': {
      if (!ctx.classSlug) {
        return { navigateTo: buildHomeUrl(nextLang), stayOnPage: false };
      }
      if (!catalog || classExistsInNext(ctx.classSlug)) {
        return { navigateTo: buildClassUrl(ctx.classSlug, nextLang), stayOnPage: false };
      }
      return { navigateTo: buildHomeUrl(nextLang), stayOnPage: false };
    }

    case 'book': {
      if (ctx.contentMedium === NIL_MEDIUM) {
        return { navigateTo: null, stayOnPage: true };
      }
      if (ctx.classSlug && ctx.subjectSlug) {
        const hasBookInNext = catalog?.items.some(
          (it) =>
            it.medium === nextLang &&
            it.classSlug === ctx.classSlug &&
            it.subjectSlug === ctx.subjectSlug,
        );
        if (hasBookInNext) {
          return {
            navigateTo: buildBookUrl(ctx.classSlug, ctx.subjectSlug, nextLang),
            stayOnPage: false,
          };
        }
        if (!catalog || classExistsInNext(ctx.classSlug)) {
          return { navigateTo: buildClassUrl(ctx.classSlug, nextLang), stayOnPage: false };
        }
      }
      return { navigateTo: buildHomeUrl(nextLang), stayOnPage: false };
    }

    case 'chapter': {
      if (ctx.contentMedium === NIL_MEDIUM) {
        return { navigateTo: null, stayOnPage: true };
      }
      const mod = ctx.moduleSlug || 'overview';
      if (ctx.conceptKey && catalog) {
        const sibling = catalog.items.find(
          (it) => it.conceptKey === ctx.conceptKey && it.medium === nextLang,
        );
        if (sibling) {
          return {
            navigateTo: buildChapterUrl(
              sibling.classSlug,
              sibling.subjectSlug,
              sibling.chapterSlug,
              mod,
              sibling.medium,
            ),
            stayOnPage: false,
          };
        }
      }
      if (ctx.classSlug && (!catalog || classExistsInNext(ctx.classSlug))) {
        return { navigateTo: buildClassUrl(ctx.classSlug, nextLang), stayOnPage: false };
      }
      return { navigateTo: buildHomeUrl(nextLang), stayOnPage: false };
    }
  }
}
