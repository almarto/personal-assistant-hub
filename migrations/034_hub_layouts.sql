-- migrations/034_hub_layouts.sql
-- The order and the hidden cards each user picked for the home page. Users
-- without a row see the default order.

CREATE TABLE IF NOT EXISTS hub_layouts (
    user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
    visible TEXT[] NOT NULL DEFAULT '{}',
    hidden TEXT[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
