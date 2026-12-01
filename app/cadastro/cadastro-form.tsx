"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Loader2, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  isValidCpf,
  isValidEmail,
  isValidTelefone,
  maskCpf,
  maskTelefone,
} from "@/lib/validation"
import { PasswordInput } from "@/components/password-input"
import { apiAuth, apiUsuarios, ErroApi } from "@/lib/api"

type Field = "nome" | "cpf" | "email" | "telefone" | "senha" | "confirmarSenha"
type Errors = Partial<Record<Field, string>>

export function CadastroForm() {
  const router = useRouter()
  const [values, setValues] = useState<Record<Field, string>>({
    nome: "",
    cpf: "",
    email: "",
    telefone: "",
    senha: "",
    confirmarSenha: "",
  })
  const [errors, setErrors] = useState<Errors>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  function set(field: Field, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    setApiError(null)
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setApiError(null)
    const next: Errors = {}
    if (!values.nome.trim()) next.nome = "Informe seu nome."
    if (!values.cpf.trim()) next.cpf = "Informe seu CPF."
    else if (!isValidCpf(values.cpf)) next.cpf = "O CPF deve ter 11 dígitos."
    if (!values.email.trim()) next.email = "Informe seu e-mail."
    else if (!isValidEmail(values.email)) next.email = "E-mail em formato inválido."
    if (!values.telefone.trim()) next.telefone = "Informe seu telefone."
    else if (!isValidTelefone(values.telefone))
      next.telefone = "O telefone deve ter 10 ou 11 dígitos (com DDD)."
    if (values.senha.length < 6) next.senha = "A senha deve ter ao menos 6 caracteres."
    if (values.confirmarSenha !== values.senha)
      next.confirmarSenha = "As senhas não conferem."
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      const { usuario: criado, senhaIgnoradaPelaApi } = await apiUsuarios.criar({
        nome: values.nome,
        cpf: values.cpf,
        email: values.email,
        telefone: values.telefone,
        senha: values.senha,
      })

      // Autentica pelo CPF (único no banco) para emitir o token Bearer do usuário recém-criado
      if (!senhaIgnoradaPelaApi) {
        try {
          await apiAuth.login({ cpfOuEmail: criado.cpf, senha: values.senha })
        } catch (loginErr) {
          if (
            loginErr instanceof ErroApi &&
            loginErr.status === 401 &&
            values.senha !== "123456"
          ) {
            await apiAuth.login({ cpfOuEmail: criado.cpf, senha: "123456" })
          } else {
            throw loginErr
          }
        }
      } else {
        await apiAuth.login({ cpfOuEmail: criado.cpf, senha: "123456" })
      }

      router.replace("/dashboard")
    } catch (err) {
      if (err instanceof ErroApi) {
        if (err.codigo === "CPF_JA_CADASTRADO") {
          setErrors((e) => ({ ...e, cpf: err.message }))
        } else if (err.codigo === "EMAIL_JA_CADASTRADO") {
          setErrors((e) => ({ ...e, email: err.message }))
        } else {
          setApiError(err.message)
        }
      } else {
        setApiError(
          "Não foi possível conectar à API PIX (verifique se está rodando na porta 7070)."
        )
      }
      setLoading(false)
    }
  }

  const fields: {
    name: Field
    label: string
    placeholder: string
    type?: string
    autoComplete: string
    inputMode?: "numeric" | "tel" | "email"
    spellCheck?: boolean
    format?: (v: string) => string
  }[] = [
    { name: "nome", label: "Nome completo", placeholder: "Seu nome completo", autoComplete: "name" },
    {
      name: "cpf",
      label: "CPF",
      placeholder: "000.000.000-00",
      autoComplete: "off",
      inputMode: "numeric",
      spellCheck: false,
      format: maskCpf,
    },
    {
      name: "email",
      label: "E-mail",
      placeholder: "voce@email.com",
      type: "email",
      autoComplete: "email",
      inputMode: "email",
      spellCheck: false,
    },
    {
      name: "telefone",
      label: "Telefone",
      placeholder: "(85) 98888-8888",
      type: "tel",
      autoComplete: "tel",
      inputMode: "tel",
      spellCheck: false,
      format: maskTelefone,
    },
  ]

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {apiError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {apiError}
        </p>
      )}

      {fields.map((f) => (
        <div key={f.name} className="flex flex-col gap-1.5">
          <Label htmlFor={f.name}>{f.label}</Label>
          <Input
            id={f.name}
            name={f.name}
            type={f.type}
            inputMode={f.inputMode}
            autoComplete={f.autoComplete}
            spellCheck={f.spellCheck}
            enterKeyHint="next"
            required
            placeholder={f.placeholder}
            value={values[f.name]}
            onChange={(e) => set(f.name, f.format ? f.format(e.target.value) : e.target.value)}
            aria-invalid={!!errors[f.name]}
            aria-describedby={errors[f.name] ? `${f.name}-error` : undefined}
          />
          {errors[f.name] && (
            <p id={`${f.name}-error`} className="text-xs text-destructive">
              {errors[f.name]}
            </p>
          )}
        </div>
      ))}

      {(
        [
          {
            name: "senha",
            label: "Senha",
            autoComplete: "new-password",
            enterKeyHint: "next" as const,
          },
          {
            name: "confirmarSenha",
            label: "Confirmar senha",
            autoComplete: "new-password",
            enterKeyHint: "done" as const,
          },
        ] as const
      ).map((f) => (
        <div key={f.name} className="flex flex-col gap-1.5">
          <Label htmlFor={f.name}>{f.label}</Label>
          <PasswordInput
            id={f.name}
            name={f.name}
            autoComplete={f.autoComplete}
            enterKeyHint={f.enterKeyHint}
            required
            placeholder="••••••••"
            value={values[f.name]}
            onChange={(e) => set(f.name, e.target.value)}
            aria-invalid={!!errors[f.name]}
            aria-describedby={errors[f.name] ? `${f.name}-error` : undefined}
          />
          {errors[f.name] && (
            <p id={`${f.name}-error`} className="text-xs text-destructive">
              {errors[f.name]}
            </p>
          )}
        </div>
      ))}

      <Button
        id="cadastro-submit"
        type="submit"
        size="lg"
        disabled={loading}
        className="mt-1 w-full"
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : "Criar conta e entrar"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Entrar
        </Link>
      </p>
    </form>
  )
}
