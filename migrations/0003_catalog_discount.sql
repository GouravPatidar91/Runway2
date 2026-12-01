ALTER TABLE catalog_products ADD COLUMN original_price REAL;
ALTER TABLE catalog_products ADD COLUMN discount_pct REAL NOT NULL DEFAULT 0;
ALTER TABLE catalog_products ADD COLUMN description TEXT NOT NULL DEFAULT '';

