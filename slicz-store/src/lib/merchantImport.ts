/**
 * Saveers merchant import engine (Independent Checkpoint #2).
 *
 * Pure, dependency-free logic shared by the administrator importer UI and
 * mirrored by the PHP service in saveers_app/src/Services/.
 *
 * HARD RULES ENFORCED HERE:
 *  - Only the allowed directory fields are ever accepted.
 *  - Image URLs, logos, reviews, menus, promotional copy and personal data are
 *    never imported; columns that look like those are refused.
 *  - No record is ever produced in a publicly visible state. Approval by an
 *    administrator is a separate, explicit action.
 *  - Nothing in this module creates a coupon, deal, price or voucher.
 */

export type ImportStatus =
  | 'imported'
  | 'needs_review'
  | 'possible_duplicate'
  | 'rejected'
  | 'approved'
  | 'unclaimed'
  | 'claimed'
  | 'archived';

/** Saveers merchant fields an authorized directory export may populate. */
export const IMPORT_FIELDS = [
  'business_name',
  'category',
  'street_address',
  'city',
  'state',
  'zip',
  'phone',
  'website',
  'hours',
  'source_name',
  'source_record_id',
  'import_date',
] as const;

export type ImportField = (typeof IMPORT_FIELDS)[number];

export const FIELD_LABELS: Record<ImportField, string> = {
  business_name: 'Business name',
  category: 'Business category',
  street_address: 'Street address',
  city: 'City',
  state: 'State',
  zip: 'ZIP code',
  phone: 'Public telephone',
  website: 'Public website',
  hours: 'Publicly listed hours',
  source_name: 'Source name',
  source_record_id: 'Source record ID',
  import_date: 'Import date',
};

export const REQUIRED_FIELDS: ImportField[] = [
  'business_name',
  'street_address',
  'city',
  'state',
  'zip',
];

/** Column names that must never be imported, matched loosely. */
const FORBIDDEN_COLUMN_PATTERNS = [
  /photo/i,
  /image/i,
  /logo/i,
  /thumb/i,
  /review/i,
  /rating/i,
  /menu/i,
  /description/i,
  /tagline/i,
  /promo/i,
  /coupon/i,
  /deal/i,
  /discount/i,
  /price/i,
  /owner[_ ]?name/i,
  /contact[_ ]?name/i,
  /personal/i,
  /ssn/i,
  /email/i,
];

const IMAGE_URL_RE = /https?:\/\/\S+\.(?:jpe?g|png|gif|webp|svg|bmp|tiff?)(?:\?\S*)?/i;

const STATE_MAP: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC',
  florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL',
  indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK',
  oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI',
  wyoming: 'WY',
};

/** Canonical generic categories. Each maps to a Saveers-owned placeholder. */
export const GENERIC_CATEGORIES = [
  'italian_restaurant',
  'chinese_restaurant',
  'greek_restaurant',
  'american_restaurant',
  'coffee_shop',
  'bakery',
  'plumber',
  'electrician',
  'auto_repair',
  'salon',
  'pet_services',
  'general_local_business',
] as const;

