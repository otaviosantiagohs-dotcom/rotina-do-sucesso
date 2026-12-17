-- Executar somente no banco Rotina, após a migração de gamificação existente.
begin;
do $$
declare uid uuid; aid uuid;
begin
 select user_id into strict uid from public.profiles where lower(username)='otaviosantiago' and active=true;
 insert into public.rds_game_avatars(name,asset_path,is_default,enabled,created_by)
 values ('Player Otávio','assets/avatars/player-otavio.webp',false,true,uid)
 on conflict(asset_path) do update set is_default=false,enabled=true returning id into aid;
 insert into public.rds_game_awards(avatar_id,user_id,granted_by,reason)
 values(aid,uid,uid,'Avatar personalizado') on conflict(avatar_id,user_id) do nothing;
end $$;
commit;
