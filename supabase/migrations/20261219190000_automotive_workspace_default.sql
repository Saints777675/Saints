-- New workspaces open as studios. Existing organizations keep their segment and data.
alter table public.organizations alter column segment set default 'estetica_automotiva';
