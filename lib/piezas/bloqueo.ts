export const SIN_LAMINAS = "No pude mostrar las láminas. Recarga o revisa el PDF; no se puede firmar sin verlas."

export const DISENO_ILEGIBLE = "No pude leer si se está armando el carrusel. Recarga en un rato."

export const CON_CORCHETES = "Quedó un dato sin llenar entre corchetes. Complétalo o bórralo antes de firmar."

/** Any bracket in any string, at any depth: the mirror of public.firma_sin_corchetes, which has the last word. */
function tieneCorchetes(valor: unknown): boolean {
  if (typeof valor === "string") return /[[\]]/.test(valor)
  if (typeof valor !== "object" || valor === null) return false
  return Object.values(valor).some(tieneCorchetes)
}

/**
 * Why signing must stay blocked whatever the person reads; null when nothing does.
 * Gate 2 needs the final piece seen: a carousel whose previews are missing, or whose slide count is unknown
 * (an uploaded PDF without a design), cannot be signed; nor one whose render requests could not be read, since a
 * rebuild may be replacing the slides on screen. No piece is signed with a placeholder in brackets left in it.
 */
export function bloqueoDeFirma({
  contenido,
  formato,
  laminasEsperadas,
  vistas,
  disenoIlegible = false,
}: {
  /** Everything that gets published: the text, the title and the design. */
  contenido: readonly unknown[]
  formato: "texto" | "carrusel_pdf"
  /** The design's slide count; null when there is no readable design. */
  laminasEsperadas: number | null
  /** Previews that came back. */
  vistas: number
  /** The carousel's render requests could not be read. */
  disenoIlegible?: boolean
}): string | null {
  if (tieneCorchetes(contenido)) return CON_CORCHETES
  if (formato === "texto") return null
  if (disenoIlegible) return DISENO_ILEGIBLE
  if (laminasEsperadas === null || laminasEsperadas === 0 || vistas < laminasEsperadas) return SIN_LAMINAS
  return null
}
