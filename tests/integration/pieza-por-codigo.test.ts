import { describe, expect, test } from "vitest"
import { codigoNuevo } from "@/lib/destino/enlace"
import { piezaConCodigo } from "@/lib/destino/pieza"
import { admin, cuentaDe, marcaConDueno, personaConSesion, piezaDe } from "./entorno"

const URL_WR3 = "https://research.wearevision.cl/guias/focus-group/"

/** The code is unique across the table and other suites leave theirs behind, so each piece draws until one is free. */
async function piezaConDestino(prefijo: string) {
  const { db, userId } = await personaConSesion(prefijo)
  const cuenta = await cuentaDe(await marcaConDueno(userId))
  const piezaId = await piezaDe(db, cuenta)
  for (let intento = 0; intento < 20; intento++) {
    const codigo = codigoNuevo()
    const { error } = await admin()
      .from("piezas")
      .update({ destino: "wr3", destino_url: URL_WR3, codigo_ref: codigo })
      .eq("id", piezaId)
    if (!error) return { db, piezaId, codigo }
    if (error.code !== "23505") throw error
  }
  throw new Error("No encontré un código libre")
}

describe("piezaConCodigo", () => {
  test("finds the piece when the code arrives as the websites print it, in capitals and with spaces", async () => {
    const { db, piezaId, codigo } = await piezaConDestino("cod-ok")
    expect(await piezaConCodigo(db, codigo)).toBe(piezaId)
    expect(await piezaConCodigo(db, ` ${codigo.toUpperCase()} `)).toBe(piezaId)
  })

  test("returns nothing when the code is malformed or no piece carries it", async () => {
    const { db, codigo } = await piezaConDestino("cod-mal")
    expect(await piezaConCodigo(db, "")).toBeNull()
    expect(await piezaConCodigo(db, `${codigo}x`)).toBeNull()
    expect(await piezaConCodigo(db, "o0l")).toBeNull()
    expect(await piezaConCodigo(db, "%")).toBeNull()
  })

  test("returns nothing when the piece belongs to a brand the person is not in", async () => {
    const { codigo } = await piezaConDestino("cod-ajena")
    const { db: otra } = await personaConSesion("cod-otra")
    expect(await piezaConCodigo(otra, codigo)).toBeNull()
  })
})
