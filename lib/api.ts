import * as React from "react"
import type {
  ChavePix,
  Conta,
  LoginResposta,
  LogoutResposta,
  RegistroAtividade,
  Transacao,
} from "@/lib/types"
import { usuarioMock, type Usuario } from "@/lib/mock-data"
import { isValidCpf, onlyDigits } from "@/lib/validation"

const BASE = "/api-pix"
const STORAGE_USER_KEY = "projeto-pix-usuario-ativo"
const STORAGE_TOKEN_KEY = "projeto-pix-auth-token"
const LEGACY_PASSWORDS_KEY = "projeto-pix-senhas-usuarios"

export type SessaoSnapshot = {
  token: string | null
  usuario: Usuario | null
}

export type MotivoEncerramentoSessao = "manual" | "expirada" | null

export class ErroApi extends Error {
  status: number
  codigo: string
  correlationId?: string

  constructor(status: number, codigo: string, mensagem: string, correlationId?: string) {
    super(mensagem)
    this.status = status
    this.codigo = codigo
    this.correlationId = correlationId
  }
}

type RequestOptions = RequestInit & {
  /** Quando false, não envia o cabeçalho Authorization mesmo que exista token salvo */
  autenticado?: boolean
  /** Token explícito para sobrescrever o token da sessão atual */
  token?: string | null
  /** Quando true, não limpa a sessão automaticamente em caso de 401 */
  ignorarExpiracao?: boolean
}

// ==================== SESSÃO E TOKEN DO USUÁRIO LOGADO ====================

const SERVER_SESSAO_SNAPSHOT: SessaoSnapshot = { token: null, usuario: null }
const sessionListeners = new Set<() => void>()
const tokensValidadosNaAba = new Set<string>()
let cachedUserRaw: string | null = null
let cachedTokenRaw: string | null = null
let cachedSessao: SessaoSnapshot = SERVER_SESSAO_SNAPSHOT
let ultimoMotivoEncerramento: MotivoEncerramentoSessao = null

export function isTokenValidadoNaAba(token: string | null): boolean {
  return Boolean(token && tokensValidadosNaAba.has(token))
}

function notificarSessao() {
  sessionListeners.forEach((listener) => listener())
}

function handleStorageEvent(e: StorageEvent) {
  if (e.key === STORAGE_USER_KEY || e.key === STORAGE_TOKEN_KEY || e.key === null) {
    notificarSessao()
  }
}

export function getSessaoSnapshot(): SessaoSnapshot {
  if (typeof window === "undefined") return SERVER_SESSAO_SNAPSHOT
  try {
    const salvoUser = localStorage.getItem(STORAGE_USER_KEY)
    const salvoToken = localStorage.getItem(STORAGE_TOKEN_KEY)

    if (salvoUser !== cachedUserRaw || salvoToken !== cachedTokenRaw) {
      let usuario: Usuario | null = null
      if (salvoUser) {
        try {
          usuario = JSON.parse(salvoUser) as Usuario
        } catch {
          usuario = null
        }
      }
      const token = salvoToken && salvoToken.trim() ? salvoToken.trim() : null
      cachedUserRaw = salvoUser
      cachedTokenRaw = salvoToken
      cachedSessao = { token, usuario }
    }

    return cachedSessao
  } catch {
    return SERVER_SESSAO_SNAPSHOT
  }
}

function getServerSessaoSnapshot(): SessaoSnapshot {
  return SERVER_SESSAO_SNAPSHOT
}

export function getTokenSessao(): string | null {
  return getSessaoSnapshot().token
}

export function getUsuarioSessaoOuNulo(): Usuario | null {
  return getSessaoSnapshot().usuario
}

export function getUsuarioSessao(): Usuario {
  return getSessaoSnapshot().usuario ?? usuarioMock
}

export function estaAutenticado(): boolean {
  const { token, usuario } = getSessaoSnapshot()
  return Boolean(token && usuario)
}

export function getUltimoMotivoEncerramento(): MotivoEncerramentoSessao {
  return ultimoMotivoEncerramento
}

