-- +goose Up
-- Rencana pensiun dini (FIRE): satu baris per user. Umur disimpan sebagai tahun lahir supaya
-- tidak basi tiap tahun. Persen disimpan dalam basis poin (850 = 8,5%). Setoran dan pengeluaran
-- NULL = pakai angka dari data transaksi. Angka FIRE = pengeluaran setahun x 25 (aturan 4%).
CREATE TABLE finance.fire_plans (
  user_id            uuid PRIMARY KEY REFERENCES core.users ON DELETE CASCADE,
  birth_year         smallint CHECK (birth_year BETWEEN 1900 AND 2100),
  target_age         smallint NOT NULL DEFAULT 45 CHECK (target_age BETWEEN 18 AND 100),
  return_bp          int NOT NULL DEFAULT 800 CHECK (return_bp BETWEEN 0 AND 3000),
  inflation_bp       int NOT NULL DEFAULT 350 CHECK (inflation_bp BETWEEN 0 AND 2000),
  monthly_contribution bigint CHECK (monthly_contribution >= 0),
  monthly_spend      bigint CHECK (monthly_spend > 0),
  exclude_tags       uuid[] NOT NULL DEFAULT '{}',
  emergency_goal_id  uuid REFERENCES finance.goals ON DELETE SET NULL,
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE finance.fire_plans;
