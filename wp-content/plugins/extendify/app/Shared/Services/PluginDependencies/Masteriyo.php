<?php

/**
 * Masteriyo pattern replacement.
 */

namespace Extendify\Shared\Services\PluginDependencies;

defined('ABSPATH') || die('No direct access.');

/**
 * Masteriyo pattern replacement class.
 */

class Masteriyo
{
    /**
     * The plugin slug.
     *
     * @var string
     */
    public static $slug = 'learning-management-system/lms.php';

    /**
     * Replace the placeholder for Masteriyo.
     *
     * @param mixed  $code    - The code data.
     * @param string $key     - The plugin key.
     * @param string $newCode - The plugin pattern code.
     * @return mixed
     */
    public static function create($code, $key, $newCode)
    {
        if ($key !== 'simple' || !has_block('masteriyo/courses', $newCode)) {
            return $code;
        }

        require_once ABSPATH . 'wp-admin/includes/plugin.php';

        if (!is_plugin_active(self::$slug)) {
            $response = PluginInstaller::installPlugin('learning-management-system', self::$slug);
            if (is_wp_error($response)) {
                return $response;
            }
        }

        return $newCode;
    }
}
