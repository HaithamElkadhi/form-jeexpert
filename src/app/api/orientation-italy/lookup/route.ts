import { NextRequest, NextResponse } from "next/server";
import { loadOrientationProfile, matchOrientationProspect, normalizeContact } from "@/lib/orientation-airtable";

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

// Looks up an existing prospect by e-mail or phone so the form can be prefilled.
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return reply({ error: "Requête non autorisée." }, 403);
  let input: { email?: unknown; phone?: unknown };
  try {
    input = JSON.parse((await request.text()).slice(0, 2000));
  } catch {
    return reply({ error: "Requête invalide." }, 400);
  }
  const contacts = [normalizeContact("email", input?.email), normalizeContact("sms", input?.phone)]
    .filter((contact) => contact !== undefined);
  if (!contacts.length) return reply({ found: false });
  try {
    const match = await matchOrientationProspect(contacts);
    if (match === "conflict") return reply({ found: false, conflict: true });
    if (!match) return reply({ found: false });
    return reply({ found: true, profile: await loadOrientationProfile(match) });
  } catch (error) {
    console.error("[orientation-italy/lookup]", error instanceof Error ? error.message : "Unexpected error");
    return reply({ error: "Le service est momentanément indisponible." }, 503);
  }
}
