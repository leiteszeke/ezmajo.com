<?php

/**
 * The options Launch and AutoLaunch read and write.
 */

namespace Extendify\Shared\Services;

defined('ABSPATH') || die('No direct access.');

/**
 * The option names the onboarding flows use, and nothing else.
 */
class OnboardingOptions
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const NAMED = [
        'blogname',
        'blogdescription',
        'permalink_structure',
        'show_on_front',
        'page_on_front',
        'page_for_posts',
        'site_logo',
        'site_icon',
        'woocommerce_shop_page_id',
        'wpforms_activation_redirect',
        'aioseo_activation_redirect',
        '_transient__monsterinsights_activation_redirect',
    ];
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    /**
     * Whether the flows may read or write this option.
     *
     * @param mixed $name - The option name from the request.
     * @return bool
     */
    public static function allowed($name)
    {
        // A multisite sub-site admin holds manage_options but must not set active_plugins or user roles.
        if (!is_string($name)) {
            return false;
        }

        return strpos($name, 'extendify_') === 0 || in_array($name, self::NAMED, true);
    }

    /**
     * The refusal both endpoints send.
     *
     * @return \WP_Error
     */
    public static function refusal()
    {
        $message = 'This option is not one the onboarding flows use.';
        return new \WP_Error('option_not_allowed', $message, ['status' => 403]);
    }
}
