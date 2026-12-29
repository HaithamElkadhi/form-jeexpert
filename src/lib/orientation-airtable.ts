import "server-only";
import { AIRTABLE, getAirtableApiKey } from "@/lib/airtable-config";
import { airtableFetch } from "@/lib/airtable-fetch";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import {
  academicLabels, cityLabels, degreeLabels, diplomaFields, experienceFields, languageLabels, newDiploma, profileFields, spokenFields,
  type FieldSet, type Profile,
} from "@/lib/orientation-profile";

const F = {
  ...AIRTABLE.tables.prospects.fields,
  countryOfResidence: "fldYwQB9OLIgBwNwi",
  background: "fldlr2jdQRHs74t9r",
  diplomas: "fldbUmsrW65PSwLHe",
  experiences: "fldFTSU7aaqpa4DEj",
  studyGoal: "fld7GspFmw2Wy32So",
  openToCareerChange: "fldFIWhPFb9TmP4ou",
  otherInterests: "fldVSsDx2Q8SkQnLn",
  declaredAge: "fldOrryVejdyYQaMA",
};
const intakeLabels = { "2026/2027": "26 - 27 ", "2027/2028": "2027/2028", Flexible: "Flexible" };
const table = `https://api.airtable.com/v0/${AIRTABLE.baseId}/${AIRTABLE.tables.prospects.id}`;

export type Contact = { channel: "email" | "sms"; value: string };
type Prospect = { id: string; fields: Record<string, unknown> };
export class AmbiguousContact extends Error {}
class RecordNotFound extends Error {}

export const isRecordId = (value: unknown): value is string => typeof value === "string" && /^rec[A-Za-z0-9]{14}$/.test(value);

export function normalizeContact(channel: unknown, input: unknown): Contact | undefined {
  if (typeof input !== "string" || input.length > 254) return;
  const value = input.trim();
  if (channel === "email" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { channel, value: value.toLowerCase() };
  }
  if (channel === "sms") {
    const number = parsePhoneNumberFromString(value.replace(/^00/, "+"), { defaultCountry: "TN", extract: false });
    if (number?.isValid()) return { channel, value: number.number };
  }
}

async function airtable(url: URL, init?: RequestInit) {
  const res = await airtableFetch(url.toString(), {
    ...init,
    cache: "no-store",
    headers: { Authorization: `Bearer ${getAirtableApiKey()}`, "Content-Type": "application/json" },
  }, init?.method === "POST" ? 1 : undefined);
  // Airtable answers 403 as well for a record that does not exist in this table.
  if ((res.status === 404 || res.status === 403) && /\/rec[A-Za-z0-9]{14}$/.test(url.pathname)) throw new RecordNotFound(`Orientation record not found (${res.status})`);
  if (!res.ok) throw new Error(`Orientation Airtable request failed (${res.status})`);
  return res.json();
}

const fieldUrl = (suffix = "") => {
  const url = new URL(table + suffix);
  url.searchParams.set("returnFieldsByFieldId", "true");
  return url;
};

export async function findOrientationProspect(contact: Contact): Promise<string | undefined> {
  const url = fieldUrl();
  const matchFields = contact.channel === "email" ? [F.email] : [F.phone, F.whatsapp];
  for (const field of matchFields) url.searchParams.append("fields[]", field);
  if (contact.channel === "email") {
    url.searchParams.set("filterByFormula", `LOWER(TRIM({Email}&""))=${JSON.stringify(contact.value)}`);
    url.searchParams.set("maxRecords", "2");
  } else {
    // Narrow the candidates on the server, then compare the complete normalized numbers.
    const national = parsePhoneNumberFromString(contact.value)!.nationalNumber;
    const candidate = (field: string) => `RIGHT(REGEX_REPLACE({${field}}&"","[^0-9]",""),${national.length})="${national}"`;
    url.searchParams.set("filterByFormula", `OR(${candidate("Phone")},${candidate("WhatsApp Number")})`);
  }
  let match: string | undefined;
  // Phone values in older rows can have local prefixes, separators or a 00 country prefix.
  do {
    const { records, offset } = await airtable(url) as { records: Prospect[]; offset?: string };
    for (const record of records) {
      if (!matchFields.some((field) => normalizeContact(contact.channel, record.fields[field])?.value === contact.value)) continue;
      if (match && match !== record.id) throw new AmbiguousContact();
      match = record.id;
    }
    if (!offset) break;
    url.searchParams.set("offset", offset);
  } while (true);

  return match;
}

