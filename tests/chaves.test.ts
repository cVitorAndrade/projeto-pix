import { describe, expect, it } from "vitest"
import {
  LIMITE_CHAVES,
  TIPOS,
  detectarENormalizarChave,
  formatChave,
  gerarChaveAleatoria,
  maskCnpj,
  mascararEntrada,
  normalizar,
} from "@/lib/chaves"

const UUID = "123e4567-e89b-12d3-a456-426614174000"

describe("constantes", () => {
  it("tem os 5 tipos de chave e o limite de 5 chaves", () => {
    expect(TIPOS).toEqual(["CPF", "CNPJ", "EMAIL", "TELEFONE", "ALEATORIA"])
    expect(LIMITE_CHAVES).toBe(5)
  })
})

describe("normalizar", () => {
  it("recusa valor vazio em qualquer tipo", () => {
    for (const tipo of TIPOS) {
      expect(normalizar(tipo, "   ")).toEqual({
        valida: false,
        motivo: "Informe o valor da chave.",
      })
    }
  })

  it("CPF: guarda só os 11 dígitos", () => {
    expect(normalizar("CPF", "123.456.789-09")).toEqual({ valida: true, valor: "12345678909" })
    expect(normalizar("CPF", "1234567890").valida).toBe(false)
  })

  it("CNPJ: guarda só os 14 dígitos", () => {
    expect(normalizar("CNPJ", "12.345.678/0001-95")).toEqual({
      valida: true,
      valor: "12345678000195",
    })
    expect(normalizar("CNPJ", "1234567800019").valida).toBe(false)
  })

  it("TELEFONE: aceita 10 ou 11 dígitos", () => {
    expect(normalizar("TELEFONE", "(85) 99999-4444")).toEqual({
      valida: true,
      valor: "85999994444",
    })
    expect(normalizar("TELEFONE", "8533334444").valida).toBe(true)
    expect(normalizar("TELEFONE", "853333444").valida).toBe(false)
  })

  it("EMAIL: aceita e passa para minúsculas", () => {
    expect(normalizar("EMAIL", "  Mara@Email.COM ")).toEqual({
      valida: true,
      valor: "mara@email.com",
    })
    expect(normalizar("EMAIL", "mara.email.com").valida).toBe(false)
  })

  it("ALEATORIA: só aceita UUID e passa para minúsculas", () => {
    expect(normalizar("ALEATORIA", UUID.toUpperCase())).toEqual({ valida: true, valor: UUID })
    expect(normalizar("ALEATORIA", "nao-eh-um-uuid").valida).toBe(false)
  })

  it("devolve o motivo do erro", () => {
    expect(normalizar("CPF", "123")).toEqual({
      valida: false,
      motivo: "O CPF deve ter 11 dígitos.",
    })
  })
})

describe("máscaras", () => {
  it("maskCnpj monta a máscara aos poucos", () => {
    expect(maskCnpj("12")).toBe("12")
    expect(maskCnpj("123")).toBe("12.3")
    expect(maskCnpj("12345678")).toBe("12.345.678")
    expect(maskCnpj("123456780001")).toBe("12.345.678/0001")
    expect(maskCnpj("12345678000195")).toBe("12.345.678/0001-95")
  })

  it("maskCnpj corta o que passar de 14 dígitos", () => {
    expect(maskCnpj("1234567800019599")).toBe("12.345.678/0001-95")
  })

  it("mascararEntrada aplica a máscara certa para cada tipo", () => {
    expect(mascararEntrada("CPF", "12345678909")).toBe("123.456.789-09")
    expect(mascararEntrada("CNPJ", "12345678000195")).toBe("12.345.678/0001-95")
    expect(mascararEntrada("TELEFONE", "85999994444")).toBe("(85) 99999-4444")
  })

  it("mascararEntrada não mexe em e-mail nem em chave aleatória", () => {
    expect(mascararEntrada("EMAIL", "Mara@Email.com")).toBe("Mara@Email.com")
    expect(mascararEntrada("ALEATORIA", UUID)).toBe(UUID)
  })

  it("formatChave formata para exibição", () => {
    expect(formatChave("CPF", "12345678909")).toBe("123.456.789-09")
    expect(formatChave("CNPJ", "12345678000195")).toBe("12.345.678/0001-95")
    expect(formatChave("TELEFONE", "85999994444")).toBe("(85) 99999-4444")
    expect(formatChave("EMAIL", "mara@email.com")).toBe("mara@email.com")
    expect(formatChave("QUALQUER", "valor")).toBe("valor")
  })
})

