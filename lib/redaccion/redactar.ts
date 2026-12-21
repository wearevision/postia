import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod"
import { z } from "zod"
import { Falla } from "@/lib/dominio/falla"
import type { Pedir, RespuestaDeClaude } from "@/lib/ia/claude"
import { normalizarTexto } from "@/lib/piezas/huella"
import {
  type ContextoDeRedaccion,
  instruccionesDeEscritura,
  instruccionesDeRevision,
  mensajeDeEncargo,
  mensajeDeReescritura,
  mensajeDeRevision,
} from "./instrucciones"

// Trigger.dev only: imports the SDK (tests/unit/limites-del-worker.test.ts keeps it out of the Worker).

const Escrito = z.object({ texto: z.string(), nota: z.string() })
export type Escrito = z.infer<typeof Escrito>

export const TIPOS_DE_HALLAZGO = ["cliente", "cita", "dato_sin_fuente", "atribucion", "voz", "otro"] as const

export const VeredictoDeClaude = z.object({
  voz: z.object({ ok: z.boolean(), comentario: z.string() }),
  hallazgos: z.array(z.object({ tipo: z.enum(TIPOS_DE_HALLAZGO), fragmento: z.string(), comentario: z.string() })),
})
export type VeredictoDeClaude = z.infer<typeof VeredictoDeClaude>

const LARGO_MAXIMO = 3000
const ESCRITURA = { esfuerzo: "high", maxTokens: 16_000 } as const
const REVISION = { esfuerzo: "medium", maxTokens: 8_000 } as const
const ILEGIBLE = "Claude devolvió algo que no pude leer. Pídelo de nuevo."

/** 4c's reading of a structured answer: refusals, cut answers and bad JSON become Fallas (shared with 4f). */
export function leer<T>(respuesta: RespuestaDeClaude, esquema: z.ZodType<T>): T {
  if (respuesta.detenido === "refusal")
    throw new Falla("Claude no quiso escribir esto. Cambia el encargo o escríbelo a mano.")
  if (respuesta.detenido === "max_tokens") throw new Falla("La respuesta de Claude quedó cortada. Pídelo de nuevo.")
  let datos: unknown
  try {
    datos = JSON.parse(respuesta.texto)
  } catch (error) {
    console.error("Claude devolvió JSON inválido", error instanceof Error ? error.message : String(error))
    throw new Falla(ILEGIBLE)
  }
  const leido = esquema.safeParse(datos)
  if (!leido.success) throw new Falla(ILEGIBLE)
  return leido.data
}

const CON_ESQUEMA = /^(?:https?:\/\/|www\.)\S+$/i
const CON_RUTA = /^(?:[a-z0-9-]+\.)+[a-z]{2,}[/?#]\S*$/i
const NUESTRO = /^(?:[a-z0-9-]+\.)*wearevision\.cl$/i
/** «[enlace con código de origen a …]»: Claude's stand-in for a link it was told to add. */
const MARCADOR_DE_ENLACE = /\[[^\]\n]*(?:enlace|link|código|codigo|página|pagina)[^\]\n]*\]/gi
const QUITE_UNA_DIRECCION = "Quité una dirección web del texto: el enlace lo pone Destino."

/** A bare domain without a path is often a medium named in a sentence («según Phys.org»); only ours is a link. */
function esDireccion(palabra: string): boolean {
  if (palabra.includes("@")) return false
  const limpia = palabra.replace(/[.,;:!?)\]»"…]+$/, "")
  return CON_ESQUEMA.test(limpia) || CON_RUTA.test(limpia) || NUESTRO.test(limpia)
}

/**
 * What a line says once its address is gone. A short lead-in that only introduced the link («Más sobre WDI:») goes;
 * an invitation («conversemos:») or a lead-in closing a longer line becomes a sentence.
 */
function cerrarIntroduccion(linea: string): string | null {
  if (!linea.endsWith(":")) return linea
  const base = linea.slice(0, -1)
  const invita = /convers|escr[ií]b/i.test(base)
  const soloIntroduce = !/[.?!]/.test(base) && base.trim().split(/\s+/).length <= 8
  return soloIntroduce && !invita ? null : `${base}.`
}

/**
 * Destino appends the piece's link (page + ref code) at gate 1. A web address Claude writes on its own skips the
 * code and may point to a page that does not exist (2026-12-21: hand-made UTM links and «[enlace …]» stand-ins in
 * 28 pieces), so it goes. A lead-in left hanging («conversemos:») becomes a sentence; a line left empty goes too.
 */
function sinDirecciones(texto: string): { texto: string; quitadas: boolean } {
  let quitadas = false
  const lineas = texto.split("\n").flatMap((linea) => {
    const palabras = linea.replace(MARCADOR_DE_ENLACE, "").split(/(\s+)/)
    const sin = palabras
      .filter((p) => !esDireccion(p))
      .join("")
      .replace(/[ \t]{2,}/g, " ")
      .trimEnd()
    if (sin === linea.trimEnd()) return [linea]
    quitadas = true
    const cerrada = cerrarIntroduccion(sin)
    return cerrada?.trim() ? [cerrada] : []
  })
  return {
    texto: lineas
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    quitadas,
  }
}

/** 4c's text rules, shared with the carousel writer's post copy. */
export function textoValido(escrito: Escrito): Escrito {
  const { texto, quitadas } = sinDirecciones(normalizarTexto(escrito.texto))
  if (!texto.trim()) throw new Falla("Claude devolvió un texto vacío. Pídelo de nuevo.")
  if ([...texto].length > LARGO_MAXIMO) {
    throw new Falla("Claude escribió más de 3000 caracteres. Pide una versión más corta.")
  }
  const nota = [escrito.nota.trim(), quitadas ? QUITE_UNA_DIRECCION : ""].filter(Boolean).join("\n")
  return { texto, nota }
}

export async function escribir(
  pedir: Pedir,
  c: ContextoDeRedaccion,
  e: { clave: string; encargo: string; material: string | null; pilar: string | null },
): Promise<Escrito> {
  const respuesta = await pedir(
    { clave: e.clave, paso: "escribir", marcaId: c.marca.id },
    {
      sistema: instruccionesDeEscritura(c),
      mensajes: [{ role: "user", content: mensajeDeEncargo(e) }],
      ...ESCRITURA,
      formato: zodOutputFormat(Escrito),
    },
  )
  return textoValido(leer(respuesta, Escrito))
}

export async function reescribir(
  pedir: Pedir,
  c: ContextoDeRedaccion,
  r: { clave: string; textoActual: string; instruccion: string; material: string | null },
): Promise<Escrito> {
  const respuesta = await pedir(
    { clave: r.clave, paso: "reescribir", marcaId: c.marca.id },
    {
      sistema: instruccionesDeEscritura(c),
      mensajes: [{ role: "user", content: mensajeDeReescritura(r.textoActual, r.instruccion, r.material) }],
      ...ESCRITURA,
      formato: zodOutputFormat(Escrito),
    },
  )
  return textoValido(leer(respuesta, Escrito))
}

export async function revisar(
  pedir: Pedir,
  c: ContextoDeRedaccion,
  r: { clave: string; texto: string; material: string | null },
): Promise<VeredictoDeClaude> {
  const respuesta = await pedir(
    { clave: r.clave, paso: "revisar", marcaId: c.marca.id },
    {
      sistema: instruccionesDeRevision(c),
      mensajes: [{ role: "user", content: mensajeDeRevision(r.texto, r.material) }],
      ...REVISION,
      formato: zodOutputFormat(VeredictoDeClaude),
    },
  )
  return leer(respuesta, VeredictoDeClaude)
}
