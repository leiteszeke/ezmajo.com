<?php

/**
 * Whether a multilingual plugin shows the page in another language than the site's own.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

/**
 * Names the plugin translating the page in view, since edits there save over the original words.
 */
class Translations
{
    public static function plugin()
    {
        if (self::translatePress()) {
            return 'translatepress';
        }

        if (self::wpml()) {
            return 'wpml';
        }

        if (self::polylang()) {
            return 'polylang';
        }

        if (self::weglot()) {
            return 'weglot';
        }

        return null;
    }

    public static function originalUrl()
    {
        if (!self::weglot() || !function_exists('weglot_get_full_url_no_language')) {
            return null;
        }

        try {
            $url = \weglot_get_full_url_no_language();
        } catch (\Throwable $e) {
            return null;
        }

        // Without it, Weglot's browser-language redirect sends the visitor back to the translation.
        return is_string($url) && $url ? \add_query_arg('wg-choose-original', 'true', $url) : null;
    }

    // Weglot's own "Edit with visual editor" link skips the project's region and the page's language.
    public static function weglotEditorUrl()
    {
        $api = \WeglotWP\Helpers\Helper_API::class;
        if (
            !self::weglot()
            || !function_exists('weglot_get_full_url_no_language')
            || !function_exists('weglot_get_api_key')
            || !method_exists($api, 'build_dashboard_project_url')
            || !method_exists($api, 'get_dashboard_app_url')
            || !method_exists($api, 'get_api_domain')
        ) {
            return null;
        }

        try {
            $services = 'WeglotWP\\Services\\';
            $project = \weglot_get_service($services . 'Option_Service_Weglot')->get_option('project_slug');
            $workspace = \weglot_get_service($services . 'User_Api_Service_Weglot')->get_workspace_slug();
            $language = \weglot_get_service($services . 'Request_Url_Service_Weglot')->get_current_language();
            $original = \weglot_get_full_url_no_language();
            $project = trim((string) $project);
            $workspace = trim((string) $workspace);
            if (!$project || !$workspace || !is_object($language) || !is_string($original) || !$original) {
                return null;
            }

            $page = \weglot_create_url_object($original)->getForLanguage($language);
            if (!is_string($page) || $page === '') {
                return null;
            }

            return $api::build_dashboard_project_url(
                $workspace,
                $project,
                'visual-editor',
                ['lang' => (string) $language->getExternalCode(), 'url' => $page],
                $api::get_dashboard_app_url($api::get_api_domain(\weglot_get_api_key()))
            );
        } catch (\Throwable $e) {
            return null;
        }
    }

    public static function weglotHome($code)
    {
        if (!function_exists('weglot_get_service') || !function_exists('weglot_create_url_object')) {
            return null;
        }

        try {
            $home = self::weglotHomeIn(strtolower($code));
            if ($home) {
                return $home;
            }

            // Weglot caches the project's languages for minutes, and lists one just added seconds later.
            \delete_transient('weglot_cache_cdn');
            $options = \weglot_get_service(\WeglotWP\Services\Option_Service_Weglot::class);
            if (method_exists($options, 'forget_memoized_options')) {
                $options->forget_memoized_options();
            }

            return self::weglotHomeIn(strtolower($code));
        } catch (\Throwable $e) {
            return null;
        }
    }

    private static function weglotHomeIn($code)
    {
        $urls = \weglot_create_url_object(\home_url('/'))->getAllUrls();
        // The first is the original language.
        foreach (array_slice($urls, 1) as $url) {
            $language = $url['language'] ?? null;
            if (!is_object($language) || strtolower((string) $language->getExternalCode()) !== $code) {
                continue;
            }

            if (!empty($url['excluded']) || !is_string($url['url']) || $url['url'] === '') {
                return null;
            }

            return ['url' => $url['url'], 'name' => (string) ($language->getLocalName() ?: $code)];
        }

        return null;
    }

    // TranslatePress keeps the request's language in this global once the request is routed.
    private static function translatePress()
    {
        $settings = \get_option('trp_settings');
        $current = isset($GLOBALS['TRP_LANGUAGE']) ? (string) $GLOBALS['TRP_LANGUAGE'] : '';
        if (!is_array($settings) || empty($settings['default-language']) || $current === '') {
            return false;
        }

        return $current !== (string) $settings['default-language'];
    }

    private static function wpml()
    {
        // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WPML's own filter
        $current = \apply_filters('wpml_current_language', null);
        // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WPML's own filter
        $default = \apply_filters('wpml_default_language', null);
        if (!is_string($current) || !is_string($default) || $current === '' || $default === '') {
            return false;
        }

        return $current !== $default;
    }

    private static function polylang()
    {
        if (!function_exists('pll_current_language') || !function_exists('pll_default_language')) {
            return false;
        }

        $current = \pll_current_language('slug');
        $default = \pll_default_language('slug');
        return $current && $default && $current !== $default;
    }

    private static function weglot()
    {
        if (!function_exists('weglot_get_current_language') || !function_exists('weglot_get_original_language')) {
            return false;
        }

        // Both throw until Weglot has an API key and its services are set up.
        try {
            $current = \weglot_get_current_language();
            $original = \weglot_get_original_language();
        } catch (\Throwable $e) {
            return false;
        }

        return $current && $original && $current !== $original;
    }
}
