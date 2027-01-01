<?php

/**
 * Conversation.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

/**
 * Keeps each user's chat with the agent, so it outlives the page.
 */
class Conversation
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const CACHE_GROUP = 'extendify_agentx_conversations';
    const KEEP = 200;
    const EMPTY = ['id' => null, 'messages' => []];
    // A chat this long untouched opens empty, under the welcome-back guide.
    const QUIET = 86400;
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static function table()
    {
        return $GLOBALS['wpdb']->prefix . 'extendify_agentx_messages';
    }

    public static function install()
    {
        if (self::exists()) {
            return;
        }

        $wpdb = $GLOBALS['wpdb'];
        $wpdb->query(
            'CREATE TABLE ' . self::table() . ' (user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,'
                . ' data LONGTEXT NOT NULL, updated_at DATETIME NOT NULL) ' . $wpdb->get_charset_collate()
        );
    }

    public static function get()
    {
        return array_intersect_key(self::saved(), self::EMPTY);
    }

    /**
     * The chat the agent opens with: none once the saved one has gone quiet.
     *
     * @return array
     */
    public static function served()
    {
        return self::quiet() ? self::EMPTY : self::settled(self::saved());
    }

    /**
     * A run a reload cut off would never finish, so the chat stops at its request with a note.
     *
     * @return array
     */
    private static function settled(array $saved)
    {
        $messages = $saved['messages'];
        $last = end($messages);
        // A last message with no reply was cut off before its run saved anything.
        $running = $saved['running'] ?? ($last && $last->role === 'user' ? (object) ['from' => $last->id] : null);
        $at = $running ? array_search($running->from, array_column($messages, 'id'), true) : false;
        if ($at === false) {
            return ['id' => $saved['id'], 'messages' => $messages, 'rev' => $saved['rev']];
        }

        $note = (object) [
            'id' => 'interrupted-' . $running->from,
            'role' => 'assistant',
            'parts' => [(object) ['type' => 'data-interrupted', 'data' => $running]],
        ];
        return [
            'id' => $saved['id'],
            'messages' => array_merge(array_slice($messages, 0, $at + 1), [$note]),
            'rev' => $saved['rev'],
        ];
    }

    /**
     * Whether the saved chat was last touched a day ago, or before the user last signed in.
     *
     * @return bool
     */
    public static function quiet()
    {
        $userId = \get_current_user_id();
        if (!$userId || !self::exists() || !self::get()['messages']) {
            return false;
        }

        $wpdb = $GLOBALS['wpdb'];
        $updated = $wpdb->get_var(
            $wpdb->prepare('SELECT updated_at FROM ' . self::table() . ' WHERE user_id = %d', $userId)
        );
        // Insights stamps each sign-in in UTC, as the table stamps each save.
        $login = (string) \get_user_meta($userId, 'extendify_last_login', true);
        $since = max(time() - self::QUIET, $login ? (int) strtotime($login . ' UTC') : 0);
        return $updated && strtotime($updated . ' UTC') < $since;
    }

    public static function save($body)
    {
        $userId = \get_current_user_id();
        // Without a user, every visitor's chat would land in one shared row.
        if (!$userId) {
            return new \WP_Error('no_user', 'Sign in to save the chat.', ['status' => 401]);
        }

        $sent = json_decode((string) $body);
        // Wrapped in one field, but a tab opened before an update still sends it bare.
        if (is_string($sent->conversation ?? null)) {
            $sent = json_decode($sent->conversation);
        }

        if (!self::wellFormed($sent)) {
            return new \WP_Error('bad_conversation', 'Malformed conversation.', ['status' => 400]);
        }

        return isset($sent->order)
            ? self::saveChanges($sent)
            : self::store($sent->id ?? null, $sent->messages, $sent->running ?? null);
    }

    /**
     * A tab sends every message's id but only the messages the site may not hold as they are.
     *
     * @return array
     */
    private static function saveChanges($sent)
    {
        $saved = self::saved();
        $same = $saved['id'] === ($sent->id ?? null);
        $held = $same ? array_column($saved['messages'], null, 'id') : [];
        foreach ($sent->changed as $message) {
            $held[$message->id] = $message;
        }

        $messages = [];
        foreach (array_slice($sent->order, -self::KEEP) as $id) {
            $messages[] = $held[$id] ?? null;
        }

        // This tab's picture of the site is stale: answer with what it holds.
        if (($same && $saved['rev'] !== ($sent->rev ?? null)) || in_array(null, $messages, true)) {
            return ['saved' => false, 'rev' => $saved['rev'], 'messages' => $same ? $saved['messages'] : []];
        }

        return self::store($sent->id ?? null, $messages, $sent->running ?? null);
    }

    private static function store($id, array $messages, $running)
    {
        $rev = \wp_generate_uuid4();
        $conversation = $messages
            ? ['id' => $id, 'messages' => array_slice($messages, -self::KEEP), 'running' => $running, 'rev' => $rev]
            : self::EMPTY + ['running' => null, 'rev' => $rev];
        $userId = \get_current_user_id();
        self::install();
        $GLOBALS['wpdb']->replace(self::table(), [
            'user_id' => $userId,
            'data' => \wp_json_encode($conversation),
            'updated_at' => gmdate('Y-m-d H:i:s'),
        ]);
        \wp_cache_set($userId, $conversation, self::CACHE_GROUP);
        return ['saved' => true, 'rev' => $rev];
    }

    private static function wellFormed($sent)
    {
        if (!is_object($sent)) {
            return false;
        }

        $messages = isset($sent->order) ? ($sent->changed ?? null) : ($sent->messages ?? null);
        if (!is_array($messages)) {
            return false;
        }

        $order = $sent->order ?? [];
        if (!is_array($order) || array_filter($order, 'is_string') !== $order) {
            return false;
        }

        if ((isset($sent->id) && !is_string($sent->id)) || (isset($sent->rev) && !is_string($sent->rev))) {
            return false;
        }

        // A run still going at the save names the message it started from.
        if (isset($sent->running) && !is_string($sent->running->from ?? null)) {
            return false;
        }

        foreach ($messages as $message) {
            if (
                !is_object($message) || !is_string($message->id ?? null)
                || !in_array($message->role ?? null, ['user', 'assistant'], true)
                || !is_array($message->parts ?? null)
            ) {
                return false;
            }
        }

        return true;
    }

    /**
     * Decoded as objects, since arrays would turn a tool's empty input {} into [].
     *
     * @return array
     */
    private static function saved()
    {
        $userId = \get_current_user_id();
        \wp_cache_add_non_persistent_groups([self::CACHE_GROUP]);
        $saved = \wp_cache_get($userId, self::CACHE_GROUP, false, $found);
        if ($found) {
            return $saved;
        }

        $wpdb = $GLOBALS['wpdb'];
        $row = $userId && self::exists()
            ? $wpdb->get_var($wpdb->prepare('SELECT data FROM ' . self::table() . ' WHERE user_id = %d', $userId))
            : null;
        $data = $row ? json_decode($row) : null;
        $saved = [
            'id' => $data->id ?? null,
            'messages' => $data->messages ?? [],
            'running' => $data->running ?? null,
            'rev' => $data->rev ?? null,
        ];
        \wp_cache_set($userId, $saved, self::CACHE_GROUP);
        return $saved;
    }

    private static function exists()
    {
        $wpdb = $GLOBALS['wpdb'];
        return (bool) $wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', self::table()));
    }
}
