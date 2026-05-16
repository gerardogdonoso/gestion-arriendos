import { redirect } from "next/navigation";

// Redirige la raíz al dashboard principal (PR-007)
// La ruta "/" está manejada por app/(dashboard)/page.tsx
export default function RootPage() {
  redirect("/");
}
