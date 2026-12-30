-- Product Service dedicated database (product_db on product-db container)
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
