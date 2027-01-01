<?php

/**
 * Starts WP-Cron for jobs a page load just queued.
 */

namespace Extendify\Shared\Services;

defined('ABSPATH') || die('No direct access.');

/**
 * WP-Cron helpers.
 */
class Cron
{
    /**
     * spawn_cron() ignores DISABLE_WP_CRON, which a site sets to run cron only from the server.
     *
     * @return void
     */
    public static function spawn()
    {
        if (defined('DISABLE_WP_CRON') && constant('DISABLE_WP_CRON')) {
            return;
        }

        \spawn_cron();
    }
}
