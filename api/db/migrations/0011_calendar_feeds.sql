-- +goose Up
-- Link rahasia kalender: Google Calendar / Kalender iPhone mengambil jadwal tagihan lewat URL
-- tanpa cookie, jadi token di URL inilah kuncinya. Tokennya disimpan apa adanya (bukan hash)
-- supaya link bisa ditampilkan lagi; isinya cuma jadwal tagihan yang memang ada di database.
-- Buat ulang = token diganti (link lama mati); hapus = baris dihapus.
CREATE TABLE core.calendar_feeds (
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES core.users ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('bills')),
  token           text NOT NULL UNIQUE CHECK (length(token) >= 32),
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_fetched_at timestamptz,
  UNIQUE (user_id, kind)
);

-- +goose Down
DROP TABLE core.calendar_feeds;
