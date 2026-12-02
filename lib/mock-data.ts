// Fallback inicial de usuário para SSR antes da sincronização com a API (GET /usuarios)
export const usuarioMock = {
  id: 1,
  nome: "Maria da Silva",
  cpf: "12345678900",
  email: "maria@email.com",
  telefone: "85988888888",
}

export type Usuario = typeof usuarioMock

// Limite por transação PIX definido na API (TransacaoController.LIMITE_PIX / TransacaoService.LIMITE_TRANSFERENCIA)
export const LIMITE_POR_PIX = 10000
