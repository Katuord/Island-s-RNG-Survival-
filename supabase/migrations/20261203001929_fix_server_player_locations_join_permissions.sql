-- Fix server join/leave cleanup permissions for player location rows.
-- Clients may delete only their own location rows; reads remain limited to
-- members of the same active server, and position writes remain RPC-only.

grant delete on table public.server_player_locations to authenticated;

drop policy if exists "own player location cleanup" on public.server_player_locations;
create policy "own player location cleanup"
on public.server_player_locations
for delete
to authenticated
using ((select auth.uid()) = user_id);
