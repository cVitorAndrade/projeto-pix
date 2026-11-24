"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Loader2, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordInput } from "@/components/password-input"
import { isValidCpf, isValidEmail } from "@/lib/validation"
import {
  apiUsuarios,
  ErroApi,
  setUsuarioSessao,
  sincronizarSessaoComApi,
} from "@/lib/api"

export function LoginForm() {
  const router = useRouter()
  const [identifier, setIdentifier] = useState("maria@email.com")
  const [password, setPassword] = useState("123456")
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
    if (password.length < 6) next.password = "A senha deve ter ao menos 6 caracteres."
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      // Garante que a API tenha dados iniciais se acabou de subir
      await sincronizarSessaoComApi()
      const autenticado = await apiUsuarios.login({
        login: id,
        senha: password,
      })

      setUsuarioSessao(autenticado)
      router.push("/dashboard")
    } catch (err) {
      if (err instanceof ErroApi) {
        setApiError(err.message)
      } else {
        setApiError("Não foi possível conectar à API PIX na porta 7070.")
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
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
          autoComplete="username"
          placeholder="000.000.000-00 ou voce@email.com"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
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
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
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
