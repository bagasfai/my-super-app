-- +goose Up
-- Filter transaksi yang disimpan ("Tanpa date", "Jajan GoPay"). params menyimpan isi filternya
-- (q, akun, kategori, jenis, tag masuk/keluar, cakupan); tanggal tidak disimpan, jadi filter
-- selalu jalan di periode yang sedang dibuka kecuali cakupannya "semua waktu".
CREATE TABLE finance.saved_filters (
  id         uuid PRIMARY KEY,
  user_id    uuid  NOT NULL REFERENCES core.users ON DELETE CASCADE,
  name       text  NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  params     jsonb NOT NULL,
  sort_order int   NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_filters_user_idx ON finance.saved_filters (user_id, sort_order);

-- +goose Down
DROP TABLE finance.saved_filters;
