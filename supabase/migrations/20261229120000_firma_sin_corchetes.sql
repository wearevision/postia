-- A placeholder in brackets («[año]», «[revista]») is a gap somebody still has to fill. Two signed pieces reached the
-- calendar with one inside, so no signature is written for a version that has a bracket in its text, title or slides.
create function public.firma_sin_corchetes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.versiones v
     where v.id = new.version_id
       and (concat_ws(' ', v.texto, v.titulo) ~ '[][]'
            or jsonb_path_exists(v.diseno, 'strict $.** ? (@.type() == "string" && @ like_regex "[\\[\\]]")'))
  ) then
    raise exception using errcode = '22023', message = 'texto_con_corchetes';
  end if;
  return new;
end $$;
revoke execute on function public.firma_sin_corchetes() from public, anon, authenticated;

-- Insert only: both ways of signing insert, and signatures that already exist keep being updated as before.
create trigger firma_sin_corchetes before insert on public.firmas
  for each row execute function public.firma_sin_corchetes();
