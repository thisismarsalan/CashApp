import type { TxDraft, TxKind } from "./types";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, SAVINGS_CATEGORY } from "./types";

/**
 * Multilingual transaction parser (English / Urdu / Roman Urdu).
 * Pure function — no network, no database. Used directly when no LLM
 * provider key is configured, and as a validation cross-check when one is.
 */

export interface ParseResult {
  draft: TxDraft;
  confidence: number; // 0..1
  needsConfirm: boolean;
  needsClarification: boolean;
  missing: string[];
  notes: string[];
  categoryExplicit: boolean;
  kindExplicit: boolean;
}

const URDU_DIGITS: Record<string, string> = {
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

export function normalizeDigits(s: string): string {
  return s.replace(/[۰-۹٠-٩]/g, (c) => URDU_DIGITS[c] ?? c);
}

/** Map key Urdu-script words used in transactions to Roman equivalents.
 *  (JS \b and \w do not behave for Arabic script, so we transliterate first.) */
const URDU_MAP: [string, string][] = [
  ["گھر کے خرچے", "household kharchay"],
  ["فری لانسنگ", "freelancing"],
  ["پارٹ ٹائم", "part-time"],
  ["پیٹرول", "petrol"],
  ["ڈیزل", "diesel"],
  ["تنخواہ", "tankhwah"],
  ["راشن", "ration"],
  ["بجلی", "bijli"],
  ["ڈلوایا", "dalwaya"],
  ["ڈلوا", "dalwa"],
  ["خریدا", "khareeda"],
  ["خرچے", "kharcha"],
  ["خرچ", "kharcha"],
  ["لگائے", "lagaye"],
  ["لگایا", "lagaya"],
  ["نکالے", "nikale"],
  ["نکالا", "nikala"],
  ["سیونگز", "savings"],
  ["بچت", "bachat"],
  ["منتقل", "transfer"],
  ["وصول", "received"],
  ["ملی", "mile"],
  ["ملے", "mile"],
  ["آیا", "aaya"],
  ["آئے", "aaye"],
  ["گھر", "ghar"],
  ["بل", "bill"],
  ["دیا", "dia"],
  ["جمع", "jama"],
  ["ہزار", "hazaar"],
  ["لاکھ", "lakh"],
  ["آج", "aaj"],
  ["کل", "kal"],
];

export function normalizeText(s: string): string {
  let out = normalizeDigits(s);
  for (const [ur, en] of URDU_MAP) out = out.split(ur).join(` ${en} `);
  return out.toLowerCase();
}

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, janury: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15,
  twenty: 20, twentyfive: 25, fifty: 50, hundred: 100,
  // Roman Urdu
  ek: 1, aik: 1, do: 2, teen: 3, chaar: 4, char: 4, paanch: 5, panch: 5,
  che: 6, chhe: 6, saat: 7, saath: 7, aath: 8, nau: 9, das: 10,
  gyara: 11, bara: 12, pandra: 15, bees: 20, pachaas: 50,
  // Urdu script words
  "ایک": 1, "دو": 2, "تین": 3, "چار": 4, "پانچ": 5, "دس": 10,
};

function multiplier(word?: string): number {
  if (!word) return 1;
  const w = word.toLowerCase();
  if (["k", "hazaar", "hazar", "hazara", "thousand", "ہزار"].includes(w)) return 1000;
  if (["lakh", "lac", "lacs", "لاکھ"].includes(w)) return 100000;
  if (["crore", "کروڑ"].includes(w)) return 10000000;
  if (w === "m") return 1000000;
  return 1;
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Mask out date-like numbers so they are not mistaken for amounts. Returns masked text. */
function maskDateNumbers(text: string): string {
  let t = text;
  // ISO date
  t = t.replace(/\d{4}-\d{2}-\d{2}/g, " ");
  // dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy
  t = t.replace(/\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}/g, " ");
  // "5 january 2026" / "january 5, 2026"
  const monthAlt = Object.keys(MONTHS).join("|");
  t = t.replace(new RegExp(`\\b\\d{1,2}\\s+(?:${monthAlt})\\.?\\s*(?:\\d{4})?\\b`, "i"), " ");
  t = t.replace(new RegExp(`\\b(?:${monthAlt})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\s*(?:,\\s*\\d{4})?\\b`, "i"), " ");
  // "2 din pehle", "3 days ago"
  t = t.replace(/\b\d+\s*(?:din|dino|days?|دن)\s*(?:pehle|pahle|phelay|ago|قبل|پہلے)\b/i, " ");
  t = t.replace(/\b(?:ek|aik|one)\s*(?:din|day)\s*(?:pehle|pahle|ago)\b/i, " ");
  return t;
}