// Finds the prospect matching the given contacts: one id, "conflict" when they point to
// different or duplicate records, or undefined when nothing matches.
export async function matchOrientationProspect(contacts: Contact[]): Promise<string | "conflict" | undefined> {
  const matches = await Promise.all(contacts.map(async (contact) => {
    try {
      return await findOrientationProspect(contact);
    } catch (error) {
      if (error instanceof AmbiguousContact) return "conflict";
      throw error;
    }
  }));
  const ids = [...new Set(matches.filter((match) => match !== undefined))];
  if (ids.includes("conflict") || ids.length > 1) return "conflict";
  return ids[0];
}

// Airtable fields written by each optional answer.
const answerFields = {
  birthday: [F.birthday], declaredAge: [F.declaredAge], countryOfResidence: [F.countryOfResidence],
  fieldOfPreviousStudies: [F.fieldOfPreviousStudies], yearOfGraduation: [F.yearOfGraduation], intendedIntake: [F.intendedIntake],
  alternativeField: [F.alternativeField], studyGoal: [F.studyGoal], openToCareerChange: [F.openToCareerChange],
  otherInterests: [F.otherInterests], cityPreferenceType: [F.cityPreferenceType], preferredCityUniversity: [F.preferredCityUniversity],
  teachingLanguage: [F.programLanguages],
} satisfies Partial<Record<keyof Profile, string[]>>;

export async function saveOrientation(profile: Profile, contacts: Contact[], recordId?: string) {
  const academic = profile.diplomas.map((row) => {
    const scale = Number(row.maxScore) || 20;
    const grade = row.score ? `${row.score}/${scale} (GPA: ${(Number(row.score) / scale * 4).toFixed(2)})` : "-";
    const years = [row.start, row.graduation].filter(Boolean).join("-");
    const detail = [row.name, row.institute, years].filter(Boolean).join(" — ");
    return `${row.diploma}: ${grade}${detail ? ` | ${detail}` : ""}`;
  }).join("\n");
  const languages = profile.languages.map(({ language, level, certificate }) =>
    `${language}: ${level || "-"}${certificate && certificate !== "None" ? ` (${certificate})` : ""}`).join("\n");
  const programs = { en: ["EN"], it: ["IT"], any: ["EN", "IT"] };
  const fields: Record<string, unknown> = {
    [F.name]: profile.firstName, [F.surname]: profile.lastName,
    [F.birthday]: profile.birthday || null, [F.declaredAge]: profile.declaredAge ? Number(profile.declaredAge) : null,
    [F.nationality]: [profile.nationality], [F.countryOfResidence]: profile.countryOfResidence || null,
    [F.currentStatus]: profile.currentStatus,
    [F.lastAcademicLevel]: academicLabels[profile.academicLevel] || profile.academicLevel,
    [F.fieldOfPreviousStudies]: profile.fieldOfPreviousStudies,
    [F.yearOfGraduation]: profile.yearOfGraduation ? Number(profile.yearOfGraduation) : null,
    [F.obtainedDiplomas]: [...new Set(profile.diplomas.map((row) => row.diploma))],
    [F.academicRecordDescription]: academic, [F.diplomas]: JSON.stringify(profile.diplomas),
    [F.experiences]: JSON.stringify(profile.experiences),
    [F.entryLevel]: [degreeLabels[profile.targetDegreeLevel] || profile.targetDegreeLevel],
    [F.intendedIntake]: profile.intendedIntake ? [intakeLabels[profile.intendedIntake as keyof typeof intakeLabels] || profile.intendedIntake] : [],
    [F.primaryFieldOfStudy]: profile.primaryField, [F.alternativeField]: profile.alternativeField,
    [F.studyGoal]: profile.studyGoal, [F.openToCareerChange]: profile.openToCareerChange || null,
    [F.otherInterests]: profile.otherInterests,
    [F.cityPreferenceType]: cityLabels[profile.cityPreferenceType] || profile.cityPreferenceType || null,
    [F.preferredCityUniversity]: profile.preferredCityUniversity,
    [F.programLanguages]: programs[profile.teachingLanguage as keyof typeof programs] || [],
    [F.languages]: [...new Set(profile.languages.map(({ language }) => languageLabels[language] || language))],
    [F.languageRecordDescription]: languages,
  };
  if (recordId) {
    // An answer the form could not show (not one of its choices) and that is still empty
    // was not given by the student: what the team saved stays.
    const before = await loadOrientationProfile(recordId);
    for (const [key, ids] of Object.entries(answerFields)) {
      const answer = key as keyof typeof answerFields;
      if (!profile[answer] && !before[answer]) for (const id of ids) delete fields[id];
    }
    if (!profile.experiences.length && !before.experiences.length) delete fields[F.experiences];
  }
  for (const contact of contacts) {
    fields[contact.channel === "email" ? F.email : F.phone] = contact.value;
  }
  // An existing prospect is updated in place; otherwise a new record is created.
  await airtable(recordId ? fieldUrl(`/${recordId}`) : fieldUrl(), {
    method: recordId ? "PATCH" : "POST",
    body: JSON.stringify({ typecast: true, fields }),
  });
}

