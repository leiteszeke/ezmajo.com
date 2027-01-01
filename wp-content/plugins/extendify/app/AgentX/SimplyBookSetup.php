<?php

/**
 * SimplyBook, set up before its abilities run.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

use SimplyBook\Bootstrap\App;

/**
 * Gives administrators the capability every SimplyBook ability checks.
 */
class SimplyBookSetup
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const CAPABILITY = 'simplybook_manage';
    const CATEGORY = 'simplybook';
    const PAGE = 'admin.php?page=simplybook-integration';
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static function register()
    {
        \add_action('admin_init', [self::class, 'grant']);
        \add_action('rest_api_init', [self::class, 'grant']);
    }

    // Blocks a non-admin request from changing roles; only administrators get it, as on activation.
    public static function grant()
    {
        if (!self::active() || !\current_user_can('manage_options')) {
            return;
        }

        // An install that skipped SimplyBook's activation left every one of its abilities refused.
        $role = \get_role('administrator');
        if ($role && !$role->has_cap(self::CAPABILITY)) {
            $role->add_cap(self::CAPABILITY);
        }
    }

    // Another plugin's autoloader still finds SimplyBook's classes once it's deactivated.
    private static function active()
    {
        return \class_exists('\\SimplyBook\\Bootstrap\\Plugin', false);
    }

    // Onboarding is marked done before the account exists.
    public static function connected()
    {
        return self::active() && (bool) \get_option('simplybook_token_admin');
    }

    public static function setupPage()
    {
        // Unconnected, every SimplyBook list comes back empty, read as a business with nothing to book.
        if (!self::active() || self::connected()) {
            return null;
        }

        return \admin_url(self::PAGE);
    }

    /**
     * Runs one of SimplyBook's CRUD endpoints, keeping its validation and messages.
     *
     * @param string       $endpoint - The endpoint's class.
     * @param string       $method   - The HTTP method.
     * @param array        $params   - The request's fields.
     * @param integer|null $id       - The item's id, for one item.
     * @return array|\WP_Error
     */
    public static function send($endpoint, $method, array $params = [], $id = null)
    {
        // Its routes register only on its own URLs.
        $request = new \WP_REST_Request($method);
        $request->set_body_params($params);
        if ($id !== null) {
            $request->set_url_params(['id' => (string) $id]);
        }

        $handler = App::getInstance()->get($endpoint);
        $response = $id === null
            ? $handler->handleCollectionRequest($request)
            : $handler->handleSingleRequest($request);

        $body = $response->get_data();
        if ($response->get_status() < 400) {
            return $body['data'] ?? [];
        }

        $data = $body['data'] ?? [];
        $errors = $body['errors'] ?? [];
        $reasons = [];
        foreach ($errors as $field => $messages) {
            $reasons[] = $field . ': ' . implode(' ', (array) $messages);
        }

        if (is_string($data['error'] ?? null)) {
            $reasons[] = $data['error'];
        }

        return new \WP_Error(
            ($data['code'] ?? '') === 'limit_reached' ? 'limit_reached' : 'simplybook_refused',
            trim(($body['message'] ?? '') . ' ' . implode(' ', $reasons)),
            ['status' => $response->get_status(), 'errors' => $errors]
        );
    }
}
