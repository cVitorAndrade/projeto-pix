"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatBRL, formatDataHora } from "@/lib/format"
import { maskTelefone } from "@/lib/validation"
import { apiContas, apiPix, sincronizarSessaoComApi, useUsuarioAtivo } from "@/lib/api"
import type { Conta, Transacao } from "@/lib/types"

const cardClass = "rounded-xl border bg-card p-6 text-card-foreground shadow-xs sm:p-8"

type CategoriaNotificacao = "RECEBIDO" | "ENVIADO" | "ESTORNO" | "SEGURANCA"
type CanalNotificacao = "APP" | "EMAIL" | "SMS"

export type ItemNotificacao = {
  id: string
  transacaoId?: number
  categoria: CategoriaNotificacao
  titulo: string
  // Mensagem no formato de Notificacao.java (notificarUsuario / notificarEstorno)
  mensagem: string
  valor?: number
  dataHora: string
  canais: CanalNotificacao[]
}

type FiltroCentral = "TODAS" | "NAO_LIDAS" | "RECEBIDO" | "ENVIADO" | "ESTORNO"

const configCategoria: Record<
  CategoriaNotificacao,
  {
    label: string
    corIcone: string
    corBadge: string
  }
> = {
  RECEBIDO: {
    label: "PIX Recebido",
    corIcone: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400",
    corBadge: "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  },
  ENVIADO: {
    label: "PIX Enviado",
    corIcone: "bg-rose-500/20 text-rose-600 dark:text-rose-400",
    corBadge: "border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-400",
  },
  ESTORNO: {
    label: "Estorno PIX",
    corIcone: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-400",
    corBadge: "border-indigo-500/30 bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
  },
  SEGURANCA: {
    label: "Segurança",
    corIcone: "bg-destructive/10 text-destructive",
    corBadge: "border-red-500/30 bg-red-500/15 text-destructive",
  },
}

export function NotificacoesManager() {
  const usuarioAtivo = useUsuarioAtivo()
  const [contas, setContas] = useState<Conta[]>([])
  const [transacoes, setTransacoes] = useState<Transacao[]>([])
  const [carregando, setCarregando] = useState(true)
  const [lidasIds, setLidasIds] = useState<Set<string>>(new Set())
  const [ocultasIds, setOcultasIds] = useState<Set<string>>(new Set())
  const [filtro, setFiltro] = useState<FiltroCentral>("TODAS")

  // Habilitar Notificação por SMS ou Email
  const [preferenciasSalvas, setPreferenciasSalvas] = useState({
    emailAtivo: true,
    smsAtivo: true,
    avisarRecebidos: true,
    avisarEnviados: true,
    avisarEstornos: true,
    avisarSeguranca: true,
  })
  const [preferencias, setPreferencias] = useState(preferenciasSalvas)
  const [avisoPref, setAvisoPref] = useState<string | null>(null)

  const [agoraISO, setAgoraISO] = useState("2026-11-24T12:00:00")

  useEffect(() => {
    let ativo = true
    ;(async () => {
      try {
        const u = await sincronizarSessaoComApi()
        if (!ativo) return
        setAgoraISO(new Date().toISOString().slice(0, 19))
        const [contasApi, transacoesApi] = await Promise.all([
          apiContas.listar(u.id),
          apiPix.listarTransacoes({ usuarioId: u.id }),
        ])
        if (!ativo) return
        setContas(contasApi)
        setTransacoes(transacoesApi)
      } catch {
        /* mantém vazio se offline */
      } finally {
        if (ativo) setCarregando(false)
      }
    })()
    return () => {
      ativo = false
    }
  }, [usuarioAtivo.id])

  const canaisAtivos: CanalNotificacao[] = useMemo(() => {
    const lista: CanalNotificacao[] = ["APP"]
    if (preferenciasSalvas.emailAtivo) lista.push("EMAIL")
    if (preferenciasSalvas.smsAtivo) lista.push("SMS")
    return lista
  }, [preferenciasSalvas.emailAtivo, preferenciasSalvas.smsAtivo])

  // Gera as notificações reais a partir das transações e estado das contas na API (mesmo formato de Notificacao.java)
  const notificacoes = useMemo(() => {
    const minhasContas = new Set(contas.map((c) => c.numeroConta))
    const itens: (ItemNotificacao & { lida: boolean })[] = []

    const ordenadas = [...transacoes].sort((a, b) => b.dataHora.localeCompare(a.dataHora))
    for (const t of ordenadas) {
      const idNotif = `tx-${t.id}-${t.status}`
      if (ocultasIds.has(idNotif)) continue

      const ehOrigem = minhasContas.has(t.contaOrigem)
      const valorFmt = t.valor.toFixed(2).replace(".", ",")

      if (t.status === "ESTORNADA") {
        if (!preferenciasSalvas.avisarEstornos) continue
        itens.push({
          id: idNotif,
          transacaoId: t.id,
          categoria: "ESTORNO",
          titulo: "PIX estornado e valor devolvido",
          mensagem: ehOrigem
            ? `PIX ESTORNADO: Olá ${usuarioAtivo.nome}! O PIX enviado de R$ ${valorFmt} foi estornado. ID: ${t.id}.`
            : `PIX ESTORNADO: Olá ${usuarioAtivo.nome}! O PIX recebido de R$ ${valorFmt} foi estornado. ID: ${t.id}.`,
          valor: t.valor,
          dataHora: t.dataHora,
          canais: canaisAtivos,
          lida: lidasIds.has(idNotif),
        })
      } else if (ehOrigem) {
        if (!preferenciasSalvas.avisarEnviados) continue
        itens.push({
          id: idNotif,
          transacaoId: t.id,
          categoria: "ENVIADO",
          titulo: "PIX enviado com sucesso",
          mensagem: `PIX ENVIADO: Olá ${usuarioAtivo.nome}! Você enviou R$ ${valorFmt}. Status: ${t.status}. ID: ${t.id}.`,
          valor: t.valor,
          dataHora: t.dataHora,
          canais: canaisAtivos,
          lida: lidasIds.has(idNotif),
        })
      } else {
        if (!preferenciasSalvas.avisarRecebidos) continue
        itens.push({
          id: idNotif,
          transacaoId: t.id,
          categoria: "RECEBIDO",
          titulo: "Você recebeu um PIX!",
          mensagem: `PIX RECEBIDO: Olá ${usuarioAtivo.nome}! Você recebeu R$ ${valorFmt}. Status: ${t.status}. ID: ${t.id}.`,
          valor: t.valor,
          dataHora: t.dataHora,
          canais: canaisAtivos,
          lida: lidasIds.has(idNotif),
        })
      }
    }

    if (preferenciasSalvas.avisarSeguranca) {
      for (const c of contas) {
        if (c.bloqueada) {
          const idNotif = `conta-bloq-${c.numeroConta}`
          if (!ocultasIds.has(idNotif)) {
            itens.push({
              id: idNotif,
              categoria: "SEGURANCA",
              titulo: `Conta ${c.numeroConta} bloqueada preventivamente`,
              mensagem: `ALERTA DE SEGURANÇA: A conta ${c.numeroConta} encontra-se bloqueada por segurança.`,
              dataHora: agoraISO,
              canais: canaisAtivos,
              lida: lidasIds.has(idNotif),
            })
          }
        }
        for (const k of c.chavesPix) {
          if (k.suspensa) {
            const idNotif = `chave-susp-${k.valor}`
            if (!ocultasIds.has(idNotif)) {
              itens.push({
                id: idNotif,
                categoria: "SEGURANCA",
                titulo: "Chave PIX suspensa",
                mensagem: `ALERTA DE SEGURANÇA: A chave ${k.valor} da conta ${c.numeroConta} encontra-se suspensa.`,
                dataHora: agoraISO,
                canais: canaisAtivos,
                lida: lidasIds.has(idNotif),
              })
            }
          }
        }
      }
    }

    return itens
  }, [transacoes, contas, usuarioAtivo.nome, canaisAtivos, preferenciasSalvas, lidasIds, ocultasIds, agoraISO])

  const houveAlteracaoPref = useMemo(() => {
    return (
      preferencias.emailAtivo !== preferenciasSalvas.emailAtivo ||
      preferencias.smsAtivo !== preferenciasSalvas.smsAtivo ||
      preferencias.avisarRecebidos !== preferenciasSalvas.avisarRecebidos ||
      preferencias.avisarEnviados !== preferenciasSalvas.avisarEnviados ||
      preferencias.avisarEstornos !== preferenciasSalvas.avisarEstornos ||
      preferencias.avisarSeguranca !== preferenciasSalvas.avisarSeguranca
    )
  }, [preferencias, preferenciasSalvas])

  const qtdNaoLidas = useMemo(
    () => notificacoes.filter((n) => !n.lida).length,
    [notificacoes]
  )

  const notificacoesFiltradas = useMemo(() => {
    return notificacoes.filter((n) => {
      if (filtro === "NAO_LIDAS") return !n.lida
      if (filtro === "RECEBIDO") return n.categoria === "RECEBIDO"
      if (filtro === "ENVIADO") return n.categoria === "ENVIADO"
      if (filtro === "ESTORNO") return n.categoria === "ESTORNO"
      return true
    })
  }, [notificacoes, filtro])

  function marcarComoLida(id: string) {
    setLidasIds((atual) => new Set(atual).add(id))
  }

  function marcarTodasComoLidas() {
    setLidasIds(new Set(notificacoes.map((n) => n.id)))
  }

  function removerNotificacao(id: string) {
    setOcultasIds((atual) => new Set(atual).add(id))
  }

  function salvarPreferencias(e: React.FormEvent) {
    e.preventDefault()
    setPreferenciasSalvas(preferencias)

    const canais = [
      preferencias.emailAtivo ? "E-mail" : null,
      preferencias.smsAtivo ? "SMS" : null,
    ].filter(Boolean)

    setAvisoPref(
      canais.length > 0
        ? `Preferências salvas! Alertas ativos via ${canais.join(" e ")}.`
        : "Preferências salvas! As notificações externas por SMS e E-mail foram desativadas."
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Notificações</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhe os alertas de transações PIX enviadas, recebidas e estornadas na API e configure o envio por SMS ou e-mail.
          </p>
        </div>

        <Button
          id="marcar-todas-lidas-btn"
          type="button"
          disabled={qtdNaoLidas === 0}
          onClick={marcarTodasComoLidas}
          className="h-10 bg-primary px-4 text-primary-foreground hover:bg-primary/90"
        >
          <CheckCheck className="size-4" /> Marcar todas como lidas
        </Button>
      </div>

      {/* Cards de resumo rápido */}
      <section aria-label="Resumo das notificações" className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <BellRing className="size-3.5 text-primary" /> Não lidas
          </p>
          <p id="qtd-nao-lidas" className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
            {qtdNaoLidas} {qtdNaoLidas === 1 ? "nova notificação" : "novas notificações"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            De {notificacoes.length} alertas gerados pelas suas transações
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Mail className="size-3.5 text-emerald-700 dark:text-emerald-400" /> Notificação por E-mail
          </p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            {preferenciasSalvas.emailAtivo ? (
              <span className="text-emerald-700 dark:text-emerald-400">Habilitada</span>
            ) : (
              <span className="text-muted-foreground">Desativada</span>
            )}
          </p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{usuarioAtivo.email}</p>
        </div>

        <div className="rounded-xl border bg-card p-5 text-card-foreground shadow-xs">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MessageSquare className="size-3.5 text-amber-700 dark:text-amber-400" /> Notificação por SMS
          </p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            {preferenciasSalvas.smsAtivo ? (
              <span className="text-emerald-700 dark:text-emerald-400">Habilitada</span>
            ) : (
              <span className="text-muted-foreground">Desativada</span>
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{maskTelefone(usuarioAtivo.telefone)}</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Coluna Esquerda: Central de Notificações */}
        <section aria-labelledby="central-notificacoes-titulo" className={`${cardClass} flex flex-col gap-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <h2 id="central-notificacoes-titulo" className="flex items-center gap-2 text-lg font-semibold">
              <Bell className="size-5 text-primary" /> Histórico de alertas
            </h2>

            <div
              role="group"
              aria-label="Filtrar notificações"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: "TODAS", label: "Todas" },
                  { id: "NAO_LIDAS", label: `Não lidas (${qtdNaoLidas})` },
                  { id: "RECEBIDO", label: "Recebidos" },
                  { id: "ENVIADO", label: "Enviados" },
                  { id: "ESTORNO", label: "Estornos" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={filtro === f.id}
                  onClick={() => setFiltro(f.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    filtro === f.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-muted/50 text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {carregando ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando notificações da API...
            </div>
          ) : notificacoesFiltradas.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-muted/30 py-16 text-center">
              <BellOff className="size-10 text-muted-foreground" />
              <h3 className="text-base font-semibold">Nenhuma notificação encontrada</h3>
              <p className="max-w-xs text-sm text-muted-foreground">
                Quando ocorrerem transferências ou estornos PIX nas suas contas, os alertas aparecerão aqui automaticamente.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {notificacoesFiltradas.map((n) => {
                const cfg = configCategoria[n.categoria]
                return (
                  <li
                    key={n.id}
                    className={`flex flex-col gap-3 rounded-2xl border p-4 transition-colors ${
                      n.lida
                        ? "border-border bg-muted/40"
                        : "border-primary/40 bg-primary/5"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl ${cfg.corIcone}`}
                        >
                          {n.categoria === "RECEBIDO" ? (
                            <ArrowDownLeft className="size-5" />
                          ) : n.categoria === "ENVIADO" ? (
                            <ArrowUpRight className="size-5" />
                          ) : n.categoria === "ESTORNO" ? (
                            <RotateCcw className="size-5" />
                          ) : (
                            <ShieldAlert className="size-5" />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {!n.lida && (
                              <span
                                aria-label="Não lida"
                                className="size-2 rounded-full bg-teal-300"
                              />
                            )}
                            <span className="text-sm font-semibold text-foreground">{n.titulo}</span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${cfg.corBadge}`}
                            >
                              {cfg.label}
                            </span>
                          </div>

                          <p className="mt-1 text-xs leading-relaxed text-foreground">
                            {n.mensagem}
                          </p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <span>{formatDataHora(n.dataHora)}</span>
                            <span>·</span>
                            <span>Enviada via:</span>
                            {n.canais.map((c) => (
                              <span
                                key={c}
                                className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {n.valor !== undefined && (
                        <span className="shrink-0 text-sm font-bold text-primary">
                          {formatBRL(n.valor)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-2.5">
                      {n.transacaoId && (
                        <Button
                          render={<Link href={`/transacoes/${n.transacaoId}`} />}
                          nativeButton={false}
                          variant="ghost"
                          size="sm"
                          className="mr-auto h-7 px-2 text-xs text-primary hover:text-foreground"
                        >
                          <ExternalLink className="size-3.5" /> Ver transação #{n.transacaoId}
                        </Button>
                      )}
                      {!n.lida && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => marcarComoLida(n.id)}
                          className="h-7 px-2.5 text-xs text-foreground"
                        >
                          <Check className="size-3.5" /> Marcar como lida
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Excluir notificação ${n.titulo}`}
                        onClick={() => removerNotificacao(n.id)}
                        className="h-7 px-2 text-xs text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Coluna Direita: Preferências de SMS e E-mail */}
        <section aria-labelledby="pref-notificacoes-titulo" className={`${cardClass} flex flex-col gap-5 self-start`}>
          <div>
            <h2 id="pref-notificacoes-titulo" className="flex items-center gap-2 text-lg font-semibold">
              <BellRing className="size-5 text-primary" /> Preferências de envio
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Habilite ou desabilite o recebimento de avisos de transações PIX por SMS e E-mail.
            </p>
          </div>

          <form onSubmit={salvarPreferencias} className="flex flex-col gap-5">
            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Canais de comunicação
              </span>

              <CanalSwitchCard
                id="switch-email"
                icone={<Mail className="size-5 text-primary" />}
                titulo="Notificações por E-mail"
                subtitulo={`Enviar comprovantes e avisos para ${usuarioAtivo.email}`}
                ativo={preferencias.emailAtivo}
                onToggle={(v) => {
                  setPreferencias((p) => ({ ...p, emailAtivo: v }))
                  setAvisoPref(null)
                }}
              />

              <CanalSwitchCard
                id="switch-sms"
                icone={<MessageSquare className="size-5 text-amber-700 dark:text-amber-400" />}
                titulo="Notificações por SMS"
                subtitulo={`Enviar alertas rápidos via torpedo para ${maskTelefone(usuarioAtivo.telefone)}`}
                ativo={preferencias.smsAtivo}
                onToggle={(v) => {
                  setPreferencias((p) => ({ ...p, smsAtivo: v }))
                  setAvisoPref(null)
                }}
              />
            </div>

            <fieldset className="flex flex-col gap-2.5 border-t border-border pt-4">
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Eventos que disparam alertas
              </legend>

              <EventoCheckbox
                id="evt-recebidos"
                label="PIX recebidos na conta"
                descricao="Avisa assim que um valor entra em qualquer conta sua."
                checked={preferencias.avisarRecebidos}
                onChange={(v) => {
                  setPreferencias((p) => ({ ...p, avisarRecebidos: v }))
                  setAvisoPref(null)
                }}
              />

              <EventoCheckbox
                id="evt-enviados"
                label="PIX enviados"
                descricao="Confirma transferências PIX concluídas."
                checked={preferencias.avisarEnviados}
                onChange={(v) => {
                  setPreferencias((p) => ({ ...p, avisarEnviados: v }))
                  setAvisoPref(null)
                }}
              />

              <EventoCheckbox
                id="evt-estornos"
                label="Estornos e devoluções"
                descricao="Notifica quando uma transação enviada ou recebida é estornada."
                checked={preferencias.avisarEstornos}
                onChange={(v) => {
                  setPreferencias((p) => ({ ...p, avisarEstornos: v }))
                  setAvisoPref(null)
                }}
              />

              <EventoCheckbox
                id="evt-seguranca"
                label="Alertas de segurança"
                descricao="Avisos sobre suspensão de chaves PIX e bloqueio preventivo de conta."
                checked={preferencias.avisarSeguranca}
                onChange={(v) => {
                  setPreferencias((p) => ({ ...p, avisarSeguranca: v }))
                  setAvisoPref(null)
                }}
              />
            </fieldset>

            {avisoPref && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-400"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> {avisoPref}
              </p>
            )}

            <Button
              id="salvar-preferencias-btn"
              type="submit"
              disabled={!houveAlteracaoPref}
              className="h-11 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Salvar preferências de notificação
            </Button>
          </form>
        </section>
      </div>
    </>
  )
}

function CanalSwitchCard({
  id,
  icone,
  titulo,
  subtitulo,
  ativo,
  onToggle,
}: {
  id: string
  icone: React.ReactNode
  titulo: string
  subtitulo: string
  ativo: boolean
  onToggle: (novo: boolean) => void
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${
        ativo
          ? "border-primary bg-primary/5"
          : "border-border bg-muted/40"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          {icone}
        </span>
        <div>
          <label htmlFor={id} className="cursor-pointer text-sm font-semibold text-foreground">
            {titulo}
          </label>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitulo}</p>
        </div>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={ativo}
        onClick={() => onToggle(!ativo)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:outline-none ${
          ativo ? "bg-emerald-400" : "bg-slate-700"
        }`}
      >
        <span
          className={`inline-block size-4 transform rounded-full bg-slate-950 transition-transform ${
            ativo ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  )
}

function EventoCheckbox({
  id,
  label,
  descricao,
  checked,
  onChange,
}: {
  id: string
  label: string
  descricao: string
  checked: boolean
  onChange: (novo: boolean) => void
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/40 p-3 transition-colors hover:bg-muted/40"
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 rounded border-white/20 accent-teal-400"
      />
      <div>
        <span className="text-xs font-semibold text-foreground">{label}</span>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{descricao}</p>
      </div>
    </label>
  )
}
