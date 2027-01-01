<?php

namespace Extendify\Shared\Services;

defined('ABSPATH') || die('No direct access.');

use Extendify\Constants;
use Extendify\PartnerData;

class WeglotProject
{
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound
    const SETUP_ABILITY = 'weglot/setup';
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound
    const KEY_OPTION = 'weglot-translate-api_key_private';

    public static function register()
    {
        // Weglot keeps its abilities off by default; AutoLaunch, the agent and MCP need them.
        \add_filter('weglot_abilities_enabled', '__return_true');
    }

    /**
     * @param string|null $targetLocale
     * @return true|\WP_Error
     */
    public static function connect($targetLocale = null)
    {
        if (!\function_exists('wp_has_ability') || !\wp_has_ability(self::SETUP_ABILITY)) {
            return new \WP_Error('weglot_unavailable', 'Weglot cannot be set up on this site.', ['status' => 424]);
        }

        // Weglot creates a new workspace on every call, so a rebuilt site keeps its first project.
        if (\get_option(self::KEY_OPTION)) {
            return true;
        }

        $response = \wp_remote_post(Constants::AI_HOST . '/api/plugins/weglot/project', [
            'headers' => ['Content-Type' => 'application/json'],
            'body' => \wp_json_encode(array_filter([
                'siteId' => \get_option('extendify_site_id'),
                'partnerId' => PartnerData::$id,
                'website' => \home_url(),
                'sourceLocale' => \get_locale(),
                'targetLocale' => $targetLocale,
            ])),
        ]);

        if (\is_wp_error($response)) {
            return $response;
        }

        $status = \wp_remote_retrieve_response_code($response);
        $key = json_decode(\wp_remote_retrieve_body($response), true)['key'] ?? null;
        if ($status !== 200 || !$key) {
            return new \WP_Error(
                'weglot_project_failed',
                \__('The Weglot project could not be created.', 'extendify-local'),
                ['status' => $status >= 400 ? $status : 502]
            );
        }

        $ability = \wp_get_ability(self::SETUP_ABILITY);
        $result = $ability->execute(['api_key' => $key]);
        if (\is_wp_error($result) && $result->get_error_code() === 'weglot_settings_not_saved') {
            $result = $ability->execute(['api_key' => $key]);
        }

        if (\is_wp_error($result)) {
            return $result;
        }

        // Weglot stores the workspace slug only after a fetch, and the editor link in Quick Edit needs it.
        try {
            \weglot_get_service('WeglotWP\\Services\\User_Api_Service_Weglot')->get_workspace_info();
        } catch (\Throwable $e) {
            // The link falls back to the original page until Weglot fetches the slug itself.
        }

        return true;
    }
}
