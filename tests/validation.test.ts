import { describe, expect, it } from "vitest"
import {
  isValidCpf,
  isValidEmail,
  isValidNumeroConta,
  isValidTelefone,
  maskCpf,
  maskNumeroConta,
  maskTelefone,
  onlyDigits,
} from "@/lib/validation"

describe("onlyDigits", () => {
  it("remove tudo que não é número", () => {
    expect(onlyDigits("123.456.789-09")).toBe("12345678909")
    expect(onlyDigits("(85) 99999-1234")).toBe("85999991234")
  })

  it("devolve vazio quando não há números", () => {
    expect(onlyDigits("abc")).toBe("")
    expect(onlyDigits("")).toBe("")
  })
})

describe("isValidCpf", () => {
  it("aceita 11 dígitos, com ou sem máscara", () => {
    expect(isValidCpf("12345678909")).toBe(true)
    expect(isValidCpf("123.456.789-09")).toBe(true)
  })

  it("recusa menos ou mais de 11 dígitos", () => {
    expect(isValidCpf("1234567890")).toBe(false)
    expect(isValidCpf("123456789012")).toBe(false)
    expect(isValidCpf("")).toBe(false)
  })
})

describe("isValidEmail", () => {
  it("aceita e-mail com formato válido", () => {
    expect(isValidEmail("maranhao@email.com")).toBe(true)
    expect(isValidEmail("  maranhao@email.com  ")).toBe(true)
  })

  it("recusa e-mail sem arroba, sem domínio ou com espaço", () => {
    expect(isValidEmail("maranhao.email.com")).toBe(false)
    expect(isValidEmail("maranhao@email")).toBe(false)
    expect(isValidEmail("mara nhao@email.com")).toBe(false)
    expect(isValidEmail("")).toBe(false)
  })
})

describe("isValidTelefone", () => {
  it("aceita 10 ou 11 dígitos, com ou sem máscara", () => {
    expect(isValidTelefone("8533334444")).toBe(true)
    expect(isValidTelefone("(85) 99999-4444")).toBe(true)
  })

  it("recusa quantidade de dígitos fora de 10 a 11", () => {
    expect(isValidTelefone("853333444")).toBe(false)
    expect(isValidTelefone("859999944445")).toBe(false)
  })
})

describe("maskCpf", () => {
  it("monta a máscara aos poucos enquanto digita", () => {
    expect(maskCpf("123")).toBe("123")
    expect(maskCpf("1234")).toBe("123.4")
    expect(maskCpf("1234567")).toBe("123.456.7")
    expect(maskCpf("1234567890")).toBe("123.456.789-0")
  })

  it("formata o CPF completo", () => {
    expect(maskCpf("12345678909")).toBe("123.456.789-09")
  })

  it("ignora letras e corta o que passar de 11 dígitos", () => {
    expect(maskCpf("abc12345678909999")).toBe("123.456.789-09")
  })
})

describe("maskTelefone", () => {
  it("formata celular de 11 dígitos", () => {
    expect(maskTelefone("85999994444")).toBe("(85) 99999-4444")
  })

  it("formata fixo de 10 dígitos", () => {
    expect(maskTelefone("8533334444")).toBe("(85) 3333-4444")
  })

  it("monta a máscara aos poucos enquanto digita", () => {
    expect(maskTelefone("")).toBe("")
    expect(maskTelefone("8")).toBe("(8")
    expect(maskTelefone("85")).toBe("(85")
    expect(maskTelefone("85999")).toBe("(85) 999")
  })
})

describe("número da conta", () => {
  it("maskNumeroConta coloca o hífen antes do dígito verificador", () => {
    expect(maskNumeroConta("12345")).toBe("12345")
    expect(maskNumeroConta("123456")).toBe("12345-6")
    expect(maskNumeroConta("1234567890")).toBe("12345-6")
  })

  it("isValidNumeroConta exige o formato 00000-0", () => {
    expect(isValidNumeroConta("12345-6")).toBe(true)
    expect(isValidNumeroConta(" 12345-6 ")).toBe(true)
    expect(isValidNumeroConta("123456")).toBe(false)
    expect(isValidNumeroConta("1234-56")).toBe(false)
  })
})