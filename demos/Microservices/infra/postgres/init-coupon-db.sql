-- Coupon Service dedicated database (coupon_db on coupon-db container, profile=coupon)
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
