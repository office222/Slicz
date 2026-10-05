<?php
declare(strict_types=1);

namespace Saveers\Services;

use InvalidArgumentException;

/**
 * Saveers fee engine.
 *
 * Saveers charges the customer ONLY:
 *   - the administrator-set coupon claim price
 *   - the processing fee
 *   - tax on Saveers' own charges, when tax is enabled (disabled by default)
 *
 * The discounted offer price is paid by the customer DIRECTLY TO THE MERCHANT
 * at redemption and is never collected or held by Saveers.
 *
 * PROCESSING FEE = $0.61 + 4% of the coupon claim price.
 *
 * All arithmetic is in integer cents. No floating point money.
 */
final class FeeCalculator
{
    public const DEFAULT_FIXED_CENTS = 61;    // $0.61
    public const DEFAULT_PERCENT     = 4.00;  // 4%

    private int $fixedCents;
    private float $percent;
    private bool $taxEnabled;
    private float $taxRatePercent;
    private string $currency;

    public function __construct(
        int $fixedCents = self::DEFAULT_FIXED_CENTS,
        float $percent = self::DEFAULT_PERCENT,
        bool $taxEnabled = false,
        float $taxRatePercent = 0.0,
        string $currency = 'USD'
    ) {
        if ($fixedCents < 0 || $percent < 0 || $taxRatePercent < 0) {
            throw new InvalidArgumentException('Fee components cannot be negative.');
        }
        $this->fixedCents     = $fixedCents;
        $this->percent        = $percent;
        $this->taxEnabled     = $taxEnabled;
        $this->taxRatePercent = $taxRatePercent;
        $this->currency       = $currency;
    }

    /** Build from a platform_settings key/value map. */
    public static function fromSettings(array $s): self
    {
        return new self(
            (int) ($s['processing_fee_fixed_cents'] ?? self::DEFAULT_FIXED_CENTS),
            (float) ($s['processing_fee_percent'] ?? self::DEFAULT_PERCENT),
            (string) ($s['tax_enabled'] ?? '0') === '1',
            (float) ($s['tax_rate_percent'] ?? 0),
            (string) ($s['currency'] ?? 'USD')
        );
    }

    /**
     * @param int $claimPriceCents    administrator-set coupon claim price
     * @param int $offerPriceCents    discounted price paid to the merchant (informational)
     * @param int $quantity           number of coupons
     * @return array<string,mixed>
     */
    public function quote(int $claimPriceCents, int $offerPriceCents = 0, int $quantity = 1): array
    {
        if ($claimPriceCents < 0 || $offerPriceCents < 0 || $quantity < 1) {
            throw new InvalidArgumentException('Invalid quote input.');
        }

        $unitFixed   = $this->fixedCents;
        $unitPercent = self::roundHalfUp($claimPriceCents * $this->percent / 100);
        $unitFee     = $unitFixed + $unitPercent;

        $claimTotal   = $claimPriceCents * $quantity;
        $fixedTotal   = $unitFixed * $quantity;
        $percentTotal = $unitPercent * $quantity;
        $feeTotal     = $unitFee * $quantity;

        $taxBase = $claimTotal + $feeTotal;
        $taxCents = $this->taxEnabled
            ? self::roundHalfUp($taxBase * $this->taxRatePercent / 100)
            : 0;

        $totalToday = $claimTotal + $feeTotal + $taxCents;

        return [
            'currency'                    => $this->currency,
            'quantity'                    => $quantity,
            'claim_price_cents'           => $claimPriceCents,
            'claim_subtotal_cents'        => $claimTotal,
            'processing_fixed_cents'      => $fixedTotal,
            'processing_percent_cents'    => $percentTotal,
            'processing_fee_cents'        => $feeTotal,
            'tax_enabled'                 => $this->taxEnabled,
            'tax_rate_percent'            => $this->taxRatePercent,
            'tax_cents'                   => $taxCents,
            'total_charged_today_cents'   => $totalToday,
            'offer_price_due_merchant_cents' => $offerPriceCents * $quantity,
            'display' => [
                'claim_price'             => self::money($claimTotal),
                'processing_fee'          => self::money($feeTotal),
                'tax'                     => self::money($taxCents),
                'total_charged_today'     => self::money($totalToday),
                'paid_to_merchant_later'  => self::money($offerPriceCents * $quantity),
            ],
            'note' => 'Saveers charges the coupon claim price plus processing fee only. The discounted offer price is paid directly to the merchant at redemption.',
        ];
    }

    /** Tax stays at zero unless an administrator explicitly enabled it. */
    public function taxEnabled(): bool
    {
        return $this->taxEnabled;
    }

    /** Tax on Saveers' own charges only. Never applied to the merchant offer price. */
    public function taxOn(int $baseCents): int
    {
        if (!$this->taxEnabled || $baseCents <= 0) {
            return 0;
        }
        return self::roundHalfUp($baseCents * $this->taxRatePercent / 100);
    }

    private static function roundHalfUp(float $value): int
    {
        return (int) floor($value + 0.5);
    }

    public static function money(int $cents): string
    {
        return '$' . number_format($cents / 100, 2, '.', ',');
    }
}