export function extractAmount(raw: string): { amount: number | null; currency: string } {
  const text = normalizeText(raw);
  const masked = maskDateNumbers(text);

  const currency = /\b(dollars?|usd|\$|ڈالر)\b/.test(text) ? "USD" : "PKR";

  // 0) arithmetic total: "2100 + 2322 + 950" => 5372 (single transaction total)
  const expr = masked.match(/\d[\d,]*(?:\.\d+)?(?:\s*\+\s*\d[\d,]*(?:\.\d+)?)+/);
  if (expr) {
    const total = expr[0]
      .split("+")
      .reduce((s, p) => s + parseFloat(p.replace(/,/g, "").trim()), 0);
    if (isFinite(total) && total > 0)
      return { amount: Math.round(total * 100) / 100, currency };
  }

  // 1) numeric with optional multiplier: "50,000", "1.5 lakh", "50k", "2 hazaar"
  const numRe = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(hazaar|hazar|hazara|thousand|lakh|lac|lacs|crore|k|m|ہزار|لاکھ|کروڑ)?\b/;
  const m = masked.match(numRe);
  if (m) {
    const base = parseFloat(m[1].replace(/,/g, ""));
    const mult = multiplier(m[2]);
    const value = base * mult;
    if (isFinite(value) && value > 0) return { amount: Math.round(value * 100) / 100, currency };
  }

  // 2) word numbers with multiplier: "ek hazar", "two lakh", "پانچ ہزار"
  const words = Object.keys(WORD_NUMBERS).join("|");
  const wordRe = new RegExp(
    `\\b(${words})\\s+(hazaar|hazar|thousand|lakh|lac|crore|ہزار|لاکھ|کروڑ)\\b`,
    "i"
  );
  const wm = masked.match(wordRe);
  if (wm) {
    const base = WORD_NUMBERS[wm[1].toLowerCase()];
    if (base) return { amount: base * multiplier(wm[2]), currency };
  }

  // 3) standalone word number only when very close to money words is risky; skip.
  return { amount: null, currency };
}