export type GenericCategory = (typeof GENERIC_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<GenericCategory, string> = {
  italian_restaurant: 'Italian restaurant',
  chinese_restaurant: 'Chinese restaurant',
  greek_restaurant: 'Greek restaurant',
  american_restaurant: 'American restaurant',
  coffee_shop: 'Coffee shop',
  bakery: 'Bakery',
  plumber: 'Plumber',
  electrician: 'Electrician',
  auto_repair: 'Auto repair',
  salon: 'Salon',
  pet_services: 'Pet services',
  general_local_business: 'General local business',
};

const CATEGORY_MATCHERS: Array<[RegExp, GenericCategory]> = [
  [/italian|pizzer|trattoria|pasta/i, 'italian_restaurant'],
  [/chinese|szechuan|sichuan|dim sum|noodle house/i, 'chinese_restaurant'],
  [/greek|gyro|souvlaki|mediterran/i, 'greek_restaurant'],
  [/american|diner|burger|steakhouse|bbq|barbecue|grill/i, 'american_restaurant'],
  [/coffee|espresso|cafe|caf\u00e9|tea house/i, 'coffee_shop'],
  [/bakery|baker|patisserie|donut|doughnut|cupcake/i, 'bakery'],
  [/plumb|drain|septic/i, 'plumber'],
  [/electric(ian|al)/i, 'electrician'],
  [/auto|mechanic|tire|collision|body shop|muffler/i, 'auto_repair'],
  [/salon|barber|hair|nail|spa|beauty/i, 'salon'],
  [/pet|groom|veterin|kennel|dog|cat/i, 'pet_services'],
];

/** Generic placeholder art is owned by Saveers, never taken from a merchant. */
export function placeholderImage(category: GenericCategory): string {
  return `/placeholders/${category}.svg`;
}

export function classifyCategory(raw: string | undefined): {
  category: GenericCategory;
  matched: boolean;
} {
  const value = (raw ?? '').trim();
  if (!value) return { category: 'general_local_business', matched: false };
  const slug = value.toLowerCase().replace(/[\s-]+/g, '_');
  if ((GENERIC_CATEGORIES as readonly string[]).includes(slug)) {
    return { category: slug as GenericCategory, matched: true };
  }
  for (const [re, cat] of CATEGORY_MATCHERS) {
    if (re.test(value)) return { category: cat, matched: true };
  }
  return { category: 'general_local_business', matched: false };
}

/* ------------------------------------------------------------------ CSV --- */

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF tolerant. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Columns whose header suggests disallowed content. */
export function forbiddenColumns(headers: string[]): string[] {
  return headers.filter((h) => FORBIDDEN_COLUMN_PATTERNS.some((re) => re.test(h)));
}

/** Best-effort automatic mapping of CSV headers to Saveers fields. */
export function suggestMapping(headers: string[]): Record<string, ImportField | ''> {
  const guesses: Array<[RegExp, ImportField]> = [
    [/^(business[_ ]?)?name$|company|merchant/i, 'business_name'],
    [/categor|type|industr/i, 'category'],
    [/street|address(?!.*(2|city))|addr/i, 'street_address'],
    [/city|town|locality/i, 'city'],
    [/^state$|province|region/i, 'state'],
    [/zip|postal/i, 'zip'],
    [/phone|tel/i, 'phone'],
    [/web|url|site/i, 'website'],
    [/hours|open/i, 'hours'],
    [/source[_ ]?name|provider|directory/i, 'source_name'],
    [/source[_ ]?(record[_ ]?)?id|external[_ ]?id|record[_ ]?id/i, 'source_record_id'],
    [/import[_ ]?date|retrieved|scraped[_ ]?at/i, 'import_date'],
  ];
  const used = new Set<ImportField>();
  const map: Record<string, ImportField | ''> = {};
  for (const header of headers) {
    map[header] = '';
    if (FORBIDDEN_COLUMN_PATTERNS.some((re) => re.test(header))) continue;
    for (const [re, field] of guesses) {
      if (re.test(header) && !used.has(field)) {
        map[header] = field;
        used.add(field);
        break;
      }
    }
  }
  return map;
}

/* --------------------------------------------------------- normalisation --- */

const SUFFIXES: Record<string, string> = {
  st: 'St', street: 'St', ave: 'Ave', avenue: 'Ave', rd: 'Rd', road: 'Rd',
  blvd: 'Blvd', boulevard: 'Blvd', dr: 'Dr', drive: 'Dr', ln: 'Ln', lane: 'Ln',
  hwy: 'Hwy', highway: 'Hwy', pkwy: 'Pkwy', parkway: 'Pkwy', ct: 'Ct', court: 'Ct',
  ste: 'Ste', suite: 'Ste', n: 'N', s: 'S', e: 'E', w: 'W', ne: 'NE', nw: 'NW',
  se: 'SE', sw: 'SW',
};

export function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function normalizeName(value: string): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  // Leave deliberate ALLCAPS acronyms of 1-3 chars alone inside title casing.
  return clean
    .split(' ')
    .map((w) => (w.length <= 3 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w : titleCase(w)))
    .join(' ');
}

export function normalizeAddress(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/[.,]+$/g, '')
    .trim()
    .split(' ')
    .map((w) => {
      const key = w.toLowerCase().replace(/\.$/, '');
      if (SUFFIXES[key]) return SUFFIXES[key];
      if (/^\d+[a-z]?$/i.test(w)) return w.toUpperCase();
      return titleCase(w);
    })
    .join(' ');
}

export function normalizeState(value: string): string | null {
  const v = value.trim();
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  const mapped = STATE_MAP[v.toLowerCase().replace(/\s+/g, ' ')];
  return mapped ?? null;
}

export function normalizeZip(value: string): string | null {
  const digits = value.replace(/[^\d]/g, '');
  if (digits.length === 5) return digits;
  if (digits.length === 9) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  if (/^\d{5}$/.test(value.trim())) return value.trim();
  return null;
}

