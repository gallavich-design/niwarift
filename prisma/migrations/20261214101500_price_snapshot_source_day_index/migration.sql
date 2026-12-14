-- Market movers read every price of one source on one day.
CREATE INDEX "PriceSnapshot_source_day_idx" ON "PriceSnapshot"("source", "day");
