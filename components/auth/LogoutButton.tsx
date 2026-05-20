"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleLogout}
      disabled={loading}
      className="flex flex-col items-center gap-1 text-gray-600 hover:text-red-600 disabled:opacity-50"
    >
      <span className="text-xl">🚪</span>
      <span>{loading ? "Saliendo..." : "Salir"}</span>
    </button>
  );
}