export function consumirMotivoEncerramento(): MotivoEncerramentoSessao {
  const motivo = ultimoMotivoEncerramento
  ultimoMotivoEncerramento = null
  return motivo
}

export function setSessaoAutenticada(usuario: Usuario, token: string, marcarValidado = false) {
  if (typeof window === "undefined") return
  const userRaw = JSON.stringify(usuario)
  const tokenLimpo = token.trim()
  ultimoMotivoEncerramento = null
  if (marcarValidado && tokenLimpo) {
    tokensValidadosNaAba.add(tokenLimpo)
  }
  if (userRaw === cachedUserRaw && tokenLimpo === cachedTokenRaw) {
    return
  }
  cachedUserRaw = userRaw
  cachedTokenRaw = tokenLimpo
  cachedSessao = { token: tokenLimpo, usuario }
  localStorage.setItem(STORAGE_USER_KEY, userRaw)
  localStorage.setItem(STORAGE_TOKEN_KEY, tokenLimpo)
  localStorage.removeItem(LEGACY_PASSWORDS_KEY)
  notificarSessao()
}

export function setUsuarioSessao(usuario: Usuario) {
  if (typeof window === "undefined") return
  const userRaw = JSON.stringify(usuario)
  if (userRaw === cachedUserRaw) {
    return
  }
  const tokenAtual = getTokenSessao()
  cachedUserRaw = userRaw
  cachedSessao = { token: tokenAtual, usuario }
  localStorage.setItem(STORAGE_USER_KEY, userRaw)
  notificarSessao()
}

export function limparUsuarioSessao(motivo: MotivoEncerramentoSessao = "manual") {
  if (typeof window === "undefined") return
  ultimoMotivoEncerramento = motivo
  tokensValidadosNaAba.clear()
  cachedUserRaw = null
  cachedTokenRaw = null
  cachedSessao = SERVER_SESSAO_SNAPSHOT
  localStorage.removeItem(STORAGE_USER_KEY)
  localStorage.removeItem(STORAGE_TOKEN_KEY)
  localStorage.removeItem(LEGACY_PASSWORDS_KEY)
  notificarSessao()
}

export function subscribeUsuarioSessao(cb: () => void) {
  if (typeof window !== "undefined" && sessionListeners.size === 0) {
    window.addEventListener("storage", handleStorageEvent)
  }
  sessionListeners.add(cb)
  return () => {
    sessionListeners.delete(cb)
    if (typeof window !== "undefined" && sessionListeners.size === 0) {
      window.removeEventListener("storage", handleStorageEvent)
    }
  }
}

export function useSessao(): SessaoSnapshot {
  return React.useSyncExternalStore(
    subscribeUsuarioSessao,
    getSessaoSnapshot,
    getServerSessaoSnapshot
  )
}

export function useUsuarioAtivo(): Usuario {
  const { usuario } = useSessao()
  return usuario ?? usuarioMock
}

// ==================== CLIENTE HTTP ====================

async function request<T>(path: string, init?: RequestOptions): Promise<T> {
  const { autenticado = true, token: tokenExplicito, ignorarExpiracao = false, ...fetchInit } =
    init ?? {}

  const token =
    autenticado === false
      ? null
      : tokenExplicito !== undefined
        ? tokenExplicito
        : getTokenSessao()

  const headers = new Headers(fetchInit.headers)
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  const res = await fetch(`${BASE}${path}`, {
    ...fetchInit,
    headers,
    cache: "no-store",
  })

  if (res.status === 204) {
    return undefined as T
  }

  const texto = await res.text()
  let dados: Record<string, unknown> | null = null
  if (texto) {
    try {
      dados = JSON.parse(texto) as Record<string, unknown>
    } catch {
      dados = null
    }
  }

  if (!res.ok) {
    const status = typeof dados?.status === "number" ? dados.status : res.status
    const codigo = typeof dados?.erro === "string" ? dados.erro : "ERRO_API"
    const mensagem =
      typeof dados?.mensagem === "string" ? dados.mensagem : `Erro HTTP ${res.status}`
    const correlationId =
      typeof dados?.correlationId === "string" ? dados.correlationId : undefined

    if (
      status === 401 &&
      Boolean(token) &&
      !ignorarExpiracao &&
      (codigo === "TOKEN_INVALIDO" || codigo === "TOKEN_AUSENTE")
    ) {
      limparUsuarioSessao("expirada")
    }

    throw new ErroApi(status, codigo, mensagem, correlationId)
  }

  return dados as T
}

