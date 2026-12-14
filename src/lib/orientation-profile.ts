import { getCountries } from "libphonenumber-js";

type Options = Record<string, string>;
type Field = {
  label: string;
  type?: "number" | "date" | "textarea";
  options?: Options;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  min?: number;
  max?: number;
};

const choices = (values: string[]): Options => Object.fromEntries(values.map((value) => [value, value]));
const french = new Intl.DisplayNames(["fr"], { type: "region" });
const english = new Intl.DisplayNames(["en"], { type: "region" });
const countries = Object.fromEntries(getCountries().sort((a, b) => (french.of(a) || a).localeCompare(french.of(b) || b, "fr"))
  .map((code) => [english.of(code) || code, french.of(code) || code]));
export const degreeLabels: Options = { bachelor: "Bachelor", master: "Master", researcher: "researcher", phd: "Phd", "formation-prof": "formation-prof" };
export const cityLabels: Options = {
  large_international: "Large / international city",
  student_city: "Student city",
  affordable_south: "Affordable southern region",
  no_preference: "No preference",
};
export const languageLabels: Options = { English: "English", French: "French", Italian: "ITALIAN", Spanish: "SPANISH", German: "DEUTSCH", Arabic: "Arabic", Other: "Other" };
export const academicLabels: Options = {
  "Pre Bac": "Bac non obtenu", "Bac (en cours)": "Bac", "Bac accompli": "Bac accompli",
  "Bac +1": "Bac +1", "Bac +2 (BTS / BTP / DUT / équivalent)": "Bac +2",
  "Bac +3 (en cours)": "Bac +3 en cours", "Bac +3 accompli (Licence)": "Bac +3 (Licence)",
  "Bac +4 (en cours)": "Bac +4 en cours", "Bac +5 (en cours - Master)": "Bac +5 en cours",
  "Bac +5 accompli (Master)": "Bac +5 (Master / Ingénieur)", "Bac +6+ (Doctorat / PhD)": "Bac +8 (Doctorat)",
};

export const identityFields = {
  firstName: { label: "Prénom", required: true },
  lastName: { label: "Nom", required: true },
  birthday: { label: "Date de naissance", type: "date" },
  declaredAge: { label: "Âge", type: "number", min: 1, max: 99 },
  nationality: { label: "Pays de nationalité", required: true, options: countries },
  countryOfResidence: { label: "Pays de résidence", options: countries },
} satisfies Record<string, Field>;
export const statusFields = {
  currentStatus: { label: "Quelle est votre situation actuelle ?", required: true, options: { Student: "Étudiant(e)", Employed: "Salarié(e)", Freelancer: "Indépendant(e)", Unemployed: "En recherche d’emploi" } },
  academicLevel: { label: "Votre niveau d’études actuel", required: true, options: { ...academicLabels, "Bac (en cours)": "Bac en cours" } },
  fieldOfPreviousStudies: { label: "Domaine de vos études précédentes", placeholder: "Ex. Informatique de gestion" },
  yearOfGraduation: { label: "Année d’obtention de votre dernier diplôme", type: "number", min: 1900, max: 2100 },
  currentOccupation: { label: "Activité actuelle", placeholder: "Ex. Développeur web" },
} satisfies Record<string, Field>;
export const targetFields = {
  targetDegreeLevel: { label: "Quel niveau visez-vous ?", required: true, options: { bachelor: "Licence / Bachelor", master: "Master", phd: "Doctorat", researcher: "Recherche", "formation-prof": "Formation professionnelle" } },
  intendedIntake: { label: "Rentrée souhaitée", options: { "2027/2028": "2027–2028", Flexible: "Je suis flexible" } },
  primaryField: { label: "Domaine d’études principal", required: true, placeholder: "Ex. Génie mécanique" },
  alternativeField: { label: "Autre domaine envisagé", placeholder: "Ex. Énergies renouvelables" },
  studyGoal: { label: "Parlez-nous de votre projet", type: "textarea", hint: "Quelles matières aimez-vous ? Quel métier aimeriez-vous exercer ?" },
  openToCareerChange: { label: "Envisagez-vous une réorientation ?", options: { Yes: "Oui", Maybe: "Peut-être", No: "Non" } },
  otherInterests: { label: "Autres centres d’intérêt" },
  cityPreferenceType: { label: "Dans quel type de ville aimeriez-vous étudier ?", options: { large_international: "Grande ville internationale", student_city: "Ville étudiante", affordable_south: "Ville abordable dans le sud", no_preference: "Sans préférence" } },
  preferredCityUniversity: { label: "Ville ou université souhaitée" },
} satisfies Record<string, Field>;
export const teachingFields = {
  teachingLanguage: { label: "Langue d’enseignement souhaitée", options: { en: "Anglais", it: "Italien", any: "Anglais ou italien" } },
} satisfies Record<string, Field>;
export const diplomaFields = {
  diploma: { label: "Type de diplôme", required: true, options: { ...choices(["Bac", "BTS", "BTP", "Licence", "Master"]), "Engineering Degree": "Diplôme d’ingénieur", PhD: "Doctorat" } },
  name: { label: "Intitulé ou spécialité", placeholder: "Ex. Sciences expérimentales" },
  institute: { label: "Établissement" },
  start: { label: "Année de début", type: "number", min: 1900, max: 2100 },
  graduation: { label: "Année de fin", hint: "Laissez vide si vous ne connaissez pas l’année." },
  score: { label: "Moyenne", type: "number", min: 0 },
  maxScore: { label: "Barème", options: choices(["20", "4", "5", "10", "100", "110", "30"]) },
  desc: { label: "Matières principales et notes", type: "textarea" },
} satisfies Record<string, Field>;
export const experienceFields = {
  role: { label: "Poste", required: true },
  org: { label: "Entreprise ou organisation" },
  from: { label: "Année de début", type: "number", min: 1900, max: 2100 },
  to: { label: "Année de fin", type: "number", min: 1900, max: 2100, hint: "Laissez vide si l’expérience est en cours." },
  desc: { label: "Vos missions", type: "textarea" },
} satisfies Record<string, Field>;
export const spokenFields = {
  language: { label: "Langue", required: true, options: { English: "Anglais", French: "Français", Italian: "Italien", Spanish: "Espagnol", German: "Allemand", Arabic: "Arabe", Other: "Autre" } },
  level: { label: "Niveau", options: { ...choices(["Aucun", "A1", "A2", "B1", "B2", "C1", "C2"]), Native: "Langue maternelle" } },
  certificate: { label: "Certificat", options: { ...choices(["IELTS", "TOEFL", "TOEIC", "Cambridge", "Duolingo", "DELF", "DALF"]), None: "Aucun" } },
} satisfies Record<string, Field>;

