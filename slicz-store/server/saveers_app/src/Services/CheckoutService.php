<?php
declare(strict_types=1);

namespace Saveers\Services;

use PDO;
use RuntimeException;
use Saveers\Http\Api;

/**
 * Server-authoritative Saveers checkout.
 *
 * The browser sends only deal identifiers and quantities. Every price, fee and
 * total is read from MySQL and calculated here, in integer cents. Any price,
 * subtotal or total submitted by the client is ignored entirely.
 *
 * Saveers charges the coupon CLAIM PRICE plus the PROCESSING FEE only.
 * The discounted merchant offer price is paid directly to the merchant at
 * redemption and is never part of the Saveers charge.
 */
final class CheckoutService
{
    public const MERCHANT_WORDING =
        'Pay the discounted offer price directly to the merchant when you redeem your coupon.';

    public function __construct(private PDO $pdo)
    {
    }

    private function fees(): FeeCalculator
    {
        return (new SettingsService($this->pdo))->feeCalculator();
    }

    /**
     * Validate the requested lines against MySQL and price them.
     *
     * @param array<int,array{deal:string,quantity:int}> $items
     * @return array<string,mixed>
     * @throws CheckoutException
     */
    public function quote(array $items): array
    {
        if ($items === []) {
            throw new CheckoutException('empty_cart', 'Your cart is empty.');
        }
        if (count($items) > 20) {
            throw new CheckoutException('too_many_items', 'That is more coupons than one order can hold.');
        }

        $fees = $this->fees();
        $lines = [];

        $claimSubtotal = 0;
        $fixedTotal    = 0;
        $percentTotal  = 0;
        $feeTotal      = 0;
        $merchantDue   = 0;
        $couponCount   = 0;

        foreach ($items as $item) {
            $ref = trim((string) ($item['deal'] ?? ''));
            $qty = (int) ($item['quantity'] ?? 0);
            if ($ref === '') {
                throw new CheckoutException('invalid_item', 'One of the coupons could not be identified.');
            }
            if ($qty < 1 || $qty > 10) {
                throw new CheckoutException('invalid_quantity', 'Choose between 1 and 10 of each coupon.');
            }

            $deal = $this->loadDeal($ref);
            if ($deal === null) {
                throw new CheckoutException('deal_not_found', 'One of these coupons is no longer available.');
            }
            $this->assertPurchasable($deal, $qty);

            $claim = (int) $deal['claim_price_cents'];
            $offer = (int) round(((float) $deal['offer_price']) * 100);
            $regular = (int) round(((float) $deal['regular_price']) * 100);

            // Priced per coupon: the fixed $0.61 applies to every coupon claimed.
            $q = $fees->quote($claim, $offer, $qty);

            $lines[] = [
                'deal_id'                  => (int) $deal['id'],
                'deal_uuid'                => (string) $deal['uuid'],
                'slug'                     => (string) $deal['slug'],
                'max_per_customer'         => (int) $deal['max_per_customer'],
                'title'                    => (string) $deal['title'],
                'merchant_id'              => (int) $deal['merchant_id'],
                'merchant_name'            => (string) $deal['merchant_name'],
                'quantity'                 => $qty,
                'claim_price_cents'        => $claim,
                'claim_subtotal_cents'     => $q['claim_subtotal_cents'],
                'processing_fee_cents'     => $q['processing_fee_cents'],
                'offer_price_cents'        => $offer,
                'regular_price_cents'      => $regular,
                'merchant_due_cents'       => $offer * $qty,
                'line_charged_today_cents' => $q['claim_subtotal_cents'] + $q['processing_fee_cents'],
                'terms_text'               => (string) ($deal['fine_print'] ?? ''),
                'expires_at'               => $deal['ends_at'],
            ];

            $claimSubtotal += $q['claim_subtotal_cents'];
            $fixedTotal    += $q['processing_fixed_cents'];
            $percentTotal  += $q['processing_percent_cents'];
            $feeTotal      += $q['processing_fee_cents'];
            $merchantDue   += $offer * $qty;
            $couponCount   += $qty;
        }

        // Tax stays at zero until an administrator explicitly enables it.
        $taxTotal = $fees->taxOn($claimSubtotal + $feeTotal);
        $total    = $claimSubtotal + $feeTotal + $taxTotal;

        return [
            'currency'                 => 'USD',
            'coupon_count'             => $couponCount,
            'lines'                    => $lines,
            'claim_subtotal_cents'     => $claimSubtotal,
            'processing_fixed_cents'   => $fixedTotal,
            'processing_pct_cents'     => $percentTotal,
            'processing_fee_cents'     => $feeTotal,
            'tax_cents'                => $taxTotal,
            'tax_enabled'              => $fees->taxEnabled(),
            'total_charged_today_cents'=> $total,
            'merchant_due_cents'       => $merchantDue,
            'merchant_note'            => self::MERCHANT_WORDING,
        ];
    }

