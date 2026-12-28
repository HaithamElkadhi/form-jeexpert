import { NextRequest, NextResponse } from "next/server";
import { isRecordId, loadOrientationLink, matchOrientationProspect, normalizeContact, saveOrientation, saveOrientationReview } from "@/lib/orientation-airtable";
import { diplomaFields, experienceFields, profileFields, spokenFields, validateStep, type FieldSet, type Profile } from "@/lib/orientation-profile";

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function readFields(fields: FieldSet, input: unknown) {
  const values = input && typeof input === "object" ? input as Record<string, unknown> : {};
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => {
    const raw = values[key];
    const value = typeof raw === "string" ? raw.trim().slice(0, field.type === "textarea" ? 3000 : 240) : "";
    if (value && field.options && !Object.hasOwn(field.options, value)) throw new Error("Invalid option");
    return [key, value];
  }));
}

function readProfile(input: Record<string, unknown>): Profile {
  const rows = (schema: FieldSet, values: unknown) =>
    Array.isArray(values) ? values.slice(0, 15).map((value) => readFields(schema, value)) : [];
  return {
    ...readFields(profileFields, input),
    diplomas: rows(diplomaFields, input.diplomas),
    experiences: rows(experienceFields, input.experiences),
    languages: rows(spokenFields, input.languages),
  } as Profile;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return reply({ error: "Requête non autorisée." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Requête invalide." }, 400);
  const raw = await request.text();
  if (raw.length > 200_000) return reply({ error: "Le formulaire est trop volumineux." }, 413);
  let profile: Profile;
  let input;
  try {
    input = JSON.parse(raw);
    if (!input?.profile || typeof input.profile !== "object") throw new Error();
    profile = readProfile(input.profile);
  } catch {
    return reply({ error: "Vérifiez les réponses sélectionnées dans votre formulaire." }, 400);
  }
  const email = normalizeContact("email", input.email);
  const phone = normalizeContact("sms", input.phone);
  // Personal link (/orientation-italy/<id>): the dossier is known, a contact is optional.
  const linkId = input.id === undefined ? undefined : isRecordId(input.id) ? input.id : null;
  if (linkId === null) return reply({ error: "Ce lien n’est pas valide. Rouvrez le lien reçu de JEEXPERT." }, 400);
  if ((!linkId && !email && !phone) || (input.email && !email) || (input.phone && !phone)) {
    return reply({ error: "Vérifiez votre e-mail et votre numéro de téléphone. Au moins un contact est nécessaire.", step: 0, field: "contact" }, 400);
  }
  if (profile.birthday && (!/^\d{4}-\d{2}-\d{2}$/.test(profile.birthday) ||
      !Number.isFinite(Date.parse(profile.birthday)) || Date.parse(profile.birthday) > Date.now())) {
    return reply({ error: "Vérifiez votre date de naissance.", step: 0 }, 400);
  }
  for (let step = 0; step < 6; step++) {
    const error = validateStep(step, profile);
    if (error) return reply({ error, step }, 400);
  }

  const contacts = [email, phone].filter((contact) => contact !== undefined);
  try {
    if (linkId) {
      const dossier = await loadOrientationLink(linkId);
      if (!dossier) return reply({ error: "Ce lien n’est plus valide. Contactez JEEXPERT pour en recevoir un nouveau." }, 404);
      // Only a missing e-mail is added: a link never changes the contacts of the dossier.
      await saveOrientation(profile, dossier.needsEmail && email ? [email] : [], linkId);
      return reply({ submitted: true, updated: true });
    }
    // Without a link, the match is made again here: the record id never comes from the browser.
    const match = await matchOrientationProspect(contacts);
    if (match === "conflict") {
      await saveOrientationReview(profile, contacts, true);
      return reply({ submitted: true });
    }
    await saveOrientation(profile, contacts, match);
    return reply({ submitted: true, updated: !!match });
  } catch (error) {
    console.error("[orientation-italy]", error instanceof Error ? error.message : "Unexpected error");
    return reply({ error: "Le service est momentanément indisponible. Réessayez dans quelques instants." }, 503);
  }
}
