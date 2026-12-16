// Nada's conversation: each question knows how to ask, what kind of answer it takes,
// how that answer fills the orientation profile and how Nada reacts to it.
import { parsePhoneNumberFromString } from "libphonenumber-js";
import {
  diplomaFields, identityFields, newDiploma, newLanguage, spokenFields, statusFields, targetFields, type Profile,
} from "@/lib/orientation-profile";

export function validPhone(value: string) {
  return !!parsePhoneNumberFromString(value.trim().replace(/^00/, "+"), { defaultCountry: "TN", extract: false })?.isValid();
}

export type Option = { value: string; label: string; emoji?: string; flag?: string };
export type Ctx = { contact: string; expWanted: number; found: boolean; looked: boolean };
export type Answer = string | string[] | Record<string, string>;
export type Input =
  | { kind: "text"; placeholder: string; type?: "text" | "number" | "email" | "tel"; multiline?: boolean; skip?: string;
      validate?: (value: string) => string | undefined }
  | { kind: "choice"; options: Option[]; other?: { label: string; placeholder: string; list?: Option[] } }
  | { kind: "multi"; options: Option[]; min: number; confirm: string }
  | { kind: "diploma"; diploma: string }
  | { kind: "experience" };

export type Question = {
  id: string;
  ask: (p: Profile, c: Ctx) => { intro?: string[]; text: string };
  input: Input | ((p: Profile, c: Ctx) => Input);
  apply: (value: Answer, p: Profile, c: Ctx) => { forget?: string[] } | void;
  react?: (value: Answer, p: Profile, c: Ctx) => string | undefined;
  skip?: (p: Profile, c: Ctx) => boolean;
  // Answered already when the dossier was found (optional questions count as answered then).
  filled?: (p: Profile) => boolean;
  required?: boolean;
};

const labels = (options: Record<string, string>, emojis: Record<string, string> = {}): Option[] =>
  Object.entries(options).map(([value, label]) => ({ value, label, emoji: emojis[value] }));
export const labelOf = (options: Option[], value: string) => options.find((option) => option.value === value)?.label || value;
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const cheer = () => pick(["Top 👌", "Parfait !", "Noté ✍️", "Super 😊", "Génial 🙌", "Ok, c’est noté !"]);

export const countries = labels(identityFields.nationality.options as Record<string, string>);
// Flags are drawn as images: Windows has no flag emojis.
const flags: Record<string, string> = { Tunisia: "TN", Morocco: "MA", Algeria: "DZ", France: "FR", Italy: "IT", Senegal: "SN" };
const nearby = ["Tunisia", "Morocco", "Algeria", "France", "Senegal"].map((value) => ({ value, label: labelOf(countries, value), flag: flags[value] }));

export const statuses = labels(statusFields.currentStatus.options, { Student: "🎓", Employed: "💼", Freelancer: "🧑‍💻", Unemployed: "🔎" });
export const levels = labels(statusFields.academicLevel.options);
export const diplomas = labels(diplomaFields.diploma.options, { Bac: "📜", BTS: "🛠️", BTP: "🛠️", Licence: "🎓", Master: "🎓", "Engineering Degree": "⚙️", PhD: "🔬" });
export const targets = labels(targetFields.targetDegreeLevel.options, { bachelor: "🎓", master: "🎓", phd: "🔬", researcher: "🧪", "formation-prof": "🛠️" });
export const intakes = [{ value: "2027/2028", label: "Rentrée 2027", emoji: "📅" }, { value: "Flexible", label: "Je suis flexible", emoji: "🤸" }];
export const teaching = [{ value: "en", label: "Anglais", flag: "GB" }, { value: "it", label: "Italien", flag: "IT" }, { value: "any", label: "Les deux me vont", emoji: "🤝" }];
export const cities = labels(targetFields.cityPreferenceType.options, { large_international: "🌆", student_city: "🎒", affordable_south: "☀️", no_preference: "🤷" });
const languageFlags: Record<string, string> = { English: "GB", French: "FR", Italian: "IT", Spanish: "ES", German: "DE" };
export const languages = labels(spokenFields.language.options, { Arabic: "🌍", Other: "🗣️" }).map((o) => ({ ...o, flag: languageFlags[o.value] }));
const languageLevels = [...labels(spokenFields.level.options).filter(({ value }) => value !== "Aucun"), { value: "", label: "Je ne sais pas", emoji: "🤔" }];
const certificates: Record<string, string[]> = { English: ["IELTS", "TOEFL", "TOEIC", "Cambridge", "Duolingo"], French: ["DELF", "DALF"] };
export const fields: Option[] = [
  ["Informatique", "💻"], ["Économie & gestion", "📊"], ["Ingénierie", "⚙️"], ["Sciences", "🔬"], ["Santé", "🩺"],
  ["Architecture", "🏛️"], ["Droit", "⚖️"], ["Lettres & langues", "📚"], ["Arts & design", "🎨"],
].map(([label, emoji]) => ({ value: label, label, emoji }));

