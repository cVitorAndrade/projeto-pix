"use client"

import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { CheckCircle2, Loader2, Trash2, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog"
import {
  isValidEmail,
  isValidTelefone,
  maskCpf,
  maskTelefone,
} from "@/lib/validation"
import {
  apiAuth,
  apiUsuarios,
  ErroApi,
  getUsuarioSessao,
  setUsuarioSessao,
  sincronizarSessaoComApi,
} from "@/lib/api"

type Field = "nome" | "email" | "telefone"
type Errors = Partial<Record<Field, string>>

export function PerfilForm() {
  const router = useRouter()
  const inicial = getUsuarioSessao()
  const [userId, setUserId] = useState<number>(inicial.id)
  const [cpf, setCpf] = useState<string>(inicial.cpf)
  const [saved, setSaved] = useState({
    nome: inicial.nome,
    email: inicial.email,
    telefone: maskTelefone(inicial.telefone),
  })
  const [values, setValues] = useState(saved)
  const [errors, setErrors] = useState<Errors>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    sincronizarSessaoComApi()
      .then((u) => {
        if (!ativo) return
        setUserId(u.id)
        setCpf(u.cpf)
        const dados = {
          nome: u.nome,
          email: u.email,
          telefone: maskTelefone(u.telefone),
        }
        setSaved(dados)
        setValues(dados)
      })
      .catch(() => {
        /* mantém fallback */
      })
    return () => {
      ativo = false
    }
  }, [])

  const dirty = (Object.keys(values) as Field[]).some((k) => values[k] !== saved[k])

  function set(field: Field, value: string) {
    setValues((v) => ({ ...v, [field]: value }))
    setSuccess(false)
    setApiError(null)
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setApiError(null)
    const next: Errors = {}
    if (!values.nome.trim()) next.nome = "Informe seu nome."
    if (!values.email.trim()) next.email = "Informe seu e-mail."
    else if (!isValidEmail(values.email)) next.email = "E-mail em formato inválido."
    if (!values.telefone.trim()) next.telefone = "Informe seu telefone."
    else if (!isValidTelefone(values.telefone))
      next.telefone = "O telefone deve ter 10 ou 11 dígitos (com DDD)."
    setErrors(next)
    if (Object.keys(next).length) return

    setSaving(true)
    try {
      const atualizado = await apiUsuarios.atualizar(userId, {
        nome: values.nome,
        email: values.email,
        telefone: values.telefone,
      })
      setUsuarioSessao(atualizado)
      const clean = {
        nome: atualizado.nome,
        email: atualizado.email,
        telefone: maskTelefone(atualizado.telefone),
      }
      setValues(clean)
      setSaved(clean)
      setSuccess(true)
    } catch (err) {
      setApiError(
        err instanceof ErroApi ? err.message : "Erro ao salvar dados na API."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await apiUsuarios.remover(userId)
      await apiAuth.logout()
      setDialogOpen(false)
      router.replace("/login")
    } catch (err) {
      setDeleteError(
        err instanceof ErroApi
          ? err.message
          : "Não foi possível excluir o usuário."
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <section className="rounded-xl border bg-card p-6 text-card-foreground shadow-xs sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Dados pessoais</h2>
          <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
            ID #{userId}
          </span>
        </div>
        <p className="mb-6 mt-1 text-sm text-muted-foreground">
          Atualize seu nome, e-mail e telefone (`PUT /usuarios/{userId}`). O CPF não pode ser alterado.
        </p>

        {apiError && (
          <p
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
          >
            <TriangleAlert className="size-4 shrink-0" /> {apiError}
          </p>
        )}

        <form onSubmit={handleSave} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="nome">Nome completo</Label>
            <Input
              id="nome"
              autoComplete="name"
              value={values.nome}
              onChange={(e) => set("nome", e.target.value)}
              aria-invalid={!!errors.nome}
              aria-describedby={errors.nome ? "nome-error" : undefined}
            />
            {errors.nome && <p id="nome-error" className="text-xs text-destructive">{errors.nome}</p>}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="cpf">CPF</Label>
            <Input id="cpf" value={maskCpf(cpf)} disabled readOnly />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={values.email}
                onChange={(e) => set("email", e.target.value)}
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "email-error" : undefined}
              />
              {errors.email && <p id="email-error" className="text-xs text-destructive">{errors.email}</p>}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="telefone">Telefone</Label>
              <Input
                id="telefone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={values.telefone}
                onChange={(e) => set("telefone", maskTelefone(e.target.value))}
                aria-invalid={!!errors.telefone}
                aria-describedby={errors.telefone ? "telefone-error" : undefined}
              />
              {errors.telefone && (
                <p id="telefone-error" className="text-xs text-destructive">{errors.telefone}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-4">
            {success && (
              <p role="status" className="mr-auto flex items-center gap-2 text-sm text-emerald-600">
                <CheckCircle2 className="size-4" /> Dados atualizados na API com sucesso.
              </p>
            )}
            <Button id="perfil-save" type="submit" size="lg" disabled={saving || !dirty}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Salvar alterações"}
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 sm:p-8">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-destructive">
          <TriangleAlert className="size-5" /> Zona de perigo
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Excluir seu usuário (`DELETE /usuarios/{userId}`) é uma ação permanente e não pode ser desfeita. Se você
          possuir contas bancárias, a API bloqueará a exclusão até que elas sejam removidas.
        </p>
        <Button
          id="perfil-delete"
          variant="destructive"
          className="mt-5"
          onClick={() => {
            setDeleteError(null)
            setDialogOpen(true)
          }}
        >
          <Trash2 className="size-4" /> Excluir usuário
        </Button>
      </section>

      <AlertDialog open={dialogOpen} onOpenChange={(o) => !deleting && setDialogOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2 />
            </AlertDialogMedia>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Os dados de {saved.nome} serão removidos permanentemente. Esta ação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p role="alert" className="text-sm text-destructive">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <Button
              id="perfil-delete-confirm"
              variant="destructive"
              disabled={deleting}
              onClick={handleDelete}
            >
              {deleting ? <Loader2 className="size-4 animate-spin" /> : "Excluir"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
