-- LLM calls made by the chat-bot Edge Function, aggregated per day/kind/provider/model.
-- Cost is estimated at call time from the LLM_PRICE_* secrets so later price changes do not rewrite history.
create table vivu.llm_usage_daily (
  day date not null,
  kind text not null check (kind in ('answer', 'embedding', 'check')),
  provider text not null check (char_length(provider) between 1 and 120),
  model text not null check (char_length(model) between 1 and 120),
  call_count integer not null default 0 check (call_count >= 0),
  failure_count integer not null default 0 check (failure_count >= 0),
  input_tokens bigint not null default 0 check (input_tokens >= 0),
  output_tokens bigint not null default 0 check (output_tokens >= 0),
  cost_usd numeric(14, 6) not null default 0 check (cost_usd >= 0),
  unpriced_call_count integer not null default 0 check (unpriced_call_count >= 0),
  last_called_at timestamptz not null default now(),
  primary key (day, kind, provider, model)
);

alter table vivu.llm_usage_daily enable row level security;
revoke all on table vivu.llm_usage_daily from public, anon, authenticated;
grant select, insert, update, delete on table vivu.llm_usage_daily to service_role;

create function vivu.record_llm_usage(
  usage_kind text,
  usage_provider text,
  usage_model text,
  succeeded boolean,
  used_input_tokens bigint default 0,
  used_output_tokens bigint default 0,
  estimated_cost_usd numeric default null
)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into vivu.llm_usage_daily as usage (
    day, kind, provider, model, call_count, failure_count,
    input_tokens, output_tokens, cost_usd, unpriced_call_count, last_called_at
  )
  values (
    timezone('Asia/Ho_Chi_Minh', now())::date,
    usage_kind,
    left(usage_provider, 120),
    left(usage_model, 120),
    1,
    case when succeeded then 0 else 1 end,
    greatest(coalesce(used_input_tokens, 0), 0),
    greatest(coalesce(used_output_tokens, 0), 0),
    greatest(coalesce(estimated_cost_usd, 0), 0),
    case when estimated_cost_usd is null and succeeded then 1 else 0 end,
    now()
  )
  on conflict (day, kind, provider, model) do update
  set call_count = usage.call_count + 1,
      failure_count = usage.failure_count + excluded.failure_count,
      input_tokens = usage.input_tokens + excluded.input_tokens,
      output_tokens = usage.output_tokens + excluded.output_tokens,
      cost_usd = usage.cost_usd + excluded.cost_usd,
      unpriced_call_count = usage.unpriced_call_count + excluded.unpriced_call_count,
      last_called_at = greatest(usage.last_called_at, excluded.last_called_at);
$$;

revoke all on function vivu.record_llm_usage(text, text, text, boolean, bigint, bigint, numeric)
  from public, anon, authenticated;
grant execute on function vivu.record_llm_usage(text, text, text, boolean, bigint, bigint, numeric)
  to service_role;

create function vivu.admin_llm_usage(day_count integer default 30)
returns table (
  day date,
  kind text,
  provider text,
  model text,
  call_count integer,
  failure_count integer,
  input_tokens bigint,
  output_tokens bigint,
  cost_usd numeric,
  unpriced_call_count integer,
  last_called_at timestamptz
)
language plpgsql
stable
security definer
set search_path = vivu, pg_temp
as $$
begin
  if not vivu.is_feedback_admin() then
    raise exception 'Bạn không có quyền quản trị.';
  end if;
  if day_count < 1 or day_count > 366 then
    raise exception 'Số ngày phải từ 1 đến 366.';
  end if;

  return query
  select
    usage.day, usage.kind, usage.provider, usage.model,
    usage.call_count, usage.failure_count,
    usage.input_tokens, usage.output_tokens,
    usage.cost_usd, usage.unpriced_call_count, usage.last_called_at
  from vivu.llm_usage_daily as usage
  where usage.day >= timezone('Asia/Ho_Chi_Minh', now())::date - (day_count - 1)
  order by usage.day desc, usage.cost_usd desc, usage.call_count desc;
end;
$$;

revoke all on function vivu.admin_llm_usage(integer) from public, anon, authenticated;
grant execute on function vivu.admin_llm_usage(integer) to authenticated;