/** US phone -> E.164-ish digits; returns null when not a plausible number. */
export function normalizePhone(value: string): string | null {
  let digits = value.replace(/[^\d]/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  return `+1${digits}`;
}

export function formatPhone(e164: string): string {
  const d = e164.replace(/[^\d]/g, '').slice(-10);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : e164;
}

export function normalizeWebsite(value: string): { url: string; domain: string } | null {
  let v = value.trim().replace(/\s+/g, '');
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return null;
    const domain = u.hostname.toLowerCase().replace(/^www\./, '');
    return { url: `${u.protocol}//${u.hostname}${u.pathname.replace(/\/$/, '')}`, domain };
  } catch {
    return null;
  }
}

export function nameKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\b(the|inc|llc|ltd|co|corp|company|restaurant|shop)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function addressKey(street: string, zip: string): string {
  return `${street.toLowerCase().replace(/[^a-z0-9]/g, '')}|${zip.replace(/[^0-9]/g, '').slice(0, 5)}`;
}

/* -------------------------------------------------------------- records --- */

export interface RawRow {
  line: number;
  values: Partial<Record<ImportField, string>>;
}

export interface ImportRecord {
  line: number;
  status: Extract<ImportStatus, 'imported' | 'needs_review' | 'possible_duplicate' | 'rejected'>;
  business_name: string;
  category: GenericCategory;
  category_matched: boolean;
  category_raw: string;
  street_address: string;
  city: string;
  state: string;
  zip: string;
  phone: string | null;
  website: string | null;
  website_domain: string | null;
  hours: string | null;
  source_name: string;
  source_record_id: string;
  import_date: string;
  image_path: string;
  image_source: 'saveers_generic_placeholder';
  issues: string[];
  duplicate_of: number[];
  duplicate_reasons: string[];
}

export interface ImportReport {
  received: number;
  valid: number;
  possible_duplicates: number;
  rejected: number;
  needs_review: number;
  approved: number;
  published: number;
}

/** Turn CSV rows + a column mapping into raw field rows. */
export function applyMapping(
  rows: string[][],
  mapping: Record<string, ImportField | ''>,
): RawRow[] {
  const [headers, ...body] = rows;
  return body.map((cells, i) => {
    const values: Partial<Record<ImportField, string>> = {};
    headers.forEach((h, idx) => {
      const field = mapping[h];
      if (field) values[field] = (cells[idx] ?? '').trim();
    });
    return { line: i + 2, values };
  });
}

/**
 * Validate, normalise, classify and duplicate-check a mapped batch.
 * `existing` carries already-known merchants for cross-batch duplicate checks.
 */
export function processRows(
  raw: RawRow[],
  existing: Array<Pick<ImportRecord, 'business_name' | 'phone' | 'street_address' | 'zip' | 'website_domain' | 'source_record_id'>> = [],
): { records: ImportRecord[]; report: ImportReport } {
  const today = new Date().toISOString().slice(0, 10);
  const records: ImportRecord[] = [];

  for (const row of raw) {
    const v = row.values;
    const issues: string[] = [];

    // Refuse anything that smells like copied media, even inside allowed fields.
    for (const [field, value] of Object.entries(v)) {
      if (value && IMAGE_URL_RE.test(value)) {
        issues.push(`Rejected: "${field}" contains an image URL, which is never imported.`);
      }
    }

    const name = normalizeName(v.business_name ?? '');
    if (!name) issues.push('Rejected: business name is missing.');

    const street = normalizeAddress(v.street_address ?? '');
    if (!street) issues.push('Rejected: street address is missing.');

    const city = v.city ? titleCase(v.city) : '';
    if (!city) issues.push('Rejected: city is missing.');

    const state = normalizeState(v.state ?? '');
    if (!state) issues.push('Rejected: state is missing or unrecognised.');

    const zip = normalizeZip(v.zip ?? '');
    if (!zip) issues.push('Rejected: ZIP code is missing or invalid.');

    let phone: string | null = null;
    if (v.phone) {
      phone = normalizePhone(v.phone);
      if (!phone) issues.push('Needs review: telephone number could not be normalised.');
    }

    let website: string | null = null;
    let domain: string | null = null;
    if (v.website) {
      const parsed = normalizeWebsite(v.website);
      if (parsed) {
        website = parsed.url;
        domain = parsed.domain;
      } else {
        issues.push('Needs review: website address could not be normalised.');
      }
    }

    const { category, matched } = classifyCategory(v.category);
    if (!matched) {
      issues.push(
        v.category
          ? `Needs review: unknown category "${v.category}" — filed as General local business.`
          : 'Needs review: no category supplied — filed as General local business.',
      );
    }

    const rejected = issues.some((i) => i.startsWith('Rejected'));

    records.push({
      line: row.line,
      status: rejected ? 'rejected' : issues.length ? 'needs_review' : 'imported',
      business_name: name,
      category,
      category_matched: matched,
      category_raw: v.category ?? '',
      street_address: street,
      city,
      state: state ?? '',
      zip: zip ?? '',
      phone,
      website,
      website_domain: domain,
      hours: v.hours?.replace(/\s+/g, ' ').trim() || null,
      source_name: v.source_name?.trim() || 'unspecified',
      source_record_id: v.source_record_id?.trim() || '',
      import_date: v.import_date?.trim() || today,
      image_path: placeholderImage(category),
      image_source: 'saveers_generic_placeholder',
      issues,
      duplicate_of: [],
      duplicate_reasons: [],
    });
  }

  detectDuplicates(records, existing);

  const report: ImportReport = {
    received: raw.length,
    valid: records.filter((r) => r.status === 'imported').length,
    possible_duplicates: records.filter((r) => r.status === 'possible_duplicate').length,
    rejected: records.filter((r) => r.status === 'rejected').length,
    needs_review: records.filter((r) => r.status === 'needs_review').length,
    approved: 0,
    published: 0,
  };
  return { records, report };
}