export type FieldSet = Record<string, Field>;
export const profileFields = { ...identityFields, ...statusFields, ...targetFields, ...teachingFields };
export function blank<T extends FieldSet>(fields: T): Record<keyof T, string> {
  return Object.fromEntries(Object.keys(fields).map((key) => [key, ""])) as Record<keyof T, string>;
}
export const newDiploma = () => ({ ...blank(diplomaFields), maxScore: "20" });
export const newExperience = () => blank(experienceFields);
export const newLanguage = () => blank(spokenFields);
export type Profile = ReturnType<typeof blank<typeof profileFields>> & {
  diplomas: ReturnType<typeof newDiploma>[];
  experiences: ReturnType<typeof newExperience>[];
  languages: ReturnType<typeof newLanguage>[];
};
export const newProfile = (): Profile => ({
  ...blank(profileFields), diplomas: [], experiences: [], languages: [],
});

export function validateFields(fields: FieldSet, values: Record<string, unknown>) {
  for (const [key, field] of Object.entries(fields)) {
    const raw = values[key];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) {
      if (field.required) return `Renseignez le champ « ${field.label} ».`;
      continue;
    }
    if (field.type === "number") {
      const number = Number(value);
      if (!Number.isFinite(number) || (field.min !== undefined && number < field.min) ||
          (field.max !== undefined && number > field.max) || (key !== "score" && !Number.isInteger(number))) {
        return `Vérifiez la valeur du champ « ${field.label} ».`;
      }
    }
  }
}

export function validateStep(step: number, profile: Profile): string | undefined {
  switch (step) {
    case 0:
      return validateFields(identityFields, profile) ||
        (!profile.birthday && !profile.declaredAge ? "Indiquez votre date de naissance ou votre âge." : undefined);
    case 1:
      return validateFields(statusFields, profile);
    case 2:
      if (!profile.diplomas.length) return "Ajoutez au moins un diplôme ou une formation en cours.";
      for (const row of profile.diplomas) {
        const error = validateFields(diplomaFields, row);
        if (error) return error;
        if (row.graduation && row.graduation !== "ongoing" && !/^(19\d{2}|20\d{2}|2100)$/.test(row.graduation)) {
          return "Indiquez une année de fin sur quatre chiffres.";
        }
        if (row.score && Number(row.score) > Number(row.maxScore || 20)) return "La moyenne doit être inférieure ou égale au barème.";
      }
      return;
    case 3:
      return profile.experiences.map((row) => validateFields(experienceFields, row)).find(Boolean);
    case 4:
      return validateFields(targetFields, profile);
    case 5:
      if (!profile.languages.length) return "Ajoutez au moins une langue.";
      return profile.languages.map((row) => validateFields(spokenFields, row)).find(Boolean);
  }
}
