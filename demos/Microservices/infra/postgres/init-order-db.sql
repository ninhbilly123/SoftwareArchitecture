-- Order Service dedicated database (order_db on order-db container)
CREATE TABLE IF NOT EXISTS orders (
  order_id VARCHAR(32) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  user_email VARCHAR(160) NOT NULL,
  status VARCHAR(32) NOT NULL,
  subtotal BIGINT NOT NULL,
  coupon_code VARCHAR(32),
  discount_amount BIGINT NOT NULL DEFAULT 0,
  total_amount BIGINT NOT NULL,
  payment_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_items (
  item_id SERIAL PRIMARY KEY,
  order_id VARCHAR(32) NOT NULL REFERENCES orders(order_id),
  product_id VARCHAR(32) NOT NULL,
  product_name VARCHAR(160) NOT NULL,
  qty INT NOT NULL CHECK (qty > 0),
  unit_price BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox_events (
  event_id VARCHAR(64) PRIMARY KEY,
  topic VARCHAR(64) NOT NULL,
  payload JSONB NOT NULL,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
