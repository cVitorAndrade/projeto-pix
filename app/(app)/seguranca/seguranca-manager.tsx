"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  Activity,
  CheckCircle2,
  Loader2,
  Lock,
  LockOpen,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  UserPen,
  UserPlus,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { LIMITE_POR_PIX } from "@/lib/mock-data"
import { formatBRL, formatDataHora } from "@/lib/format"
import { parseValor } from "@/lib/money"
import {
  apiContas,
  apiHistorico,
  apiPix,
  ErroApi,
  estaAutenticado,
  sincronizarSessaoComApi,
} from "@/lib/api"
import type { Conta, RegistroAtividade, Transacao } from "@/lib/types"

const cardClass = "rounded-xl border bg-card p-6 text-card-foreground shadow-xs sm:p-8"

const VALORES_LIMITE_RAPIDO = [500, 1000, 2000, 5000]

const MOTIVOS_FRAUDE = [
  "Suspeita de acesso ou movimentação não reconhecida",
  "Perda, furto ou roubo do celular/computador",
  "Possível golpe ou engenharia social em andamento",
  "Bloqueio preventivo temporário pelo titular",
]

const FILTROS_ATIVIDADE = [
  { id: "TODAS", label: "Todas" },
  { id: "LOGIN", label: "Logins" },
  { id: "LOGOUT", label: "Logouts" },
  { id: "CADASTRO_USUARIO", label: "Cadastro" },
  { id: "ATUALIZACAO_USUARIO", label: "Perfil" },
] as const

type FiltroAtividade = (typeof FILTROS_ATIVIDADE)[number]["id"]

function estiloAtividade(tipo: string) {
  switch (tipo.toUpperCase()) {
    case "LOGIN":
      return {
        label: "LOGIN",
        icon: LogIn,
        iconClass: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400",
        badgeClass: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400",
      }
    case "LOGOUT":
      return {
        label: "LOGOUT",
        icon: LogOut,
        iconClass: "bg-amber-500/20 text-amber-700 dark:text-amber-400",
        badgeClass: "bg-amber-500/20 text-amber-700 dark:text-amber-400",
      }
    case "CADASTRO_USUARIO":
      return {
        label: "CADASTRO",
        icon: UserPlus,
        iconClass: "bg-sky-500/20 text-sky-700 dark:text-sky-400",
        badgeClass: "bg-sky-500/20 text-sky-700 dark:text-sky-400",
      }
    case "ATUALIZACAO_USUARIO":
      return {
        label: "PERFIL",
        icon: UserPen,
        iconClass: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-400",
        badgeClass: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-400",
      }
    default:
      return {
        label: tipo,
        icon: Activity,
        iconClass: "bg-muted text-foreground",
        badgeClass: "bg-muted text-foreground",
      }
  }
}

