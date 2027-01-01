<?php

/**
 * What a connection may do, whatever the route it reached says.
 */

namespace Extendify\Mcp;

defined('ABSPATH') || die('No direct access.');

/**
 * Adds refusals on top of a route's own checks, and lifts the option refusal
 * only while a plugin's uninstall routine or an upgrader runs.
 *
 * A refusal throws inside a tool call, where Surface catches it and the model
 * reads why. Outside one it is silent: a throw during shutdown is a fatal
 * error WordPress mails the site owner about.
 */
class Guard
{
    /**
     * @var boolean
     */
    private static $calling = false;

    /**
     * @var boolean
     */
    private static $lifted = false;

    /**
     * @var array
     */
    private static $permitted = [];

    /**
     * @var boolean
     */
    private static $registering = false;

    /**
     * @param callable $call - The call to run.
     * @return mixed
     */
    public static function registering(callable $call)
    {
        self::$registering = true;

        try {
            return $call();
        } finally {
            self::$registering = false;
        }
    }

    /**
     * The named set is the tool's own, so no ability or route can widen it.
     *
     * @param array    $options - The options this one call may write.
     * @param callable $call    - The call to run.
     * @return mixed
     */
    public static function permitting(array $options, callable $call)
    {
        self::$permitted = $options;

        try {
            return $call();
        } finally {
            self::$permitted = [];
        }
    }

    /**
     * Never lifted on a request, so a write deferred to shutdown still lands inside it.
     * Core fires no generic filter before a network option write, so on a multisite those pass.
     *
     * @return void
     */
    public static function mark()
    {
        foreach (self::hooks() as list($hook, $method, $priority, $arguments)) {
            \add_filter($hook, [self::class, $method], $priority, $arguments);
        }
    }

    /**
     * wp-cron runs every due event in one process, so the events after a job must write freely.
     *
     * @return void
     */
    public static function unmark()
    {
        foreach (self::hooks() as list($hook, $method, $priority)) {
            \remove_filter($hook, [self::class, $method], $priority);
        }
    }

    /**
     * @return array - Each hook, the method it calls, its priority and how many arguments it takes.
     */
    private static function hooks()
    {
        $hooks = [
            // Last, or a later filter can change a value after it passes here.
            ['pre_update_option', 'refuseOption', PHP_INT_MAX, 3],
            ['add_option', 'refuseOptionChange', 10, 2],
            ['delete_option', 'refuseOptionChange', 10, 1],
            ['pre_uninstall_plugin', 'lift', 10, 1],
            ['delete_plugin', 'hold', 10, 1],
        ];
        foreach (['add', 'update', 'delete'] as $change) {
            $hooks[] = [$change . '_user_metadata', 'refuseRole', 10, 4];
        }

        return $hooks;
    }

    /**
     * @param callable $call - The tool call to run.
     * @return mixed
     */
    public static function during(callable $call)
    {
        self::$calling = true;
        try {
            return $call();
        } finally {
            self::$calling = false;
            self::$lifted = false;
        }
    }

    /**
     * switch_theme(), default_role and users_can_register all arrive here as option writes.
     *
     * @param mixed  $value    - The value being written.
     * @param string $option   - The option being written.
     * @param mixed  $oldValue - The value it holds now.
     * @return mixed
     */
    public static function refuseOption($value, $option, $oldValue)
    {
        if (self::exempt($option) || self::$lifted || self::recordsCheckout($option, $value, $oldValue)) {
            return $value;
        }

        if (self::queuesCancellation($option, $value)) {
            return $value;
        }

        // Core skips an unchanged write too, but only after this filter runs.
        if ($value === $oldValue || \maybe_serialize($value) === \maybe_serialize($oldValue)) {
            return $value;
        }

        if (!self::$calling) {
            return $oldValue;
        }

        self::refuse($option);
    }

    /**
     * An action cannot answer for the write, so add_option() and delete_option() are held only during a call.
     *
     * @param string $option - The option being added or deleted.
     * @param mixed  $value  - The value being added, or null on a delete.
     * @return void
     */
    public static function refuseOptionChange($option, $value = null)
    {
        if (self::exempt($option) || self::$lifted || !self::$calling || self::queuesCancellation($option, $value)) {
            return;
        }

        self::refuse($option);
    }

    /**
     * A role is a usermeta row, so switching one is not an option write.
     *
     * @param mixed   $check  - Null until a filter answers for the write.
     * @param integer $userId - The user whose meta is being written.
     * @param string  $key    - The meta key.
     * @param mixed   $value  - The capabilities being written.
     * @return mixed
     */
    public static function refuseRole($check, $userId, $key, $value)
    {
        if (!preg_match(self::capabilitiesKey(), $key) || self::allowedRole($userId, $key, $value)) {
            return $check;
        }

        if (!self::$calling) {
            return false;
        }

        throw new Refused('Changing a user role is not something a connection may do.', 'extendify_mcp_role');
    }

    /**
     * Refusing an uninstall routine's or an upgrader's own option writes would abort it half-run.
     * Role writes stay refused throughout.
     *
     * @return void
     */
    public static function lift()
    {
        self::$lifted = self::$calling;
    }

    /**
     * @return void
     */
    public static function hold()
    {
        self::$lifted = false;
    }

