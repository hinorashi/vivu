drop trigger if exists feedback_flood_control on public.feedback;
drop trigger if exists comment_flood_control on public.feedback_comments;
drop function if exists public.prevent_feedback_flood();
