SQLC = go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.31.1

.PHONY: sqlc run test
sqlc:
	$(SQLC) generate
run:
	go run ./cmd/api
test:
	go test ./...
