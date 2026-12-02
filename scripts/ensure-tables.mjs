import { DataSource } from "typeorm";

const ds = new DataSource({
  type: "postgres",
  url: process.env.DATABASE_URL,
});

await ds.initialize();
await ds.query(`
  CREATE TABLE IF NOT EXISTS lab_loans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL,
    item_id uuid NOT NULL REFERENCES inventory_items(id),
    asset_tag text NOT NULL,
    borrower text NOT NULL,
    department text NOT NULL,
    due_date date NOT NULL,
    issued_by uuid NOT NULL,
    checked_out_at timestamptz NOT NULL DEFAULT now(),
    inspected_by uuid,
    returned_at timestamptz,
    return_condition text CHECK (return_condition IN ('GOOD','DAMAGED','CALIBRATION_REQUIRED')),
    cleared_at timestamptz,
    cleared_by uuid
  );
  CREATE UNIQUE INDEX IF NOT EXISTS lab_asset_in_custody ON lab_loans (organization_id, lower(asset_tag))
    WHERE returned_at IS NULL OR (return_condition <> 'GOOD' AND cleared_at IS NULL);
`);
console.log("lab_loans table ready");
await ds.destroy();