// ==================== AUTENTICAÇÃO E SESSÃO (AuthController / HistoricoController) ====================

export type ValidacaoSessaoResultado =
  | { status: "autenticado"; usuario: Usuario }
  | { status: "nao_autenticado" }
  | { status: "sessao_expirada" }
  | { status: "erro_rede"; usuario: Usuario }

let validacaoEmAndamento: {
  token: string
  promise: Promise<ValidacaoSessaoResultado>
} | null = null

export const apiAuth = {
  login: async (dados: { cpfOuEmail: string; senha: string }) => {
    const bruto = dados.cpfOuEmail.trim()
    // Na API, UsuarioService.buscarPorCpfOuEmail compara CPF exato (11 dígitos sem máscara)
    const cpfOuEmail = !bruto.includes("@") && isValidCpf(bruto) ? onlyDigits(bruto) : bruto

    const resposta = await request<LoginResposta>("/login", {
      method: "POST",
      autenticado: false,
      ignorarExpiracao: true,
      body: JSON.stringify({
        cpfOuEmail,
        senha: dados.senha,
      }),
    })

    const usuario = await request<Usuario>(`/usuarios/${resposta.usuarioId}`, {
      token: resposta.token,
      ignorarExpiracao: true,
    })

    setSessaoAutenticada(usuario, resposta.token, true)

    return {
      usuario,
      token: resposta.token,
      mensagem: resposta.mensagem,
    }
  },

  logout: async () => {
    const token = getTokenSessao()
    try {
      if (token) {
        await request<LogoutResposta>("/logout", {
          method: "POST",
          token,
          ignorarExpiracao: true,
        })
      }
    } catch {
      // Mesmo que o token já tenha expirado ou a API esteja offline, encerra a sessão local
    } finally {
      limparUsuarioSessao("manual")
    }
  },

  validarSessao: async (): Promise<ValidacaoSessaoResultado> => {
    const { token, usuario } = getSessaoSnapshot()
    if (!token || !usuario) {
      return { status: "nao_autenticado" }
    }

    if (tokensValidadosNaAba.has(token)) {
      return { status: "autenticado", usuario }
    }

    if (validacaoEmAndamento?.token === token) {
      return validacaoEmAndamento.promise
    }

    const promise: Promise<ValidacaoSessaoResultado> = (async () => {
      try {
        // GET /historico valida o Bearer token no TokenService; GET /usuarios/{id} atualiza o perfil ativo
        const [, atualizado] = await Promise.all([
          request<RegistroAtividade[]>("/historico", {
            token,
            ignorarExpiracao: true,
          }),
          request<Usuario>(`/usuarios/${usuario.id}`, {
            token,
            ignorarExpiracao: true,
          }),
        ])

        setSessaoAutenticada(atualizado, token, true)
        return { status: "autenticado", usuario: atualizado }
      } catch (err) {
        if (err instanceof ErroApi && (err.status === 401 || err.status === 404)) {
          limparUsuarioSessao("expirada")
          return { status: "sessao_expirada" }
        }
        tokensValidadosNaAba.add(token)
        return { status: "erro_rede", usuario }
      } finally {
        if (validacaoEmAndamento?.token === token) {
          validacaoEmAndamento = null
        }
      }
    })()

    validacaoEmAndamento = { token, promise }
    return promise
  },
}

// ==================== SINCRONIZAÇÃO COM A API ====================

let syncPromise: Promise<Usuario> | null = null

