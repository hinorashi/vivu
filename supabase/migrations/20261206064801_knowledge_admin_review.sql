-- Tư liệu Quê Bác được duyệt và sửa trên trang admin. Repo chỉ chứa bản nháp để nạp lần đầu;
-- sau đó DB là nguồn sự thật cho nội dung và trạng thái duyệt.
create extension if not exists unaccent with schema extensions;

alter table vivu.knowledge_articles
  add column reviewed_by uuid references auth.users on delete set null,
  add column reviewed_at timestamptz,
  add constraint knowledge_articles_review_stamp
    check (review_status <> 'approved' or reviewed_at is not null);

create table vivu.knowledge_quiz (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  article_id text not null references vivu.knowledge_articles (id) on delete cascade,
  question text not null check (char_length(question) between 5 and 200),
  choices text[] not null check (cardinality(choices) = 4),
  answer smallint not null check (answer between 0 and 3),
  explanation text not null check (char_length(explanation) between 5 and 300),
  review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'retired')),
  reviewed_by uuid references auth.users on delete set null,
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint knowledge_quiz_review_stamp
    check (review_status <> 'approved' or reviewed_at is not null)
);
create index knowledge_quiz_article_idx on vivu.knowledge_quiz (article_id);

-- Search text, hash and review stamps are derived server-side so admins only edit prose.
create function private.knowledge_article_stamp()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  new.body := btrim(new.body);
  new.search_text := concat_ws(' ', new.title, new.body, btrim(regexp_replace(
    lower(extensions.unaccent('extensions.unaccent'::regdictionary,
      concat_ws(' ', new.title, new.topic, new.body))),
    '[^a-z0-9]+', ' ', 'g')));
  new.content_hash := encode(sha256(convert_to(new.title || E'\n' || new.body, 'UTF8')), 'hex');
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if new.content_hash is distinct from old.content_hash then
      new.embedding := null;
    end if;
  end if;

  if new.review_status <> 'approved' then
    new.reviewed_by := null;
    new.reviewed_at := null;
  elsif tg_op = 'INSERT' then
    new.reviewed_at := coalesce(new.reviewed_at, now());
  elsif old.review_status <> 'approved' or new.content_hash is distinct from old.content_hash then
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;
create trigger knowledge_articles_stamp
before insert or update on vivu.knowledge_articles
for each row execute function private.knowledge_article_stamp();

create function private.knowledge_quiz_stamp()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  content_changed boolean;
begin
  new.question := btrim(new.question);
  new.explanation := btrim(new.explanation);
  new.choices := array(select btrim(c) from unnest(new.choices) with ordinality as u(c, i) order by i);
  if cardinality(new.choices) <> 4
    or (select count(distinct c) from unnest(new.choices) as c) <> 4
    or exists (select 1 from unnest(new.choices) as c where char_length(c) not between 1 and 120) then
    raise exception 'Câu đố cần đúng 4 lựa chọn khác nhau, mỗi lựa chọn 1–120 ký tự.'
      using errcode = '23514';
  end if;

  content_changed := tg_op = 'INSERT'
    or (new.question, new.choices, new.answer, new.explanation)
      is distinct from (old.question, old.choices, old.answer, old.explanation);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;

  if new.review_status <> 'approved' then
    new.reviewed_by := null;
    new.reviewed_at := null;
    return new;
  end if;
  if (tg_op = 'INSERT' or old.review_status <> 'approved') and not exists (
    select 1 from vivu.knowledge_articles a
    where a.id = new.article_id and a.review_status = 'approved'
  ) then
    raise exception 'Hãy duyệt bài gốc trước khi duyệt câu đố.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    new.reviewed_at := coalesce(new.reviewed_at, now());
  elsif old.review_status <> 'approved' or content_changed then
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;
create trigger knowledge_quiz_stamp
before insert or update on vivu.knowledge_quiz
for each row execute function private.knowledge_quiz_stamp();

-- Admins read everything and edit prose/status; seeding and embeddings stay server-side.
alter table vivu.knowledge_quiz enable row level security;
revoke all on vivu.knowledge_quiz from public, anon, authenticated;
grant select, insert, update, delete on vivu.knowledge_quiz to service_role;
grant select on vivu.knowledge_articles, vivu.knowledge_quiz to authenticated;
grant update (title, body, review_status) on vivu.knowledge_articles to authenticated;
grant update (question, choices, answer, explanation, review_status) on vivu.knowledge_quiz to authenticated;

create policy "Admins read knowledge articles"
on vivu.knowledge_articles for select
to authenticated
using ((select vivu.is_feedback_admin()));

create policy "Admins review knowledge articles"
on vivu.knowledge_articles for update
to authenticated
using ((select vivu.is_feedback_admin()))
with check ((select vivu.is_feedback_admin()));

create policy "Admins read knowledge quiz"
on vivu.knowledge_quiz for select
to authenticated
using ((select vivu.is_feedback_admin()));

create policy "Admins review knowledge quiz"
on vivu.knowledge_quiz for update
to authenticated
using ((select vivu.is_feedback_admin()))
with check ((select vivu.is_feedback_admin()));

-- Public guide content: approved items only, quiz without answers.
create function private.knowledge_guide_content()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'articles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'title', a.title, 'body', a.body,
        'place_ids', to_jsonb(a.place_ids), 'sources', a.sources
      ) order by a.id)
      from vivu.knowledge_articles a
      where a.review_status = 'approved'
    ), '[]'::jsonb),
    'quiz', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'article_id', q.article_id, 'question', q.question, 'choices', to_jsonb(q.choices)
      ) order by q.id)
      from vivu.knowledge_quiz q
      join vivu.knowledge_articles a on a.id = q.article_id
      where q.review_status = 'approved' and a.review_status = 'approved'
    ), '[]'::jsonb)
  );
$$;
revoke all on function private.knowledge_guide_content() from public, anon, authenticated;
grant execute on function private.knowledge_guide_content() to anon, authenticated;

create function vivu.knowledge_guide_content()
returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.knowledge_guide_content(); $$;
revoke all on function vivu.knowledge_guide_content() from public, anon, authenticated;
grant execute on function vivu.knowledge_guide_content() to anon, authenticated;

-- Answers are revealed one question at a time, only after the player picks a choice.
create function private.knowledge_quiz_check(question_id text, choice integer)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('correct', q.answer = choice, 'answer', q.answer, 'explanation', q.explanation)
  from vivu.knowledge_quiz q
  join vivu.knowledge_articles a on a.id = q.article_id
  where q.id = question_id and choice between 0 and 3
    and q.review_status = 'approved' and a.review_status = 'approved';
$$;
revoke all on function private.knowledge_quiz_check(text, integer) from public, anon, authenticated;
grant execute on function private.knowledge_quiz_check(text, integer) to anon, authenticated;

create function vivu.knowledge_quiz_check(question_id text, choice integer)
returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.knowledge_quiz_check(question_id, choice); $$;
revoke all on function vivu.knowledge_quiz_check(text, integer) from public, anon, authenticated;
grant execute on function vivu.knowledge_quiz_check(text, integer) to anon, authenticated;
