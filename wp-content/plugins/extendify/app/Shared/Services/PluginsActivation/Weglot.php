<?php

namespace Extendify\Shared\Services\PluginsActivation;

defined('ABSPATH') || die('No direct access.');

use Extendify\Shared\Services\WeglotProject;

class Weglot extends PluginActivation
{
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound
    const INVITE_ABILITY = 'weglot/invite-owner';
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound
    const INVITED_OPTION = 'extendify_weglot_owner_invited';

    public static function slug(): string
    {
        return 'weglot';
    }

    public static function isEligible(): bool
    {
        return !\get_option(self::INVITED_OPTION) && self::hasAbilities();
    }

    public static function createAccount(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!static::isActive()) {
            return static::pluginNotActiveResponse();
        }

        if (!self::hasAbilities()) {
            return new \WP_REST_Response([
                'code' => 'weglot_abilities_unavailable',
                'message' => \__('This Weglot version cannot create a project.', 'extendify-local'),
            ], 424);
        }

        // AutoLaunch connects the project; this covers a build where Weglot's API was down.
        $connected = WeglotProject::connect();
        if (\is_wp_error($connected)) {
            return static::errorResponse($connected);
        }

        $result = \wp_get_ability(self::INVITE_ABILITY)->execute([
            'email' => \sanitize_email($request->get_param('email')),
        ]);

        if (\is_wp_error($result)) {
            return static::errorResponse($result);
        }

        \update_option(self::INVITED_OPTION, true);
        return new \WP_REST_Response($result);
    }

    private static function hasAbilities(): bool
    {
        return \function_exists('wp_has_ability')
            && \wp_has_ability(WeglotProject::SETUP_ABILITY)
            && \wp_has_ability(self::INVITE_ABILITY);
    }
}
