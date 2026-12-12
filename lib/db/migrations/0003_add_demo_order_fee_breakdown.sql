-- Preserve existing demo orders with a zero-charge estimated breakdown.
ALTER TABLE demo_orders
ADD COLUMN fee_breakdown JSONB NOT NULL DEFAULT
'{"tradeValue":0,"brokerFee":0,"exchangeFee":0,"regulatoryFee":0,"estimatedTax":0,"fixedCharge":0,"wosaiFee":0,"totalCharges":0,"cashMovement":0,"currency":"PKR","isEstimate":true}'::jsonb;