    /**
     * Create (or return) the pending order for a quote. Never marks it paid.
     *
     * @param array<int,array{deal:string,quantity:int}> $items
     * @param array{email:string,name?:string,user_id?:int|null} $buyer
     * @return array<string,mixed>
     * @throws CheckoutException
     */
    public function createOrder(array $items, array $buyer, string $idempotencyKey): array
    {
        $email = strtolower(trim((string) ($buyer['email'] ?? '')));
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw new CheckoutException('invalid_email', 'Enter a valid email address.');
        }
        $key = substr(trim($idempotencyKey), 0, 80);
        if ($key === '') {
            throw new CheckoutException('missing_key', 'The order could not be started. Please try again.');
        }

        $existing = $this->findByIdempotencyKey($key);
        if ($existing !== null) {
            return $existing;
        }

        $quote = $this->quote($items);

        $this->pdo->beginTransaction();
        try {
            $uuid   = Api::uuid();
            $number = 'SV-' . strtoupper(substr(bin2hex(random_bytes(6)), 0, 10));

            $stmt = $this->pdo->prepare(
                'INSERT INTO orders
                   (uuid, order_number, idempotency_key, user_id, email, status, payment_status,
                    payment_provider, currency, claim_subtotal_cents, processing_fixed_cents,
                    processing_pct_cents, processing_total_cents, tax_cents, total_charged_cents,
                    merchant_due_cents, placed_at)
                 VALUES
                   (:uuid, :num, :key, :uid, :email, :status, :pstatus,
                    :provider, :cur, :claim, :fixed, :pct, :fee, :tax, :total, :due, NOW())'
            );
            $stmt->execute([
                ':uuid'     => $uuid,
                ':num'      => $number,
                ':key'      => $key,
                ':uid'      => isset($buyer['user_id']) && $buyer['user_id'] ? (int) $buyer['user_id'] : null,
                ':email'    => $email,
                ':status'   => 'pending',
                ':pstatus'  => PaymentGateway::isActivated() ? 'pending' : 'awaiting_activation',
                ':provider' => PaymentGateway::PROVIDER,
                ':cur'      => 'USD',
                ':claim'    => $quote['claim_subtotal_cents'],
                ':fixed'    => $quote['processing_fixed_cents'],
                ':pct'      => $quote['processing_pct_cents'],
                ':fee'      => $quote['processing_fee_cents'],
                ':tax'      => $quote['tax_cents'],
                ':total'    => $quote['total_charged_today_cents'],
                ':due'      => $quote['merchant_due_cents'],
            ]);
            $orderId = (int) $this->pdo->lastInsertId();

            // Complete order-time snapshot: the coupon keeps the merchant,
            // title, terms, value and expiry exactly as they were when bought.
            $itemStmt = $this->pdo->prepare(
                'INSERT INTO order_items
                   (order_id, deal_id, merchant_id, merchant_name, deal_title, deal_slug, quantity,
                    claim_price_cents, processing_fee_cents, tax_cents, line_total_cents,
                    offer_price_cents, regular_price_cents, terms_text, expires_at)
                 VALUES (:oid, :did, :mid, :mname, :title, :slug, :qty,
                    :claim, :fee, 0, :line, :offer, :regular, :terms, :exp)'
            );
            foreach ($quote['lines'] as $line) {
                $this->reserveInventory((int) $line['deal_id'], (int) $line['quantity']);
                $this->assertCustomerLimit($email, (int) $line['deal_id'], (int) $line['quantity'], (int) $line['max_per_customer']);
                $itemStmt->execute([
                    ':oid'     => $orderId,
                    ':did'     => $line['deal_id'],
                    ':mid'     => $line['merchant_id'],
                    ':mname'   => $line['merchant_name'],
                    ':title'   => $line['title'],
                    ':slug'    => $line['slug'],
                    ':qty'     => $line['quantity'],
                    ':claim'   => $line['claim_price_cents'],
                    ':fee'     => $line['processing_fee_cents'],
                    ':line'    => $line['line_charged_today_cents'],
                    ':offer'   => $line['offer_price_cents'],
                    ':regular' => $line['regular_price_cents'],
                    ':terms'   => $line['terms_text'],
                    ':exp'     => $line['expires_at'],
                ]);
            }

            $this->pdo->commit();
        } catch (CheckoutException $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            // A concurrent duplicate lost the unique race — return the winner.
            $existing = $this->findByIdempotencyKey($key);
            if ($existing !== null) {
                return $existing;
            }
            throw new CheckoutException('order_failed', 'The order could not be started. Please try again.');
        }

