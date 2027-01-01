<?php

/**
 * Media controller.
 */

namespace Extendify\AgentX\Controllers;

defined('ABSPATH') || die('No direct access.');

/**
 * Adds a picture the user linked in the chat to the media library, so the draft can show it.
 */
class MediaController
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    // What WordPress takes as a picture, which the address must end in.
    const PICTURE = '/\.(?:jpe?g|png|gif|webp|avif)$/i';
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static function import(\WP_REST_Request $request)
    {
        // Writes a downloaded file to the server, which a user who may not upload must not do.
        if (!\current_user_can('upload_files')) {
            $why = 'This user may not add to the media library.';
            return new \WP_Error('agentx_media_refused', $why, ['status' => 403]);
        }

        $params = $request->get_json_params() ?: [];
        $url = \esc_url_raw((string) ($params['url'] ?? ''), ['http', 'https']);
        $name = basename((string) wp_parse_url($url, PHP_URL_PATH));
        if ($url === '' || !preg_match(self::PICTURE, $name)) {
            return new \WP_Error('agentx_media_refused', 'That address is not a picture.', ['status' => 400]);
        }

        foreach (['file', 'media', 'image'] as $include) {
            require_once ABSPATH . 'wp-admin/includes/' . $include . '.php';
        }

        // download_url() fetches through wp_safe_remote_get, which refuses loopback and private addresses.
        $temporary = \download_url($url);
        if (\is_wp_error($temporary)) {
            return new \WP_Error('agentx_media_refused', $temporary->get_error_message(), ['status' => 400]);
        }

        $id = \media_handle_sideload(['name' => $name, 'tmp_name' => $temporary], 0);
        if (\is_wp_error($id)) {
            if (file_exists($temporary)) {
                wp_delete_file($temporary);
            }

            return new \WP_Error('agentx_media_refused', $id->get_error_message(), ['status' => 400]);
        }

        $alt = \sanitize_text_field((string) ($params['alt'] ?? ''));
        if ($alt !== '') {
            \update_post_meta($id, '_wp_attachment_image_alt', $alt);
        }

        return new \WP_REST_Response(['id' => (int) $id]);
    }

    // Imagify's get-media-status sums every copy after, but only the main file before.
    public static function optimized(\WP_REST_Request $request)
    {
        $id = (int) $request->get_param('id');
        if (\get_post_meta($id, '_imagify_status', true) !== 'success') {
            return new \WP_REST_Response(null);
        }

        $sizes = ((array) \get_post_meta($id, '_imagify_data', true))['sizes'] ?? [];
        $before = (int) ($sizes['full']['original_size'] ?? 0);
        $after = 0;
        foreach (['full@imagify-avif', 'full@imagify-webp', 'full'] as $size) {
            if (!empty($sizes[$size]['success']) && !empty($sizes[$size]['optimized_size'])) {
                $after = (int) $sizes[$size]['optimized_size'];
                break;
            }
        }

        return new \WP_REST_Response($before && $after ? ['before' => $before, 'after' => $after] : null);
    }
}