export function SegurancaManager() {
  const [contas, setContas] = useState<Conta[]>([])
  const [transacoes, setTransacoes] = useState<Transacao[]>([])
  const [historicoAtividades, setHistoricoAtividades] = useState<RegistroAtividade[]>([])
  const [filtroAtividade, setFiltroAtividade] = useState<FiltroAtividade>("TODAS")
  const [carregandoHistorico, setCarregandoHistorico] = useState(false)
  const [erroHistorico, setErroHistorico] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [numeroSelecionado, setNumeroSelecionado] = useState("")
  const [hojeISO, setHojeISO] = useState("")

  useEffect(() => {
    if (!estaAutenticado()) return
    let ativo = true
    ;(async () => {
      try {
        const u = await sincronizarSessaoComApi()
        if (!ativo) return
        const agora = new Date()
        const ano = agora.getFullYear()
        const mes = String(agora.getMonth() + 1).padStart(2, "0")
        const dia = String(agora.getDate()).padStart(2, "0")
        setHojeISO(`${ano}-${mes}-${dia}`)

        const [listaContas, listaTransacoes] = await Promise.all([
          apiContas.listar(u.id),
          apiPix.listarTransacoes({ usuarioId: u.id }),
        ])
        if (ativo) {
          setContas(listaContas)
          setTransacoes(listaTransacoes)
          setNumeroSelecionado((atual) =>
            listaContas.some((c) => c.numeroConta === atual)
              ? atual
              : (listaContas[0]?.numeroConta ?? "")
          )
        }
      } catch {
        /* mantém vazio se offline */
      } finally {
        if (ativo) setCarregando(false)
      }
    })()
    return () => {
      ativo = false
    }
  }, [])

  async function recarregarHistorico(tipo: FiltroAtividade = filtroAtividade) {
    setCarregandoHistorico(true)
    setErroHistorico(null)
    try {
      const lista = await apiHistorico.consultar(tipo === "TODAS" ? undefined : tipo)
      setHistoricoAtividades(lista)
    } catch (err) {
      setErroHistorico(
        err instanceof ErroApi
          ? err.message
          : "Não foi possível consultar o histórico autenticado na API."
      )
    } finally {
      setCarregandoHistorico(false)
    }
  }

  useEffect(() => {
    if (!estaAutenticado()) return
    let ativo = true
    ;(async () => {
      try {
        const lista = await apiHistorico.consultar(
          filtroAtividade === "TODAS" ? undefined : filtroAtividade
        )
        if (ativo) {
          setErroHistorico(null)
          setHistoricoAtividades(lista)
        }
      } catch (err) {
        if (ativo) {
          setErroHistorico(
            err instanceof ErroApi
              ? err.message
              : "Não foi possível consultar o histórico autenticado na API."
          )
        }
      }
    })()
    return () => {
      ativo = false
    }
  }, [filtroAtividade])

  // Limite Diário de Transações PIX por conta (padrão R$ 2.000,00 conforme TransacaoService.LIMITE_TRANSFERENCIA)
  const [limitesPorConta, setLimitesPorConta] = useState<
    Record<string, { diario: number; porTransacao: number }>
  >({})

  const conta = contas.find((c) => c.numeroConta === numeroSelecionado) ?? contas[0]
  const limiteAtual = (conta ? limitesPorConta[conta.numeroConta] : undefined) ?? {
    diario: LIMITE_POR_PIX,
    porTransacao: LIMITE_POR_PIX,
  }

  const [limiteDiarioTxt, setLimiteDiarioTxt] = useState(
    limiteAtual.diario.toFixed(2).replace(".", ",")
  )
  const [limiteTransacaoTxt, setLimiteTransacaoTxt] = useState(
    limiteAtual.porTransacao.toFixed(2).replace(".", ",")
  )
  const [erroLimite, setErroLimite] = useState<string | null>(null)
  const [avisoGeral, setAvisoGeral] = useState<string | null>(null)
  const [erroApi, setErroApi] = useState<string | null>(null)

  // Bloquear / Desbloquear Conta por Suspeita de Fraude
  const [dialogBloqueio, setDialogBloqueio] = useState<Conta | null>(null)
  const [motivoBloqueio, setMotivoBloqueio] = useState(MOTIVOS_FRAUDE[0])
  const [processandoBloqueio, setProcessandoBloqueio] = useState(false)

  function trocarConta(novoNumero: string) {
    setNumeroSelecionado(novoNumero)
    const lim = limitesPorConta[novoNumero] ?? {
      diario: LIMITE_POR_PIX,
      porTransacao: LIMITE_POR_PIX,
    }
    setLimiteDiarioTxt(lim.diario.toFixed(2).replace(".", ","))
    setLimiteTransacaoTxt(lim.porTransacao.toFixed(2).replace(".", ","))
    setErroLimite(null)
    setAvisoGeral(null)
    setErroApi(null)
  }

  // Calcula quanto a conta selecionada já movimentou (enviou) no dia atual na API
  const utilizadoHoje = useMemo(() => {
    if (!conta || !hojeISO) return 0
    const soma = transacoes
      .filter(
        (t) =>
          t.contaOrigem === conta.numeroConta &&
          t.dataHora.startsWith(hojeISO) &&
          t.status === "CONCLUIDA"
      )
      .reduce((acc, t) => acc + t.valor, 0)
    return Math.round(soma * 100) / 100
  }, [conta, transacoes, hojeISO])

  const percentualUso = Math.min(
    100,
    limiteAtual.diario > 0 ? Math.round((utilizadoHoje / limiteAtual.diario) * 100) : 0
  )
  const disponivelHoje = Math.max(0, Math.round((limiteAtual.diario - utilizadoHoje) * 100) / 100)

  // Salvar novo limite diário de transações
  function handleSalvarLimite(e: React.FormEvent) {
    e.preventDefault()
    setErroLimite(null)
    setAvisoGeral(null)

    if (conta.bloqueada) {
      return setErroLimite(
        "Não é possível alterar os limites de uma conta bloqueada. Desbloqueie a conta primeiro."
      )
    }

    const novoDiario = parseValor(limiteDiarioTxt)
    const novoPorPix = parseValor(limiteTransacaoTxt)

    if (!limiteDiarioTxt.trim() || novoDiario === null || novoDiario <= 0) {
      return setErroLimite("Informe um limite diário válido maior que zero (ex.: 2000,00).")
    }
    if (!limiteTransacaoTxt.trim() || novoPorPix === null || novoPorPix <= 0) {
      return setErroLimite("Informe um limite por transação válido maior que zero.")
    }
    if (novoPorPix > LIMITE_POR_PIX) {
      return setErroLimite(
        `O teto máximo por transação PIX na API é de ${formatBRL(LIMITE_POR_PIX)}.`
      )
    }
    if (novoPorPix > novoDiario) {
      return setErroLimite(
        "O limite por transação não pode ser maior que o limite diário total."
      )
    }

    setLimitesPorConta((atuais) => ({
      ...atuais,
      [conta.numeroConta]: { diario: novoDiario, porTransacao: novoPorPix },
    }))

    setAvisoGeral(
      `Limites da conta ${conta.numeroConta} atualizados: ${formatBRL(novoDiario)} por dia e ${formatBRL(novoPorPix)} por transação.`
    )
  }

  // Bloquear ou Desbloquear Conta por Suspeita de Fraude na API (POST/DELETE /contas/{numero}/bloqueio)
  async function handleConfirmarBloqueio() {
    if (!dialogBloqueio) return
    setProcessandoBloqueio(true)
    setAvisoGeral(null)
    setErroApi(null)
    const alvo = dialogBloqueio
    const bloqueando = !alvo.bloqueada

    try {
      const atualizada = bloqueando
        ? await apiContas.bloquear(alvo.numeroConta)
        : await apiContas.desbloquear(alvo.numeroConta)
      setContas((lista) =>
        lista.map((c) => (c.numeroConta === alvo.numeroConta ? atualizada : c))
      )
      setAvisoGeral(
        bloqueando
          ? `Conta ${alvo.numeroConta} bloqueada preventivamente na API por segurança.`
          : `Conta ${alvo.numeroConta} desbloqueada na API e pronta para uso.`
      )
    } catch (err) {
      setErroApi(
        err instanceof ErroApi ? err.message : "Erro ao atualizar bloqueio da conta na API."
      )
    } finally {
      setProcessandoBloqueio(false)
      setDialogBloqueio(null)
    }
  }

  if (carregando) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border bg-card py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando configurações de segurança...
      </div>
    )
  }

  const historicoSection = (
    <section aria-labelledby="historico-atividades-titulo" className={cardClass}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2
            id="historico-atividades-titulo"
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <Activity className="size-5 text-primary" /> Histórico de Logins e Atividades
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Eventos autenticados retornados pela API via{" "}
            <code className="font-mono text-primary">GET /historico</code> (com{" "}
            <code className="font-mono">Authorization: Bearer</code>).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground">
            {historicoAtividades.length}{" "}
            {historicoAtividades.length === 1 ? "registro" : "registros"}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={carregandoHistorico}
            onClick={() => recarregarHistorico()}
            aria-label="Atualizar histórico de atividades"
          >
            <RefreshCw className={`size-3.5 ${carregandoHistorico ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>
      </div>

      <div
        role="group"
        aria-label="Filtrar histórico por tipo de atividade"
        className="mb-4 flex flex-wrap gap-1.5"
      >
        {FILTROS_ATIVIDADE.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filtroAtividade === f.id}
            onClick={() => setFiltroAtividade(f.id)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              filtroAtividade === f.id
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border bg-muted/50 text-muted-foreground hover:bg-muted"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {erroHistorico ? (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <TriangleAlert className="size-4 shrink-0" /> {erroHistorico}
        </p>
      ) : historicoAtividades.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Nenhuma atividade encontrada para o filtro selecionado.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {historicoAtividades.map((item) => {
            const estilo = estiloAtividade(item.tipoAtividade)
            const Icon = estilo.icon
            const dataFmt = item.dataHora ? formatDataHora(item.dataHora) : "—"
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${estilo.iconClass}`}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {item.descricao}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${estilo.badgeClass}`}
                      >
                        {estilo.label}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      #{item.id} · {item.tipoAtividade}
                    </p>
                  </div>
                </div>

                <span className="text-xs text-muted-foreground">{dataFmt}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )

  if (!conta) {
    return (
      <>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Segurança e Limites</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhe o histórico autenticado de acessos e gerencie a segurança das suas contas PIX.
          </p>
        </div>

        <section className={`${cardClass} flex flex-col items-center justify-center gap-3 py-16 text-center`}>
          <Wallet className="size-10 text-muted-foreground" />
          <h2 className="text-lg font-semibold">Você ainda não possui uma conta bancária</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Crie uma conta em Minhas Contas para configurar limites diários e bloqueio preventivo.
          </p>
          <Button render={<Link href="/contas" />} nativeButton={false} variant="outline">
            Ir para Minhas Contas
          </Button>
        </section>

        {historicoSection}
      </>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Segurança e Limites</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure seu limite diário de transferências PIX e bloqueie sua conta na API em caso de suspeita de fraude.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/40 px-4 py-2.5 backdrop-blur-xl">
          <Wallet className="size-4 text-primary" />
          <Label htmlFor="seguranca-conta-select" className="text-xs text-muted-foreground">
            Conta:
          </Label>
          <select
            id="seguranca-conta-select"
            value={conta.numeroConta}
            onChange={(e) => trocarConta(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {contas.map((c) => (
              <option key={c.numeroConta} value={c.numeroConta}>
                Conta {c.numeroConta} ({c.bloqueada ? "Bloqueada" : "Ativa"})
              </option>
            ))}
          </select>
        </div>
      </div>

      {avisoGeral && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400"
        >
          <CheckCircle2 className="size-4 shrink-0" /> {avisoGeral}
        </p>
      )}

      {erroApi && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <TriangleAlert className="size-4 shrink-0" /> {erroApi}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Definir Limite de Transações Diárias */}
        <section aria-labelledby="limites-titulo" className={`${cardClass} flex flex-col gap-5`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="limites-titulo" className="flex items-center gap-2 text-lg font-semibold">
                <SlidersHorizontal className="size-5 text-primary" /> Limite Diário de Transações
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Defina o valor máximo diário e por operação PIX para a conta{" "}
                <strong>{conta.numeroConta}</strong>.
              </p>
            </div>
            <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
              Conta {conta.numeroConta}
            </span>
          </div>

          {/* Barra de uso do limite diário hoje */}
          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                Utilizado hoje:{" "}
                <strong className="text-foreground">{formatBRL(utilizadoHoje)}</strong> de{" "}
                <strong className="text-primary">{formatBRL(limiteAtual.diario)}</strong>
              </span>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                Disponível: {formatBRL(disponivelHoje)}
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Consumo do limite diário PIX"
              aria-valuenow={percentualUso}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
            >
              <div
                style={{ width: `${percentualUso}%` }}
                className={`h-full rounded-full transition-all ${
                  percentualUso > 85
                    ? "bg-amber-400"
                    : "bg-gradient-to-r from-teal-400 to-emerald-500"
                }`}
              />
            </div>

            <p className="mt-2 text-[11px] text-muted-foreground">
              Teto atual por PIX individual:{" "}
              <strong className="text-foreground">{formatBRL(limiteAtual.porTransacao)}</strong> (limite máximo da API: {formatBRL(LIMITE_POR_PIX)})
            </p>
          </div>

          <form onSubmit={handleSalvarLimite} noValidate className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="limite-diario-input" className="text-foreground">
                  Limite diário total (R$)
                </Label>
                <Input
                  id="limite-diario-input"
                  inputMode="decimal"
                  disabled={conta.bloqueada}
                  value={limiteDiarioTxt}
                  onChange={(e) => {
                    setLimiteDiarioTxt(e.target.value)
                    setErroLimite(null)
                  }}
                  aria-invalid={!!erroLimite}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="limite-transacao-input" className="text-foreground">
                  Limite por transação PIX (R$)
                </Label>
                <Input
                  id="limite-transacao-input"
                  inputMode="decimal"
                  disabled={conta.bloqueada}
                  value={limiteTransacaoTxt}
                  onChange={(e) => {
                    setLimiteTransacaoTxt(e.target.value)
                    setErroLimite(null)
                  }}
                  aria-invalid={!!erroLimite}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Valores sugeridos:</span>
              {VALORES_LIMITE_RAPIDO.map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={conta.bloqueada}
                  onClick={() => {
                    const fmt = v.toFixed(2).replace(".", ",")
                    setLimiteDiarioTxt(fmt)
                    setLimiteTransacaoTxt(
                      Math.min(v, LIMITE_POR_PIX).toFixed(2).replace(".", ",")
                    )
                    setErroLimite(null)
                  }}
                  className="rounded-lg border border-input bg-muted/50 px-2.5 py-1 text-xs text-foreground transition-colors hover:border-teal-300/40 hover:bg-muted disabled:opacity-50"
                >
                  {formatBRL(v)}
                </button>
              ))}
            </div>

            {erroLimite && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-xs text-destructive"
              >
                <TriangleAlert className="size-3.5 shrink-0" /> {erroLimite}
              </p>
            )}

            <Button
              id="salvar-limite-btn"
              type="submit"
              disabled={conta.bloqueada}
              className="mt-auto h-11 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Salvar limite diário
            </Button>
          </form>
        </section>

        {/* Bloquear Conta por Suspeita de Fraude */}
        <section aria-labelledby="bloqueio-fraude-titulo" className={`${cardClass} flex flex-col justify-between gap-5`}>
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="bloqueio-fraude-titulo" className="flex items-center gap-2 text-lg font-semibold">
                  <ShieldAlert className="size-5 text-rose-600 dark:text-rose-400" /> Bloqueio por Suspeita de Fraude
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Bloqueie preventivamente qualquer uma de suas contas na API caso identifique atividade suspeita, perda do celular ou tentativa de golpe.
                </p>
              </div>
            </div>

            <ul className="flex flex-col gap-3">
              {contas.map((c) => (
                <li
                  key={c.numeroConta}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors ${
                    c.bloqueada
                      ? "border-destructive/30 bg-destructive/10"
                      : "border-border bg-muted/40"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                        c.bloqueada
                          ? "bg-destructive/10 text-destructive"
                          : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                      }`}
                    >
                      {c.bloqueada ? <Lock className="size-5" /> : <ShieldCheck className="size-5" />}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">Conta {c.numeroConta}</span>
                        {c.bloqueada ? (
                          <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                            Bloqueada por segurança
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                            Protegida · Ativa
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Saldo: {formatBRL(c.saldo)} · {c.chavesPix.length}{" "}
                        {c.chavesPix.length === 1 ? "chave PIX" : "chaves PIX"}
                      </p>
                    </div>
                  </div>

                  <Button
                    id={`btn-bloqueio-${c.numeroConta}`}
                    type="button"
                    size="sm"
                    variant={c.bloqueada ? "outline" : "destructive"}
                    onClick={() => {
                      setMotivoBloqueio(MOTIVOS_FRAUDE[0])
                      setDialogBloqueio(c)
                    }}
                    className={c.bloqueada ? "text-foreground" : undefined}
                  >
                    {c.bloqueada ? (
                      <>
                        <LockOpen className="size-3.5" /> Desbloquear conta
                      </>
                    ) : (
                      <>
                        <Lock className="size-3.5" /> Bloquear por fraude
                      </>
                    )}
                  </Button>
                </li>
              ))}
            </ul>
          </div>

          <p className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            Enquanto uma conta estiver bloqueada (<code className="font-mono text-primary">POST /contas/&#123;numero&#125;/bloqueio</code>), todas as transferências de entrada, saída e alterações de chaves ficam suspensas na API.
          </p>
        </section>
      </div>

      {historicoSection}

      {/* Modal de Confirmação de Bloqueio / Desbloqueio por Suspeita de Fraude */}
      <AlertDialog
        open={!!dialogBloqueio}
        onOpenChange={(o) => !o && !processandoBloqueio && setDialogBloqueio(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia
              className={
                !dialogBloqueio?.bloqueada
                  ? "bg-destructive/10 text-destructive"
                  : undefined
              }
            >
              {dialogBloqueio?.bloqueada ? <LockOpen /> : <ShieldAlert />}
            </AlertDialogMedia>
            <AlertDialogTitle>
              {dialogBloqueio?.bloqueada
                ? `Desbloquear conta ${dialogBloqueio.numeroConta}?`
                : `Bloquear conta ${dialogBloqueio?.numeroConta} por suspeita de fraude?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dialogBloqueio?.bloqueada
                ? `A conta ${dialogBloqueio.numeroConta} voltará a permitir transferências PIX, depósitos e gerenciamento de chaves.`
                : `Ao bloquear a conta ${dialogBloqueio?.numeroConta}, todas as operações PIX de envio, recebimento, depósito e alteração de chaves serão imediatamente impedidas pela API.`}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {!dialogBloqueio?.bloqueada && (
            <div className="flex flex-col gap-2 py-2">
              <Label htmlFor="motivo-fraude-select" className="text-xs">
                Motivo do bloqueio preventivo
              </Label>
              <select
                id="motivo-fraude-select"
                value={motivoBloqueio}
                onChange={(e) => setMotivoBloqueio(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs outline-none"
              >
                {MOTIVOS_FRAUDE.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={processandoBloqueio}>Cancelar</AlertDialogCancel>
            <Button
              id="confirmar-bloqueio-fraude-btn"
              variant={dialogBloqueio?.bloqueada ? "default" : "destructive"}
              disabled={processandoBloqueio}
              onClick={handleConfirmarBloqueio}
            >
              {processandoBloqueio ? (
                <Loader2 className="size-4 animate-spin" />
              ) : dialogBloqueio?.bloqueada ? (
                "Confirmar desbloqueio"
              ) : (
                "Confirmar bloqueio por fraude"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
