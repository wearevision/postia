import { expect, test } from "@playwright/test"
import { codigoNuevo } from "@/lib/destino/enlace"
import { invitar } from "@/lib/equipo/invitar"
import { admin, correoUnico } from "../integration/entorno"
import { entrar } from "./ingreso"
import { clienteDe, crearPiezaDeTexto } from "./piezas"

test("the code a lead arrived with opens its piece; a code nobody carries says so in Spanish", async ({
  page,
  request,
}) => {
  const db = admin()
  const correo = correoUnico("e2e-codigo")
  const { marcaId } = await invitar(db, { correo, marca: `Marca ${correo}`, voz: "yo" })
  const { data: cuenta, error } = await db
    .from("cuentas")
    .insert({
      marca_id: marcaId,
      red: "linkedin",
      tipo: "persona",
      ruta: "api",
      nombre: "Perfil E2E",
      ritmo_semanal: 3,
    })
    .select("id")
    .single()
  if (error) throw new Error(`No pude crear la cuenta de prueba: ${error.message}`)

  await entrar(page, request, correo)
  const piezaId = await crearPiezaDeTexto(await clienteDe(db, correo), {
    cuentaId: cuenta.id,
    texto: "Pieza que trajo un contacto.",
  })
  // The code is unique across the table and earlier runs leave theirs behind: draw until one is free.
  let codigo = ""
  for (let intento = 0; intento < 20 && !codigo; intento++) {
    const candidato = codigoNuevo()
    const { error: errorDeCodigo } = await db
      .from("piezas")
      .update({
        destino: "wr3",
        destino_url: "https://research.wearevision.cl/guias/focus-group/",
        codigo_ref: candidato,
      })
      .eq("id", piezaId)
    if (!errorDeCodigo) codigo = candidato
    else if (errorDeCodigo.code !== "23505") throw new Error(`No pude poner el código: ${errorDeCodigo.message}`)
  }
  expect(codigo).not.toBe("")

  await page.goto(`/pieza/${codigo.toUpperCase()}`)
  await expect(page).toHaveURL(new RegExp(`/piezas/${piezaId}$`))
  await expect(page.getByText("Pieza que trajo un contacto.")).toBeVisible()

  await page.goto("/pieza/o0l")
  await expect(page.getByRole("heading", { name: "No encontré esta página" })).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeVisible()
})