        return $this->orderSummary($orderId) ?? throw new CheckoutException('order_failed', 'The order could not be read back.');
    }

    /** @return array<string,mixed>|null */
    public function findByIdempotencyKey(string $key): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id FROM orders WHERE idempotency_key = :k LIMIT 1');
        $stmt->execute([':k' => $key]);
        $id = $stmt->fetchColumn();
        return $id === false ? null : $this->orderSummary((int) $id);
    }

    /** @return array<string,mixed>|null */
    public function orderSummary(int $orderId): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM orders WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $orderId]);
        $o = $stmt->fetch();
        if (!$o) {
            return null;
        }
        $items = $this->pdo->prepare('SELECT deal_title, quantity, claim_price_cents, processing_fee_cents, line_total_cents, offer_price_cents FROM order_items WHERE order_id = :id');
        $items->execute([':id' => $orderId]);

        return [
            'order_id'                  => (int) $o['id'],
            'order_uuid'                => (string) $o['uuid'],
            'order_number'              => (string) $o['order_number'],
            'email'                     => (string) $o['email'],
            'status'                    => (string) $o['status'],
            'payment_status'            => (string) $o['payment_status'],
            'currency'                  => (string) $o['currency'],
            'claim_subtotal_cents'      => (int) $o['claim_subtotal_cents'],
            'processing_fixed_cents'    => (int) $o['processing_fixed_cents'],
            'processing_pct_cents'      => (int) $o['processing_pct_cents'],
            'processing_fee_cents'      => (int) $o['processing_total_cents'],
            'tax_cents'                 => (int) $o['tax_cents'],
            'total_charged_today_cents' => (int) $o['total_charged_cents'],
            'merchant_due_cents'        => (int) $o['merchant_due_cents'],
            'items'                     => $items->fetchAll(),
            'merchant_note'             => self::MERCHANT_WORDING,
        ];
    }

    /** @return array<string,mixed>|null */
    private function loadDeal(string $ref): ?array
    {
        $sql = 'SELECT d.*, m.name AS merchant_name, m.id AS merchant_id
                  FROM deals d
                  JOIN merchants m ON m.id = d.merchant_id
                 WHERE d.deleted_at IS NULL AND ';
        if (preg_match('/^\d+$/', $ref) === 1) {
            $stmt = $this->pdo->prepare($sql . 'd.id = :v LIMIT 1');
        } elseif (preg_match('/^[0-9a-f-]{36}$/i', $ref) === 1) {
            $stmt = $this->pdo->prepare($sql . 'd.uuid = :v LIMIT 1');
        } else {
            $stmt = $this->pdo->prepare($sql . 'd.slug = :v LIMIT 1');
        }
        $stmt->execute([':v' => $ref]);
        $row = $stmt->fetch();
        return $row === false ? null : $row;
    }

    /** @throws CheckoutException */
    private function assertPurchasable(array $deal, int $qty): void
    {
        // A storefront listing is purchasable only once an administrator has
        // synchronised it into Saveers MySQL and it is complete.
        if (array_key_exists('checkout_enabled', $deal) && (int) $deal['checkout_enabled'] !== 1) {
            throw new CheckoutException(
                'awaiting_sync',
                'Checkout for this coupon is awaiting listing synchronisation.'
            );
        }
        if ((string) $deal['status'] !== 'active') {
            throw new CheckoutException('deal_inactive', 'That coupon is not on sale right now.');
        }
        $now = time();
        if (!empty($deal['starts_at']) && strtotime((string) $deal['starts_at']) > $now) {
            throw new CheckoutException('deal_not_started', 'That coupon has not started yet.');
        }
        if (!empty($deal['ends_at']) && strtotime((string) $deal['ends_at']) < $now) {
            throw new CheckoutException('deal_expired', 'That coupon has expired.');
        }
        if ($deal['inventory_total'] !== null) {
            $left = (int) $deal['inventory_total'] - (int) $deal['inventory_claimed'];
            if ($left < $qty) {
                throw new CheckoutException('out_of_stock', 'That coupon is sold out.');
            }
        }
        $max = (int) $deal['max_per_customer'];
        if ($max > 0 && $qty > $max) {
            throw new CheckoutException('limit_exceeded', 'That is more than the limit per customer for this coupon.');
        }
    }

    /**
     * Claim stock atomically inside the order transaction. Two simultaneous
     * buyers can never take the same last coupon.
     *
     * @throws CheckoutException
     */
    private function reserveInventory(int $dealId, int $qty): void
    {
        $stmt = $this->pdo->prepare(
            'UPDATE deals
                SET inventory_claimed = inventory_claimed + :q
              WHERE id = :id
                AND (inventory_total IS NULL OR inventory_claimed + :q2 <= inventory_total)'
        );
        $stmt->execute([':q' => $qty, ':q2' => $qty, ':id' => $dealId]);
        if ($stmt->rowCount() === 0) {
            throw new CheckoutException('out_of_stock', 'That coupon is sold out.');
        }
    }

    /**
     * Enforce the per-customer limit across every order this buyer has placed.
     *
     * @throws CheckoutException
     */
    private function assertCustomerLimit(string $email, int $dealId, int $qty, int $max): void
    {
        if ($max <= 0) {
            return;
        }
        $stmt = $this->pdo->prepare(
            "SELECT COALESCE(SUM(oi.quantity), 0)
               FROM order_items oi
               JOIN orders o ON o.id = oi.order_id
              WHERE oi.deal_id = :did AND o.email = :email AND o.status <> 'cancelled'"
        );
        $stmt->execute([':did' => $dealId, ':email' => $email]);
        $already = (int) $stmt->fetchColumn();
        if ($already + $qty > $max) {
            throw new CheckoutException(
                'limit_exceeded',
                'That is more than the limit per customer for this coupon.'
            );
        }
    }
}

final class CheckoutException extends RuntimeException
{
    private string $errorCode;

    public function __construct(string $errorCode, string $message)
    {
        $this->errorCode = $errorCode;
        parent::__construct($message);
    }

    public function errorCode(): string
    {
        return $this->errorCode;
    }
}
