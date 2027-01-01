<?php

/**
 * Masteriyo Integration.
 */

namespace Extendify\AgentX\Integrations;

defined('ABSPATH') || die('No direct access.');

use Extendify\AgentX\Admin;
use Extendify\Config;

class Masteriyo
{
    public function __construct()
    {
        // Its learn page deregisters every style not on this list, including the shell's.
        \add_filter('masteriyo_whitelist_styles_learn_page', [$this, 'keepStyles']);
    }

    public function keepStyles($styles)
    {
        return array_merge((array) $styles, [Admin::HANDLE, Config::$slug . '-shared-common-styles']);
    }
}
