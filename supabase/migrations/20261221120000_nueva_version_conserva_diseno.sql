-- A hand text edit of a carousel keeps the same PDF, so it keeps the design and theme the slides are drawn from.
-- Without them the piece showed no slides and could not be signed (2026-12-21: 12 carousels after removing links).
-- Another PDF has no known design: the version goes without one, as before.
create or replace function public.nueva_version(
  p_pieza uuid, p_texto text,
  p_titulo text default null, p_archivo_ruta text default null, p_archivo_sha256 text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_estado text;
  v_ultima record;
  v_mismo_pdf boolean;
  v_id uuid;
begin
  if not public.es_dueno(public.marca_de_pieza(p_pieza)) then
    raise exception using errcode = '42501', message = 'solo_el_dueno_cambia_piezas';
  end if;
  select estado into v_estado from public.piezas where id = p_pieza for update;
  if v_estado not in ('por_aprobar', 'en_reserva', 'programada', 'a_mano') then
    raise exception using errcode = '22023', message = 'pieza_no_editable';
  end if;
  select numero, archivo_ruta, archivo_sha256, tema, diseno into v_ultima
    from public.versiones where pieza_id = p_pieza order by numero desc limit 1;
  v_mismo_pdf := p_archivo_sha256 is not null
    and p_archivo_ruta is not distinct from v_ultima.archivo_ruta
    and p_archivo_sha256 is not distinct from v_ultima.archivo_sha256;
  insert into public.versiones (pieza_id, numero, texto, titulo, archivo_ruta, archivo_sha256, tema, diseno, creada_por)
  values (p_pieza, coalesce(v_ultima.numero, 0) + 1, p_texto, p_titulo, p_archivo_ruta, p_archivo_sha256,
          case when v_mismo_pdf then v_ultima.tema end, case when v_mismo_pdf then v_ultima.diseno end, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
