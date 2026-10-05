<?php
declare(strict_types=1);

namespace Saveers\Services;

use PDO;
use Saveers\Http\Api;

/**
 * Voucher issuance and redemption.
 *
 * Vouchers are issued ONLY for an order whose payment has been verified, and
 * exactly once per coupon (unique order_item_id + item_sequence). Each voucher
 * carries an immutable snapshot of the deal, merchant, amounts and terms.
 *
 * Redemption takes a row lock, accepts a voucher once, and writes exactly one
 * immutable redemption row (unique voucher_id). Saveers never collects the
 * merchant offer price: it is recorded as due to the merchant at redemption.
 */
final class VoucherService
{
    public function __construct(private PDO $pdo)
    {
    }

    /**
     * Issue vouchers for a verified-paid order. Idempotent.
     *
     * @return array<int,array<string,mixed>>
     */
    public function issueForOrder(int $orderId): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM orders WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $orderId]);
        $order = $stmt->fetch();
        if (!$order || (string) $order['payment_status'] !== 'verified' || (string) $order['status'] !== 'paid') {
            return [];
        }

        // Every value comes from the ORDER-TIME SNAPSHOT stored on the order
        // item. A later change to the listing can never alter an issued coupon.
        $items = $this->pdo->prepare(
            'SELECT oi.*,
                    COALESCE(NULLIF(oi.merchant_name, \'\'), m.name)                 AS snap_merchant_name,
                    COALESCE(oi.expires_at, d.ends_at)                               AS snap_expires_at,
                    COALESCE(NULLIF(oi.regular_price_cents, 0),
                             ROUND(d.regular_price * 100))                           AS snap_regular_cents,
                    COALESCE(NULLIF(oi.terms_text, \'\'), d.fine_print, \'\')        AS snap_terms
               FROM order_items oi
               JOIN deals d     ON d.id = oi.deal_id
               JOIN merchants m ON m.id = oi.merchant_id
              WHERE oi.order_id = :id'
        );
        $items->execute([':id' => $orderId]);

        $insert = $this->pdo->prepare(
            'INSERT IGNORE INTO vouchers
               (uuid, code, order_id, order_item_id, item_sequence, deal_id, deal_title, merchant_id,
                merchant_name, user_id, status, claim_price_cents, processing_fee_cents,
                offer_price_cents, regular_price_cents, terms_text, issued_at, expires_at)
             VALUES
               (:uuid, :code, :oid, :oiid, :seq, :did, :title, :mid,
                :mname, :uid, :status, :claim, :fee, :offer, :regular, :terms, NOW(), :exp)'
        );

        foreach ($items->fetchAll() as $item) {
            $qty = (int) $item['quantity'];
            $perCouponFee = $qty > 0 ? intdiv((int) $item['processing_fee_cents'], $qty) : 0;
            for ($seq = 1; $seq <= $qty; $seq++) {
                $insert->execute([
                    ':uuid'    => Api::uuid(),
                    ':code'    => $this->newCode(),
                    ':oid'     => $orderId,
                    ':oiid'    => (int) $item['id'],
                    ':seq'     => $seq,
                    ':did'     => (int) $item['deal_id'],
                    ':title'   => (string) $item['deal_title'],
                    ':mid'     => (int) $item['merchant_id'],
                    ':mname'   => (string) $item['snap_merchant_name'],
                    ':uid'     => $order['user_id'] !== null ? (int) $order['user_id'] : null,
                    ':status'  => 'issued',
                    ':claim'   => (int) $item['claim_price_cents'],
                    ':fee'     => $perCouponFee,
                    ':offer'   => (int) $item['offer_price_cents'],
                    ':regular' => (int) $item['snap_regular_cents'],
                    ':terms'   => (string) ($item['snap_terms'] ?? ''),
                    ':exp'     => $item['snap_expires_at'],
                ]);
            }
        }

        return $this->listForOrder($orderId);
    }

    /** @return array<int,array<string,mixed>> */
    public function listForOrder(int $orderId): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM vouchers WHERE order_id = :id AND deleted_at IS NULL ORDER BY id');
        $stmt->execute([':id' => $orderId]);
        return array_map([$this, 'present'], $stmt->fetchAll());
    }

    /** @return array<string,mixed>|null */
    public function findByCode(string $code): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM vouchers WHERE code = :c AND deleted_at IS NULL LIMIT 1');
        $stmt->execute([':c' => strtoupper(trim($code))]);
        $row = $stmt->fetch();
        return $row === false ? null : $this->present($row);
    }

    /**
     * Redeem a voucher exactly once for the owning merchant.
     *
     * @return array{ok:bool,code:string,message:string,voucher?:array<string,mixed>}
     */
    public function redeem(string $code, int $merchantId, ?int $staffUserId = null, ?string $notes = null): array
    {
        $code = strtoupper(trim($code));
        if ($code === '') {
            return ['ok' => false, 'code' => 'invalid_code', 'message' => 'Enter a voucher code.'];
        }

        $this->pdo->beginTransaction();
        try {
            $stmt = $this->pdo->prepare('SELECT * FROM vouchers WHERE code = :c AND deleted_at IS NULL FOR UPDATE');
            $stmt->execute([':c' => $code]);
            $v = $stmt->fetch();

            if (!$v) {
                $this->pdo->rollBack();
                return ['ok' => false, 'code' => 'not_found', 'message' => 'That voucher code was not found.'];
            }
            if ((int) $v['merchant_id'] !== $merchantId) {
                $this->pdo->rollBack();
                return ['ok' => false, 'code' => 'wrong_merchant', 'message' => 'That voucher belongs to a different business.'];
            }

            $paid = $this->pdo->prepare("SELECT status, payment_status FROM orders WHERE id = :id");
            $paid->execute([':id' => (int) $v['order_id']]);
            $order = $paid->fetch();
            if (!$order || (string) $order['payment_status'] !== 'verified') {
                $this->pdo->rollBack();
                return ['ok' => false, 'code' => 'unpaid', 'message' => 'That voucher has not been paid for.'];
            }

            $status = (string) $v['status'];
            if ($status === 'redeemed') {
                $this->pdo->rollBack();
                return ['ok' => false, 'code' => 'already_redeemed', 'message' => 'That voucher was already redeemed.'];
            }
            if (in_array($status, ['refunded', 'void', 'expired'], true)) {
                $this->pdo->rollBack();
                return ['ok' => false, 'code' => $status, 'message' => 'That voucher can no longer be redeemed.'];
            }
            if (!empty($v['expires_at']) && strtotime((string) $v['expires_at']) < time()) {
                $this->pdo->prepare("UPDATE vouchers SET status = 'expired' WHERE id = :id")->execute([':id' => (int) $v['id']]);
                $this->pdo->commit();
                return ['ok' => false, 'code' => 'expired', 'message' => 'The promotional value of that voucher has expired.'];
            }

            $this->pdo->prepare("UPDATE vouchers SET status = 'redeemed', redeemed_at = NOW() WHERE id = :id AND status = 'issued'")
                ->execute([':id' => (int) $v['id']]);

            $this->pdo->prepare(
                'INSERT INTO voucher_redemptions (voucher_id, merchant_id, redeemed_by_user_id, method, offer_paid_cents, notes)
                 VALUES (:vid, :mid, :uid, :method, :offer, :notes)'
            )->execute([
                ':vid'    => (int) $v['id'],
                ':mid'    => $merchantId,
                ':uid'    => $staffUserId,
                ':method' => 'staff_code',
                // Recorded only. Saveers never collects this amount.
                ':offer'  => (int) $v['offer_price_cents'],
                ':notes'  => $notes !== null ? substr($notes, 0, 255) : null,
            ]);

            $this->pdo->commit();
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            return ['ok' => false, 'code' => 'already_redeemed', 'message' => 'That voucher was already redeemed.'];
        }

        return [
            'ok'      => true,
            'code'    => 'redeemed',
            'message' => 'Voucher redeemed.',
            'voucher' => $this->findByCode($code),
        ];
    }

    /** @param array<string,mixed> $row */
    private function present(array $row): array
    {
        return [
            'uuid'                 => (string) $row['uuid'],
            'code'                 => (string) $row['code'],
            'status'               => (string) $row['status'],
            'deal_title'           => (string) ($row['deal_title'] ?? ''),
            'merchant_name'        => (string) ($row['merchant_name'] ?? ''),
            'claim_price_cents'    => (int) $row['claim_price_cents'],
            'processing_fee_cents' => (int) ($row['processing_fee_cents'] ?? 0),
            'offer_price_cents'    => (int) $row['offer_price_cents'],
            'regular_price_cents'  => (int) ($row['regular_price_cents'] ?? 0),
            'merchant_due_cents'   => (int) $row['offer_price_cents'],
            'terms_text'           => (string) ($row['terms_text'] ?? ''),
            'issued_at'            => $row['issued_at'],
            'expires_at'           => $row['expires_at'],
            'redeemed_at'          => $row['redeemed_at'],
            'qr_payload'           => 'saveers:voucher:' . $row['code'],
        ];
    }

    private function newCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $out = '';
        for ($i = 0; $i < 12; $i++) {
            $out .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            if ($i === 3 || $i === 7) {
                $out .= '-';
            }
        }
        return $out;
    }
}
