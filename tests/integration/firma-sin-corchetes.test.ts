import { describe, expect, test } from "vitest"
import type { Db } from "@/lib/supabase/database"
import {
  admin,
  carruselDe,
  cuentaDe,
  enDias,
  marcaConDueno,
  personaConSesion,
  piezaDe,
  versionVigente,
} from "./entorno"

async function cuentaConDueno() {
  const dueno = await personaConSesion("corchetes")
  return { ...dueno, cuenta: await cuentaDe(await marcaConDueno(dueno.userId)) }
}

async function firmar(db: Db, pieza: string, dias = 2) {
  const { huella } = await versionVigente(pieza)
  return db.rpc("firmar_pieza", { p_pieza: pieza, p_huella: huella, p_programada_para: enDias(dias) })
}

async function estadoDe(pieza: string) {
  const { data } = await admin().from("piezas").select("estado").eq("id", pieza).single()
  return data?.estado
}

describe("signing a piece with an unfilled placeholder", () => {
  test("is refused with a date, and the piece keeps waiting", async () => {
    const { db, cuenta } = await cuentaConDueno()
    const pieza = await piezaDe(db, cuenta, "Un informe de [año] del gremio.")
    expect((await firmar(db, pieza)).error?.message).toBe("texto_con_corchetes")
    expect(await estadoDe(pieza)).toBe("por_aprobar")
  })

  test("is refused for the reserve too", async () => {
    const { db, cuenta } = await cuentaConDueno()
    const pieza = await piezaDe(db, cuenta, "Un informe de [año] del gremio.")
    const { huella } = await versionVigente(pieza)
    const { error } = await db.rpc("firmar_para_reserva", { p_pieza: pieza, p_huella: huella })
    expect(error?.message).toBe("texto_con_corchetes")
    expect(await estadoDe(pieza)).toBe("por_aprobar")
  })

  test("is allowed once a new version fills it", async () => {
    const { db, cuenta } = await cuentaConDueno()
    const pieza = await piezaDe(db, cuenta, "Un informe de [año] del gremio.")
    await db.rpc("nueva_version", { p_pieza: pieza, p_texto: "Un informe de 2024 del gremio." })
    expect((await firmar(db, pieza)).error).toBeNull()
  })

  test("is refused when the placeholder is in a slide, and a clean design is not", async () => {
    const { db, cuenta } = await cuentaConDueno()
    const casos = [
      { punto: "[dato]", mensaje: "texto_con_corchetes" },
      { punto: "Un dato", mensaje: undefined },
    ]
    for (const [i, caso] of casos.entries()) {
      const pieza = await carruselDe(db, cuenta)
      const { data: anterior } = await admin().from("versiones").select("*").eq("pieza_id", pieza).single()
      if (!anterior) throw new Error("sin versión")
      const { id: _id, creada_en: _creada, ...resto } = anterior
      const { error } = await admin()
        .from("versiones")
        .insert({ ...resto, numero: 2, tema: "wav-clara", diseno: { laminas: [{ puntos: ["Uno", caso.punto] }] } })
      if (error) throw error
      expect((await firmar(db, pieza, 3 + i)).error?.message).toBe(caso.mensaje)
    }
  })
})
