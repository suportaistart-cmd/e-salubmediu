-- Rolul platformei (Cristi, 16.12.2026): „aplicația nu face ea confirmările de plată și UAT; ea ține evidența și
-- ajută firma la a crea declarațiile de impunere și anexe”. Deci declarația (inițială sau rectificativă) intră în
-- registru și devine ponderea punctului de lucru de îndată ce firma o marchează ca depusă (număr și dată de
-- înregistrare). Scanul declarației înregistrate și dovezile de plată rămân opționale, ca arhivă.
-- confirmata_la înseamnă acum „trecută în registru” (la marcarea ca depusă).
create or replace function public.confirma_declaratie(p_declaratie uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v public.declaratii; v_e public.estimari; v_total numeric; v_c jsonb; v_r numeric := 0; v_rec numeric := 0; v_b numeric := 0;
begin
  select * into v from public.declaratii where id = p_declaratie for update;
  if not found or not public.gestioneaza(v.firma_id) then raise exception 'Fără acces.'; end if;
  if v.confirmata_la is not null then return true; end if;
  if v.stare <> 'depusa' then return false; end if;
  update public.declaratii set confirmata_la = now() where id = v.id;

  select * into v_e from public.estimari where id = v.estimare_id;
  for v_c in select * from jsonb_array_elements(coalesce(v_e.detaliu -> 'categorii', '[]')) loop
    case v_c ->> 'categorie'
      when 'reziduale' then v_r := (v_c ->> 'kg')::numeric;
      when 'reciclabile' then v_rec := (v_c ->> 'kg')::numeric;
      else v_b := (v_c ->> 'kg')::numeric;
    end case;
  end loop;
  v_total := v_r + v_rec + v_b;
  if v_total > 0 then
    insert into public.ponderi_fractii (firma_id, punct_lucru_id, an, declaratie_id, reziduale, reciclabile, biodegradabile)
    values (v.firma_id, v.punct_lucru_id, v.an, v.id,
            round(100 - round(v_rec * 100 / v_total, 2) - round(v_b * 100 / v_total, 2), 2),
            round(v_rec * 100 / v_total, 2), round(v_b * 100 / v_total, 2));
  end if;
  perform public.genereaza_predari_declarate(v.id);
  return true;
end $$;

