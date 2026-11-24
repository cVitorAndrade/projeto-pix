import type { Metadata } from "next"
import { DashboardManager } from "./dashboard-manager"

export const metadata: Metadata = {
  title: "Início | Projeto PIX",
  description: "Saldo, atalhos, últimas transações e alertas da sua conta PIX.",
}

export default function DashboardPage() {
  return (
    <main className="flex flex-col gap-8">
      <DashboardManager />
    </main>
  )
}
