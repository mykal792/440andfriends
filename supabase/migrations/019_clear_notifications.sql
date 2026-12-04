-- 019: "Clear all" in the bell. Members can delete their OWN notifications
-- (nobody else's). A cleared notice is gone for good, and if it hadn't been
-- emailed yet, it won't be.
grant delete on public.notifications to authenticated;

drop policy if exists "clear own notifications" on public.notifications;
create policy "clear own notifications" on public.notifications for delete to authenticated
  using (member_key = public.my_key());
