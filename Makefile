.PHONY: db db-down api web test e2e sqlc psql

db:        ## start Postgres in Docker (port 5434)
	docker compose up -d --wait
db-down:
	docker compose down
api:       ## Go API on :8080 (runs migrations on start)
	cd api && go run ./cmd/api
web:       ## Next.js on :3100, proxies /api to :8080
	cd web && pnpm dev --port 3100
test:
	cd api && go test ./...
	cd web && pnpm test

e2e:
	cd web && pnpm e2e
sqlc:      ## regenerate Go code after editing db/queries/*.sql
	cd api && $(MAKE) sqlc
psql:
	docker exec -it my_super_app_db psql -U app superapp