const text = (value: unknown) =>
  typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
const first = (value: unknown) => text(Array.isArray(value) ? value[0] : value);
const reverse = (labels: Record<string, string>, value: string) =>
  Object.keys(labels).find((key) => labels[key].trim() === value.trim()) || value;

// Keeps only the values the form accepts, so a prefilled record can be submitted as is.
function clean<T extends FieldSet>(schema: T, values: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(schema).map(([key, field]) => {
    let value = text(values[key]);
    if (value && field.options && !Object.hasOwn(field.options, value)) value = "";
    return [key, value];
  })) as Record<keyof T, string>;
}

function parseRows<T extends FieldSet>(schema: T, raw: unknown) {
  try {
    const rows = JSON.parse(text(raw) || "[]");
    return Array.isArray(rows) ? rows.slice(0, 15).map((row) => clean(schema, row ?? {})) : [];
  } catch {
    return [];
  }
}

function parseLanguages(description: unknown, selected: unknown) {
  const rows = text(description).split("\n").map((line) => line.match(/^(.+?):\s*(\S+)(?:\s+\((.+)\))?\s*$/))
    .filter((match) => match !== null)
    .map(([, language, level, certificate]) => clean(spokenFields, {
      language: reverse(languageLabels, language), level: level === "-" ? "" : level, certificate: certificate || "None",
    }))
    .filter((row) => row.language);
  if (rows.length || !Array.isArray(selected)) return rows;
  return selected.map((language) => clean(spokenFields, { language: reverse(languageLabels, text(language)) }))
    .filter((row) => row.language);
}

export async function loadOrientationProfile(recordId: string): Promise<Profile> {
  return profileFromRecord(await airtable(fieldUrl(`/${recordId}`)) as Prospect);
}

/** The dossier behind a personal link; undefined when the record does not exist. Contacts are not returned, only whether an e-mail is missing. */
export async function loadOrientationLink(recordId: string): Promise<{ profile: Profile; needsEmail: boolean } | undefined> {
  try {
    const record = await airtable(fieldUrl(`/${recordId}`)) as Prospect;
    return { profile: profileFromRecord(record), needsEmail: !text(record.fields[F.email]) };
  } catch (error) {
    if (error instanceof RecordNotFound) return undefined;
    throw error;
  }
}

