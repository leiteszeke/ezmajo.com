<?php

/**
 * Guide controller.
 */

namespace Extendify\AgentX\Controllers;

defined('ABSPATH') || die('No direct access.');

use Extendify\AgentX\BookingsGuide;
use Extendify\AgentX\Guide;
use Extendify\AgentX\StoreGuide;
use Extendify\Assist\Controllers\DomainsSuggestionController;

/**
 * Saves the Site Guide's progress from the agent.
 */
class GuideController
{
    public static function update(\WP_REST_Request $request)
    {
        $params = $request->get_json_params() ?: [];
        $saved = Guide::markDone(\sanitize_key((string) ($params['step'] ?? '')), !empty($params['finishes']));
        return \is_wp_error($saved) ? $saved : new \WP_REST_Response($saved);
    }

    public static function store()
    {
        $store = StoreGuide::current();
        return $store === null
            ? StoreGuide::refused('WooCommerce is not set up for this user.', 403)
            : new \WP_REST_Response($store);
    }

    public static function storeStep(\WP_REST_Request $request)
    {
        $params = $request->get_json_params() ?: [];
        $saved = StoreGuide::markDone(\sanitize_key((string) ($params['step'] ?? '')));
        return \is_wp_error($saved) ? $saved : new \WP_REST_Response($saved);
    }

    // The user may have just edited on simplybook.me.
    public static function bookings()
    {
        $bookings = BookingsGuide::current(true);
        return $bookings === null
            ? BookingsGuide::unconnected()
            : new \WP_REST_Response($bookings);
    }

    public static function bookingsStep(\WP_REST_Request $request)
    {
        $params = $request->get_json_params() ?: [];
        $saved = BookingsGuide::markDone(\sanitize_key((string) ($params['step'] ?? '')));
        return \is_wp_error($saved) ? $saved : new \WP_REST_Response($saved);
    }

    // A new site's scheduled domain fetch may not have run yet.
    public static function domains()
    {
        $domains = \get_transient('extendify_domains');
        if ($domains === false) {
            $domains = DomainsSuggestionController::refreshCache();
        }

        return new \WP_REST_Response(['domains' => is_array($domains) ? array_values($domains) : []]);
    }
}
