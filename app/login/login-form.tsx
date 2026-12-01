"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { Info, Loader2, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordInput } from "@/components/password-input"
import { isValidCpf, isValidEmail } from "@/lib/validation"
import { apiAuth, ErroApi } from "@/lib/api"

export function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const sessaoExpirada = searchParams.get("motivo") === "sessao-expirada"

  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setApiError(null)

    const next: typeof errors = {}
    const id = identifier.trim()
    if (!id) next.identifier = "Informe seu CPF ou e-mail."
    else if (!isValidEmail(id) && !isValidCpf(id))
      next.identifier = "CPF ou e-mail inválido."
    if (!password.trim()) next.password = "Informe sua senha."

    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      await apiAuth.login({
        cpfOuEmail: id,
        senha: password,
      })

      router.replace("/dashboard")
    } catch (err) {
      if (err instanceof ErroApi) {
        setApiError(err.message)
      } else {
        setApiError("Não foi possível conectar à API PIX na porta 7070.")
      }
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {sessaoExpirada && !apiError && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <Info className="mt-0.5 size-4 shrink-0" />
          Sua sessão expirou ou foi invalidada pelo servidor. Faça login novamente.
        </p>
      )}

      {apiError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {apiError}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="identifier">CPF ou e-mail</Label>
        <Input
          id="identifier"
          name="cpfOuEmail"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          required
          placeholder="000.000.000-00 ou voce@email.com"
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value)
            setApiError(null)
            if (errors.identifier) setErrors((prev) => ({ ...prev, identifier: undefined }))
          }}
          aria-invalid={!!errors.identifier}
          aria-describedby={errors.identifier ? "identifier-error" : undefined}
        />
        {errors.identifier && (
          <p id="identifier-error" className="text-xs text-destructive">
            {errors.identifier}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Senha</Label>
        <PasswordInput
          id="password"
          name="senha"
          autoComplete="current-password"
          enterKeyHint="done"
          required
          placeholder="••••••••"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setApiError(null)
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }))
          }}
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? "password-error" : undefined}
        />
        {errors.password && (
          <p id="password-error" className="text-xs text-destructive">
            {errors.password}
          </p>
        )}
      </div>

      <Button id="login-submit" type="submit" size="lg" disabled={loading} className="w-full">
        {loading ? <Loader2 className="size-4 animate-spin" /> : "Entrar"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-medium text-foreground underline underline-offset-4">
          Cadastre-se
        </Link>
      </p>
    </form>
  )
}