export async function sincronizarSessaoComApi(): Promise<Usuario> {
  if (syncPromise) return syncPromise

  syncPromise = (async () => {
    try {
      const { token, usuario } = getSessaoSnapshot()
      if (!token || !usuario) {
        throw new ErroApi(401, "NAO_AUTENTICADO", "Faça login para continuar.")
      }

      const atualizado = await apiUsuarios.buscar(usuario.id)
      setUsuarioSessao(atualizado)
      return atualizado
    } catch (err) {
      if (err instanceof ErroApi && err.status === 404) {
        limparUsuarioSessao("expirada")
        throw new ErroApi(401, "SESSAO_EXPIRADA", "Sua sessão expirou. Faça login novamente.")
      }
      throw err
    } finally {
      syncPromise = null
    }
  })()

  return syncPromise
}

// ==================== HISTÓRICO DE ATIVIDADES (HistoricoController) ====================

export const apiHistorico = {
  consultar: (tipo?: string) => {
    const sufixo = tipo ? `?tipo=${encodeURIComponent(tipo)}` : ""
    return request<RegistroAtividade[]>(`/historico${sufixo}`)
  },
}

// ==================== ENDPOINTS DE USUÁRIOS ====================

export const apiUsuarios = {
  listar: () => request<Usuario[]>("/usuarios"),

  buscar: (id: number) => request<Usuario>(`/usuarios/${id}`),

  criar: async (dados: {
    nome: string
    cpf: string
    email: string
    telefone: string
    senha?: string
  }): Promise<{ usuario: Usuario; senhaIgnoradaPelaApi: boolean }> => {
    const baseBody = {
      nome: dados.nome.trim(),
      cpf: onlyDigits(dados.cpf),
      email: dados.email.trim(),
      telefone: onlyDigits(dados.telefone),
    }

    let usuario: Usuario
    let senhaIgnoradaPelaApi = false

    try {
      usuario = await request<Usuario>("/usuarios", {
        method: "POST",
        autenticado: false,
        ignorarExpiracao: true,
        body: JSON.stringify(dados.senha ? { ...baseBody, senha: dados.senha } : baseBody),
      })
    } catch (err) {
      // Compatibilidade: em dev, UsuarioController.UsuarioRequest ainda não aceita o campo senha
      const erroCampoDesconhecido =
        err instanceof ErroApi &&
        Boolean(dados.senha) &&
        (err.status === 500 || (err.status === 400 && err.codigo === "REQUISICAO_INVALIDA"))

      if (erroCampoDesconhecido) {
        senhaIgnoradaPelaApi = true
        usuario = await request<Usuario>("/usuarios", {
          method: "POST",
          autenticado: false,
          ignorarExpiracao: true,
          body: JSON.stringify(baseBody),
        })
      } else {
        throw err
      }
    }

    return { usuario, senhaIgnoradaPelaApi }
  },

  atualizar: (id: number, dados: { nome: string; email: string; telefone: string }) =>
    request<Usuario>(`/usuarios/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        nome: dados.nome.trim(),
        email: dados.email.trim(),
        telefone: onlyDigits(dados.telefone),
      }),
    }),

  remover: (id: number) =>
    request<void>(`/usuarios/${id}`, {
      method: "DELETE",
    }),
}

// ==================== ENDPOINTS DE CONTAS ====================

export const apiContas = {
  listar: (usuarioId?: number) =>
    request<Conta[]>(usuarioId !== undefined ? `/contas?usuarioId=${usuarioId}` : "/contas"),

  buscar: (numero: string) => request<Conta>(`/contas/${encodeURIComponent(numero)}`),

  criar: (dados: { numeroConta: string; usuarioId: number }) =>
    request<Conta>("/contas", {
      method: "POST",
      body: JSON.stringify(dados),
    }),

  atualizar: (
    numeroAtual: string,
    dados: { numeroConta?: string; usuarioId?: number }
  ) =>
    request<Conta>(`/contas/${encodeURIComponent(numeroAtual)}`, {
      method: "PUT",
      body: JSON.stringify(dados),
    }),

  remover: (numero: string) =>
    request<void>(`/contas/${encodeURIComponent(numero)}`, {
      method: "DELETE",
    }),

  depositar: (numero: string, valor: number) =>
    request<Conta>(`/contas/${encodeURIComponent(numero)}/depositos`, {
      method: "POST",
      body: JSON.stringify({ valor }),
    }),

  bloquear: (numero: string) =>
    request<Conta>(`/contas/${encodeURIComponent(numero)}/bloqueio`, {
      method: "POST",
    }),

  desbloquear: (numero: string) =>
    request<Conta>(`/contas/${encodeURIComponent(numero)}/bloqueio`, {
      method: "DELETE",
    }),

  saldo: (numero: string) =>
    request<{ numeroConta: string; saldo: number; bloqueada: boolean }>(
      `/contas/${encodeURIComponent(numero)}/saldo`
    ),

  extrato: (numero: string) =>
    request<Transacao[]>(`/contas/${encodeURIComponent(numero)}/extrato`),
}

// ==================== ENDPOINTS DE CHAVES PIX ====================

export type ChaveDetalheApi = ChavePix & {
  numeroConta: string
  titular: string | null
}

export type ValidacaoChaveApi =
  | { valida: true; tipo: string; valor: string; disponivel: boolean }
  | { valida: false; tipo: string; motivo: string }

export const apiChaves = {
  gerarAleatoria: () =>
    request<{ chave: string; tipo: "ALEATORIA"; associada: boolean }>("/chaves/gerar", {
      method: "POST",
    }),

  validar: (tipo: string, valor: string) =>
    request<ValidacaoChaveApi>("/chaves/validar", {
      method: "POST",
      body: JSON.stringify({ tipo, valor }),
    }),

  associar: (numeroConta: string, dados: { tipo: string; valor: string }) =>
    request<ChaveDetalheApi>(`/contas/${encodeURIComponent(numeroConta)}/chaves`, {
      method: "POST",
      body: JSON.stringify(dados),
    }),

  listarDaConta: (numeroConta: string) =>
    request<ChaveDetalheApi[]>(`/contas/${encodeURIComponent(numeroConta)}/chaves`),

  consultar: (valor: string) =>
    request<ChaveDetalheApi>(`/chaves/${encodeURIComponent(valor)}`),

  alterar: (valorAtual: string, novoValor: string) =>
    request<ChaveDetalheApi>(`/chaves/${encodeURIComponent(valorAtual)}`, {
      method: "PUT",
      body: JSON.stringify({ novoValor }),
    }),

  remover: (valor: string) =>
    request<void>(`/chaves/${encodeURIComponent(valor)}`, {
      method: "DELETE",
    }),

  suspender: (valor: string) =>
    request<ChaveDetalheApi>(`/chaves/${encodeURIComponent(valor)}/suspensao`, {
      method: "POST",
    }),

  desbloquear: (valor: string) =>
    request<ChaveDetalheApi>(`/chaves/${encodeURIComponent(valor)}/suspensao`, {
      method: "DELETE",
    }),
}

// ==================== ENDPOINTS DE PIX E TRANSAÇÕES ====================

export const apiPix = {
  transferir: (dados: { contaOrigem: string; chaveDestino: string; valor: number }) =>
    request<{ transacao: Transacao; saldoOrigem: number }>("/pix/transferencias", {
      method: "POST",
      body: JSON.stringify(dados),
    }),

  listarTransacoes: (params?: {
    usuarioId?: number
    data?: string
    inicio?: string
    fim?: string
  }) => {
    const qs = new URLSearchParams()
    if (params?.usuarioId !== undefined) qs.set("usuarioId", String(params.usuarioId))
    if (params?.data) qs.set("data", params.data)
    if (params?.inicio) qs.set("inicio", params.inicio)
    if (params?.fim) qs.set("fim", params.fim)
    const sufixo = qs.toString() ? `?${qs.toString()}` : ""
    return request<Transacao[]>(`/transacoes${sufixo}`)
  },

  buscarTransacao: (id: number) => request<Transacao>(`/transacoes/${id}`),

  estornar: (id: number) =>
    request<Transacao>(`/transacoes/${id}/estorno`, {
      method: "POST",
    }),
}
