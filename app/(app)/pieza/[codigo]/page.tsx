import { notFound, redirect } from "next/navigation"
import { piezaConCodigo } from "@/lib/destino/pieza"
import { rutaDePieza } from "@/lib/sesion/rutas"
import { createClient } from "@/lib/supabase/server"

/** WAV CRM links here with the code a lead arrived with; the piece keeps its one page, under its id. */
export default async function PiezaPorCodigo({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params
  const id = await piezaConCodigo(await createClient(), codigo)
  if (!id) notFound()
  redirect(rutaDePieza(id))
}