    /**
     * Refusing every first role would stop an ability registering a customer or an author.
     *
     * @param integer $userId - The user whose meta is being written.
     * @param string  $key    - The capabilities meta key.
     * @param mixed   $value  - The capabilities being written.
     * @return boolean
     */
    private static function allowedRole($userId, $key, $value)
    {
        $roles = array_keys(array_filter((array) $value));
        // Inserting an account writes its capabilities more than once, and one of those writes is empty.
        if (self::$registering) {
            return self::below($roles);
        }

        return \get_user_meta($userId, $key, true) === '' && $roles !== [] && self::below($roles);
    }

    /**
     * @param array $roles - The roles a capabilities write names.
     * @return boolean - Whether each one exists and manages nothing.
     */
    private static function below(array $roles)
    {
        foreach ($roles as $role) {
            $granted = \get_role($role);
            if (!$granted || $granted->has_cap('manage_options')) {
                return false;
            }
        }

        return true;
    }

    /**
     * @param string $option - The option being written.
     * @return boolean
     */
    private static function exempt($option)
    {
        // Core's transients and WPForms' own copy of them are cache entries, which escalate nothing.
        foreach (['_transient_', '_site_transient_', '_wpforms_transient_'] as $cache) {
            if (strpos($option, $cache) === 0) {
                return true;
            }
        }

        // A tool that writes settings names them for the duration of its own call.
        if (in_array($option, self::$permitted, true)) {
            return true;
        }

        // Core and other plugins write these mid-save; refusing one fails a save that already landed.
        $caches = [
            'user_count',
            'fresh_site',
            'wp_calendar_block_has_published_posts',
            'wpforms_dashboard_cache_generation',
            'wpforms_forms_first_created',
            'woocommerce_task_list_tracked_completed_tasks',
            'wpsc_feed_list',
            '_simplybook_pages_with_shortcode',
            'simplybook_tasks',
            'simplybook_notices',
            'fusion_dynamic_css_ids',
            'tribe_last_updated_option',
            'tribe_last_save_post',
            'tribe_last_generate_rewrite_rules',
        ];
        if (in_array($option, $caches, true)) {
            return true;
        }

        // set_auto_updates writes these, and an update schedule grants nothing either.
        if (in_array($option, ['auto_update_plugins', 'auto_update_themes'], true)) {
            return true;
        }

        // Imagify queues an upload's optimization here, and the queue runs only Imagify's own optimizer.
        if (strpos($option, 'imagify_optimize_media_batch_') === 0) {
            return true;
        }

        // Jetpack's sync, bundled in WooCommerce, logs past home and site URLs here on user changes.
        if (strpos($option, 'jetpack_sync_https_history_') === 0) {
            return true;
        }

        // Jobs::start() schedules here, and a cron event runs only code the site already hooks.
        if ($option === 'cron') {
            return true;
        }

        // A term write rebuilds this cache, and a term cache escalates nothing.
        return substr($option, -9) === '_children' && \is_taxonomy_hierarchical(substr($option, 0, -9));
    }

    /**
     * Masteriyo creates its Checkout page as a paid course is published. The rest of
     * its settings stay refused: they open student and instructor sign-up.
     *
     * @param string $option   - The option being written.
     * @param mixed  $value    - The value being written.
     * @param mixed  $oldValue - The value it holds now.
     * @return boolean - Whether the write changes only the Checkout page id.
     */
    private static function recordsCheckout($option, $value, $oldValue)
    {
        if ($option !== 'masteriyo_settings' || !is_array($oldValue) || !is_array($value['general']['pages'] ?? null)) {
            return false;
        }

        $value['general']['pages']['checkout_page_id'] = $oldValue['general']['pages']['checkout_page_id'] ?? null;

        return $value === $oldValue;
    }

    /**
     * Duplicator cancels a backup by listing its id here. It builds any class the stored
     * JSON names when it reads the option, so only a plain list of ids may pass.
     *
     * @param string $option - The option being written.
     * @param mixed  $value  - The value being written, or null on a delete.
     * @return boolean
     */
    private static function queuesCancellation($option, $value)
    {
        if ($option !== 'dupli_opt_expire_dupli_opt_pending_cancellations') {
            return false;
        }

        // Duplicator deletes the list once it expires.
        if ($value === null) {
            return true;
        }

        $queue = is_string($value) ? json_decode($value, true) : null;
        if (!is_array($queue) || array_keys($queue) !== ['expire', 'value'] || !is_array($queue['value'])) {
            return false;
        }

        // The class marker is a key, so an id under a key is refused too.
        return is_int($queue['expire']) && array_values(array_filter($queue['value'], 'is_int')) === $queue['value'];
    }

    /**
     * @param string $option - The option refused.
     * @return void
     * @throws Refused - Always.
     */
    private static function refuse($option)
    {
        // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- the reason is a log code, never printed.
        throw new Refused(\esc_html(self::optionMessage($option)), 'option:' . $option);
    }

    /**
     * @param string $option - The option refused.
     * @return string
     */
    private static function optionMessage($option)
    {
        return sprintf(
            'Changing the %s option is not something a connection may do.'
                . ' The same call will be refused again, so do not retry it.',
            $option
        );
    }

    /**
     * A network keeps one capabilities row per site, prefixed with that site's id.
     *
     * @return string
     */
    private static function capabilitiesKey()
    {
        return '/^' . preg_quote($GLOBALS['wpdb']->base_prefix, '/') . '(\d+_)?capabilities$/';
    }
}
