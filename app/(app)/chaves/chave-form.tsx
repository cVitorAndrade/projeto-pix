"use client"

import { useState } from "react"
import { CheckCircle2, Loader2, Sparkles, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  detectarENormalizarChave,
  gerarChaveAleatoria,
  mascararEntrada,
  normalizar,
  tipoInfo,
  formatChave,
  type TipoChave,
} from "@/lib/chaves"
import { apiChaves, ErroApi } from "@/lib/api"
import type { ChavePix, Conta } from "@/lib/types"

export type FormChaveEstado =
  | { modo: "criar" }
  | { modo: "alterar"; chave: ChavePix }

type Resultado = { valida: boolean; mensagem: string }

export function ChaveFormDialog({
  estado,
  conta,
  cpfTitular,
  tomadas,
  onClose,
  onSalvar,
}: {
  estado: FormChaveEstado | null
  conta: Conta
  cpfTitular: string
  tomadas: Set<string>
  onClose: () => void
  onSalvar: (estado: FormChaveEstado, tipo: TipoChave, valor: string) => Promise<void>
}) {
  return (
    <Dialog open={!!estado} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {estado && (
          <ChaveForm
            key={estado.modo === "alterar" ? estado.chave.valor : "nova"}
            estado={estado}
            conta={conta}
            cpfTitular={cpfTitular}
            tomadas={tomadas}
            onClose={onClose}
            onSalvar={onSalvar}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChaveForm({
  estado,
  conta,
  cpfTitular,
  tomadas,
  onClose,
  onSalvar,
}: {
  estado: FormChaveEstado
  conta: Conta
  cpfTitular: string
  tomadas: Set<string>
  onClose: () => void
  onSalvar: (estado: FormChaveEstado, tipo: TipoChave, valor: string) => Promise<void>
}) {
  const alterando = estado.modo === "alterar"
  const tipoFixoAlteracao: TipoChave | null = alterando
    ? (estado.chave.tipo as TipoChave)
    : null

  const [valor, setValor] = useState("")
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [gerandoAleatoria, setGerandoAleatoria] = useState(false)

  // Detecta automaticamente o tipo enquanto o usuário digita (ou usa o tipo fixo na alteração)
  const deteccao = tipoFixoAlteracao
    ? (() => {
        const r = normalizar(tipoFixoAlteracao, valor)
        return r.valida
          ? ({ valida: true, tipo: tipoFixoAlteracao, valor: r.valor } as const)
          : ({ valida: false, tipo: tipoFixoAlteracao, motivo: r.motivo } as const)
      })()
    : detectarENormalizarChave(valor, cpfTitular)

  const tipoDetectado: TipoChave = deteccao.tipo

  function alterarValor(v: string) {
    setValor(tipoFixoAlteracao ? mascararEntrada(tipoFixoAlteracao, v) : v)
    setErro(null)
    setResultado(null)
  }

  async function preencherChaveAleatoria() {
    setErro(null)
    setResultado(null)
    setGerandoAleatoria(true)
    try {
      const res = await apiChaves.gerarAleatoria()
      setValor(res.chave)
    } catch {
      setValor(gerarChaveAleatoria())
    } finally {
      setGerandoAleatoria(false)
    }
  }

  // Consulta POST /chaves/validar na API com o tipo detectado automaticamente
  async function validar() {
    setErro(null)
    if (!deteccao.valida) {
      setResultado({ valida: false, mensagem: deteccao.motivo })
      return
    }
    try {
      const r = await apiChaves.validar(deteccao.tipo, deteccao.valor)
      if (!r.valida) {
        setResultado({ valida: false, mensagem: r.motivo })
        return
      }
      if (!r.disponivel) {
        setResultado({
          valida: true,
          mensagem: `Identificado como ${tipoInfo[deteccao.tipo].label}, mas esta chave já está cadastrada na API.`,
        })
        return
      }
      setResultado({
        valida: true,
        mensagem: `Identificado como ${tipoInfo[deteccao.tipo].label} — formato válido e chave disponível na API.`,
      })
    } catch {
      const atual = alterando ? estado.chave.valor : null
      if (deteccao.valor !== atual && tomadas.has(deteccao.valor)) {
        setResultado({
          valida: true,
          mensagem: `Identificado como ${tipoInfo[deteccao.tipo].label}, mas esta chave já está cadastrada.`,
        })
        return
      }
      setResultado({
        valida: true,
        mensagem: `Identificado como ${tipoInfo[deteccao.tipo].label} — formato válido e chave disponível.`,
      })
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!deteccao.valida) return setErro(deteccao.motivo)
    if (deteccao.tipo === "CPF" && deteccao.valor !== cpfTitular)
      return setErro("A chave CPF deve ser o CPF do titular da conta.")
    if (alterando && deteccao.valor === estado.chave.valor)
      return setErro("Informe um valor diferente do atual.")

    setErro(null)
    setSalvando(true)
    try {
      await onSalvar(estado, deteccao.tipo, deteccao.valor)
    } catch (err) {
      setErro(err instanceof ErroApi ? err.message : "Erro ao salvar chave na API.")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{alterando ? "Alterar chave PIX" : "Nova chave PIX"}</DialogTitle>
        <DialogDescription>
          {alterando
            ? `Informe o novo valor da chave (${tipoInfo[tipoFixoAlteracao!].label}).`
            : `Digite seu CPF, CNPJ, e-mail, telefone ou gere uma chave aleatória para a conta ${conta.numeroConta}. O tipo é identificado automaticamente.`}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="chave-valor">
            {alterando ? "Novo valor" : "Chave PIX"}
          </Label>
          {valor.trim() && (
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              Tipo detectado: {tipoInfo[tipoDetectado].label}
            </span>
          )}
        </div>

        {alterando && (
          <p className="text-xs text-muted-foreground">
            Atual: {formatChave(estado.chave.tipo, estado.chave.valor)}
          </p>
        )}

        <div className="flex gap-2">
          <Input
            id="chave-valor"
            value={valor}
            onChange={(e) => alterarValor(e.target.value)}
            placeholder={
              tipoFixoAlteracao
                ? tipoInfo[tipoFixoAlteracao].placeholder
                : "CPF, CNPJ, e-mail, telefone ou UUID"
            }
            autoComplete="off"
            autoFocus
            aria-invalid={!!erro}
            aria-describedby={erro ? "chave-erro" : undefined}
            className={tipoDetectado === "ALEATORIA" ? "font-mono text-xs" : undefined}
          />
          <Button type="button" variant="outline" className="h-10 shrink-0" onClick={validar}>
            Validar
          </Button>
        </div>

        {!alterando && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setValor(mascararEntrada("CPF", cpfTitular))
                setErro(null)
                setResultado(null)
              }}
              className="text-xs text-muted-foreground hover:text-primary hover:underline"
            >
              Usar meu CPF ({formatChave("CPF", cpfTitular)})
            </button>

            <button
              type="button"
              disabled={gerandoAleatoria}
              onClick={preencherChaveAleatoria}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
            >
              {gerandoAleatoria ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Sparkles className="size-3" />
              )}
              Gerar chave aleatória
            </button>
          </div>
        )}

        {erro && (
          <p id="chave-erro" role="alert" className="text-xs text-destructive">
            {erro}
          </p>
        )}
        {resultado && (
          <p
            role="status"
            className={`flex items-center gap-1.5 text-xs ${
              resultado.valida && resultado.mensagem.includes("disponível")
                ? "text-emerald-600"
                : resultado.valida
                  ? "text-amber-600"
                  : "text-destructive"
            }`}
          >
            {resultado.valida ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
            {resultado.mensagem}
          </p>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={salvando}>
          Cancelar
        </Button>
        <Button id="chave-salvar" type="submit" disabled={salvando}>
          {salvando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : alterando ? (
            "Salvar chave"
          ) : (
            "Associar chave"
          )}
        </Button>
      </DialogFooter>
    </form>
  )
}
