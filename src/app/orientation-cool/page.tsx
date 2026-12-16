import type { Metadata, Viewport } from "next";
import ChatForm from "./ChatForm";

export const metadata: Metadata = {
  title: "Discute avec Nada · Orientation Italie | JEEXPERT",
  description: "Discute avec Nada, ta conseillère virtuelle JEEXPERT, et découvre tes chances d’étudier en Italie.",
};

export const viewport: Viewport = { themeColor: "#06284a" };

export default function OrientationCoolPage() {
  return <ChatForm />;
}