describe("detectarENormalizarChave", () => {
  it("recusa texto vazio", () => {
    const r = detectarENormalizarChave("   ")
    expect(r.valida).toBe(false)
  })

  it("detecta e-mail pelo @", () => {
    expect(detectarENormalizarChave("Mara@Email.com")).toEqual({
      valida: true,
      tipo: "EMAIL",
      valor: "mara@email.com",
    })
  })

  it("e-mail com formato inválido continua sendo tratado como e-mail", () => {
    const r = detectarENormalizarChave("mara@email")
    expect(r.valida).toBe(false)
    expect(r.tipo).toBe("EMAIL")
  })

  it("detecta chave aleatória pelo formato UUID", () => {
    expect(detectarENormalizarChave(UUID)).toEqual({
      valida: true,
      tipo: "ALEATORIA",
      valor: UUID,
    })
  })

  it("texto com letras e sem @ vira tentativa de e-mail inválido", () => {
    const r = detectarENormalizarChave("maranhao")
    expect(r.valida).toBe(false)
    expect(r.tipo).toBe("EMAIL")
  })

  it("detecta CNPJ por 14 dígitos ou pela barra", () => {
    expect(detectarENormalizarChave("12345678000195")).toEqual({
      valida: true,
      tipo: "CNPJ",
      valor: "12345678000195",
    })
    expect(detectarENormalizarChave("12.345.678/0001-95").tipo).toBe("CNPJ")
    expect(detectarENormalizarChave("12.345/678").valida).toBe(false)
  })

  it("detecta telefone por 10 dígitos ou por parênteses", () => {
    expect(detectarENormalizarChave("8533334444")).toEqual({
      valida: true,
      tipo: "TELEFONE",
      valor: "8533334444",
    })
    expect(detectarENormalizarChave("(85) 99999-4444")).toEqual({
      valida: true,
      tipo: "TELEFONE",
      valor: "85999994444",
    })
  })

  it("11 dígitos com pontuação de CPF é CPF", () => {
    expect(detectarENormalizarChave("123.456.789-09")).toEqual({
      valida: true,
      tipo: "CPF",
      valor: "12345678909",
    })
  })

  it("11 dígitos iguais ao CPF do titular é CPF, mesmo parecendo celular", () => {
    expect(detectarENormalizarChave("85999994444", "859.999.944-44")).toEqual({
      valida: true,
      tipo: "CPF",
      valor: "85999994444",
    })
  })

  it("11 dígitos diferentes do CPF do titular e com 9 na 3ª posição é telefone", () => {
    expect(detectarENormalizarChave("85999994444", "12345678909")).toEqual({
      valida: true,
      tipo: "TELEFONE",
      valor: "85999994444",
    })
  })

  it("11 dígitos sem CPF do titular conhecido assume CPF", () => {
    expect(detectarENormalizarChave("85999994444").tipo).toBe("CPF")
  })

  it("quantidade de dígitos que não bate com nenhum tipo é inválida", () => {
    const r = detectarENormalizarChave("12345")
    expect(r.valida).toBe(false)
  })
})

describe("gerarChaveAleatoria", () => {
  it("gera um UUID válido e diferente a cada vez", () => {
    const a = gerarChaveAleatoria()
    const b = gerarChaveAleatoria()
    expect(normalizar("ALEATORIA", a).valida).toBe(true)
    expect(a).not.toBe(b)
  })
})