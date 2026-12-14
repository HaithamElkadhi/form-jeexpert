import "server-only";
import { AIRTABLE, getAirtableApiKey } from "@/lib/airtable-config";
import { airtableFetch } from "@/lib/airtable-fetch";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import {
  academicLabels, cityLabels, degreeLabels, languageLabels, type Profile,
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

export async function saveOrientation(profile: Profile, contacts: Contact[]) {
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
    [F.currentOccupation]: profile.currentOccupation,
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
  for (const contact of contacts) {
    fields[contact.channel === "email" ? F.email : F.phone] = contact.value;
  }
  await airtable(fieldUrl(), {
    method: "POST",
    body: JSON.stringify({ typecast: true, fields }),
  });
}

export async function saveOrientationReview(profile: Profile, contacts: Contact[], conflict: boolean, prospectId?: string) {
  const tasks = AIRTABLE.tables.tasks;
  const T = tasks.fields;
  const url = new URL(`https://api.airtable.com/v0/${AIRTABLE.baseId}/${tasks.id}`);
  const sections = [
    ["Coordonnées", { "Date de naissance": profile.birthday, "Âge": profile.declaredAge, "Nationalité": profile.nationality, "Pays de résidence": profile.countryOfResidence }],
    ["Situation", { "Statut": profile.currentStatus, "Niveau": profile.academicLevel, "Études précédentes": profile.fieldOfPreviousStudies, "Diplôme obtenu en": profile.yearOfGraduation, "Activité": profile.currentOccupation }],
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
