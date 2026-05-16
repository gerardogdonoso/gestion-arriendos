import { redirect } from "next/navigation";

// Redirige la raíz al dashboard principal (PR-007)
export default function RootPage() {
  redirect("/");
}
