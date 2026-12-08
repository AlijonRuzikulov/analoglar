set search_path=registry,public,extensions;
alter table exports add column if not exists request_key text unique;
create or replace function preserve_snapshot() returns trigger language plpgsql as $$
begin
 raise exception 'Historical snapshots are immutable';
end $$;
drop trigger if exists immutable_versions on versions;
create trigger immutable_versions before update or delete on versions for each row execute function preserve_snapshot();
drop trigger if exists immutable_exports on exports;
create trigger immutable_exports before update or delete on exports for each row execute function preserve_snapshot();
