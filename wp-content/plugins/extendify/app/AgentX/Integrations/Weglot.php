<?php

/**
 * Weglot Integration.
 */

namespace Extendify\AgentX\Integrations;

defined('ABSPATH') || die('No direct access.');

class Weglot
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const WRITES = [
        'weglot/add-language',
        'weglot/update-language',
        'weglot/remove-language',
        'weglot/add-excluded-block',
        'weglot/update-excluded-block',
        'weglot/remove-excluded-block',
        'weglot/add-excluded-path',
        'weglot/update-excluded-path',
        'weglot/remove-excluded-path',
        'weglot/add-custom-css',
        'weglot/set-custom-css',
        'weglot/clear-custom-css',
        'weglot/add-switcher',
        'weglot/move-switcher',
        'weglot/remove-switcher',
        'weglot/set-auto-switch',
    ];
    const ATTEMPTS = 20;
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static $pause = 500000;

    private static $before = null;

    public static function showSwitcher()
    {
        // Weglot registers its script at the default priority.
        \add_action('wp_enqueue_scripts', [self::class, 'keepSwitcher'], 11);
    }

    public static function keepSwitcher()
    {
        // Weglot hides its language switcher on any page inside an iframe, like the agent's frame.
        \wp_add_inline_script(
            'wp-weglot-js',
            'if (window.WeglotSwitcherControl) window.WeglotSwitcherControl.hideSwitchers = false;'
        );
    }

    public static function refreshAfterWrites()
    {
        \add_action('wp_before_execute_ability', [self::class, 'readSettings']);
        \add_action('wp_after_execute_ability', [self::class, 'waitForSettings'], 10, 3);
    }

    public static function readSettings($name)
    {
        if (!in_array($name, self::WRITES, true) || !function_exists('weglot_get_service')) {
            return;
        }

        self::$before = self::served();
    }

    // Weglot serves settings seconds behind a write, and the next page load caches them for five minutes.
    public static function waitForSettings($name, $input, $result)
    {
        $before = self::$before;
        self::$before = null;
        if (!in_array($name, self::WRITES, true) || $before === null || \is_wp_error($result)) {
            return;
        }

        if (is_array($result) && ($result['status'] ?? null) === 'unchanged') {
            return;
        }

        for ($i = 0; $i < self::ATTEMPTS && self::served() === $before; $i++) {
            usleep(self::$pause);
        }

        \delete_transient('weglot_cache_cdn');
    }

    private static function served()
    {
        \add_filter('weglot_get_options_from_cdn_cache', '__return_false');
        try {
            $options = \weglot_get_service('WeglotWP\\Services\\Option_Service_Weglot');
            $options->forget_memoized_options();
            $read = $options->get_options();
        } catch (\Throwable $e) {
            return null;
        } finally {
            \remove_filter('weglot_get_options_from_cdn_cache', '__return_false');
        }

        return md5((string) \wp_json_encode($read));
    }
}