function profileFromRecord({ fields: f }: Prospect): Profile {
  const programs = (Array.isArray(f[F.programLanguages]) ? f[F.programLanguages] as unknown[] : []).map(text);
  const teachingLanguage = programs.includes("EN") && programs.includes("IT") ? "any"
    : programs.includes("EN") ? "en" : programs.includes("IT") ? "it" : "";
  const diplomas = parseRows(diplomaFields, f[F.diplomas]).map((row) => ({ ...row, maxScore: row.maxScore || "20" }));
  // Diplomas only ticked on the record (a lead coming from the CRM) get a card to fill in.
  for (const diploma of (Array.isArray(f[F.obtainedDiplomas]) ? f[F.obtainedDiplomas] as unknown[] : []).map(text)) {
    if (Object.hasOwn(diplomaFields.diploma.options, diploma) && !diplomas.some((row) => row.diploma === diploma)) diplomas.push({ ...newDiploma(), diploma });
  }
  return {
    ...clean(profileFields, {
      // The dashboard uses the phone as a name until it is known: the student types the real one.
      firstName: /\p{L}/u.test(text(f[F.name])) ? f[F.name] : "", lastName: f[F.surname], birthday: f[F.birthday], declaredAge: f[F.declaredAge],
      nationality: first(f[F.nationality]), countryOfResidence: first(f[F.countryOfResidence]),
      currentStatus: first(f[F.currentStatus]), academicLevel: reverse(academicLabels, first(f[F.lastAcademicLevel])),
      fieldOfPreviousStudies: f[F.fieldOfPreviousStudies], yearOfGraduation: f[F.yearOfGraduation],
      targetDegreeLevel: reverse(degreeLabels, first(f[F.entryLevel])),
      intendedIntake: reverse(intakeLabels, first(f[F.intendedIntake])),
      primaryField: f[F.primaryFieldOfStudy], alternativeField: f[F.alternativeField], studyGoal: f[F.studyGoal],
      openToCareerChange: first(f[F.openToCareerChange]), otherInterests: f[F.otherInterests],
      cityPreferenceType: reverse(cityLabels, first(f[F.cityPreferenceType])),
      preferredCityUniversity: f[F.preferredCityUniversity], teachingLanguage,
    }),
    diplomas,
    experiences: parseRows(experienceFields, f[F.experiences]),
    languages: parseLanguages(f[F.languageRecordDescription], f[F.languages]),
  };
}

export async function saveOrientationReview(profile: Profile, contacts: Contact[], conflict: boolean, prospectId?: string) {
  const tasks = AIRTABLE.tables.tasks;
  const T = tasks.fields;
  const url = new URL(`https://api.airtable.com/v0/${AIRTABLE.baseId}/${tasks.id}`);
  const sections = [
    ["Coordonnées", { "Date de naissance": profile.birthday, "Âge": profile.declaredAge, "Nationalité": profile.nationality, "Pays de résidence": profile.countryOfResidence }],
    ["Situation", { "Statut": profile.currentStatus, "Niveau": profile.academicLevel, "Études précédentes": profile.fieldOfPreviousStudies, "Diplôme obtenu en": profile.yearOfGraduation }],
    ["Projet", { "Niveau visé": profile.targetDegreeLevel, "Rentrée": profile.intendedIntake, "Domaine": profile.primaryField, "Autre domaine": profile.alternativeField, "Objectif": profile.studyGoal, "Réorientation": profile.openToCareerChange, "Autres intérêts": profile.otherInterests, "Type de ville": profile.cityPreferenceType, "Ville ou université": profile.preferredCityUniversity, "Langue d’enseignement": profile.teachingLanguage }],
  ] as const;
  const details = sections.map(([title, values]) => [title, ...Object.entries(values).filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`)].join("\n"));
  const rows = [
    ["Diplômes", profile.diplomas.map((row) => [row.diploma, row.name, row.institute, row.start, row.graduation === "ongoing" ? "En cours" : row.graduation, row.score && `${row.score}/${row.maxScore}`, row.desc])],
    ["Expériences", profile.experiences.map((row) => [row.role, row.org, row.from, row.to, row.desc])],
    ["Langues", profile.languages.map((row) => [row.language, row.level, row.certificate])],
  ] as const;
  const history = rows.filter(([, items]) => items.length).map(([title, items]) => [title, ...items.map((item) => `• ${item.filter(Boolean).join(" · ")}`)].join("\n"));
  const description = [
    conflict ? "Plusieurs fiches correspondent aux coordonnées. Vérifier la fiche avant de traiter la demande." : "Réponses envoyées depuis le formulaire public. Vérifier les informations avant de compléter la fiche.",
    ...details, ...history,
  ].join("\n\n");
  await airtable(url, {
    method: "POST",
    body: JSON.stringify({ typecast: true, fields: {
      [T.prospectName]: `${profile.firstName} ${profile.lastName}`,
      [T.clientEmail]: contacts.find(({ channel }) => channel === "email")?.value,
      [T.clientPhone]: contacts.find(({ channel }) => channel === "sms")?.value,
      [T.ticketType]: "Ticket",
      [T.taskObject]: conflict ? "Orientation Italie — correspondance à vérifier" : "Orientation Italie — nouvelle demande",
      [T.description]: description,
      [T.taskStatus]: "Todo",
      ...(prospectId ? { [T.linkedProspect]: [prospectId] } : {}),
    } }),
  });
}
