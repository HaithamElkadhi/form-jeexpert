export interface FormListing {
  name: string;
  slug: string;
}

// Hardcoded for this iteration — add new forms here as they launch.
export const FORMS: FormListing[] = [
  { name: "Orientation études en Italie", slug: "orientation-italy" },
  { name: "Orientation Italie — discussion avec Nada", slug: "orientation-cool" },
  { name: "Profil étudiant — Italie", slug: "italy" },
  { name: "Dossier d'admission — Italie", slug: "admission-italy" },
  { name: "Checklist bourse régionale — Italie", slug: "bourse" },
  { name: "Documents bourse", slug: "documents-bourse" },
  { name: "Ticket support", slug: "ticket" },
  { name: "Candidature Jeexpert", slug: "candidature" },
];
