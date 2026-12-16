-- Migration number: 0031 	 2026-12-16T13:20:44.625Z
CREATE TABLE IF NOT EXISTS slip_image_ref_id(
    transaction_id INT NOT NULL PRIMARY KEY,
    slip_serial_number TEXT NOT NULL UNIQUE
);