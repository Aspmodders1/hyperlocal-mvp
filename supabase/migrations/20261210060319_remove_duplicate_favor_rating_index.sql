-- Remove a verified duplicate unique index. The remaining index enforces the same
-- one-rating-per-user-per-favour constraint.
drop index if exists public.favor_ratings_one_per_user_per_task;
