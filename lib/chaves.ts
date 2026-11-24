import { maskCpf, maskTelefone, onlyDigits } from "@/lib/validation"

// Regras espelhadas da API (feat-api-rest: ChaveController / PixService)

export const TIPOS = ["CPF", "CNPJ", "EMAIL", "TELEFONE", "ALEATORIA"] as const
export type TipoChave = (typeof TIPOS)[number]

export const LIMITE_CHAVES = 5

export const tipoInfo: Record<TipoChave, { label: string; placeholder: string }> = {
  CPF: { label: "CPF", placeholder: "000.000.000-00" },
  CNPJ: { label: "CNPJ", placeholder: "00.000.000/0000-00" },
  EMAIL: { label: "E-mail", placeholder: "voce@email.com" },
  TELEFONE: { label: "Telefone", placeholder: "(85) 98888-8888" },
  ALEATORIA: { label: "Aleatória", placeholder: "" },
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export type ResultadoFormato =
  | { valida: true; valor: string }
  | { valida: false; motivo: string }

// Limpa e valida o valor conforme o tipo (formato apenas); devolve a forma padronizada.
export function normalizar(tipo: TipoChave, bruto: string): ResultadoFormato {
  const texto = bruto.trim()
  if (!texto) return { valida: false, motivo: "Informe o valor da chave." }

  switch (tipo) {
    case "CPF": {
      const d = onlyDigits(texto)
      return /^\d{11}$/.test(d)
        ? { valida: true, valor: d }
        : { valida: false, motivo: "O CPF deve ter 11 dígitos." }
    }
    case "CNPJ": {
      const d = onlyDigits(texto)
      return /^\d{14}$/.test(d)
        ? { valida: true, valor: d }
        : { valida: false, motivo: "O CNPJ deve ter 14 dígitos." }
    }
    case "TELEFONE": {
      const d = onlyDigits(texto)
      return /^\d{10,11}$/.test(d)
        ? { valida: true, valor: d }
        : { valida: false, motivo: "O telefone deve ter 10 ou 11 dígitos (com DDD)." }
    }
    case "EMAIL": {
      const v = texto.toLowerCase()
      return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)
        ? { valida: true, valor: v }
        : { valida: false, motivo: "E-mail em formato inválido." }
    }
    case "ALEATORIA": {
      const v = texto.toLowerCase()
      return UUID_RE.test(v)
        ? { valida: true, valor: v }
        : { valida: false, motivo: "Chave aleatória deve ser um UUID." }
    }
  }
}

export function maskCnpj(v: string) {
  const d = onlyDigits(v).slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2")
}

// Máscara aplicada enquanto o usuário digita.
export function mascararEntrada(tipo: TipoChave, v: string) {
  switch (tipo) {
    case "CPF":
      return maskCpf(v)
    case "CNPJ":
      return maskCnpj(v)
    case "TELEFONE":
      return maskTelefone(v)
    default:
      return v
  }
}

// Formata um valor já normalizado para exibição.
export function formatChave(tipo: string, valor: string) {
  switch (tipo) {
    case "CPF":
      return maskCpf(valor)
    case "CNPJ":
      return maskCnpj(valor)
    case "TELEFONE":
      return maskTelefone(valor)
    default:
      return valor
  }
}

export type ResultadoDeteccaoChave =
  | { valida: true; tipo: TipoChave; valor: string }
  | { valida: false; tipo: TipoChave; motivo: string }

/**
 * Detecta automaticamente o tipo da chave PIX a partir do valor digitado
 * (E-mail, Aleatória/UUID, CNPJ, Telefone ou CPF) e valida o formato.
 * Para 11 dígitos numéricos, prioriza CPF caso coincida com o CPF do titular
 * (ou se não tiver formato de celular com 9º dígito após o DDD).
 */
export function detectarENormalizarChave(
  bruto: string,
  cpfTitular?: string
): ResultadoDeteccaoChave {
  const texto = bruto.trim()
  if (!texto) {
    return { valida: false, tipo: "CPF", motivo: "Informe o valor da chave PIX." }
  }

  // 1. E-mail (contém @ ou letras fora do padrão hexadecimal de UUID)
  if (texto.includes("@")) {
    const r = normalizar("EMAIL", texto)
    return r.valida
      ? { valida: true, tipo: "EMAIL", valor: r.valor }
      : { valida: false, tipo: "EMAIL", motivo: r.motivo }
  }

  // 2. Chave Aleatória (UUID)
  const lower = texto.toLowerCase()
  if (UUID_RE.test(lower) || (/^[0-9a-f-]{20,}$/.test(lower) && lower.includes("-"))) {
    const r = normalizar("ALEATORIA", lower)
    return r.valida
      ? { valida: true, tipo: "ALEATORIA", valor: r.valor }
      : { valida: false, tipo: "ALEATORIA", motivo: r.motivo }
  }

  // Se possui letras mas não tem @ e não é UUID, assume tentativa de E-mail
  if (/[a-zA-Z]/.test(texto)) {
    return { valida: false, tipo: "EMAIL", motivo: "E-mail em formato inválido." }
  }

  // 3. Apenas números / pontuação numérica (CPF, CNPJ ou Telefone)
  const digitos = onlyDigits(texto)

  if (digitos.length === 14 || texto.includes("/")) {
    const r = normalizar("CNPJ", digitos)
    return r.valida
      ? { valida: true, tipo: "CNPJ", valor: r.valor }
      : { valida: false, tipo: "CNPJ", motivo: r.motivo }
  }

  if (digitos.length === 10 || texto.includes("(") || texto.includes(")")) {
    const r = normalizar("TELEFONE", digitos)
    return r.valida
      ? { valida: true, tipo: "TELEFONE", valor: r.valor }
      : { valida: false, tipo: "TELEFONE", motivo: r.motivo }
  }

  if (digitos.length === 11) {
    const cpfLimpo = cpfTitular ? onlyDigits(cpfTitular) : ""
    // Se tem pontos no formato 000.000.000-00 ou bate com o CPF do titular, é CPF
    if (texto.includes(".") || (cpfLimpo && digitos === cpfLimpo)) {
      return { valida: true, tipo: "CPF", valor: digitos }
    }
    // Se não bate com o CPF do titular e o 3º dígito é 9 (celular DDD + 9xxxx-xxxx), quando há cpfTitular conhecido é Telefone
    if (cpfLimpo && digitos !== cpfLimpo && digitos[2] === "9") {
      return { valida: true, tipo: "TELEFONE", valor: digitos }
    }
    return { valida: true, tipo: "CPF", valor: digitos }
  }

  return {
    valida: false,
    tipo: "CPF",
    motivo:
      "Chave inválida. Digite um CPF (11 dígitos), CNPJ (14 dígitos), Telefone com DDD (10 ou 11 dígitos), E-mail ou Chave Aleatória.",
  }
}

export function gerarChaveAleatoria() {
  return crypto.randomUUID()
}
