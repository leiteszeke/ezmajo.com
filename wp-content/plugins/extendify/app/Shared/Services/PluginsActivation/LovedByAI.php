<?php

namespace Extendify\Shared\Services\PluginsActivation;

defined('ABSPATH') || die('No direct access.');

use Extendify\Constants;
use Extendify\PartnerData;

class LovedByAI extends PluginActivation
{
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound
    const CONNECT_ABILITY = 'lovedbyai/connect';
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound
    const STATUS_ABILITY = 'lovedbyai/status';
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound
    const RETRY_ERRORS = ['lovedbyai_unavailable', 'lovedbyai_invalid_token'];

    public static function slug(): string
    {
        return 'lovedbyai-seo-for-llms-and-ai-search';
    }

    public static function isEligible(): bool
    {
        if (!self::hasAbilities()) {
            return false;
        }

        $status = \wp_get_ability(self::STATUS_ABILITY)->execute();
        return !\is_wp_error($status) && empty($status['connected']);
    }

    public static function createAccount(\WP_REST_Request $request): \WP_REST_Response
    {
        if (!static::isActive()) {
            return static::pluginNotActiveResponse();
        }

        if (!self::hasAbilities()) {
            return new \WP_REST_Response([
                'code' => 'lovedbyai_abilities_unavailable',
                'message' => \__('This LovedByAI version cannot connect the site.', 'extendify-local'),
            ], 424);
        }

        $input = [
            'email' => \sanitize_email($request->get_param('email')),
            // LovedByAI refuses anything but a strict true.
            'terms_agreed' => \rest_sanitize_boolean($request->get_param('termsAgreed')),
            'marketing_consent' => \rest_sanitize_boolean($request->get_param('marketingConsent')),
        ];

        $result = self::connect($input);
        if (\is_wp_error($result) && \in_array($result->get_error_code(), self::RETRY_ERRORS, true)) {
            $result = self::connect($input);
        }

        if (!\is_wp_error($result)) {
            return new \WP_REST_Response($result);
        }

        if ($result->get_error_code() === 'lovedbyai_domain_in_use') {
            return new \WP_REST_Response(['status' => 'domain_in_use']);
        }

        return static::errorResponse($result);
    }

    /**
     * @return array|\WP_Error
     */
    private static function connect(array $input)
    {
        $token = self::fetchToken();
        if (\is_wp_error($token)) {
            return $token;
        }

        return \wp_get_ability(self::CONNECT_ABILITY)->execute(array_merge($input, ['token' => $token]));
    }

    /**
     * @return string|\WP_Error
     */
    private static function fetchToken()
    {
        $response = \wp_remote_post(Constants::AI_HOST . '/api/plugins/lovedbyai/token', [
            'headers' => ['Content-Type' => 'application/json'],
            'body' => \wp_json_encode([
                'siteId' => \get_option('extendify_site_id'),
                'partnerId' => PartnerData::$id,
                'siteUrl' => \home_url(),
            ]),
        ]);

        $status = \is_wp_error($response) ? 0 : \wp_remote_retrieve_response_code($response);
        $token = $status === 200
            ? (json_decode(\wp_remote_retrieve_body($response), true)['token'] ?? null)
            : null;

        if (!$token) {
            return new \WP_Error(
                'lovedbyai_token_failed',
                \__('The LovedByAI connection could not be started.', 'extendify-local'),
                ['status' => $status >= 400 ? $status : 502]
            );
        }

        return $token;
    }

    private static function hasAbilities(): bool
    {
        return \function_exists('wp_has_ability')
            && \wp_has_ability(self::CONNECT_ABILITY)
            && \wp_has_ability(self::STATUS_ABILITY);
    }
}