/**
 * Flag likely duplicates. Nothing is ever merged automatically — matches are
 * held at `possible_duplicate` for an administrator to decide.
 */
export function detectDuplicates(
  records: ImportRecord[],
  existing: Array<Pick<ImportRecord, 'business_name' | 'phone' | 'street_address' | 'zip' | 'website_domain' | 'source_record_id'>> = [],
): void {
  const flag = (r: ImportRecord, reason: string, line?: number) => {
    if (r.status === 'rejected') return;
    if (!r.duplicate_reasons.includes(reason)) r.duplicate_reasons.push(reason);
    if (line !== undefined && !r.duplicate_of.includes(line)) r.duplicate_of.push(line);
    r.status = 'possible_duplicate';
  };

  for (let i = 0; i < records.length; i += 1) {
    const a = records[i];
    if (a.status === 'rejected') continue;

    for (const e of existing) {
      if (a.source_record_id && a.source_record_id === e.source_record_id) {
        flag(a, 'Matches an existing merchant source record ID.');
      }
      if (a.phone && a.phone === e.phone) flag(a, 'Telephone matches an existing merchant.');
      if (addressKey(a.street_address, a.zip) === addressKey(e.street_address, e.zip)) {
        flag(a, 'Street address and ZIP match an existing merchant.');
      }
      if (a.website_domain && a.website_domain === e.website_domain) {
        flag(a, 'Website domain matches an existing merchant.');
      }
      if (nameKey(a.business_name) === nameKey(e.business_name) && a.zip === e.zip) {
        flag(a, 'Normalised name and ZIP match an existing merchant.');
      }
    }

    for (let j = i + 1; j < records.length; j += 1) {
      const b = records[j];
      if (b.status === 'rejected') continue;
      const reasons: string[] = [];
      if (a.phone && a.phone === b.phone) reasons.push('Duplicate telephone number in this file.');
      if (addressKey(a.street_address, a.zip) === addressKey(b.street_address, b.zip)) {
        reasons.push('Duplicate street address and ZIP in this file.');
      }
      if (a.website_domain && a.website_domain === b.website_domain) {
        reasons.push('Duplicate website domain in this file.');
      }
      if (nameKey(a.business_name) === nameKey(b.business_name) && a.zip === b.zip) {
        reasons.push('Same business name in a different format.');
      }
      if (a.source_record_id && a.source_record_id === b.source_record_id) {
        reasons.push('Duplicate source record ID in this file.');
      }
      for (const reason of reasons) {
        flag(a, reason, b.line);
        flag(b, reason, a.line);
      }
    }
  }
}

/* ----------------------------------------------------- processing fee ------ */

/**
 * Approved formula, preserved for future checkout work only.
 * Nothing in this checkpoint charges anything.
 */
export function processingFeeCents(claimPriceCents: number): number {
  return Math.round(61 + claimPriceCents * 0.04);
}