const fieldReactions: Record<string, string> = {
  Informatique: "L’informatique, ça ouvre énormément de portes 💻",
  "Économie & gestion": "Bon choix, il y a beaucoup de cursus en anglais dans ce domaine 📊",
  Ingénierie: "Excellent ! L’Italie a des écoles polytechniques très réputées ⚙️",
  Architecture: "L’Italie et l’architecture, c’est une vraie histoire d’amour 🏛️",
  "Arts & design": "Le design italien… tu vas être servi·e 🎨",
};

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const text = (value: Answer) => typeof value === "string" ? value.trim() : "";
const languageName = (code: string) => lower(labelOf(languages, code));
const diplomaName = (code: string) => labelOf(diplomas, code);

function sameDiplomaOrder(a: string, b: string) {
  return diplomas.findIndex((d) => d.value === a) - diplomas.findIndex((d) => d.value === b);
}

// Builds the questions for the current answers: one detail question per diploma and per language picked.
export function script(p: Profile, c: Ctx): Question[] {
  const list: Question[] = [
    {
      id: "firstName", required: true,
      ask: () => ({
        intro: ["Hello 👋 Moi c’est Nada, ta conseillère virtuelle JEEXPERT !", "Je vais t’aider à découvrir tes chances d’étudier en Italie ✈️ Ça prend environ 3 minutes."],
        text: "Pour commencer, comment tu t’appelles ?",
      }),
      input: { kind: "text", placeholder: "Ton prénom", validate: (v) => v.length < 2 ? "Écris ton prénom 🙂" : undefined },
      apply: (v, p) => { const name = text(v); p.firstName = name.charAt(0).toUpperCase() + name.slice(1); },
      react: (_, p) => `Enchantée ${p.firstName} 😊`,
      filled: (p) => !!p.firstName,
    },
    {
      id: "contact", required: true,
      ask: () => ({ text: "Pour t’envoyer ton rapport d’orientation, quel est ton e-mail ou ton numéro WhatsApp ? 📲" }),
      input: {
        kind: "text", placeholder: "E-mail ou numéro (+216…)", type: "email",
        validate: (v) => {
          if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? undefined
            : "Hmm, cet e-mail ne semble pas complet. Tu peux vérifier ?";
          // Same rule as the server: a number without its country code is read as Tunisian.
          if (validPhone(v)) return undefined;
          return /^\+?[\d\s().-]+$/.test(v)
            ? "Ce numéro ne semble pas valide 🤔 Ajoute l’indicatif du pays si tu n’es pas en Tunisie (ex. +33 6 12 34 56 78)."
            : "Hmm, ça ne ressemble ni à un e-mail ni à un numéro. Tu peux vérifier ?";
        },
      },
      apply: (v, _, c) => { c.contact = text(v); },
      filled: () => true,
    },
    {
      id: "lastName", required: true,
      ask: () => ({ text: "Et ton nom de famille ?" }),
      input: { kind: "text", placeholder: "Ton nom", validate: (v) => v.length < 2 ? "Écris ton nom de famille 🙂" : undefined },
      apply: (v, p) => { p.lastName = text(v); },
      filled: (p) => !!p.lastName,
    },
    {
      id: "nationality", required: true,
      ask: () => ({ text: "Tu viens de quel pays ? 🌍" }),
      input: { kind: "choice", options: nearby, other: { label: "Autre pays", placeholder: "Tape ton pays…", list: countries } },
      apply: (v, p) => { p.nationality = text(v); },
      react: (v) => v === "Tunisia" ? "Ahla bik 👋 On accompagne beaucoup d’étudiants tunisiens !" : cheer(),
      filled: (p) => !!p.nationality,
    },
    {
      id: "countryOfResidence",
      ask: () => ({ text: "Et tu vis où en ce moment ?" }),
      input: (p) => ({
        kind: "choice",
        options: [{ value: p.nationality, label: `${labelOf(countries, p.nationality)}`, emoji: "🏠" },
          ...[{ value: "Italy", label: "Italie", flag: "IT" }, { value: "France", label: "France", flag: "FR" }].filter((o) => o.value !== p.nationality)],
        other: { label: "Autre pays", placeholder: "Tape ton pays…", list: countries },
      }),
      apply: (v, p) => { p.countryOfResidence = text(v); },
      react: (v) => v === "Italy" ? "Oh, tu es déjà en Italie ! Ça va faciliter les choses 🍕" : undefined,
      filled: (p) => !!p.countryOfResidence,
    },
    {
      id: "age", required: true,
      ask: () => ({ text: "Tu as quel âge ?" }),
      input: { kind: "text", type: "number", placeholder: "Ton âge", validate: (v) => /^\d{1,2}$/.test(v) && Number(v) >= 10 ? undefined : "Indique ton âge en chiffres (ex. 21)" },
      apply: (v, p) => { p.declaredAge = text(v); p.birthday = ""; },
      react: (v) => Number(v) >= 30 ? "C’est jamais trop tard pour étudier en Italie 💪" : cheer(),
      filled: (p) => !!(p.birthday || p.declaredAge),
    },
    {
      id: "currentStatus", required: true,
      ask: () => ({ text: "Qu’est-ce que tu fais en ce moment ?" }),
      input: { kind: "choice", options: statuses },
      apply: (v, p) => { p.currentStatus = text(v); },
      filled: (p) => !!p.currentStatus,
    },
    {
      id: "academicLevel", required: true,
      ask: (p) => ({ text: p.currentStatus === "Student" ? "Tu es en quelle année ?" : "Quel est ton niveau d’études ?" }),
      input: { kind: "choice", options: levels },
      apply: (v, p) => { p.academicLevel = text(v); },
      react: () => cheer(),
      filled: (p) => !!p.academicLevel,
    },
    {
      id: "fieldOfPreviousStudies",
      ask: (p) => ({ text: p.academicLevel.startsWith("Bac") && !p.academicLevel.includes("+") || p.academicLevel === "Pre Bac"
        ? "Tu es (ou tu étais) dans quelle filière ?" : "Et dans quel domaine ?" }),
      input: { kind: "choice", options: fields, other: { label: "Autre", placeholder: "Ex. Biologie, Marketing…" } },
      apply: (v, p) => { p.fieldOfPreviousStudies = text(v); },
      filled: (p) => !!p.fieldOfPreviousStudies,
    },
    {
      id: "diplomas", required: true,
      ask: () => ({ text: "Quels diplômes as-tu obtenus ou prépares-tu ? Tu peux en choisir plusieurs 👇" }),
      input: { kind: "multi", options: diplomas, min: 1, confirm: "Valider" },
      apply: (v, p) => {
        const picked = Array.isArray(v) ? v : [];
        const removed = p.diplomas.filter((row) => !picked.includes(row.diploma)).map((row) => `diploma:${row.diploma}`);
        const kept = p.diplomas.filter((row) => picked.includes(row.diploma));
        const added = picked.filter((code) => !kept.some((row) => row.diploma === code)).map((code) => ({ ...newDiploma(), diploma: code }));
        p.diplomas = [...kept, ...added].sort((a, b) => sameDiplomaOrder(a.diploma, b.diploma));
        return { forget: removed };
      },
      react: (v) => Array.isArray(v) && v.length > 1 ? "Joli parcours 👏 Quelques détails sur chacun :" : "Super, un petit détail :",
      filled: (p) => p.diplomas.length > 0,
    },
  ];

  for (const row of p.diplomas) {
    list.push({
      id: `diploma:${row.diploma}`,
      ask: () => ({ text: `Ton ${diplomaName(row.diploma)} : tu l’as eu en quelle année, et avec quelle moyenne ?` }),
      input: { kind: "diploma", diploma: row.diploma },
      apply: (v, p) => {
        const detail = typeof v === "object" && !Array.isArray(v) ? v : {};
        p.diplomas = p.diplomas.map((item) => item.diploma === row.diploma ? { ...item, ...detail } : item);
        const years = p.diplomas.map((item) => Number(item.graduation)).filter(Number.isFinite);
        if (years.length) p.yearOfGraduation = String(Math.max(...years));
      },
      react: (v) => {
        const detail = typeof v === "object" && !Array.isArray(v) ? v : {};
        const score = Number(detail.score) / Number(detail.maxScore || 20);
        return detail.graduation === "ongoing" ? "Bon courage pour la suite 💪" : score >= 0.7 ? "Très belle moyenne 🌟" : undefined;
      },
      filled: (p) => p.diplomas.some((item) => item.diploma === row.diploma && !!(item.graduation || item.score)),
    });
  }

  list.push({
    id: "experience",
    ask: () => ({ text: "Tu as déjà travaillé ou fait un stage ?" }),
    input: { kind: "choice", options: [{ value: "yes", label: "Oui", emoji: "💼" }, { value: "no", label: "Pas encore", emoji: "🙅" }] },
    apply: (v, p, c) => {
      p.experiences = [];
      c.expWanted = v === "yes" ? 1 : 0;
      return { forget: Array.from({ length: 16 }, (_, i) => [`exp:${i}`, `expMore:${i}`]).flat() };
    },
    react: (v) => v === "no" ? "Pas de souci, ce n’est pas obligatoire 😉" : "Top, raconte-moi 👇",
    filled: (p) => p.experiences.length > 0,
  });
  for (let i = 0; i < c.expWanted; i++) {
    list.push({
      id: `exp:${i}`,
      ask: () => ({ text: i ? "Vas-y, c’était quoi ?" : "C’était quoi comme poste, et où ?" }),
      input: { kind: "experience" },
      apply: (v, p) => {
        const row = typeof v === "object" && !Array.isArray(v) ? v : {};
        const experiences = [...p.experiences];
        experiences[i] = { role: row.role || "", org: row.org || "", from: row.from || "", to: row.to || "", desc: "" };
        p.experiences = experiences.filter(Boolean);
      },
    });
    list.push({
      id: `expMore:${i}`,
      ask: () => ({ text: "Une autre expérience à ajouter ?" }),
      input: { kind: "choice", options: [{ value: "yes", label: "Oui", emoji: "➕" }, { value: "no", label: "Non, c’est tout", emoji: "✅" }] },
      apply: (v, _, c) => { if (v === "yes") c.expWanted = Math.max(c.expWanted, i + 2); },
      skip: () => i >= 14,
    });
  }

  list.push(
    {
      id: "targetDegreeLevel", required: true,
      ask: (p) => ({ intro: [`Maintenant, parlons de ton projet en Italie ${p.firstName} 🎒`], text: "Tu vises quel niveau d’études ?" }),
      input: { kind: "choice", options: targets },
      apply: (v, p) => { p.targetDegreeLevel = text(v); },
      react: (v) => v === "master" ? "Un Master en Italie, excellent choix 🎓" : cheer(),
      filled: (p) => !!p.targetDegreeLevel,
    },
    {
      id: "primaryField", required: true,
      ask: () => ({ text: "Et tu aimerais étudier quoi ?" }),
      input: { kind: "choice", options: fields, other: { label: "Autre", placeholder: "Ex. Génie mécanique, Data science…" } },
      apply: (v, p) => { p.primaryField = text(v); },
      react: (v) => fieldReactions[text(v)] || cheer(),
      filled: (p) => !!p.primaryField,
    },
    {
      id: "alternativeField",
      ask: () => ({ text: "Un deuxième domaine qui te plairait aussi ?" }),
      input: (p) => ({ kind: "choice", options: [...fields.filter((f) => f.value !== p.primaryField), { value: "", label: "Non, c’est tout", emoji: "✅" }],
        other: { label: "Autre", placeholder: "Ex. Énergies renouvelables" } }),
      apply: (v, p) => { p.alternativeField = text(v); },
    },
    {
      id: "intendedIntake",
      ask: () => ({ text: "Tu voudrais commencer quand ?" }),
      input: { kind: "choice", options: intakes },
      apply: (v, p) => { p.intendedIntake = text(v); },
    },
    {
      id: "teachingLanguage",
      ask: () => ({ text: "Tu préfères étudier en quelle langue ?" }),
      input: { kind: "choice", options: teaching },
      apply: (v, p) => { p.teachingLanguage = text(v); },
      react: (v) => v === "it" ? "Bravissimo 🤌" : v === "en" ? "Il y a plein de cursus en anglais, bonne nouvelle 📚" : cheer(),
    },
    {
      id: "cityPreferenceType",
      ask: () => ({ text: "Tu te vois plutôt dans quel genre de ville ?" }),
      input: { kind: "choice", options: cities },
      apply: (v, p) => { p.cityPreferenceType = text(v); },
      react: (v) => v === "affordable_south" ? "Soleil et petit budget, j’adore ☀️" : cheer(),
    },
    {
      id: "languages", required: true,
      ask: () => ({ intro: ["Presque fini 🏁"], text: "Quelles langues parles-tu ?" }),
      input: { kind: "multi", options: languages, min: 1, confirm: "Valider" },
      apply: (v, p) => {
        const picked = Array.isArray(v) ? v : [];
        const removed = p.languages.filter((row) => !picked.includes(row.language)).flatMap((row) => [`lang:${row.language}`, `cert:${row.language}`]);
        const kept = p.languages.filter((row) => picked.includes(row.language));
        const added = picked.filter((code) => !kept.some((row) => row.language === code)).map((code) => ({ ...newLanguage(), language: code }));
        p.languages = [...kept, ...added];
        return { forget: removed };
      },
      react: (v) => Array.isArray(v) && v.length >= 3 ? "Wow, polyglotte 😮" : undefined,
      filled: (p) => p.languages.length > 0,
    },
  );

  for (const row of p.languages) {
    list.push({
      id: `lang:${row.language}`,
      ask: () => ({ text: `Ton niveau en ${languageName(row.language)} ?` }),
      input: { kind: "choice", options: languageLevels },
      apply: (v, p) => { p.languages = p.languages.map((item) => item.language === row.language ? { ...item, level: text(v) } : item); },
      filled: (p) => p.languages.some((item) => item.language === row.language && !!item.level),
    });
    if (certificates[row.language] && row.level !== "Native") {
      list.push({
        id: `cert:${row.language}`,
        ask: () => ({ text: `Tu as un certificat en ${languageName(row.language)} ?` }),
        input: { kind: "choice", options: [...certificates[row.language].map((value) => ({ value, label: value, emoji: "📄" })), { value: "None", label: "Pas de certificat", emoji: "🙅" }] },
        apply: (v, p) => { p.languages = p.languages.map((item) => item.language === row.language ? { ...item, certificate: text(v) } : item); },
        react: (v) => v !== "None" ? "Un certificat, c’est un vrai plus pour ton dossier 📄" : "Pas grave, on pourra en parler ensemble.",
        filled: (p) => p.languages.some((item) => item.language === row.language && !!item.certificate),
      });
    }
  }

  list.push({
    id: "studyGoal",
    ask: () => ({ text: "Dernière question ✨ Raconte-moi ton projet : un métier qui te fait rêver, des matières que tu adores ?" }),
    input: { kind: "text", placeholder: "Écris ton message…", multiline: true, skip: "Passer" },
    apply: (v, p) => { p.studyGoal = text(v); },
    react: (v) => text(v) ? "Merci, c’est super utile pour ton rapport 🙏" : undefined,
    filled: (p) => !!p.studyGoal,
  });
  return list;
}

