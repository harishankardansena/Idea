import { describe, expect, it } from 'vitest';
import { PLATFORM_CONSTANTS } from '@chs/shared';
import {
  calculateCashLedgerImpact,
  calculateCommissionAndPayout,
  isProviderEligibleForCashJob,
} from '../src/utils/bookingUtils';
import { calculateDistanceKm } from '../src/utils/geo';

describe('Commission, Cash Ledger Math & Geo Utilities', () => {
  it('computes commission and provider net payout accurately in paise', () => {
    const result = calculateCommissionAndPayout(59900, 15);
    expect(result.platformCommissionPaise).toBe(8985);
    expect(result.providerNetPaise).toBe(50915);
    expect(result.platformCommissionPaise + result.providerNetPaise).toBe(59900);
  });

  it('rounds fractional paise commissions deterministically', () => {
    const result = calculateCommissionAndPayout(19900, 18);
    expect(result.platformCommissionPaise).toBe(3582);
    expect(result.providerNetPaise).toBe(16318);

    const odd = calculateCommissionAndPayout(333, 15); // 49.95 -> 50
    expect(odd.platformCommissionPaise).toBe(50);
    expect(odd.providerNetPaise).toBe(283);
  });

  it('rejects negative amounts and invalid commission percentages', () => {
    expect(() => calculateCommissionAndPayout(-100, 15)).toThrow();
    expect(() => calculateCommissionAndPayout(10000, -1)).toThrow();
    expect(() => calculateCommissionAndPayout(10000, 105)).toThrow();
  });

  it('produces negative ledger delta for CASH jobs', () => {
    const cashImpact = calculateCashLedgerImpact(100000, 15);
    expect(cashImpact.platformCommissionPaise).toBe(15000);
    expect(cashImpact.ledgerDeltaPaise).toBe(-15000);
  });

  it('enforces CASH_COMMISSION_MIN_LEDGER_PAISE threshold (-50000 paise)', () => {
    expect(PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE).toBe(-50000);
    expect(isProviderEligibleForCashJob(0)).toBe(true);
    expect(isProviderEligibleForCashJob(25000)).toBe(true);
    expect(isProviderEligibleForCashJob(-50000)).toBe(true);
    expect(isProviderEligibleForCashJob(-50001)).toBe(false);
  });

  it('computes Haversine distance accurately for Bilaspur coordinates', () => {
    // Same point -> 0 km
    expect(calculateDistanceKm(22.0797, 82.1409, 22.0797, 82.1409)).toBe(0);

    // Nearby Bilaspur points (~0.4-1 km apart)
    const dist = calculateDistanceKm(22.0825, 82.138, 22.0752, 82.1475);
    expect(dist).toBeGreaterThan(0.8);
    expect(dist).toBeLessThan(1.8);
  });
});
