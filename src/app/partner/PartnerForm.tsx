"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function PartnerForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/partner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (response.ok) {
        router.push("/partner/dashboard");
        return;
      }
      const result = await response.json().catch(() => ({}));
      setError(result.error || "Impossible de vérifier le code.");
    } catch {
      setError("Connexion interrompue. Réessayez.");
    }
    setLoading(false);
  }

  return (
    <>
      <form className="mt-6 flex flex-wrap items-end gap-3" onSubmit={login} aria-busy={loading}>
        <label className="min-w-48 flex-1 text-sm font-medium">
          Code partenaire
          <input
            className="mt-2 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base"
            type="password"
            autoComplete="off"
            value={code}
            maxLength={128}
            required
            disabled={loading}
            onChange={(event) => {
              setCode(event.target.value);
              setError("");
            }}
          />
        </label>
        <button
          className="rounded-lg bg-[#06284A] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
          disabled={loading || !code.trim()}
        >
          {loading ? "Connexion…" : "Accéder à mon espace"}
        </button>
      </form>
      {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
    </>
  );
}
