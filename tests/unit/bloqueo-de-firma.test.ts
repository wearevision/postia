import { describe, expect, test } from "vitest"
import { bloqueoDeFirma, CON_CORCHETES, DISENO_ILEGIBLE, SIN_LAMINAS } from "@/lib/piezas/bloqueo"

describe("bloqueoDeFirma", () => {
  test("lets a carousel be signed when every slide preview is present", () => {
    expect(bloqueoDeFirma({ contenido: ["Hola"], formato: "carrusel_pdf", laminasEsperadas: 3, vistas: 3 })).toBeNull()
  })

  test("blocks a carousel when one slide preview is missing", () => {
    expect(bloqueoDeFirma({ contenido: ["Hola"], formato: "carrusel_pdf", laminasEsperadas: 3, vistas: 2 })).toBe(
      SIN_LAMINAS,
    )
  })

  test("blocks a carousel when storage failed and no preview came back", () => {
    expect(bloqueoDeFirma({ contenido: ["Hola"], formato: "carrusel_pdf", laminasEsperadas: 5, vistas: 0 })).toBe(
      SIN_LAMINAS,
    )
  })

  test("blocks an uploaded PDF without a design, whose slide count is unknown", () => {
    expect(bloqueoDeFirma({ contenido: ["Hola"], formato: "carrusel_pdf", laminasEsperadas: null, vistas: 0 })).toBe(
      SIN_LAMINAS,
    )
  })

  test("never blocks a text piece", () => {
    expect(bloqueoDeFirma({ contenido: ["Hola"], formato: "texto", laminasEsperadas: null, vistas: 0 })).toBeNull()
  })

  test("says why in the words shown next to the button", () => {
    expect(SIN_LAMINAS).toBe("No pude mostrar las láminas. Recarga o revisa el PDF; no se puede firmar sin verlas.")
  })

  test("blocks a carousel when its render requests could not be read: a rebuild may be in progress", () => {
    expect(
      bloqueoDeFirma({
        contenido: ["Hola"],
        formato: "carrusel_pdf",
        laminasEsperadas: 3,
        vistas: 3,
        disenoIlegible: true,
      }),
    ).toBe(DISENO_ILEGIBLE)
    expect(DISENO_ILEGIBLE).toBe("No pude leer si se está armando el carrusel. Recarga en un rato.")
  })

  test("blocks a text piece when a placeholder in brackets was left unfilled", () => {
    const contenido = ["Un informe de [año] de la Market Research Society.", null, null]
    expect(bloqueoDeFirma({ contenido, formato: "texto", laminasEsperadas: null, vistas: 0 })).toBe(CON_CORCHETES)
  })

  test("blocks when only one half of the brackets is left", () => {
    expect(
      bloqueoDeFirma({ contenido: ["Un informe de [año"], formato: "texto", laminasEsperadas: null, vistas: 0 }),
    ).toBe(CON_CORCHETES)
  })

  test("blocks a carousel when a slide has a placeholder, however deep it is in the design", () => {
    const contenido = ["Post", "Título", { laminas: [{ tipo: "lista", puntos: ["Uno", "[dato]"] }] }]
    expect(bloqueoDeFirma({ contenido, formato: "carrusel_pdf", laminasEsperadas: 1, vistas: 1 })).toBe(CON_CORCHETES)
  })

  test("a design without placeholders is not blocked by its own lists", () => {
    const contenido = ["Post", "Título", { laminas: [{ tipo: "lista", puntos: ["Uno", "Dos"] }] }]
    expect(bloqueoDeFirma({ contenido, formato: "carrusel_pdf", laminasEsperadas: 1, vistas: 1 })).toBeNull()
  })
})
