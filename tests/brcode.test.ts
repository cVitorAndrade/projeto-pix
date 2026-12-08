import { describe, expect, it } from "vitest"
import { crc16, extrairDadosBrCode, gerarBrCode } from "@/lib/brcode"

describe("crc16", () => {
  it("calcula o CRC16-CCITT conhecido de 123456789", () => {
    expect(crc16("123456789")).toBe("29B1")
  })

  it("devolve sempre 4 caracteres em maiúsculas", () => {
    expect(crc16("")).toBe("FFFF")
    expect(crc16("pix")).toMatch(/^[0-9A-F]{4}$/)
  })

  it("muda quando o texto muda", () => {
    expect(crc16("abc")).not.toBe(crc16("abd"))
  })
})

describe("gerarBrCode", () => {
  const base = { tipo: "EMAIL", chave: "mara@email.com", nome: "Mara" }

  it("começa com o cabeçalho do padrão e termina com o CRC", () => {
    const codigo = gerarBrCode(base)
    expect(codigo.startsWith("000201")).toBe(true)
    const semCrc = codigo.slice(0, -4)
    expect(semCrc.endsWith("6304")).toBe(true)
    expect(codigo.slice(-4)).toBe(crc16(semCrc))
  })

  it("inclui a chave e o domínio do Banco Central", () => {
    const codigo = gerarBrCode(base)
    expect(codigo).toContain("br.gov.bcb.pix")
    expect(codigo).toContain("mara@email.com")
  })

  it("inclui o valor com 2 casas quando informado", () => {
    expect(gerarBrCode({ ...base, valor: 25 })).toContain("540525.00")
  })

  it("não inclui o campo de valor quando é zero ou ausente", () => {
    expect(gerarBrCode(base)).not.toContain("5405")
    expect(gerarBrCode({ ...base, valor: 0 })).not.toContain("5405")
  })

  it("tira acentos e passa o nome para maiúsculas", () => {
    expect(gerarBrCode({ ...base, nome: "José Antônio" })).toContain("JOSE ANTONIO")
  })

  it("limita o nome a 25 caracteres", () => {
    const codigo = gerarBrCode({ ...base, nome: "A".repeat(40) })
    expect(codigo).toContain("A".repeat(25))
    expect(codigo).not.toContain("A".repeat(26))
  })

  it("usa TITULAR quando o nome fica vazio", () => {
    expect(gerarBrCode({ ...base, nome: "@@@" })).toContain("TITULAR")
  })

  it("coloca o prefixo +55 na chave de telefone", () => {
    expect(gerarBrCode({ tipo: "TELEFONE", chave: "85999994444", nome: "Mara" })).toContain(
      "+5585999994444",
    )
  })
})

describe("extrairDadosBrCode", () => {
  it("devolve chave, valor e nome de um código gerado", () => {
    const codigo = gerarBrCode({
      tipo: "EMAIL",
      chave: "mara@email.com",
      nome: "Mara Silva",
      valor: 42.5,
    })
    expect(extrairDadosBrCode(codigo)).toEqual({
      chave: "mara@email.com",
      valor: 42.5,
      nome: "MARA SILVA",
    })
  })

  it("devolve valor indefinido quando o código não tem valor", () => {
    const codigo = gerarBrCode({ tipo: "CPF", chave: "12345678909", nome: "Mara" })
    expect(extrairDadosBrCode(codigo)?.valor).toBeUndefined()
  })

  it("tira o +55 da chave de telefone para bater com a API", () => {
    const codigo = gerarBrCode({ tipo: "TELEFONE", chave: "85999994444", nome: "Mara" })
    expect(extrairDadosBrCode(codigo)?.chave).toBe("85999994444")
  })

  it("aceita espaços em volta do código", () => {
    const codigo = gerarBrCode({ tipo: "CPF", chave: "12345678909", nome: "Mara" })
    expect(extrairDadosBrCode(`  ${codigo}\n`)?.chave).toBe("12345678909")
  })

  it("devolve null para texto que não é BR Code", () => {
    expect(extrairDadosBrCode("")).toBeNull()
    expect(extrairDadosBrCode("qualquer coisa")).toBeNull()
  })

  it("devolve null quando falta o campo da conta PIX", () => {
    expect(extrairDadosBrCode("00020152040000")).toBeNull()
  })

  it("devolve null quando o domínio não é o do Banco Central", () => {
    const falso = "000201" + "26" + "20" + "0008outro.cc" + "0104abcd"
    expect(extrairDadosBrCode(falso)).toBeNull()
  })
})