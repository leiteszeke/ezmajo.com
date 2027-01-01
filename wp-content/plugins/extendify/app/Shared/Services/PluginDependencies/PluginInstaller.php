<?php

/**
 * Install plugins programmatically.
 */

namespace Extendify\Shared\Services\PluginDependencies;

defined('ABSPATH') || die('No direct access.');

use Extendify\Shared\Services\AutoUpdate\AutoUpdate;

/**
 * Install plugins programmatically.
 */

class PluginInstaller
{
    /**
     * Install or activate a required plugin
     *
     * @param string $slug         - The plugin slug.
     * @param string $fallbackPath - The fallback path.
     * @return mixed
     */
    public static function installPlugin($slug, $fallbackPath)
    {
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/plugin.php';
        require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
        require_once ABSPATH . 'wp-admin/includes/plugin-install.php';
        require_once ABSPATH . 'wp-admin/includes/class-language-pack-upgrader.php';

        // Core's upgrader checks no capability, so a sub-site admin or a locked host would get code.
        if (!current_user_can('activate_plugins')) {
            return new \WP_Error('plugin_activate_forbidden', 'You cannot activate plugins on this site.');
        }

        // install() fails with folder_exists on an installed but inactive plugin.
        if (file_exists(WP_PLUGIN_DIR . '/' . $fallbackPath)) {
            return activate_plugin($fallbackPath);
        }

        if (!current_user_can('install_plugins')) {
            return new \WP_Error('plugin_install_forbidden', 'You cannot install plugins on this site.');
        }

        // Retrieve the details of the plugin based on the slug.
        $api = plugins_api(
            'plugin_information',
            [
                'slug'   => $slug,
                'fields' => [
                    'sections'       => false,
                    'language_packs' => true,
                ],
            ]
        );

        if (is_wp_error($api)) {
            return $api;
        }

        $skin     = new \WP_Ajax_Upgrader_Skin();
        $upgrader = new \Plugin_Upgrader($skin);

        $bufferLevel = ob_get_level();
        $result = $upgrader->install($api->download_link);
        // A failed install leaves the skin's header output buffer open.
        while (ob_get_level() > $bufferLevel) {
            ob_end_clean();
        }
        if (is_wp_error($result)) {
            return $result;
        }

        // install() returns null when core rejects a package; the error is only on the skin.
        if ($skin->get_errors()->has_errors()) {
            return $skin->get_errors();
        }

        $file = $upgrader->plugin_info();
        if (!$file) {
            return new \WP_Error('plugin_install_failed', 'The plugin was not installed.');
        }

        if (AutoUpdate::isEnabled()) {
            AutoUpdate::enableAutoUpdateForPlugin($file);
        }

        // Install the language pack if available.
        $currentLocale = get_locale();
        foreach ($api->language_packs as $pack) {
            if ($pack['language'] === $currentLocale) {
                $languageUpgrader = new \Language_Pack_Upgrader($skin);
                $languageUpgrader->upgrade((object) $pack);
                break;
            }
        }

        // Activate the plugin.
        return activate_plugin($file);
    }
}
