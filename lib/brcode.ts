// Gera o "PIX copia e cola" (BR Code estático, padrão EMV® QRCPS / Banco Central).

const tlv = (id: string, value: string) => id + String(value.length).padStart(2, "0") + value

// CRC16-CCITT (poly 0x1021, init 0xFFFF)
export function crc16(texto: string) {
  let crc = 0xffff
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0")
}

const limpar = (v: string, max: number) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .toUpperCase()
    .slice(0, max)

// A chave de telefone vai no BR Code com o prefixo +55.
function chaveParaBrCode(tipo: string, valor: string) {
  return tipo === "TELEFONE" ? `+55${valor}` : valor
}

export function gerarBrCode({
  tipo,
  chave,
  nome,
  cidade = "Fortaleza",
  valor,
}: {
  tipo: string
  chave: string
  nome: string
  cidade?: string
  valor?: number
}) {
  const conta = tlv("00", "br.gov.bcb.pix") + tlv("01", chaveParaBrCode(tipo, chave))

  const corpo =
    tlv("00", "01") +
    tlv("26", conta) +
    tlv("52", "0000") +
    tlv("53", "986") +
    (valor && valor > 0 ? tlv("54", valor.toFixed(2)) : "") +
    tlv("58", "BR") +
    tlv("59", limpar(nome, 25) || "TITULAR") +
    tlv("60", limpar(cidade, 15) || "BRASIL") +
    tlv("62", tlv("05", "***")) +
    "6304"

  return corpo + crc16(corpo)
}

export type BrCodeExtraido = {
  chave: string
  valor?: number
  nome?: string
}

function parseTlvMap(payload: string): Map<string, string> {
  const mapa = new Map<string, string>()
  let i = 0
  while (i + 4 <= payload.length) {
    const id = payload.slice(i, i + 2)
    const tam = Number.parseInt(payload.slice(i + 2, i + 4), 10)
    if (Number.isNaN(tam) || tam < 0 || i + 4 + tam > payload.length) break
    const val = payload.slice(i + 4, i + 4 + tam)
    mapa.set(id, val)
    i += 4 + tam
  }
  return mapa
}

/**
 * Decodifica um código "PIX Copia e Cola" (BR Code padrão EMV® / Banco Central)
 * extraindo a chave PIX (campo 26 -> subcampo 01) e o valor opcional (campo 54).
 */
export function extrairDadosBrCode(codigoBruto: string): BrCodeExtraido | null {
  const limpo = codigoBruto.trim()
  if (!limpo.startsWith("000201")) return null

  const raiz = parseTlvMap(limpo)
  const campo26 = raiz.get("26")
  if (!campo26) return null

  const sub26 = parseTlvMap(campo26)
  const gui = sub26.get("00")?.toLowerCase()
  let chave = sub26.get("01")?.trim()
  if (gui !== "br.gov.bcb.pix" || !chave) return null

  // Se for telefone com DDI +55 (ex.: +5585988888888), remove o +55 para bater com o formato da API
  if (chave.startsWith("+55") && /^\+55\d{10,11}$/.test(chave)) {
    chave = chave.slice(3)
  }

  const campo54 = raiz.get("54")
  const valorNum = campo54 ? Number.parseFloat(campo54) : undefined
  const valor =
    valorNum !== undefined && !Number.isNaN(valorNum) && valorNum > 0
      ? Math.round(valorNum * 100) / 100
      : undefined

  const nome = raiz.get("59")

  return { chave, valor, nome }
}
