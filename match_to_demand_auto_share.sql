-- Include every eligible requirement in internal reverse matching.
do $migration$
declare
  signature regprocedure;
  definition text;
  legacy_condition constant text := 'and r.shared_with_tpg and r.status';
begin
  foreach signature in array array[
    'app.find_team_demand(text,text,numeric)'::regprocedure,
    'app.find_team_demand_filtered(text,text,numeric,text)'::regprocedure
  ]
  loop
    definition := pg_get_functiondef(signature);
    if strpos(definition, legacy_condition) = 0 then
      raise exception 'Expected legacy sharing filter in %', signature;
    end if;
    execute replace(definition, legacy_condition, 'and r.status');
  end loop;
end
$migration$;
