-- +goose Up
-- Baris anggaran yang ditandai sudah lunas di satu periode, misalnya kos yang dibayar sebelum
-- mulai mencatat. Baris Rutin yang lunas tidak lagi menyisihkan sisa jatahnya dari Aman dipakai.
CREATE TABLE finance.budget_line_settlements (
  period_id  uuid NOT NULL REFERENCES finance.periods ON DELETE CASCADE,
  line_id    uuid NOT NULL REFERENCES finance.budget_lines ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (period_id, line_id)
);

-- +goose Down
DROP TABLE finance.budget_line_settlements;
