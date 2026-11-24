"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Printer,
  QrCode,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wallet,
  XCircle,
  Zap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useCopiar } from "@/hooks/use-copiar"
import { extrairDadosBrCode } from "@/lib/brcode"
import { LIMITE_POR_PIX } from "@/lib/mock-data"
import { formatBRL, formatDataHora } from "@/lib/format"
import {
  detectarENormalizarChave,
  formatChave,
  mascararEntrada,
  tipoInfo,
  type TipoChave,
} from "@/lib/chaves"
import { parseValor } from "@/lib/money"
import {
  apiChaves,
  apiContas,
  apiPix,
  ErroApi,
  sincronizarSessaoComApi,
  useUsuarioAtivo,
} from "@/lib/api"
import type { Conta, Transacao } from "@/lib/types"

const cardClass = "rounded-xl border bg-card p-6 text-card-foreground shadow-xs sm:p-8"

type Etapa = 1 | 2 | 3 | 4

export type DestinoResolvido = {
  chave: string
  tipo: TipoChave
  suspensa: boolean
  numeroConta: string
  contaBloqueada: boolean
  titularNome: string
  usuarioId: number
}

const VALORES_RAPIDOS = [20, 50, 100, 500]

export function TransferirManager() {
  const pathname = usePathname()
  if (pathname !== "/transferir") return null
  return <TransferirFlow />
}

