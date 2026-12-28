import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { isRecordId, loadOrientationLink } from "@/lib/orientation-airtable";
import OrientationForm from "../OrientationForm";
import styles from "../orientation.module.css";

// Personal page: never indexed, and its address is not passed on to other sites.
export const metadata: Metadata = {
  title: "Votre orientation études en Italie | JEEXPERT",
  description: "Complétez votre profil pour recevoir votre rapport d’orientation personnalisé.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function Message({ title, text }: { title: string; text: string }) {
  return <main className={styles.page}><div className={styles.shell}><article className={`${styles.card} ${styles.full}`}>
    <h1>{title}</h1>
    <p className={styles.intro}>{text}</p>
    <Link className={styles.linkButton} href="/orientation-italy">Ouvrir le formulaire</Link>
  </article></div></main>;
}

// The link sent by JEEXPERT to one student: the form opens with what their file already says.
export default async function PersonalOrientationPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  let dossier: Awaited<ReturnType<typeof loadOrientationLink>>;
  try {
    dossier = isRecordId(id) ? await loadOrientationLink(id) : undefined;
  } catch (error) {
    console.error("[orientation-italy/id]", error instanceof Error ? error.message : "Unexpected error");
    return <Message title="Le service est momentanément indisponible" text="Rouvrez ce lien dans quelques minutes, ou remplissez le formulaire général avec votre e-mail ou votre numéro de téléphone." />;
  }
  if (!dossier) return <Message title="Ce lien n’est pas valide" text="Vérifiez que vous avez ouvert le lien complet. Vous pouvez aussi remplir le formulaire général avec votre e-mail ou votre numéro de téléphone." />;
  return <OrientationForm link={{ id, ...dossier }} />;
}
