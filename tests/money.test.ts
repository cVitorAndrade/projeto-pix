import { describe, expect, it } from "vitest"
import { formatBRL } from "@/lib/format"
import { parseValor } from "@/lib/money"

describe("parseValor", () => {
  it("aceita vírgula como separador decimal", () => {
    expect(parseValor("12,5")).toBe(12.5)
    expect(parseValor("12,50")).toBe(12.5)
  })

  it("aceita ponto como separador decimal", () => {
    expect(parseValor("1234.56")).toBe(1234.56)
  })

  it("entende o ponto como milhar quando há vírgula", () => {
    expect(parseValor("1.234,56")).toBe(1234.56)
    expect(parseValor("1.234.567,89")).toBe(1234567.89)
  })

  it("aceita número inteiro", () => {
    expect(parseValor("100")).toBe(100)
  })

  it("ignora o prefixo R$ e os espaços", () => {
    expect(parseValor("R$ 1.234,56")).toBe(1234.56)
    expect(parseValor("  R$50  ")).toBe(50)
  })

  it("recusa texto vazio ou que não é número", () => {
    expect(parseValor("")).toBeNull()
    expect(parseValor("   ")).toBeNull()
    expect(parseValor("abc")).toBeNull()
    expect(parseValor("R$")).toBeNull()
  })

  it("recusa mais de 2 casas decimais", () => {
    expect(parseValor("10,005")).toBeNull()
    expect(parseValor("10.005")).toBeNull()
  })

  it("recusa valor negativo", () => {
    expect(parseValor("-10")).toBeNull()
  })
})

describe("formatBRL", () => {
  // o Intl usa espaço não separável entre o R$ e o número
  const normal = (s: string) => s.replace(/\u00a0/g, " ")

  it("formata em reais com milhar e duas casas", () => {
    expect(normal(formatBRL(1234.5))).toBe("R$ 1.234,50")
    expect(normal(formatBRL(0))).toBe("R$ 0,00")
  })

  it("formata valor negativo", () => {
    expect(normal(formatBRL(-10))).toContain("10,00")
    expect(normal(formatBRL(-10))).toContain("-")
  })
})