"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, WifiOff } from "lucide-react"
import {
  apiAuth,
  consumirMotivoEncerramento,
  getSessaoSnapshot,
  isTokenValidadoNaAba,
  subscribeUsuarioSessao,
} from "@/lib/api"

type EstadoGuard = "verificando" | "autenticado" | "redirecionando"

export function AuthGuard() {
  const router = useRouter()
  const [estado, setEstado] = useState<EstadoGuard>("verificando")
  const [avisoOffline, setAvisoOffline] = useState(false)

  useEffect(() => {
    let ativo = true

    async function verificar() {
      const { token, usuario } = getSessaoSnapshot()

      if (!token || !usuario) {
        if (!ativo) return
        setEstado("redirecionando")
        const motivo = consumirMotivoEncerramento()
        router.replace(motivo === "expirada" ? "/login?motivo=sessao-expirada" : "/login")
        return
      }

      if (isTokenValidadoNaAba(token)) {
        if (!ativo) return
        setAvisoOffline(false)
        setEstado("autenticado")
        return
      }

      const resultado = await apiAuth.validarSessao()
      if (!ativo) return

      if (resultado.status === "autenticado") {
        setAvisoOffline(false)
        setEstado("autenticado")
      } else if (resultado.status === "erro_rede") {
        setAvisoOffline(true)
        setEstado("autenticado")
      } else if (resultado.status === "sessao_expirada") {
        setEstado("redirecionando")
        consumirMotivoEncerramento()
        router.replace("/login?motivo=sessao-expirada")
      } else {
        setEstado("redirecionando")
        router.replace("/login")
      }
    }

    void verificar()

    const unsubscribe = subscribeUsuarioSessao(() => {
      void verificar()
    })

    return () => {
      ativo = false
      unsubscribe()
    }
  }, [router])

  if (estado !== "autenticado") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-background p-6 text-center text-sm text-muted-foreground"
      >
        <Loader2 className="size-5 animate-spin text-primary" />
        <p>Verificando sua sessão...</p>
      </div>
    )
  }

  if (!avisoOffline) return null

  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-background/95 px-3.5 py-2.5 text-xs text-amber-700 shadow-lg backdrop-blur dark:text-amber-300"
    >
      <WifiOff className="size-4 shrink-0" />
      Não foi possível validar sua sessão com a API PIX na porta 7070.
    </div>
  )
}
