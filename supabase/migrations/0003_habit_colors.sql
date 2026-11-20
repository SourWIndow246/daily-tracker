-- Daily Tracker: more habit colours.
--
-- The app now offers eight extra colours when making a habit (emerald, cyan, indigo, fuchsia, pink,
-- red, yellow, stone). 0001_init.sql restricted habits.color to the original eight, so Postgres
-- would refuse every pushed habit that uses a new colour (and that one refused row blocks the whole
-- sync push). Widen the check; old values stay valid. Keep in step with categoryColorSchema in
-- src/core/schema.ts.

alter table public.habits drop constraint if exists habits_color_check;
alter table public.habits add constraint habits_color_check check (
  color in (
    'teal','amber','rose','sky','lime','violet','slate','orange',
    'emerald','cyan','indigo','fuchsia','pink','red','yellow','stone'
  )
);
