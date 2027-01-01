<?php

/**
 * Masteriyo Controller
 */

namespace Extendify\AutoLaunch\Controllers;

defined('ABSPATH') || die('No direct access.');

use Extendify\AutoLaunch\Services\MasteriyoImporter;

/**
 * Imports sample Masteriyo courses during AutoLaunch.
 */

class MasteriyoController
{
    /**
     * Import the sample courses unless the site already has a published one.
     *
     * @return \WP_REST_Response
     */
    public static function importCourses()
    {
        $existing = get_posts([
            'post_type' => 'mto-course',
            'post_status' => 'publish',
            'numberposts' => 1,
            'fields' => 'ids',
        ]);
        if ($existing) {
            return new \WP_REST_Response(['success' => true]);
        }

        $results = MasteriyoImporter::import();

        if (is_wp_error($results)) {
            return new \WP_REST_Response([
                'success' => false,
                'message' => $results->get_error_message(),
            ]);
        }

        return new \WP_REST_Response(['success' => true]);
    }

    /**
     * Without this add-on, course buyers see an empty WooCommerce order confirmation.
     *
     * @return \WP_REST_Response
     */
    public static function enableWooIntegration()
    {
        if (!function_exists('is_plugin_active')) {
            require_once ABSPATH . 'wp-admin/includes/plugin.php';
        }

        if (!is_plugin_active('woocommerce/woocommerce.php')) {
            return new \WP_REST_Response(['success' => true]);
        }

        try {
            $addon = (new \Masteriyo\AddonsFramework\Addons())->set_active('wc-integration');
        } catch (\Throwable $e) {
            return new \WP_REST_Response(['success' => false]);
        }

        return new \WP_REST_Response(['success' => (bool) $addon]);
    }
}