function TransferirFlow() {
  const usuarioAtivo = useUsuarioAtivo()
  const [contas, setContas] = useState<Conta[]>([])
  const [carregandoContas, setCarregandoContas] = useState(true)

  const [etapa, setEtapa] = useState<Etapa>(1)
  const [numeroOrigem, setNumeroOrigem] = useState("")

  // Etapa 1: Destino (digitar chave PIX ou colar código PIX Copia e Cola)
  const [chaveDigitada, setChaveDigitada] = useState("")
  const [validandoChave, setValidandoChave] = useState(false)
  const [erroDestino, setErroDestino] = useState<string | null>(null)
  const [destino, setDestino] = useState<DestinoResolvido | null>(null)
  const [avisoBrCode, setAvisoBrCode] = useState<string | null>(null)

  const brCodeDetectado = extrairDadosBrCode(chaveDigitada)
  const deteccaoChave = detectarENormalizarChave(
    brCodeDetectado ? brCodeDetectado.chave : chaveDigitada
  )

  // Etapa 2: Valor
  const [valorTxt, setValorTxt] = useState("")
  const [erroValor, setErroValor] = useState<string | null>(null)

  // Etapa 3 & 4: Confirmação e Comprovante
  const [enviando, setEnviando] = useState(false)
  const [erroConfirmacao, setErroConfirmacao] = useState<string | null>(null)
  const [comprovante, setComprovante] = useState<Transacao | null>(null)

  useEffect(() => {
    let ativo = true
    ;(async () => {
      try {
        const u = await sincronizarSessaoComApi()
        if (!ativo) return
        const listaContas = await apiContas.listar(u.id)
        if (ativo) {
          setContas(listaContas)
          setNumeroOrigem((atual) =>
            listaContas.some((c) => c.numeroConta === atual)
              ? atual
              : (listaContas[0]?.numeroConta ?? "")
          )
        }
      } catch {
        /* mantém vazio */
      } finally {
        if (ativo) setCarregandoContas(false)
      }
    })()
    return () => {
      ativo = false
    }
  }, [])

  const contaOrigem = contas.find((c) => c.numeroConta === numeroOrigem) ?? contas[0]

  // Regras do TransacaoController para validar se o destino pode receber
  function conferirRegrasDestino(alvo: DestinoResolvido, origem = contaOrigem): string | null {
    if (!origem) return null
    if (alvo.suspensa) {
      return "A chave PIX de destino está suspensa e não pode receber transferências (CHAVE_DESTINO_SUSPENSA)."
    }
    if (alvo.numeroConta === origem.numeroConta) {
      return "A conta de origem não pode ser a mesma do destino (TRANSFERENCIA_MESMA_CONTA)."
    }
    if (alvo.contaBloqueada) {
      return "A conta de destino está bloqueada por segurança (CONTA_DESTINO_BLOQUEADA)."
    }
    return null
  }

  // Consultar e Validar Chave PIX ou código PIX Copia e Cola na API (GET /chaves/{valor})
  async function handleValidarChave(e?: React.FormEvent) {
    e?.preventDefault()
    setErroDestino(null)
    setAvisoBrCode(null)

    if (!deteccaoChave.valida) {
      setDestino(null)
      setErroDestino(deteccaoChave.motivo)
      return
    }

    if (brCodeDetectado) {
      if (brCodeDetectado.valor) {
        setValorTxt(brCodeDetectado.valor.toFixed(2).replace(".", ","))
        setAvisoBrCode(
          `PIX Copia e Cola identificado! Chave ${formatChave(deteccaoChave.tipo, deteccaoChave.valor)} e valor de ${formatBRL(brCodeDetectado.valor)} carregados automaticamente.`
        )
      } else {
        setAvisoBrCode(
          `PIX Copia e Cola identificado! Chave ${formatChave(deteccaoChave.tipo, deteccaoChave.valor)} extraída do código.`
        )
      }
    }

    setValidandoChave(true)
    try {
      const det = await apiChaves.consultar(deteccaoChave.valor)
      const contaDest = await apiContas.buscar(det.numeroConta)
      const resolvidoApi: DestinoResolvido = {
        chave: det.valor,
        tipo: det.tipo as TipoChave,
        suspensa: det.suspensa,
        numeroConta: det.numeroConta,
        contaBloqueada: contaDest.bloqueada,
        titularNome: det.titular ?? contaDest.usuarioNome ?? `Conta ${det.numeroConta}`,
        usuarioId: contaDest.usuarioId,
      }
      const impedimento = conferirRegrasDestino(resolvidoApi)
      setDestino(resolvidoApi)
      if (impedimento) setErroDestino(impedimento)
    } catch (err) {
      setDestino(null)
      if (err instanceof ErroApi) {
        setErroDestino(`${err.message} (${err.codigo})`)
      } else {
        setErroDestino("Chave PIX de destino não encontrada na API (CHAVE_DESTINO_NAO_ENCONTRADA).")
      }
    } finally {
      setValidandoChave(false)
    }
  }

  // Avançar da Etapa 1 (Destino) para Etapa 2 (Valor)
  function avancarParaValor() {
    if (contaOrigem.bloqueada) {
      setErroDestino("A conta de origem selecionada está bloqueada (CONTA_ORIGEM_BLOQUEADA).")
      return
    }
    if (!destino) {
      setErroDestino("Digite e valide uma chave PIX de destino antes de continuar.")
      return
    }
    const impedimento = conferirRegrasDestino(destino)
    if (impedimento) {
      setErroDestino(impedimento)
      return
    }
    setErroDestino(null)
    setEtapa(2)
  }

  // Avançar da Etapa 2 (Valor) para Etapa 3 (Confirmação)
  function avancarParaConfirmacao(e: React.FormEvent) {
    e.preventDefault()
    setErroValor(null)

    const valor = parseValor(valorTxt)
    if (!valorTxt.trim() || valor === null) {
      setErroValor("Informe um valor válido com até 2 casas decimais (ex.: 125,50).")
      return
    }
    if (valor <= 0) {
      setErroValor("O campo 'valor' deve ser maior que zero (VALOR_INVALIDO).")
      return
    }
    if (valor > LIMITE_POR_PIX) {
      setErroValor(`O limite por PIX é de ${formatBRL(LIMITE_POR_PIX)} (LIMITE_EXCEDIDO).`)
      return
    }
    if (valor > contaOrigem.saldo) {
      setErroValor("Saldo insuficiente para esta transferência (SALDO_INSUFICIENTE).")
      return
    }

    setErroConfirmacao(null)
    setEtapa(3)
  }

  // Etapa 3 -> 4: Executar Transação PIX na API (POST /pix/transferencias)
  async function confirmarTransferencia() {
    if (!destino) return
    const valor = parseValor(valorTxt)
    if (!valor || valor <= 0) return

    setEnviando(true)
    setErroConfirmacao(null)

    try {
      const resp = await apiPix.transferir({
        contaOrigem: contaOrigem.numeroConta,
        chaveDestino: destino.chave,
        valor,
      })
      const transacaoReal: Transacao = {
        ...resp.transacao,
        chaveDestino: destino.chave,
        tipoChave: destino.tipo,
        destinatarioNome: destino.titularNome,
      }
      setContas((lista) =>
        lista.map((c) =>
          c.numeroConta === contaOrigem.numeroConta
            ? { ...c, saldo: resp.saldoOrigem }
            : c.numeroConta === destino.numeroConta
              ? { ...c, saldo: Math.round((c.saldo + valor) * 100) / 100 }
              : c
        )
      )
      setComprovante(transacaoReal)
      setEtapa(4)
    } catch (err) {
      if (err instanceof ErroApi) {
        setErroConfirmacao(`${err.message} (${err.codigo})`)
      } else {
        setErroConfirmacao("Não foi possível concluir a transferência PIX na API.")
      }
    } finally {
      setEnviando(false)
    }
  }

  function novaTransferencia() {
    setEtapa(1)
    setChaveDigitada("")
    setDestino(null)
    setAvisoBrCode(null)
    setValorTxt("")
    setErroDestino(null)
    setErroValor(null)
    setErroConfirmacao(null)
    setComprovante(null)
  }

  const valorNumerico = parseValor(valorTxt) ?? 0

  if (carregandoContas) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border bg-card py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando suas contas da API...
      </div>
    )
  }

  if (!contaOrigem) {
    return (
      <section className={`${cardClass} flex flex-col items-center justify-center gap-3 py-16 text-center`}>
        <Wallet className="size-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Você ainda não possui uma conta bancária</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          Crie uma conta em Minhas Contas e deposite saldo para realizar transferências PIX.
        </p>
        <Button render={<Link href="/contas" />} nativeButton={false}>
          Ir para Minhas Contas
        </Button>
      </section>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Transferir PIX</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Informe e valide a chave PIX de destino, defina o valor e envie instantaneamente.
          </p>
        </div>

        <Stepper etapa={etapa} />
      </div>

      {/* Barra da Conta de Origem (visível nas etapas 1 a 3) */}
      {etapa < 4 && (
        <section
          aria-label="Conta de origem"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4 text-card-foreground shadow-xs sm:px-6"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Wallet className="size-5" />
            </span>
            <div>
              <Label htmlFor="conta-origem-select" className="text-xs text-muted-foreground">
                Conta de origem
              </Label>
              <div className="mt-0.5 flex items-center gap-2">
                <select
                  id="conta-origem-select"
                  value={contaOrigem.numeroConta}
                  disabled={etapa > 1}
                  onChange={(e) => {
                    const novoNum = e.target.value
                    setNumeroOrigem(novoNum)
                    const novaOrigem = contas.find((c) => c.numeroConta === novoNum) ?? contas[0]
                    if (destino) {
                      setErroDestino(conferirRegrasDestino(destino, novaOrigem))
                    }
                  }}
                  className="h-9 rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-70"
                >
                  {contas.map((c) => (
                    <option key={c.numeroConta} value={c.numeroConta}>
                      Conta {c.numeroConta} — {formatBRL(c.saldo)}
                      {c.bloqueada ? " (bloqueada)" : ""}
                    </option>
                  ))}
                </select>
                {contaOrigem.bloqueada ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                    <Lock className="size-3" /> Bloqueada
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Ativa
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6 text-right">
            <div>
              <p className="text-xs text-muted-foreground">Saldo disponível</p>
              <p id="saldo-origem" className="text-lg font-semibold text-primary" aria-live="polite">
                {formatBRL(contaOrigem.saldo)}
              </p>
            </div>
            <div className="hidden border-l border-border pl-6 sm:block">
              <p className="text-xs text-muted-foreground">Limite por PIX</p>
              <p className="text-sm font-medium text-foreground">{formatBRL(LIMITE_POR_PIX)}</p>
            </div>
          </div>
        </section>
      )}

      {contaOrigem.bloqueada && etapa < 4 && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <Lock className="mt-0.5 size-4 shrink-0" />
          Conta de origem bloqueada: selecione outra conta ativa ou desbloqueie esta conta em Minhas Contas.
        </p>
      )}

      {/* ETAPA 1: DIGITAR E VALIDAR CHAVE PIX DE DESTINO */}
      {etapa === 1 && (
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <section aria-labelledby="destino-titulo" className={`${cardClass} flex flex-col gap-5`}>
            <h2 id="destino-titulo" className="flex items-center gap-2 text-lg font-semibold">
              <KeyRound className="size-5 text-primary" /> 1. Chave PIX ou PIX Copia e Cola
            </h2>

            <form onSubmit={handleValidarChave} noValidate className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="chave-destino-input" className="text-foreground">
                    Chave PIX ou código Copia e Cola
                  </Label>
                  {chaveDigitada.trim() && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      {brCodeDetectado ? (
                        <>
                          <QrCode className="size-3" /> PIX Copia e Cola ({tipoInfo[deteccaoChave.tipo].label})
                        </>
                      ) : (
                        <>Tipo detectado: {tipoInfo[deteccaoChave.tipo].label}</>
                      )}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    id="chave-destino-input"
                    value={chaveDigitada}
                    onChange={(e) => {
                      setChaveDigitada(e.target.value)
                      setErroDestino(null)
                      setAvisoBrCode(null)
                    }}
                    placeholder="CPF, CNPJ, e-mail, telefone, chave aleatória ou código PIX Copia e Cola"
                    autoComplete="off"
                    aria-invalid={!!erroDestino}
                    className={
                      deteccaoChave.tipo === "ALEATORIA" || Boolean(brCodeDetectado)
                        ? "font-mono text-xs"
                        : ""
                    }
                  />
                  <Button
                    id="validar-chave-btn"
                    type="submit"
                    disabled={validandoChave}
                    variant="outline"
                    className="h-10 shrink-0 border-primary bg-primary/5 text-foreground hover:bg-muted"
                  >
                    {validandoChave ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : brCodeDetectado ? (
                      "Ler código"
                    ) : (
                      "Validar chave"
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Chaves iniciais de demonstração:{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setChaveDigitada("joao@email.com")
                      setErroDestino(null)
                      setAvisoBrCode(null)
                    }}
                    className="font-mono text-primary hover:underline"
                  >
                    joao@email.com
                  </button>
                  {" · "}
                  <button
                    type="button"
                    onClick={() => {
                      setChaveDigitada(mascararEntrada("CPF", "98765432100"))
                      setErroDestino(null)
                      setAvisoBrCode(null)
                    }}
                    className="font-mono text-primary hover:underline"
                  >
                    987.654.321-00
                  </button>
                </p>
              </div>
            </form>

            {avisoBrCode && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-400"
              >
                <QrCode className="mt-0.5 size-4 shrink-0" /> {avisoBrCode}
              </p>
            )}

            {erroDestino && (
              <p
                id="destino-erro"
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {erroDestino}
              </p>
            )}
          </section>

          {/* Painel lateral: Resumo do Destinatário validado + Botão Continuar */}
          <section aria-labelledby="resumo-destino-titulo" className={`${cardClass} flex flex-col justify-between gap-6`}>
            <div className="flex flex-col gap-4">
              <h2 id="resumo-destino-titulo" className="flex items-center gap-2 text-lg font-semibold">
                <ShieldCheck className="size-5 text-primary" /> Destinatário validado
              </h2>

              {!destino ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input py-12 text-center">
                  <KeyRound className="size-9 text-slate-500" />
                  <p className="max-w-xs text-sm text-muted-foreground">
                    Digite e valide uma chave PIX ao lado para consultar os dados da conta recebedora na API.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-muted/40 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Recebedor</p>
                      <p className="text-base font-semibold text-foreground">{destino.titularNome}</p>
                    </div>
                    {destino.suspensa || destino.contaBloqueada ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive">
                        <XCircle className="size-3.5" /> Indisponível
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="size-3.5" /> Chave ativa
                      </span>
                    )}
                  </div>

                  <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Conta destino</dt>
                      <dd className="mt-0.5 font-medium text-foreground">{destino.numeroConta}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Tipo de chave</dt>
                      <dd className="mt-0.5 font-medium text-foreground">
                        {tipoInfo[destino.tipo]?.label ?? destino.tipo}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-muted-foreground">Chave PIX</dt>
                      <dd className="mt-0.5 break-all font-mono text-foreground">
                        {formatChave(destino.tipo, destino.chave)}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>

            <Button
              id="avancar-etapa-1"
              type="button"
              disabled={!destino || !!erroDestino || contaOrigem.bloqueada}
              onClick={avancarParaValor}
              className="h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Continuar para valor <ArrowRight className="size-4" />
            </Button>
          </section>
        </div>
      )}

      {/* ETAPA 2: VALOR DA TRANSFERÊNCIA */}
      {etapa === 2 && destino && (
        <form onSubmit={avancarParaConfirmacao} noValidate className="mx-auto flex w-full max-w-2xl flex-col gap-6">
          <section aria-labelledby="valor-titulo" className={`${cardClass} flex flex-col gap-5`}>
            <h2 id="valor-titulo" className="flex items-center gap-2 text-lg font-semibold">
              <Send className="size-5 text-primary" /> 2. Valor da transferência
            </h2>

            <div className="rounded-xl border border-border bg-muted/40 p-4 text-xs">
              <p className="font-medium text-foreground">Para: {destino.titularNome}</p>
              <p className="mt-0.5 text-muted-foreground">
                Conta {destino.numeroConta} · Chave {tipoInfo[destino.tipo]?.label}:{" "}
                <span className="font-mono text-muted-foreground">
                  {formatChave(destino.tipo, destino.chave)}
                </span>
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="valor-pix" className="text-foreground">
                Valor da transferência (R$)
              </Label>
              <Input
                id="valor-pix"
                inputMode="decimal"
                placeholder="0,00"
                autoFocus
                value={valorTxt}
                onChange={(e) => {
                  setValorTxt(e.target.value)
                  setErroValor(null)
                }}
                aria-invalid={!!erroValor}
                className="h-12 text-lg font-semibold"
              />

              <div className="mt-1 flex flex-wrap gap-2">
                {VALORES_RAPIDOS.map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => {
                      const atual = parseValor(valorTxt) ?? 0
                      const soma = Math.round((atual + inc) * 100) / 100
                      setValorTxt(soma.toFixed(2).replace(".", ","))
                      setErroValor(null)
                    }}
                    className="rounded-lg border border-input bg-muted/50 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-teal-300/40 hover:bg-muted"
                  >
                    + {formatBRL(inc)}
                  </button>
                ))}
              </div>

              {valorNumerico > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Saldo previsto após envio:{" "}
                  <span
                    className={
                      contaOrigem.saldo - valorNumerico < 0
                        ? "font-semibold text-destructive"
                        : "font-semibold text-primary"
                    }
                  >
                    {formatBRL(contaOrigem.saldo - valorNumerico)}
                  </span>
                </p>
              )}
            </div>

            {erroValor && (
              <p
                id="valor-erro"
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {erroValor}
              </p>
            )}

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEtapa(1)}
                className="h-11 text-foreground"
              >
                <ArrowLeft className="size-4" /> Voltar
              </Button>
              <Button
                id="avancar-etapa-2"
                type="submit"
                className="h-11 flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                Revisar transferência <ArrowRight className="size-4" />
              </Button>
            </div>
          </section>
        </form>
      )}

      {/* ETAPA 3: CONFIRMAR DADOS ANTES DE ENVIAR */}
      {etapa === 3 && destino && (
        <section aria-labelledby="confirmar-titulo" className={`${cardClass} mx-auto flex w-full max-w-2xl flex-col gap-6`}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="confirmar-titulo" className="flex items-center gap-2 text-xl font-semibold">
                <Sparkles className="size-5 text-primary" /> 3. Confirme os dados do PIX
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Confira atentamente as informações antes de concluir a transferência.
              </p>
            </div>
            <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Envio Imediato
            </span>
          </div>

          <div className="rounded-2xl border border-teal-400/30 bg-gradient-to-br from-teal-500/15 to-emerald-500/5 p-5 text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Valor da transferência</p>
            <p className="mt-1 text-4xl font-bold tracking-tight text-primary">
              {formatBRL(valorNumerico)}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <Zap className="size-3.5" /> Sai da conta agora · Novo saldo:{" "}
              {formatBRL(contaOrigem.saldo - valorNumerico)}
            </p>
          </div>

          <dl className="grid gap-4 rounded-xl border border-border bg-muted/40 p-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Quem recebe (Destino)</dt>
              <dd className="mt-0.5 font-semibold text-foreground">{destino.titularNome}</dd>
              <dd className="text-xs text-muted-foreground">Conta {destino.numeroConta}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Chave PIX utilizada</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {tipoInfo[destino.tipo]?.label ?? destino.tipo}
              </dd>
              <dd className="break-all font-mono text-xs text-muted-foreground">
                {formatChave(destino.tipo, destino.chave)}
              </dd>
            </div>
            <div className="border-t border-border pt-3 sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Quem envia (Origem)</dt>
              <dd className="mt-0.5 font-medium text-foreground">{contaOrigem.usuarioNome || usuarioAtivo.nome}</dd>
              <dd className="text-xs text-muted-foreground">Conta {contaOrigem.numeroConta}</dd>
            </div>
          </dl>

          {erroConfirmacao && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
            >
              <TriangleAlert className="size-4 shrink-0" /> {erroConfirmacao}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={enviando}
              onClick={() => setEtapa(2)}
              className="h-11 text-foreground"
            >
              <ArrowLeft className="size-4" /> Alterar valor
            </Button>
            <Button
              id="confirmar-pix-btn"
              type="button"
              disabled={enviando}
              onClick={confirmarTransferencia}
              className="h-11 flex-1 bg-primary font-semibold text-primary-foreground shadow-lg shadow-teal-500/20 hover:bg-primary/90"
            >
              {enviando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  <Send className="size-4" /> Confirmar e transferir agora
                </>
              )}
            </Button>
          </div>
        </section>
      )}

      {/* ETAPA 4: COMPROVANTE DA TRANSAÇÃO */}
      {etapa === 4 && comprovante && destino && (
        <ComprovanteCard
          transacao={comprovante}
          destino={destino}
          nomePagador={contaOrigem.usuarioNome || usuarioAtivo.nome}
          saldoAtualOrigem={contaOrigem.saldo}
          onNovaTransferencia={novaTransferencia}
        />
      )}
    </>
  )
}

