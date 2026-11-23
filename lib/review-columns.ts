// Columns the exploration_review migration added to review_rounds and review_items (kind, render_id).
// The template review still reads them; before that migration every round is a template round.
export const MIGRATION_HINT = 'Apply supabase/migrations/20261028000000_exploration_review.sql first.';
// A column the migration adds is missing (Postgres 42703, or PostgREST's schema cache PGRST204).
export const missingColumn = (e: { code?: string; message?: string } | null) => !!e && (e.code === '42703' || e.code === 'PGRST204' || /column .*kind|render_id/.test(e.message ?? ''));
