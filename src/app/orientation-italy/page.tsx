import type { Metadata } from "next";
import OrientationForm from "./OrientationForm";

export const metadata: Metadata = {
  title: "Orientation études en Italie | JEEXPERT",
  description: "Présentez votre profil à JEEXPERT pour recevoir un rapport d’orientation personnalisé.",
};

export default function OrientationItalyPage() {
  return <OrientationForm />;
}
