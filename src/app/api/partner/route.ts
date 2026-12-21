import { cookies } from "next/headers";
import {
  PARTNER_COOKIE,
  PARTNER_COOKIE_MAX_AGE,
  findPartner,
  isValidPartnerCode,
} from "@/lib/partner-airtable";

const headers = { "Cache-Control": "no-store" };

/** Signs a partner in: checks the code and stores it in an httpOnly cookie. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.trim() : "";

  if (!isValidPartnerCode(code)) {
    return Response.json({ error: "Saisissez un code partenaire valide." }, { status: 400, headers });
  }

  try {
    const partner = await findPartner(code);
    if (!partner) {
      return Response.json({ error: "Code partenaire introuvable." }, { status: 404, headers });
    }

    (await cookies()).set(PARTNER_COOKIE, code, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/partner",
      maxAge: PARTNER_COOKIE_MAX_AGE,
    });
    return Response.json({ ok: true }, { headers });
  } catch {
    return Response.json(
      { error: "Impossible de vérifier le code. Réessayez dans quelques instants." },
      { status: 502, headers },
    );
  }
}

/** Signs the partner out. */
export async function DELETE() {
  (await cookies()).set(PARTNER_COOKIE, "", { path: "/partner", maxAge: 0 });
  return Response.json({ ok: true }, { headers });
}