export function extractDate(
  raw: string,
  today: Date
): { date: string; explicit: boolean } {
  const text = normalizeText(raw);
  const at = (dropDays: number) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dropDays);
    return iso(d);
  };

  // ISO
  let m = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, explicit: true };

  // dd/mm/yyyy (Pakistan day-first)
  m = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\b/);
  if (m) {
    const [, dd, mm, yyyy] = m;
    return { date: `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`, explicit: true };
  }
  m = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2})\b/);
  if (m) {
    const [, dd, mm, yy] = m;
    return { date: `20${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`, explicit: true };
  }

  // "5 january 2026" / "5 jan"
  const monthAlt = Object.keys(MONTHS).join("|");
  m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthAlt})\\.?\\s*(\\d{4})?\\b`, "i"));
  if (m && MONTHS[m[2].toLowerCase()]) {
    const yr = m[3] || String(today.getFullYear());
    return { date: `${yr}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, "0")}-${m[1].padStart(2, "0")}`, explicit: true };
  }
  // "january 5, 2026"
  m = text.match(new RegExp(`\\b(${monthAlt})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})?\\b`, "i"));
  if (m && MONTHS[m[1].toLowerCase()]) {
    const yr = m[3] || String(today.getFullYear());
    return { date: `${yr}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, "0")}-${m[2].padStart(2, "0")}`, explicit: true };
  }

  // relative days ago
  m = text.match(/\b(\d+)\s*(?:din|dino|days?)\s*(?:pehle|pahle|phelay|ago)\b/);
  if (m) return { date: at(parseInt(m[1], 10)), explicit: true };
  if (/\b(?:ek|aik|one)\s+(?:din|day)\s+(?:pehle|pahle|ago)\b/.test(text)) return { date: at(1), explicit: true };
  if (/\b(?:ek|aik|one)?\s*(?:hafta|hafte|haftay|week)\s*(?:pehle|pahle|ago)\b/.test(text)) return { date: at(7), explicit: true };
  const weekMatch = text.match(/\b(\d+)\s*(?:hafte|hafta|weeks?)\s*(?:pehle|pahle|ago)\b/);
  if (weekMatch) return { date: at(parseInt(weekMatch[1], 10) * 7), explicit: true };

  // yesterday family (kal in transaction context = yesterday)
  if (/\b(pichle\s*kal|yesterday|kal|rat|کل|پچھلے کل)\b/.test(text)) return { date: at(1), explicit: true };
  // parson = day before yesterday in past-tense transaction context
  if (/\b(parson|parso|پرسوں)\b/.test(text)) return { date: at(2), explicit: true };

  // weekday: most recent occurrence ("monday ko", "peer ko")
  const WEEKDAYS: [RegExp, number][] = [
    [/\b(sunday|itwaar|itwar)\b/, 0],
    [/\b(monday|peer|somo)\b/, 1],
    [/\b(tuesday|mangal)\b/, 2],
    [/\b(wednesday|budh)\b/, 3],
    [/\b(thursday|jumeraat|jumerat)\b/, 4],
    [/\b(friday|jumma|juma)\b/, 5],
    [/\b(saturday|hafta|shabbay)\b/, 6],
  ];
  for (const [re, dow] of WEEKDAYS) {
    if (re.test(text)) {
      const diff = (today.getDay() - dow + 7) % 7;
      return { date: at(diff === 0 ? 0 : diff), explicit: true };
    }
  }

  // today explicit
  if (/\b(aaj|aajj|today|abhi|آج)\b/.test(text)) return { date: iso(today), explicit: true };

  return { date: iso(today), explicit: false };
}

const has = (t: string, re: RegExp) => re.test(t);

export function parseTransaction(rawMessage: string, today = new Date()): ParseResult {
  const message = rawMessage.trim();
  const t = normalizeText(message);
  const notes: string[] = [];
  const missing: string[] = [];

  const { amount, currency } = extractAmount(message);
  const { date, explicit: dateExplicit } = extractDate(message, today);
  if (!dateExplicit) notes.push("Date was not mentioned, so today was used. You can edit it after saving.");

  // ---- Savings first (most specific) ----
  let kind: TxKind | null = null;
  let kindExplicit = false;
  const mentionsSavings = has(t, /\b(savings?|bachat|bacht|bacha(?:ya|t)?|بچت|سیونگز)\b/);
  if (mentionsSavings) {
    const withdrawal = has(t, /\b(withdraw\w*|nikal\w*|nikalwa\w*|bahar|wapas\s+liya|wapis\s+liya|savings\s+se)\b/) &&
      (has(t, /\b(nikal\w*|withdraw\w*|liye|liya|lia)\b/) || has(t, /\bsavings\s+se\b/));
    if (withdrawal) {
      kind = "savings_withdrawal";
      kindExplicit = true;
    } else if (has(t, /\b(mein|me|mai|jama|transfer|dalwa\w*|rakha|diya|dia|kiya|ki|deposit|bacha\w*|بچت)\b/)) {
      kind = "savings_deposit";
      kindExplicit = true;
    }
    if (!kind) {
      // "3000 savings" alone — assume deposit but ask via preview
      kind = "savings_deposit";
      notes.push("Savings deposit assumed. Please confirm.");
    }
  }

  // ---- Income signals ----
  const incomeCategoryHit = has(t, /\b(freelanc\w+|fiverr|upwork|salary|tankhwah|tankha\w*|part[\s\-]?time|parttime|پارٹ ٹائم|فری لانس\w*|تنخواہ)\b/);
  const incomeVerb = has(
    t,
    /\b(received?|receive|got|get|mile|mila|milay|aaya|aaye|aayi|aya|aye|earned|earn\w*|kamaya|kamae|credited|huay|hue|howe|payment\s+aayi|pay\s+aayi|paisa\s+aaya)\b/
  );
  const expenseVerb = has(
    t,
    /\b(spent|spend|kharch\w*|lagay|laga\w*|dalwa\w*|dia|diya|pay\s*kiya|paid|khareed\w*|liya|lia|laga|khaya|khaye|khaaya|ate|eaten)\b/
  );
  // Explicit type words (incl. common misspellings) decide the kind by themselves.
  const expenseWord = has(t, /\b(expenses?|expences?|expenditure)\b|\bkharch\w*\b/);
  const incomeWord = has(t, /\b(incomes?|earnings?)\b|\baamdani\b/);
  const expenseNoun = has(
    t,
    /\b(petrol|diesel|fuel|cng|ration|rashan|grocery|groceries|bill|kharcha|kharchay|kharch)\b/
  );

  if (!kind) {
    if (incomeWord && !expenseWord) {
      kind = "income";
      kindExplicit = true;
    } else if (expenseWord && !incomeWord) {
      kind = "expense";
      kindExplicit = true;
    } else if (incomeCategoryHit && !expenseVerb) {
      kind = "income";
      kindExplicit = true;
    } else if (incomeVerb && !expenseVerb) {
      kind = "income";
      kindExplicit = true;
    } else if (expenseVerb || expenseNoun) {
      kind = "expense";
      kindExplicit = expenseVerb;
    } else if (incomeVerb) {
      kind = "income";
      kindExplicit = true;
    }
  }

  // ---- Category ----
  let category: string = "";
  let categoryExplicit = false;
  if (kind === "savings_deposit" || kind === "savings_withdrawal") {
    category = SAVINGS_CATEGORY;
    categoryExplicit = true;
  } else if (kind === "income") {
    if (has(t, /\b(freelanc\w+|fiverr|upwork)\b/) || has(t, /فری لانس/)) {
      category = "Freelancing"; categoryExplicit = true;
    } else if (has(t, /\b(part[\s\-]?time|parttime)\b/) || has(t, /پارٹ ٹائم/)) {
      category = "Part-Time Job"; categoryExplicit = true;
    } else if (has(t, /\b(salary|tankhwah|tankha\w*|paycheck)\b/) || has(t, /تنخواہ/)) {
      category = "Salary"; categoryExplicit = true;
    } else if (has(t, /\b(client)\b/) && incomeVerb) {
      category = "Freelancing"; categoryExplicit = true;
      notes.push("Client payment treated as Freelancing.");
    } else {
      category = "Other Income";
      notes.push("Income source was not specified; categorised as Other Income.");
    }
  } else if (kind === "expense") {
    const householdBill = has(t, /\b(bijli|electric\w*|gas|pani|water|phone|mobile|internet|rent|kiraya)\b[^.]*bill\b/) ||
      has(t, /\bbill\b[^.]*\b(bijli|gas|pani)\b/);
    if (has(t, /\b(ghar|household|ration|rashan)\b/) || has(t, /\bkharchay\b/) || householdBill ||
        has(t, /\b(grocer\w+|kirana)\b/) || has(t, /گھر کے خرچ/)) {
      category = "Household Expenses"; categoryExplicit = true;
    } else if (
      has(t, /\b(eating|ate|eaten|dining|restaurant|resturant|biryani|dinner|lunch|brunch|fastfood)\b/) ||
      (has(t, /\boutside\b/) && has(t, /\b(food|khana|eating|family|bahar)\b/)) ||
      (has(t, /\bhotel\b/) && has(t, /\b(khana|food|eating|khaya)\b/)) ||
      has(t, /\bbahar\s+khana\b/)
    ) {
      category = "Eating Out"; categoryExplicit = true;
    } else if (has(t, /\b(petrol|diesel|fuel|petroling)\b/) || has(t, /پیٹرول/) ||
               (has(t, /\bcng\b/)) || has(t, /\bfuel\b/)) {
      category = "Fuel"; categoryExplicit = true;
    } else if (has(t, /\b(misc\w*|miscellaneous)\b/)) {
      category = "Miscellaneous"; categoryExplicit = true;
    } else {
      category = "Other Expenses";
      notes.push("Expense category was not clear; categorised as Other Expenses.");
    }
  }

  // ---- Confidence & flow control ----
  let confidence = 1;
  let needsConfirm = false;
  let needsClarification = false;

  if (amount === null) {
    missing.push("amount");
    confidence = 0;
    needsClarification = true;
  }
  if (!kind) {
    missing.push("type (income, expense, or savings)");
    confidence = Math.min(confidence, 0.2);
    needsClarification = true;
  }
  if (!categoryExplicit && kind) {
    // Type was stated clearly (e.g. "expense", "kharcha hua", "salary aayi"):
    // save directly with the default category instead of asking again.
    // Only ask for confirmation when the type itself was inferred.
    if (kindExplicit) {
      confidence = Math.min(confidence, 0.9);
    } else {
      confidence = Math.min(confidence, 0.68);
      needsConfirm = true;
    }
  }
  if (!kindExplicit && kind) {
    confidence = Math.min(confidence, 0.75);
    needsConfirm = true;
  }
  if (!dateExplicit && amount !== null && kind) {
    confidence = Math.min(confidence, 0.9);
  }
  if (currency !== "PKR") {
    confidence = Math.min(confidence, 0.82);
    needsConfirm = true;
    notes.push(`Amount recorded in ${currency}. PKR totals are not converted automatically.`);
  }
  if (confidence >= 0.85) needsConfirm = false;

  const draft: TxDraft = {
    kind,
    category,
    amount,
    currency,
    txn_date: date,
    description: message,
  };

  return {
    draft,
    confidence,
    needsConfirm: needsConfirm && !needsClarification,
    needsClarification,
    missing,
    notes,
    categoryExplicit,
    kindExplicit,
  };
}

export const isKnownIncomeCategory = (c: string) =>
  (INCOME_CATEGORIES as readonly string[]).includes(c);
export const isKnownExpenseCategory = (c: string) =>
  (EXPENSE_CATEGORIES as readonly string[]).includes(c);
