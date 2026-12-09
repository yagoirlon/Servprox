import { redirect } from "next/navigation";

// Endereço legado: encaminha para o fluxo atual da ServProx.
export default function LegacyPage() {
  redirect("/servicos");
}
