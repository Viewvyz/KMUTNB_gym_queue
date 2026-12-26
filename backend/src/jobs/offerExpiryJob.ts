import { expireOverdueOffers } from '../modules/bookings/bookings.service';

export function startOfferExpiryJob(intervalMs = 15_000) {
  const timer = setInterval(() => {
    expireOverdueOffers().catch((err) => {
      console.error('Offer expiry job error:', err);
    });
  }, intervalMs);
  timer.unref();
  return timer;
}

