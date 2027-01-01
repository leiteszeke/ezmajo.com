<?php

/**
 * Store defaults.
 */

namespace Extendify\AutoLaunch\Services;

defined('ABSPATH') || die('No direct access.');

use Extendify\PartnerData;

/**
 * Sets a new store's currency and country from the partner's config or the site language.
 */
class StoreDefaults
{
    // Arabic spans many currencies, and US English is both plugins' USD default.
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const BY_LOCALE = [
        'ary' => 'MAD',
        'bg_BG' => 'EUR',
        'ca' => 'EUR',
        'cs_CZ' => 'CZK',
        'da_DK' => 'DKK',
        'de_CH' => 'CHF',
        'de_DE' => 'EUR',
        'el' => 'EUR',
        'en_GB' => 'GBP',
        'es_CO' => 'COP',
        'es_ES' => 'EUR',
        'es_MX' => 'MXN',
        'et' => 'EUR',
        'eu' => 'EUR',
        'fi' => 'EUR',
        'fr_BE' => 'EUR',
        'fr_CA' => 'CAD',
        'fr_FR' => 'EUR',
        'he_IL' => 'ILS',
        'hi_IN' => 'INR',
        'hu_HU' => 'HUF',
        'id_ID' => 'IDR',
        'it_IT' => 'EUR',
        'ja' => 'JPY',
        'lt_LT' => 'EUR',
        'lv' => 'EUR',
        'nb_NO' => 'NOK',
        'nl_BE' => 'EUR',
        'nl_NL' => 'EUR',
        'nl_NL_formal' => 'EUR',
        'pl_PL' => 'PLN',
        'pt_BR' => 'BRL',
        'pt_PT' => 'EUR',
        'ro_RO' => 'RON',
        'ru_RU' => 'RUB',
        'sk_SK' => 'EUR',
        'sr_RS' => 'RSD',
        'sv_SE' => 'SEK',
        'tr_TR' => 'TRY',
        'uk' => 'UAH',
        'vi' => 'VND',
    ];

    /**
     * @param string $locale - A WordPress locale.
     * @return string|null - Its currency code, or null when it has no single one.
     */
    public static function forLocale($locale)
    {
        return self::BY_LOCALE[$locale] ?? null;
    }

    /**
     * @return string|null - The currency set, or null when none was.
     */
    public static function apply()
    {
        $localeCurrency = self::forLocale(\get_locale());
        $currency = null;

        if (function_exists('masteriyo_set_setting') && !self::holds('mto-course')) {
            $allowed = \masteriyo_get_currencies();
            $currency = (self::partnerSetting('masteriyo', 'currency', $allowed)
                ?? self::partnerSetting('woocommerce', 'currency', $allowed)
                ?? $localeCurrency);
            if ($currency) {
                \masteriyo_set_setting('payments.currency.currency', $currency);
            }
        }

        if (class_exists('WooCommerce') && !self::holds('product')) {
            $allowed = \get_woocommerce_currencies();
            $currency = (self::partnerSetting('woocommerce', 'currency', $allowed) ?? $localeCurrency);
            if ($currency) {
                \update_option('woocommerce_currency', $currency);
            }

            $country = self::partnerCountry();
            if ($country) {
                \update_option('woocommerce_default_country', $country);
            }
        }

        return $currency;
    }

    /**
     * @param string $plugin - The plugin slug the setting is grouped under.
     * @param string $key - The setting name.
     * @param array $allowed - The owning plugin's own list, keyed by valid value.
     * @return string|null - The partner's value, or null when absent or not in the list.
     */
    private static function partnerSetting($plugin, $key, $allowed)
    {
        $value = (PartnerData::setting('pluginConfig')[$plugin][$key] ?? null);
        return is_string($value) && array_key_exists($value, $allowed) ? $value : null;
    }

    /**
     * @return string|null - The partner's country as WooCommerce stores it, or null when unusable.
     */
    private static function partnerCountry()
    {
        $value = (PartnerData::setting('pluginConfig')['woocommerce']['country'] ?? null);
        if (!is_string($value)) {
            return null;
        }

        $countries = \WC()->countries;
        list($country, $state) = array_pad(explode(':', $value, 2), 2, '');
        if (!array_key_exists($country, $countries->get_countries())) {
            return null;
        }

        $states = $countries->get_states($country);
        if (!$states) {
            return $country;
        }

        return $country . ':' . (array_key_exists($state, $states) ? $state : key($states));
    }

    // A store with content keeps its owner's settings.
    private static function holds($postType)
    {
        return (bool) \get_posts([
            'post_type' => $postType,
            'post_status' => 'any',
            'numberposts' => 1,
            'fields' => 'ids',
        ]);
    }
}
