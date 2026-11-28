const toDay = (value) =>
  value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);

export const toContribution = (row) => ({
  id: row.id,
  day: toDay(row.day),
  label: row.label,
  source: row.source,
  impact: row.impact ?? null,
});

export function createContributionRepository(db) {
  return {
    async listRange(userId, from, to) {
      const { rows } = await db.query(
        `SELECT id, day::text AS day, label, source, impact FROM contributions
         WHERE user_id = $1 AND day BETWEEN $2 AND $3
         ORDER BY day ASC, created_at ASC`,
        [userId, from, to],
      );
      return rows.map(toContribution);
    },

    /**
     * Makes the day's log exactly `items` in a single atomic statement:
     * removes labels no longer present and upserts the rest.
     */
    async replaceDay(userId, day, items) {
      const labels = items.map((item) => item.label);
      const payload = JSON.stringify(
        items.map(({ label, source, impact }) => ({ label, source, impact: impact ?? null })),
      );
      const { rows } = await db.query(
        `WITH removed AS (
           DELETE FROM contributions
           WHERE user_id = $1 AND day = $2 AND NOT (label = ANY($4::text[]))
         )
         INSERT INTO contributions (user_id, day, label, source, impact)
         SELECT $1, $2, x.label, x.source, x.impact
         FROM jsonb_to_recordset($3::jsonb) AS x(label text, source text, impact text)
         ON CONFLICT ON CONSTRAINT contributions_unique_label
         DO UPDATE SET source = EXCLUDED.source, impact = EXCLUDED.impact
         RETURNING id, day::text AS day, label, source, impact`,
        [userId, day, payload, labels],
      );
      return rows.map(toContribution);
    },
  };
}
