<?php

/**
 * Report each item's effective auto-update state for insights.
 */

namespace Extendify\Shared\Services\AutoUpdate;

defined('ABSPATH') || die('No direct access.');

/**
 * Mirrors the WP admin screens, so the value matches what the site owner sees.
 */

class AutoUpdateReport
{
    /**
     * Every installed plugin with its version and auto-update state.
     *
     * @return array<int, array{slug: string, version: string, autoUpdate: bool, autoUpdateSource: string}>
     */
    public static function plugins()
    {
        self::requireAdminIncludes();

        $typeEnabled = wp_is_auto_update_enabled_for_type('plugin');
        $updates = get_site_transient('update_plugins');
        $optedIn = (array) get_site_option('auto_update_plugins', []);

        $report = [];
        foreach (get_plugins() as $file => $data) {
            $offer = $updates->response[$file] ?? $updates->no_update[$file] ?? null;
            $report[] = array_merge(
                ['slug' => $file, 'version' => $data['Version']],
                self::pluginState($file, $data, $offer, $typeEnabled, $optedIn)
            );
        }

        return $report;
    }

    /**
     * One plugin's auto-update state, in the Plugins screen's precedence.
     *
     * @return array{autoUpdate: bool, autoUpdateSource: string}
     */
    private static function pluginState($file, $data, $offer, $typeEnabled, $optedIn)
    {
        if (!$typeEnabled) {
            return self::state(false, 'host');
        }

        // Host filters inspect this item, so it must match what the screen passes.
        $item = (object) wp_parse_args(array_merge((array) $offer, $data), [
            'id' => $file,
            'slug' => '',
            'plugin' => $file,
            'new_version' => '',
            'url' => '',
            'package' => '',
            'icons' => [],
            'banners' => [],
            'banners_rtl' => [],
            'tested' => '',
            'requires_php' => '',
            'compatibility' => new \stdClass(),
        ]);

        $forced = wp_is_auto_update_forced_for_item('plugin', null, $item);
        if (!is_null($forced)) {
            return self::state((bool) $forced, 'host');
        }

        if (!$offer) {
            return self::state(false, 'unsupported');
        }

        return self::state(in_array($file, $optedIn, true), 'user');
    }

    /**
     * Every installed theme with its version and auto-update state.
     *
     * @return array<int, array{slug: string, version: string, autoUpdate: bool, autoUpdateSource: string}>
     */
    public static function themes()
    {
        self::requireAdminIncludes();

        $typeEnabled = wp_is_auto_update_enabled_for_type('theme');
        $updates = get_site_transient('update_themes');
        $optedIn = (array) get_site_option('auto_update_themes', []);

        $report = [];
        foreach (wp_get_themes() as $slug => $theme) {
            $offer = $updates->response[$slug] ?? $updates->no_update[$slug] ?? null;
            $report[] = array_merge(
                ['slug' => $slug, 'version' => $theme->get('Version')],
                self::themeState($slug, $offer, $typeEnabled, $optedIn)
            );
        }

        return $report;
    }

    /**
     * One theme's auto-update state, in the Themes screen's precedence.
     *
     * @return array{autoUpdate: bool, autoUpdateSource: string}
     */
    private static function themeState($slug, $offer, $typeEnabled, $optedIn)
    {
        if (!$typeEnabled) {
            return self::state(false, 'host');
        }

        // The Themes screen hides even a forced toggle when there is no update source.
        if (!$offer) {
            return self::state(false, 'unsupported');
        }

        $forced = wp_is_auto_update_forced_for_item('theme', null, (object) $offer);
        if (!is_null($forced)) {
            return self::state((bool) $forced, 'host');
        }

        return self::state(in_array($slug, $optedIn, true), 'user');
    }

    /**
     * Whether core auto-updates to new major versions, as the Updates screen decides it.
     *
     * @return array{autoUpdate: bool, autoUpdateSource: string}
     */
    public static function core()
    {
        if (!class_exists('WP_Automatic_Updater')) {
            require_once ABSPATH . 'wp-admin/includes/class-wp-automatic-updater.php';
        }

        $updater = new \WP_Automatic_Updater();
        if ($updater->is_vcs_checkout(ABSPATH)) {
            return self::state(false, 'host');
        }

        $major = get_site_option('auto_update_core_major', 'unset') === 'enabled';
        $hostDecides = false;

        if (defined('WP_AUTO_UPDATE_CORE')) {
            $constant = constant('WP_AUTO_UPDATE_CORE');
            if (in_array($constant, [true, 'beta', 'rc', 'development', 'branch-development'], true)) {
                $major = true;
            } elseif (in_array($constant, [false, 'minor'], true)) {
                $major = false;
            }
            $hostDecides = true;
        }

        if ($updater->is_disabled()) {
            $major = false;
            $hostDecides = true;
        }

        if (has_filter('allow_major_auto_core_updates')) {
            $hostDecides = true;
        }

        // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- core WP filter
        $major = (bool) apply_filters('allow_major_auto_core_updates', $major);

        return self::state($major, $hostDecides ? 'host' : 'user');
    }

    /**
     * The check-in runs from wp-cron, where these admin files aren't loaded.
     *
     * @return void
     */
    private static function requireAdminIncludes()
    {
        if (!function_exists('get_plugins')) {
            require_once ABSPATH . 'wp-admin/includes/plugin.php';
        }

        if (!function_exists('wp_is_auto_update_enabled_for_type')) {
            require_once ABSPATH . 'wp-admin/includes/update.php';
        }
    }

    /**
     * @return array{autoUpdate: bool, autoUpdateSource: string}
     */
    private static function state($autoUpdate, $source)
    {
        return ['autoUpdate' => $autoUpdate, 'autoUpdateSource' => $source];
    }
}
