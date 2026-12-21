// @vitest-environment node
import { describe, expect, test, vi } from "vitest"
import { Falla } from "@/lib/dominio/falla"
import type { Pedir, RespuestaDeClaude } from "@/lib/ia/claude"
import type { ContextoDeRedaccion } from "@/lib/redaccion/instrucciones"
import { escribir, reescribir, revisar } from "@/lib/redaccion/redactar"

const CONTEXTO: ContextoDeRedaccion = {
  marca: { id: "m1", nombre: "WAV", voz: "nosotros" },
  cuenta: { nombre: "Página de WAV", tipo: "empresa" },
  linea: {
    version: 2,
    secciones: { deQueHablamos: "", tono: "", formatos: "", temasVetados: "", temasAVigilar: "", ejemplos: "" },
    pilares: [],
  },
  noNombrar: [],
  aprendizajes: [],
}

function responde(r: RespuestaDeClaude) {
  return vi.fn<Pedir>(async () => r)
}

describe("escribir", () => {
  test("pays under its key and brand, at high effort with a JSON schema, and returns the text", async () => {
    const pedir = responde({
      texto: JSON.stringify({ texto: "Hola  \n", nota: "Supuse la fecha" }),
      detenido: "end_turn",
      bloques: [],
    })
    const escrito = await escribir(pedir, CONTEXTO, {
      clave: "escribir:p1",
      encargo: "Post",
      material: null,
      pilar: null,
    })
    expect(escrito).toEqual({ texto: "Hola", nota: "Supuse la fecha" })
    const [paso, pedido] = pedir.mock.calls[0] ?? []
    expect(paso).toEqual({ clave: "escribir:p1", paso: "escribir", marcaId: "m1" })
    expect(pedido?.esfuerzo).toBe("high")
    expect(pedido?.maxTokens).toBe(16_000)
    expect(pedido?.formato?.type).toBe("json_schema")
  })

  test("turns a refusal, a cut answer, unreadable JSON and a text over 3000 characters into a Falla", async () => {
    const casos: RespuestaDeClaude[] = [
      { texto: "", detenido: "refusal", bloques: [] },
      { texto: '{"texto":"Ho', detenido: "max_tokens", bloques: [] },
      { texto: "no es json", detenido: "end_turn", bloques: [] },
      { texto: JSON.stringify({ texto: "a".repeat(3001), nota: "" }), detenido: "end_turn", bloques: [] },
      { texto: JSON.stringify({ texto: "   ", nota: "" }), detenido: "end_turn", bloques: [] },
    ]
    for (const r of casos) {
      await expect(
        escribir(responde(r), CONTEXTO, { clave: "k", encargo: "Post", material: null, pilar: null }),
      ).rejects.toBeInstanceOf(Falla)
    }
  })
})

describe("escribir sin direcciones web", () => {
  async function escrito(texto: string) {
    const pedir = responde({ texto: JSON.stringify({ texto, nota: "Nota" }), detenido: "end_turn", bloques: [] })
    return escribir(pedir, CONTEXTO, { clave: "k", encargo: "Post", material: null, pilar: null })
  }

  test("removes a web address Claude wrote, since Destino adds the link, and tells Federico in the note", async () => {
    const r = await escrito(
      "Idea.\n\n¿Cómo cuidas el contexto? Mira cómo trabajamos: research.wearevision.cl/?utm_source=linkedin&utm_medium=carrusel",
    )
    expect(r.texto).toBe("Idea.\n\n¿Cómo cuidas el contexto? Mira cómo trabajamos.")
    expect(r.nota).toBe("Nota\nQuité una dirección web del texto: el enlace lo pone Destino.")
  })

  test("drops a line left empty and turns «conversemos:» into a sentence", async () => {
    const r = await escrito(
      "Uno.\n\nhttps://www.wearevision.cl/decisiones/x?utm_campaign=y\n\nSi la armas, conversemos: wearevision.cl",
    )
    expect(r.texto).toBe("Uno.\n\nSi la armas, conversemos.")
  })

  test("keeps emails, decimals, abbreviations and plain text untouched", async () => {
    const texto = "Escribe a federico@wearevision.cl. Subió 3.5 puntos, p. ej. en S.A. y Node.js."
    const r = await escrito(texto)
    expect(r).toEqual({ texto, nota: "Nota" })
  })

  test("keeps an invitation as a sentence but drops a short lead-in that only introduced the link", async () => {
    const r = await escrito(
      "Uno.\n\nMás sobre WDI: research.wearevision.cl\n\nConversemos antes de imprimir: wearevision.cl/x",
    )
    expect(r.texto).toBe("Uno.\n\nConversemos antes de imprimir.")
  })

  test("keeps a medium named by its domain, like Phys.org, when it has no path", async () => {
    const texto = "Una nota publicada en Phys.org cuenta un experimento, según Phys.org en 2021."
    expect(await escrito(texto)).toEqual({ texto, nota: "Nota" })
  })

  test("removes a bracketed link placeholder and an address with a path on any site", async () => {
    const r = await escrito(
      "Uno.\n\nRevisa la decisión aquí: [enlace con código de origen a research.wearevision.cl/decisiones/…]\n\n[Enlace a la página de esa decisión.]\n\nLa ley: bcn.cl/leychile/navegar?idNorma=1\n\nhttps://research.wearevision.cl/decisiones/[página]?origen=[código]",
    )
    expect(r.texto).toBe("Uno.")
    expect(r.nota).toContain("Quité una dirección web")
  })
})

describe("reescribir", () => {
  test("sends the current text and the instruction", async () => {
    const pedir = responde({ texto: JSON.stringify({ texto: "Corto", nota: "" }), detenido: "end_turn", bloques: [] })
    await reescribir(pedir, CONTEXTO, {
      clave: "reescribir:p2",
      textoActual: "Largo",
      instruccion: "Más corto",
      material: null,
    })
    const [paso, pedido] = pedir.mock.calls[0] ?? []
    expect(paso?.paso).toBe("reescribir")
    expect(JSON.stringify(pedido?.mensajes)).toContain("Más corto")
  })
})

describe("revisar", () => {
  test("reviews at medium effort and returns the verdict", async () => {
    const veredicto = {
      voz: { ok: false, comentario: "Suena a persona" },
      hallazgos: [{ tipo: "voz", fragmento: "yo creo", comentario: "WAV habla en plural" }],
    }
    const pedir = responde({ texto: JSON.stringify(veredicto), detenido: "end_turn", bloques: [] })
    expect(await revisar(pedir, CONTEXTO, { clave: "revisar:v1:auto", texto: "yo creo", material: null })).toEqual(
      veredicto,
    )
    expect(pedir.mock.calls[0]?.[1].esfuerzo).toBe("medium")
  })

  test("refuses a verdict with an unknown finding type", async () => {
    const pedir = responde({
      texto: JSON.stringify({
        voz: { ok: true, comentario: "" },
        hallazgos: [{ tipo: "raro", fragmento: "", comentario: "" }],
      }),
      detenido: "end_turn",
      bloques: [],
    })
    await expect(revisar(pedir, CONTEXTO, { clave: "k", texto: "x", material: null })).rejects.toBeInstanceOf(Falla)
  })
})
