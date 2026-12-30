-- Payment Service dedicated database (payment_db on payment-db container)
CREATE TABLE IF NOT EXISTS payments (
  payment_id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(32) NOT NULL,
  idempotency_key VARCHAR(128) UNIQUE NOT NULL,
  amount BIGINT NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
