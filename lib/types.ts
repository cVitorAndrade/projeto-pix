// Tipos espelhando as respostas da API (branch feat-api-rest)

export type ChavePix = { valor: string; tipo: string; suspensa: boolean }

export type Conta = {
  numeroConta: string
  usuarioId: number
  usuarioNome: string
  saldo: number
  bloqueada: boolean
  chavesPix: ChavePix[]
}

export type StatusTransacao = "PENDENTE" | "CONCLUIDA" | "CANCELADA" | "ESTORNADA"

export type Transacao = {
  id: number
  contaOrigem: string
  contaDestino: string
  valor: number
  status: StatusTransacao
  dataHora: string // ISO-8601 (LocalDateTime)
  chaveDestino?: string
  tipoChave?: string
  destinatarioNome?: string
}

export type LoginResposta = {
  mensagem: string
  token: string
  usuarioId: number
  nome: string
}

export type LogoutResposta = {
  mensagem: string
}

export type RegistroAtividade = {
  id: number
  usuarioId: number
  tipoAtividade: string
  descricao: string
  dataHora: string | null
}
