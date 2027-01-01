<?php

/**
 * Whether a post's content can be edited as shown and saved back.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

/**
 * The page shows content rendered, which saved back would freeze blocks, shortcodes and embeds.
 */
class SavableContent
{
    // The save strips these, so content holding one can't be saved back.
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const STRIPPED = [
        'IFRAME',
        'SCRIPT',
        'FORM',
        'INPUT',
        'TEXTAREA',
        'SELECT',
        'BUTTON',
        'OBJECT',
        'EMBED',
        'VIDEO',
        'AUDIO',
        'STYLE',
    ];

    public static function check($raw)
    {
        return trim($raw) !== ''
            && !\has_blocks($raw)
            && \strip_shortcodes($raw) === $raw
            && !self::embeds($raw)
            && !self::stripped($raw);
    }

    // WP_Embed::autoembed() has no boolean form, so these are its two patterns.
    private static function embeds($raw)
    {
        return preg_match('|^\s*https?://[^\s<>"]+\s*$|im', $raw)
            || preg_match('|<p(?: [^>]*)?>\s*https?://[^\s<>"]+\s*</p>|i', $raw);
    }

    private static function stripped($raw)
    {
        $html = new \WP_HTML_Tag_Processor($raw);
        while ($html->next_tag()) {
            if (in_array($html->get_tag(), self::STRIPPED, true)) {
                return true;
            }
        }

        return false;
    }
}
