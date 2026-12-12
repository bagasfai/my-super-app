-- name: CreateInstallment :one
INSERT INTO finance.installments (id, user_id, account_id, title, principal, installment_amount, total_count,
                                  paid_count_at_start, first_due_date, fee_amount)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
RETURNING *;

-- name: CreateCardInstallment :exec
-- A card purchase split by the bank: the card statement asks for one slice a month, so no bill.
INSERT INTO finance.installments (id, user_id, account_id, title, principal, installment_amount, total_count,
                                  first_due_date, origin_txn_id, fee_amount)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10);

-- name: GetInstallmentForTxn :one
SELECT * FROM finance.installments WHERE origin_txn_id = $1 AND user_id = $2;

-- name: DeleteInstallmentForTxn :exec
DELETE FROM finance.installments WHERE origin_txn_id = $1 AND user_id = $2;

-- name: ListInstallments :many
SELECT * FROM finance.installments WHERE user_id = $1 ORDER BY first_due_date;

-- name: GetInstallment :one
SELECT * FROM finance.installments WHERE id = $1 AND user_id = $2;

-- name: SetInstallmentClosed :exec
UPDATE finance.installments
SET closed_at = CASE WHEN sqlc.arg(closed)::bool THEN COALESCE(closed_at, now()) ELSE NULL END
WHERE id = $1;

-- name: CreateBill :one
INSERT INTO finance.bills (id, user_id, name, kind, amount, frequency, due_day, due_month, pay_from_account_id,
                           category_id, card_account_id, installment_id, starts_on, ends_on)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
RETURNING *;

-- name: ListBills :many
SELECT * FROM finance.bills
WHERE user_id = $1 AND (sqlc.arg(include_archived)::bool OR archived_at IS NULL)
ORDER BY due_day, name;

-- name: GetBill :one
SELECT * FROM finance.bills WHERE id = $1 AND user_id = $2;

-- name: UpdateBill :one
UPDATE finance.bills
SET name                = COALESCE(sqlc.narg(name), name),
    amount              = COALESCE(sqlc.narg(amount), amount),
    due_day             = COALESCE(sqlc.narg(due_day), due_day),
    due_month           = COALESCE(sqlc.narg(due_month), due_month),
    pay_from_account_id = COALESCE(sqlc.narg(pay_from_account_id), pay_from_account_id),
    category_id         = COALESCE(sqlc.narg(category_id), category_id),
    archived_at = CASE
                    WHEN sqlc.narg(archived)::bool IS NULL THEN archived_at
                    WHEN sqlc.narg(archived)::bool THEN COALESCE(archived_at, now())
                    ELSE NULL
                  END
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: ListPayments :many
SELECT bp.* FROM finance.bill_payments bp
JOIN finance.bills b ON b.id = bp.bill_id
WHERE b.user_id = $1
ORDER BY bp.due_date;

-- name: GetPayment :one
SELECT bp.* FROM finance.bill_payments bp
JOIN finance.bills b ON b.id = bp.bill_id
WHERE bp.bill_id = $1 AND bp.due_date = $2 AND b.user_id = $3;

-- name: CreatePayment :exec
INSERT INTO finance.bill_payments (bill_id, due_date, transaction_id, amount, status, paid_on)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: DeletePayment :exec
DELETE FROM finance.bill_payments WHERE bill_id = $1 AND due_date = $2;

-- name: DeletePaymentsForTxn :exec
-- When a payment's transaction is deleted from the ledger, the bill goes back to unpaid.
DELETE FROM finance.bill_payments
WHERE transaction_id IN (
  SELECT t.id FROM finance.transactions t
  WHERE t.user_id = sqlc.arg(user_id)
    AND (t.id = sqlc.arg(txn_id) OR (sqlc.narg(group_id)::uuid IS NOT NULL AND t.transfer_group_id = sqlc.narg(group_id)::uuid))
);

-- name: CardCharges :one
-- What a statement asks for: everything charged to the card in the window, minus refunds.
-- Payments into the card are transfers, so they are left out.
SELECT COALESCE(-SUM(amount), 0)::bigint FROM finance.txn_lines
WHERE user_id = $1 AND account_id = $2 AND kind <> 'transfer'
  AND txn_date BETWEEN sqlc.arg(from_date) AND sqlc.arg(to_date);

-- name: DeleteTransactionsByBillPayment :exec
DELETE FROM finance.transactions
WHERE user_id = sqlc.arg(user_id)
  AND (id = sqlc.arg(txn_id) OR (sqlc.narg(group_id)::uuid IS NOT NULL AND transfer_group_id = sqlc.narg(group_id)::uuid));
