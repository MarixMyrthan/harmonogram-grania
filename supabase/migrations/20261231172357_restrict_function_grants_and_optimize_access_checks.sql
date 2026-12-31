-- Reguły RLS nadal korzystają z uprawnień roli authenticated do tych funkcji.
revoke execute on function public.is_active_member() from public, anon;
revoke execute on function public.is_admin_user() from public, anon;
revoke execute on function public.is_candidate_game_day(date) from public, anon;

-- Odrzucone propozycje usuwa wyzwalacz po zapisaniu głosu.
revoke execute on function public.remove_rejected_game_idea() from public, anon, authenticated;

grant execute on function
  public.is_active_member(),
  public.is_admin_user(),
  public.is_candidate_game_day(date),
  public.remove_rejected_game_idea()
to service_role;

-- Podzapytania pozwalają uniknąć wywołania auth.uid dla każdego wiersza.
alter policy "members can update their own profile"
on public.profiles
using (public.is_active_member() and id = (select auth.uid()))
with check (public.is_active_member() and id = (select auth.uid()));

alter policy "members can add only their own availability"
on public.availability
with check (public.is_active_member() and user_id = (select auth.uid()));

alter policy "members can update only their own availability"
on public.availability
using (public.is_active_member() and user_id = (select auth.uid()))
with check (public.is_active_member() and user_id = (select auth.uid()));

alter policy "members can delete only their own availability"
on public.availability
using (public.is_active_member() and user_id = (select auth.uid()));

alter policy "active members can send chat messages"
on public.chat_messages
with check (
  public.is_active_member()
  and user_id = (select auth.uid())
  and char_length(btrim(message)) between 1 and 500
);

alter policy "active members can add meeting ideas"
on public.meeting_ideas
with check (
  public.is_active_member()
  and author_id = (select auth.uid())
  and title = btrim(title)
  and public.is_candidate_game_day(day)
);

alter policy "members can add their own idea vote"
on public.meeting_idea_votes
with check (
  public.is_active_member()
  and user_id = (select auth.uid())
  and exists (
    select 1 from public.meeting_ideas
    where id = idea_id and day >= current_date
  )
);

alter policy "members can update their own idea vote"
on public.meeting_idea_votes
using (public.is_active_member() and user_id = (select auth.uid()))
with check (
  public.is_active_member()
  and user_id = (select auth.uid())
  and exists (
    select 1 from public.meeting_ideas
    where id = idea_id and day >= current_date
  )
);

alter policy "members can withdraw their own idea vote"
on public.meeting_idea_votes
using (public.is_active_member() and user_id = (select auth.uid()));
