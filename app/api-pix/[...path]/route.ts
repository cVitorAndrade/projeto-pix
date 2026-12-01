import { NextRequest, NextResponse } from "next/server"

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
  "accept-encoding",
])

async function proxy(request: NextRequest) {
  const apiBase = (process.env.PIX_API_URL ?? "http://localhost:7070").replace(/\/+$/, "")
  const subpath = request.nextUrl.pathname.replace(/^\/api-pix/, "") || "/"
  const targetUrl = `${apiBase}${subpath}${request.nextUrl.search}`

  const headers = new Headers()
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value)
    }
  })

  const hasBody = request.method !== "GET" && request.method !== "HEAD"
  const body = hasBody ? await request.arrayBuffer() : undefined

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: "no-store",
      redirect: "manual",
    })

    const responseHeaders = new Headers()
    for (const key of ["content-type", "x-correlation-id", "location"]) {
      const val = upstream.headers.get(key)
      if (val) responseHeaders.set(key, val)
    }
    responseHeaders.set("cache-control", "no-store")

    if (upstream.status === 204 || upstream.status === 304) {
      return new NextResponse(null, {
        status: upstream.status,
        headers: responseHeaders,
      })
    }

    const responseBody = await upstream.arrayBuffer()
    return new NextResponse(responseBody, {
      status: upstream.status,
      headers: responseHeaders,
    })
  } catch {
    return NextResponse.json(
      {
        status: 502,
        erro: "API_INDISPONIVEL",
        mensagem: "Não foi possível conectar à API PIX.",
      },
      { status: 502 }
    )
  }
}

export const GET = proxy
export const POST = proxy
export const PUT = proxy
export const PATCH = proxy
export const DELETE = proxy
export const OPTIONS = proxy
