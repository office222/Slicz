<?php
declare(strict_types=1);

namespace Saveers\Services;

use PDO;

/**
 * Reads platform_settings. Only rows flagged is_public = 1 are ever exposed
 * through the public catalog API.
 */
final class SettingsService
{
    public function __construct(private PDO $pdo)
    {
    }

    /** @return array<string,string> */
    public function all(): array
    {
        $rows = $this->pdo->query('SELECT setting_key, value_text FROM platform_settings')->fetchAll();
        $out = [];
        foreach ($rows as $r) {
            $out[$r['setting_key']] = (string) $r['value_text'];
        }
        return $out;
    }

    /** @return array<string,string> */
    public function publicOnly(): array
    {
        $rows = $this->pdo->query('SELECT setting_key, value_text FROM platform_settings WHERE is_public = 1')->fetchAll();
        $out = [];
        foreach ($rows as $r) {
            $out[$r['setting_key']] = (string) $r['value_text'];
        }
        return $out;
    }

    public function feeCalculator(): FeeCalculator
    {
        return FeeCalculator::fromSettings($this->all());
    }
}
