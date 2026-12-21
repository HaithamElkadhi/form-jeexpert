import type { Metadata } from "next";
import JeexpertFormHeader from "@/app/components/JeexpertFormHeader";
import PartnerForm from "./PartnerForm";

export const metadata: Metadata = {
  title: "Espace partenaire | JEEXPERT",
  robots: { index: false, follow: false },
};

export default function PartnerPage() {
  return (
    <main className="min-h-screen bg-[#F3F7FB] px-4 py-8 text-[#06284A] sm:py-14">
      <section className="mx-auto max-w-2xl rounded-2xl border border-[#D9E2EC] bg-white p-6 sm:p-9">
        <JeexpertFormHeader />
        <h1 className="text-3xl font-semibold">Espace partenaire</h1>
        <p className="mt-2 text-slate-600">Saisissez votre code pour accéder à votre espace et suivre vos étudiants.</p>
        <PartnerForm />
      </section>
    </main>
  );
}