function Stepper({ etapa }: { etapa: Etapa }) {
  const passos = [
    { num: 1, label: "Destino" },
    { num: 2, label: "Valor" },
    { num: 3, label: "Confirmar" },
    { num: 4, label: "Comprovante" },
  ] as const

  return (
    <ol aria-label="Etapas da transferência" className="flex items-center gap-2 text-xs">
      {passos.map((p, idx) => {
        const concluido = etapa > p.num
        const atual = etapa === p.num
        return (
          <li key={p.num} className="flex items-center gap-2">
            <span
              aria-current={atual ? "step" : undefined}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition-colors ${
                atual
                  ? "bg-primary text-primary-foreground"
                  : concluido
                    ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                    : "border border-border bg-muted/50 text-muted-foreground"
              }`}
            >
              <span className="font-bold">{concluido ? "✓" : p.num}</span>
              <span className="hidden sm:inline">{p.label}</span>
            </span>
            {idx < passos.length - 1 && <span className="h-px w-3 bg-white/15" />}
          </li>
        )
      })}
    </ol>
  )
}

function ComprovanteCard({
  transacao,
  destino,
  nomePagador,
  saldoAtualOrigem,
  onNovaTransferencia,
}: {
  transacao: Transacao
  destino: DestinoResolvido
  nomePagador: string
  saldoAtualOrigem: number
  onNovaTransferencia: () => void
}) {
  const { copiado, copiar } = useCopiar()
  const codigoAutenticacao = `E2E-PIX-${String(transacao.id).padStart(6, "0")}-${transacao.contaOrigem.replace(/\D/g, "")}`

  const resumoTexto = [
    `COMPROVANTE PIX #${transacao.id} (${transacao.status})`,
    `Valor: ${formatBRL(transacao.valor)}`,
    `De: ${nomePagador} (Conta ${transacao.contaOrigem})`,
    `Para: ${destino.titularNome} (Conta ${transacao.contaDestino})`,
    `Chave: ${formatChave(destino.tipo, destino.chave)} (${destino.tipo})`,
    `Realizado em: ${formatDataHora(transacao.dataHora)}`,
    `Autenticação: ${codigoAutenticacao}`,
  ].join("\n")

  return (
    <section
      aria-labelledby="comprovante-titulo"
      className={`${cardClass} mx-auto flex w-full max-w-2xl flex-col gap-6`}
    >
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-teal-500/20">
          <CheckCircle2 className="size-7" />
        </span>
        <span className="mt-1 rounded-full border border-emerald-500/30 bg-emerald-500/20 px-3 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          Concluída
        </span>
        <h2 id="comprovante-titulo" className="mt-1 text-2xl font-semibold tracking-tight">
          PIX enviado com sucesso!
        </h2>
        <p className="text-sm text-muted-foreground">O valor já foi creditado na conta de destino.</p>
        <p id="comprovante-valor" className="mt-2 text-4xl font-bold tracking-tight text-primary">
          {formatBRL(transacao.valor)}
        </p>
      </div>

      <dl className="grid gap-3 rounded-xl border border-border bg-muted/40 p-5 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">ID da transação</dt>
          <dd className="mt-0.5 font-mono font-semibold text-foreground">#{transacao.id}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Data e hora do registro</dt>
          <dd className="mt-0.5 font-medium text-foreground">{formatDataHora(transacao.dataHora)}</dd>
        </div>
        <div className="border-t border-border pt-3">
          <dt className="text-xs text-muted-foreground">Destinatário</dt>
          <dd className="mt-0.5 font-semibold text-foreground">{destino.titularNome}</dd>
          <dd className="text-xs text-muted-foreground">
            Conta {transacao.contaDestino} · {tipoInfo[destino.tipo]?.label}:{" "}
            {formatChave(destino.tipo, destino.chave)}
          </dd>
        </div>
        <div className="border-t border-border pt-3">
          <dt className="text-xs text-muted-foreground">Pagador (Origem)</dt>
          <dd className="mt-0.5 font-semibold text-foreground">{nomePagador}</dd>
          <dd className="text-xs text-muted-foreground">
            Conta {transacao.contaOrigem} · Saldo atual: {formatBRL(saldoAtualOrigem)}
          </dd>
        </div>
        <div className="border-t border-border pt-3 sm:col-span-2">
          <dt className="text-xs text-muted-foreground">Código de autenticação</dt>
          <dd className="mt-0.5 font-mono text-xs text-muted-foreground">{codigoAutenticacao}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => copiar("comprovante", resumoTexto)}
          className="flex-1 text-foreground"
        >
          {copiado === "comprovante" ? <Check className="text-emerald-600 dark:text-emerald-400" /> : <Copy />}
          {copiado === "comprovante" ? "Comprovante copiado" : "Copiar comprovante"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => window.print()}
          className="text-foreground"
        >
          <Printer className="size-4" /> Imprimir
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button
          render={<Link href="/dashboard" />}
          nativeButton={false}
          variant="ghost"
          className="text-muted-foreground hover:text-foreground"
        >
          <Landmark className="size-4" /> Voltar ao início
        </Button>
        <Button
          id="nova-transferencia-btn"
          type="button"
          onClick={onNovaTransferencia}
          className="bg-primary text-primary-foreground hover:bg-primary/90"
        >
          <RotateCcw className="size-4" /> Fazer outra transferência
        </Button>
      </div>
    </section>
  )
}
