"use client";

import { useMemo, useState } from "react";
import type { PartnerStudent } from "@/lib/partner-airtable";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function formatDate(value: string): string {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? dateFormat.format(date) : "";
}

export default function StudentList({ students }: { students: PartnerStudent[] }) {
  const [search, setSearch] = useState("");
  const [phase, setPhase] = useState("");

  const phases = useMemo(
    () => [...new Set(students.map((s) => s.phase).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
    [students],
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter(
      (s) =>
        (!phase || s.phase === phase) &&
        (!term || `${s.name} ${s.email} ${s.preferredField}`.toLowerCase().includes(term)),
    );
  }, [students, search, phase]);

  return (
    <section className="mt-10" aria-labelledby="students-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="students-title" className="text-xl font-semibold">
          Mes étudiants <span className="text-slate-500">({visible.length})</span>
        </h2>
        {students.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un nom, un e-mail…"
              aria-label="Rechercher un étudiant"
              className="w-64 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
            {phases.length > 1 && (
              <select
                value={phase}
                onChange={(e) => setPhase(e.target.value)}
                aria-label="Filtrer par phase"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Toutes les phases</option>
                {phases.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {students.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-[#D9E2EC] bg-white p-8 text-center text-slate-600">
          Aucun étudiant n’est encore associé à votre code. Partagez-le avec vos étudiants lors de leur inscription.
        </p>
      ) : visible.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600">Aucun étudiant ne correspond à votre recherche.</p>
      ) : (
        <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((s, index) => (
            <li key={`${s.email}-${index}`} className="flex flex-col rounded-2xl border border-[#D9E2EC] bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 break-words text-base font-semibold">{s.name || "Nom non renseigné"}</h3>
                {s.phase && (
                  <span className="shrink-0 rounded-full bg-[#E6EDF5] px-2.5 py-1 text-xs font-semibold">{s.phase}</span>
                )}
              </div>
              <p className="mt-1 break-all text-sm text-slate-600">{s.email || "E-mail non renseigné"}</p>
              {s.phone && <p className="text-sm text-slate-600">{s.phone}</p>}

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-4 text-sm">
                <Detail label="Niveau visé" value={s.targetDegreeLevel} />
                <Detail label="Rentrée" value={s.intendedIntake} />
                <Detail label="Domaine" value={s.preferredField} wide />
                <Detail label="Nationalité" value={s.nationality} />
                <Detail label="Inscrit le" value={formatDate(s.createdAt)} />
                {s.admissionStatus && <Detail label="Admission" value={s.admissionStatus} wide />}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Detail({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="break-words font-medium">{value || "—"}</dd>
    </div>
  );
}
