-- Database-per-Service initialization (5 isolated DBs + 5 least-privilege users)
CREATE USER auth_user WITH PASSWORD 'auth_pass';
CREATE DATABASE auth_db OWNER auth_user;

CREATE USER product_user WITH PASSWORD 'product_pass';
CREATE DATABASE product_db OWNER product_user;

CREATE USER order_user WITH PASSWORD 'order_pass';
CREATE DATABASE order_db OWNER order_user;

CREATE USER payment_user WITH PASSWORD 'payment_pass';
CREATE DATABASE payment_db OWNER payment_user;

CREATE USER coupon_user WITH PASSWORD 'coupon_pass';
CREATE DATABASE coupon_db OWNER coupon_user;

\connect auth_db
CREATE TABLE IF NOT EXISTS users (
  user_id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'CUSTOMER',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO auth_user;

\connect product_db
CREATE TABLE IF NOT EXISTS products (
  product_id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  price BIGINT NOT NULL CHECK (price >= 0),
  stock INT NOT NULL CHECK (stock >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO products (product_id, name, price, stock) VALUES
  ('P001', 'Ban phim co K2 Pro', 1200000, 20),
  ('P002', 'Chuot khong day MX', 550000, 15),
  ('P003', 'Man hinh 27 inch 4K', 4900000, 8)
ON CONFLICT (product_id) DO NOTHING;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO product_user;

\connect order_db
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
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO order_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO order_user;

\connect payment_db
CREATE TABLE IF NOT EXISTS payments (
  payment_id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(32) NOT NULL,
  idempotency_key VARCHAR(128) UNIQUE NOT NULL,
  amount BIGINT NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO payment_user;

\connect coupon_db
CREATE TABLE IF NOT EXISTS coupons (
  code VARCHAR(32) PRIMARY KEY,
  discount_type VARCHAR(16) NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED')),
  discount_value BIGINT NOT NULL CHECK (discount_value > 0),
  min_order_total BIGINT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO coupons (code, discount_type, discount_value, min_order_total, active) VALUES
  ('GIAM10', 'PERCENT', 10, 500000, TRUE),
  ('GIAM50K', 'FIXED', 50000, 300000, TRUE)
ON CONFLICT (code) DO NOTHING;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO coupon_user;
