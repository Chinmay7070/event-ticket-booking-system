-- The total can reach 10,000,000 paise x 10,000 tickets, far beyond a 32-bit integer.
-- The CHECK is re-created by hand: the old one multiplied two 32-bit integers,
-- which would itself overflow.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_total_matches_unit_price_times_tickets";

-- AlterTable
ALTER TABLE "bookings" ALTER COLUMN "total_price_paise" SET DATA TYPE BIGINT;

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_matches_unit_price_times_tickets"
  CHECK ("total_price_paise" = "unit_price_paise"::BIGINT * "tickets");
