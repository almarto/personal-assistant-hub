-- migrations/030_purchases.sql
-- Purchases app ("Compras y Garantías"): stores, assets + readings, purchases,
-- their documents and items. All data is owner-scoped through user_id.

CREATE TABLE IF NOT EXISTS purchase_stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    normalized_name VARCHAR(200) NOT NULL,
    tax_id VARCHAR(30),
    sector VARCHAR(80),
    default_return_days INT NOT NULL DEFAULT 30 CHECK (default_return_days >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (user_id, normalized_name)
);

CREATE TABLE IF NOT EXISTS purchase_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('vehicle', 'home', 'other')),
    reading_unit TEXT CHECK (reading_unit IN ('km', 'hours')),
    archived_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS purchase_assets_user_id_idx ON purchase_assets(user_id);

CREATE TABLE IF NOT EXISTS purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('extracting', 'needs_review', 'extraction_failed', 'confirmed')),
    store_id UUID REFERENCES purchase_stores(id) ON DELETE SET NULL,
    purchased_on DATE,
    total_amount NUMERIC(12, 2),
    tax_amount NUMERIC(12, 2),
    currency CHAR(3) NOT NULL DEFAULT 'EUR',
    payment_method TEXT,
    return_days INT CHECK (return_days >= 0),
    warranty_months INT NOT NULL DEFAULT 36 CHECK (warranty_months >= 0),
    notes TEXT,
    extraction_started_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS purchases_user_id_status_idx ON purchases(user_id, status);

CREATE TABLE IF NOT EXISTS purchase_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'other' CHECK (kind IN ('ticket', 'invoice', 'other')),
    storage_key TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes INT NOT NULL,
    original_filename TEXT NOT NULL,
    extraction_status TEXT NOT NULL DEFAULT 'pending' CHECK (extraction_status IN ('pending', 'done', 'failed')),
    extraction_error TEXT,
    extracted_data JSONB,
    merge_reviewed_at TIMESTAMP WITH TIME ZONE,
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS purchase_documents_purchase_id_idx ON purchase_documents(purchase_id);

CREATE TABLE IF NOT EXISTS purchase_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    position INT NOT NULL,
    description TEXT NOT NULL,
    brand TEXT,
    model TEXT,
    reference TEXT,
    quantity NUMERIC(10, 3) NOT NULL DEFAULT 1,
    unit_price NUMERIC(12, 2),
    line_total NUMERIC(12, 2),
    asset_id UUID REFERENCES purchase_assets(id) ON DELETE SET NULL,
    return_days_override INT CHECK (return_days_override >= 0),
    warranty_months_override INT CHECK (warranty_months_override >= 0),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS purchase_items_purchase_id_idx ON purchase_items(purchase_id);
CREATE INDEX IF NOT EXISTS purchase_items_asset_id_idx ON purchase_items(asset_id);

CREATE TABLE IF NOT EXISTS purchase_asset_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL REFERENCES purchase_assets(id) ON DELETE CASCADE,
    value NUMERIC(12, 1) NOT NULL CHECK (value >= 0),
    read_on DATE NOT NULL,
    purchase_item_id UUID REFERENCES purchase_items(id) ON DELETE SET NULL,
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS purchase_asset_readings_asset_id_read_on_idx ON purchase_asset_readings(asset_id, read_on);