// Lines of the recap card; each can be tapped to answer that question again.
export function recap(p: Profile, c: Ctx): { label: string; value: string; id: string }[] {
  const rows = [
    { label: "Prénom", value: p.firstName, id: "firstName" },
    { label: "Nom", value: p.lastName, id: "lastName" },
    { label: "Contact", value: c.contact, id: "contact" },
    { label: "Nationalité", value: labelOf(countries, p.nationality), id: "nationality" },
    { label: "Pays de résidence", value: labelOf(countries, p.countryOfResidence), id: "countryOfResidence" },
    { label: "Âge", value: p.declaredAge ? `${p.declaredAge} ans` : p.birthday ? `Né·e le ${p.birthday.split("-").reverse().join("/")}` : "", id: "age" },
    { label: "Situation", value: labelOf(statuses, p.currentStatus), id: "currentStatus" },
    { label: "Niveau d’études", value: labelOf(levels, p.academicLevel), id: "academicLevel" },
    { label: "Domaine d’études", value: p.fieldOfPreviousStudies, id: "fieldOfPreviousStudies" },
    { label: "Diplômes", value: p.diplomas.map((row) => diplomaName(row.diploma)).join(", "), id: "diplomas" },
    ...p.diplomas.map((row) => ({
      label: `· ${diplomaName(row.diploma)}`, id: `diploma:${row.diploma}`,
      value: [row.graduation === "ongoing" ? "En cours" : row.graduation, row.score && `${row.score}/${row.maxScore || 20}`].filter(Boolean).join(" · ") || "—",
    })),
    { label: "Expériences", value: p.experiences.map((row) => [row.role, row.org].filter(Boolean).join(" chez ")).join(", ") || "Aucune", id: "experience" },
    { label: "Niveau visé", value: labelOf(targets, p.targetDegreeLevel), id: "targetDegreeLevel" },
    { label: "Domaine souhaité", value: p.primaryField, id: "primaryField" },
    { label: "Autre domaine", value: p.alternativeField, id: "alternativeField" },
    { label: "Rentrée", value: labelOf(intakes, p.intendedIntake), id: "intendedIntake" },
    { label: "Langue des cours", value: labelOf(teaching, p.teachingLanguage), id: "teachingLanguage" },
    { label: "Type de ville", value: labelOf(cities, p.cityPreferenceType), id: "cityPreferenceType" },
    { label: "Langues", value: p.languages.map((row) => [labelOf(languages, row.language), row.level === "Native" ? "natif" : row.level,
      row.certificate && row.certificate !== "None" ? row.certificate : ""].filter(Boolean).join(" ")).join(", "), id: "languages" },
    { label: "Ton projet", value: p.studyGoal, id: "studyGoal" },
  ];
  return rows;
}

export const maxScores = (diplomaFields.maxScore.options ? Object.keys(diplomaFields.maxScore.options) : ["20"]);
