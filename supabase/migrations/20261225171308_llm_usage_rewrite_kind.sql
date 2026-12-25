alter table vivu.llm_usage_daily
  drop constraint llm_usage_daily_kind_check,
  add constraint llm_usage_daily_kind_check
    check (kind in ('answer', 'embedding', 'check', 'rewrite'));