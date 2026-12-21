import "server-only";
import { AIRTABLE, getAirtableApiKey } from "@/lib/airtable-config";
import { airtableFetch } from "@/lib/airtable-fetch";

/** httpOnly cookie that keeps the partner signed in on /partner/dashboard. */
export const PARTNER_COOKIE = "jxp_partner";
export const PARTNER_COOKIE_MAX_AGE = 60 * 60 * 2; // 2 hours

const partners = {
  id: "tblyQlma2bvimY2aa",
  fields: {
    code: "fldM80v8bJwULhHtd",
    firstName: "fldYAyy1xdczjbtaO",
    lastName: "fldPAG3YNy9axFki0",
    company: "fldVaD4IHr4QoBj9W",
    address: "fldXNr2U7dSq0CD4e",
    email: "fldbDT0ZBywuM7qv8",
    phone: "fldcpzkvb0yDdrdo3",
    type: "fld112UptWADZbu1W",
  },
} as const;

const prospects = AIRTABLE.tables.prospects;
const studentFields = {
  partnerCode: "flde0FXWXoE1sswZk",
  name: prospects.fields.name,
  surname: prospects.fields.surname,
  email: prospects.fields.email,
  phone: prospects.fields.phone,
  nationality: prospects.fields.nationality,
  targetDegreeLevel: prospects.fields.targetDegreeLevel,
  preferredField: prospects.fields.preferredField,
  intendedIntake: prospects.fields.intendedIntake,
  phase: "fld2oJNSi8iKOP5oa",
  admissionStatus: "fldmuVhiN3wJyNNtF",
  createdAt: "fldxTsYQbBkbEp7Z0",
} as const;

export type Partner = {
  firstName: string;
  lastName: string;
  company: string;
  address: string;
  email: string;
  phone: string;
  type: string;
};

export type PartnerStudent = {
  name: string;
  email: string;
  phone: string;
  nationality: string;
  targetDegreeLevel: string;
  preferredField: string;
  intendedIntake: string;
  phase: string;
  admissionStatus: string;
  createdAt: string;
};

type FieldValue = string | number | boolean | string[] | undefined;
type RecordsPage = { records: { fields: Record<string, FieldValue> }[]; offset?: string };

/** Rejects empty, oversized or control-character codes before they reach Airtable. */
export function isValidPartnerCode(code: unknown): code is string {
  return typeof code === "string" && code.length > 0 && code.length <= 128 && !/\p{Cc}/u.test(code);
}

function text(value: FieldValue): string {
  if (Array.isArray(value)) return value.join(", ");
  return value === undefined || value === null ? "" : String(value);
}

function codeQuery(code: string, fields: readonly string[]): URLSearchParams {
  const escaped = code.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const query = new URLSearchParams({
    filterByFormula: `{Partner Code} = "${escaped}"`,
    returnFieldsByFieldId: "true",
  });
  for (const field of fields) query.append("fields[]", field);
  return query;
}

async function readRecords(table: string, query: URLSearchParams): Promise<RecordsPage> {
  const response = await airtableFetch(
    `https://api.airtable.com/v0/${AIRTABLE.baseId}/${table}?${query}`,
    { cache: "no-store", headers: { Authorization: `Bearer ${getAirtableApiKey()}` } },
  );
  if (!response.ok) throw new Error(`Airtable partner lookup failed (${response.status})`);
  return response.json();
}

/** Returns the partner owning this exact code, or null if none (or several) match. */
export async function findPartner(code: string): Promise<Partner | null> {
  const query = codeQuery(code, Object.values(partners.fields));
  query.set("maxRecords", "2");
  const { records } = await readRecords(partners.id, query);
  if (records.length !== 1 || records[0].fields[partners.fields.code] !== code) return null;

  const f = records[0].fields;
  return {
    firstName: text(f[partners.fields.firstName]),
    lastName: text(f[partners.fields.lastName]),
    company: text(f[partners.fields.company]),
    address: text(f[partners.fields.address]),
    email: text(f[partners.fields.email]),
    phone: text(f[partners.fields.phone]),
    type: text(f[partners.fields.type]),
  };
}

/** Every prospect whose Partner Code is exactly this code, newest first. */
export async function listPartnerStudents(code: string): Promise<PartnerStudent[]> {
  const query = codeQuery(code, Object.values(studentFields));
  const students: PartnerStudent[] = [];
  let offset: string | undefined;

  do {
    if (offset) query.set("offset", offset);
    const page = await readRecords(prospects.id, query);
    for (const { fields: f } of page.records) {
      if (f[studentFields.partnerCode] !== code) continue;
      students.push({
        name: [text(f[studentFields.name]), text(f[studentFields.surname])].filter(Boolean).join(" "),
        email: text(f[studentFields.email]),
        phone: text(f[studentFields.phone]),
        nationality: text(f[studentFields.nationality]),
        targetDegreeLevel: text(f[studentFields.targetDegreeLevel]),
        preferredField: text(f[studentFields.preferredField]),
        intendedIntake: text(f[studentFields.intendedIntake]),
        phase: text(f[studentFields.phase]),
        admissionStatus: text(f[studentFields.admissionStatus]),
        createdAt: text(f[studentFields.createdAt]),
      });
    }
    offset = page.offset;
  } while (offset);

  return students.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name, "fr"));
}
