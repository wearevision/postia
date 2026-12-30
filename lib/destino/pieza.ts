import type { Db } from "@/lib/supabase/database"
import { ALFABETO } from "./enlace"

const CODIGO = new RegExp(`^[${ALFABETO}]{3}$`)

/** The websites print the code in capitals inside the WhatsApp text («ref. K7M»), and it is typed back by hand. */
function leerCodigo(valor: string): string | null {
  const codigo = valor.trim().toLowerCase()
  return CODIGO.test(codigo) ? codigo : null
}

/** The piece a destination code belongs to, or null when nobody carries it or the person cannot see that piece. */
export async function piezaConCodigo(db: Db, valor: string): Promise<string | null> {
  const codigo = leerCodigo(valor)
  if (!codigo) return null
  const { data, error } = await db.from("piezas").select("id").eq("codigo_ref", codigo).maybeSingle()
  if (error) throw new Error(`No pude buscar la pieza del código: ${error.message}`, { cause: error })
  return data?.id ?? null
}
