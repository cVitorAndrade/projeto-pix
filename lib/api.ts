import * as React from "react"
import type { ChavePix, Conta, Transacao } from "@/lib/types"
import { usuarioMock, type Usuario } from "@/lib/mock-data"
import { onlyDigits } from "@/lib/validation"

const BASE = "/api-pix"
const STORAGE_USER_KEY = "projeto-pix-usuario-ativo"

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  })

  if (res.status === 204) {
    return undefined as T
  }

  const texto = await res.text()
  const dados = texto ? JSON.parse(texto) : null

  if (!res.ok) {
    throw new ErroApi(
      dados?.status ?? res.status,
      dados?.erro ?? "ERRO_API",
      dados?.mensagem ?? `Erro HTTP ${res.status}`,
      dados?.correlationId
    )
  }

  return dados as T
}

// ==================== SESSÃO DO USUÁRIO LOGADO ====================

const userListeners = new Set<() => void>()
let cachedRaw: string | null = null
let cachedUser: Usuario = usuarioMock

export function getUsuarioSessao(): Usuario {
  if (typeof window === "undefined") return usuarioMock
  try {
    const salvo = localStorage.getItem(STORAGE_USER_KEY)
    if (salvo !== cachedRaw) {
      cachedRaw = salvo
      cachedUser = salvo ? (JSON.parse(salvo) as Usuario) : usuarioMock
    }
    return cachedUser
  } catch {
    return usuarioMock
  }
}

function getServerSnapshot(): Usuario {
  return usuarioMock
}

export function setUsuarioSessao(u: Usuario) {
  if (typeof window === "undefined") return
  const raw = JSON.stringify(u)
  cachedRaw = raw
  cachedUser = u
  localStorage.setItem(STORAGE_USER_KEY, raw)
  userListeners.forEach((l) => l())
}

export function limparUsuarioSessao() {
  if (typeof window === "undefined") return
  cachedRaw = null
  cachedUser = usuarioMock
  localStorage.removeItem(STORAGE_USER_KEY)
  userListeners.forEach((l) => l())
}

export function subscribeUsuarioSessao(cb: () => void) {
  userListeners.add(cb)
  return () => {
    userListeners.delete(cb)
  }
}

export function useUsuarioAtivo(): Usuario {
  return React.useSyncExternalStore(
    subscribeUsuarioSessao,
    getUsuarioSessao,
    getServerSnapshot
  )
}

// ==================== SINCRONIZAÇÃO COM A API ====================

let seedPromise: Promise<Usuario> | null = null

export async function sincronizarSessaoComApi(): Promise<Usuario> {
  if (seedPromise) return seedPromise

  seedPromise = (async () => {
    try {
      const todos = await apiUsuarios.listar()
      const temSalvoNoStorage =
        typeof window !== "undefined" && localStorage.getItem(STORAGE_USER_KEY) !== null
      const sessaoAtual = getUsuarioSessao()

      // Se já existe um usuário logado no localStorage, procura ele na API pelo CPF ou ID
      if (temSalvoNoStorage) {
        const existente =
          todos.find((u) => u.cpf === onlyDigits(sessaoAtual.cpf)) ??
          todos.find((u) => u.id === sessaoAtual.id)

        if (existente) {
          setUsuarioSessao(existente)
          return existente
        }

        // Se a API reiniciou mas o usuário estava logado no front, recria ele na API
        const recriado = await apiUsuarios.criar({
          nome: sessaoAtual.nome,
          cpf: sessaoAtual.cpf,
          email: sessaoAtual.email,
          telefone: sessaoAtual.telefone,
        })
        setUsuarioSessao(recriado)
        return recriado
      }

      // Se não há ninguém logado e a API está vazia, cria dados de demonstração iniciais
      if (todos.length === 0) {
        const maria = await apiUsuarios.criar({
          nome: "Maria da Silva",
          cpf: "12345678900",
          email: "maria@email.com",
          telefone: "85988888888",
        })
        const joao = await apiUsuarios.criar({
          nome: "João Pereira",
          cpf: "98765432100",
          email: "joao@email.com",
          telefone: "85911112222",
        })

        await apiContas.criar({ numeroConta: "12345-6", usuarioId: maria.id })
        await apiContas.depositar("12345-6", 2847.9)
        await apiChaves.associar("12345-6", { tipo: "CPF", valor: "12345678900" })
        await apiChaves.associar("12345-6", { tipo: "EMAIL", valor: "maria@email.com" })

        await apiContas.criar({ numeroConta: "98765-0", usuarioId: joao.id })
        await apiContas.depositar("98765-0", 1500)
        await apiChaves.associar("98765-0", { tipo: "EMAIL", valor: "joao@email.com" })
        await apiChaves.associar("98765-0", { tipo: "CPF", valor: "98765432100" })

        setUsuarioSessao(maria)
        return maria
      }

      setUsuarioSessao(todos[0])
      return todos[0]
    } finally {
      seedPromise = null
    }
  })()

  return seedPromise
}

// ==================== ENDPOINTS DE USUÁRIOS ====================

export const apiUsuarios = {
  listar: () => request<Usuario[]>("/usuarios"),

  buscar: (id: number) => request<Usuario>(`/usuarios/${id}`),

  login: async (dados: { login: string; senha: string }) => {
    try {
      return await request<Usuario>("/login", {
        method: "POST",
        body: JSON.stringify({
          login: dados.login.trim(),
          senha: dados.senha,
        }),
      })
    } catch (err) {
      // Compatibilidade caso a API em execução ainda não tenha sido reiniciada com a rota POST /login
      if (err instanceof ErroApi && err.status === 404) {
        const usuarios = await request<Usuario[]>("/usuarios")
        const id = dados.login.trim()
        const digitos = onlyDigits(id)
        const encontrado = usuarios.find(
          (u) =>
            u.email.toLowerCase() === id.toLowerCase() ||
            (digitos.length === 11 && u.cpf === digitos)
        )
        if (!encontrado) {
          throw new ErroApi(
            401,
            "CREDENCIAIS_INVALIDAS",
            "CPF/e-mail ou senha inválidos."
          )
        }
        return encontrado
      }
      throw err
    }
  },

  criar: async (dados: {
    nome: string
    cpf: string
    email: string
    telefone: string
    senha?: string
  }) => {
    const baseBody = {
      nome: dados.nome.trim(),
      cpf: onlyDigits(dados.cpf),
      email: dados.email.trim(),
      telefone: onlyDigits(dados.telefone),
    }
    try {
      return await request<Usuario>("/usuarios", {
        method: "POST",
        body: JSON.stringify(
          dados.senha ? { ...baseBody, senha: dados.senha } : baseBody
        ),
      })
    } catch (err) {
      // Compatibilidade caso a API em execução ainda esteja com a versão antiga do UsuarioRequest (sem campo senha)
      if (err instanceof ErroApi && err.status === 500 && dados.senha) {
        return await request<Usuario>("/usuarios", {
          method: "POST",
          body: JSON.stringify(baseBody),
        })
      }
      throw err
    }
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
