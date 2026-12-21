import type { Metadata } from "next";
import Image from "next/image";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  PARTNER_COOKIE,
  findPartner,
  isValidPartnerCode,
  listPartnerStudents,
  type Partner,
  type PartnerStudent,
} from "@/lib/partner-airtable";
import LogoutButton from "./LogoutButton";
import StudentList from "./StudentList";

export const metadata: Metadata = {
  title: "Tableau de bord partenaire | JEEXPERT",
  robots: { index: false, follow: false },
};

export default async function PartnerDashboardPage() {
  const code = (await cookies()).get(PARTNER_COOKIE)?.value ?? "";
  if (!isValidPartnerCode(code)) redirect("/partner");

  let partner: Partner | null;
  let students: PartnerStudent[];
  try {
    partner = await findPartner(code);
    students = partner ? await listPartnerStudents(code) : [];
  } catch {
    return (
      <Shell>
        <p className="rounded-xl bg-red-50 p-5 text-red-800" role="alert">
          Impossible de charger vos données pour le moment. Actualisez la page dans quelques instants.
        </p>
      </Shell>
    );
  }
  if (!partner) redirect("/partner");

  const fullName = [partner.firstName, partner.lastName].filter(Boolean).join(" ");
  const phases = countBy(students, (s) => s.phase || "Non renseigné");
  const thisMonth = new Date().toISOString().slice(0, 7);
  const newThisMonth = students.filter((s) => s.createdAt.startsWith(thisMonth)).length;

  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Espace partenaire</p>
          <h1 className="mt-1 text-3xl font-semibold">Bonjour {partner.firstName || fullName || "partenaire"}</h1>
          <p className="mt-1 text-slate-600">Voici le suivi des étudiants que vous nous avez confiés.</p>
        </div>
        <LogoutButton />
      </div>

      <section className="mt-8 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" aria-label="Résumé">
        <div className="rounded-2xl border border-[#D9E2EC] bg-white p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#06284A] text-lg font-semibold text-white">
              {initials(fullName || partner.company)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold">{fullName || "Partenaire"}</h2>
              {partner.company && <p className="truncate text-sm text-slate-600">{partner.company}</p>}
            </div>
          </div>
          <dl className="mt-5 space-y-3 text-sm">
            {partner.type && <Info label="Type" value={partner.type} />}
            {partner.email && <Info label="E-mail" value={partner.email} />}
            {partner.phone && <Info label="Téléphone" value={partner.phone} />}
            {partner.address && <Info label="Adresse" value={partner.address} />}
          </dl>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Étudiants associés" value={students.length} />
          <Stat label="Nouveaux ce mois-ci" value={newThisMonth} />
          <Stat label="Phases différentes" value={phases.length} />
          {phases.length > 0 && (
            <div className="rounded-2xl border border-[#D9E2EC] bg-white p-5 sm:col-span-3">
              <h2 className="text-sm font-semibold text-slate-700">Répartition par phase</h2>
              <ul className="mt-3 space-y-2">
                {phases.map(([phase, count]) => (
                  <li key={phase} className="grid grid-cols-[minmax(0,10rem)_1fr_2rem] items-center gap-3 text-sm">
                    <span className="truncate" title={phase}>{phase}</span>
                    <span className="h-2 rounded-full bg-[#E6EDF5]">
                      <span
                        className="block h-2 rounded-full bg-[#06284A]"
                        style={{ width: `${(count / students.length) * 100}%` }}
                      />
                    </span>
                    <span className="text-right font-semibold tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <StudentList students={students} />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F3F7FB] px-4 py-8 text-[#06284A] sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex items-center border-b border-[#D9E2EC] pb-5">
          <Image
            src="/images/jeexpert/sidebar-logo-blue.png"
            width={1254}
            height={1254}
            alt="Jeexpert"
            className="h-20 w-20 object-contain"
            priority
          />
        </header>
        {children}
      </div>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="break-words font-medium">{value}</dd>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-[#D9E2EC] bg-white p-5">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function initials(name: string): string {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]);
  return letters.join("").toUpperCase() || "P";
}

function countBy<T>(items: T[], key: (item: T) => string): [string, number][] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
