<?php

/**
 * Turns off the edges a design draws for a section, like waves, keeping the rest of its style.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

/**
 * A design draws a section's edges past its box, from its own pseudo-elements, with room kept above and below
 * them. The section's class takes both away; doubled, it outweighs a design's rules, which WordPress wraps in
 * :where().
 */
class SectionEdges
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const OFF = 'ext-no-edges';
    const HANDLE = 'extendify-section-edges';
    const EDGED = '.has-tertiary-background-color:not(.ext-no-edges)';
    const BESIDE = '.alignfull.has-background:not(.has-tertiary-background-color)';
    const CSS = '.ext-no-edges.ext-no-edges{margin-block:0!important}'
        . '.ext-no-edges.ext-no-edges::before,.ext-no-edges.ext-no-edges::after{content:none!important}';
    // Edges sit in the room around their section, which shows the page's color, not the neighbor's.
    const BESIDE_CSS = self::EDGED . '::before,' . self::EDGED . '::after{z-index:1}'
        . self::BESIDE . ':has(+' . self::EDGED . '){border-bottom:var(--scallop-h) solid transparent;'
        . 'margin-bottom:calc(-1 * var(--scallop-h))!important}'
        . self::EDGED . '+' . self::BESIDE . '{border-top:var(--scallop-h) solid transparent;'
        . 'margin-top:calc(-1 * var(--scallop-h))!important}';
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    /**
     * Loads the rule on the site and in the editor, for every visitor: the class stays in the page's markup.
     *
     * @return void
     */
    public static function register()
    {
        \add_action('enqueue_block_assets', [self::class, 'enqueue']);
    }

    /**
     * Adds the rule.
     *
     * @return void
     */
    public static function enqueue()
    {
        if (!\wp_style_is(self::HANDLE, 'registered')) {
            \wp_register_style(self::HANDLE, false, [], null);
            // Without edges the margin rule would zero a margin set on the section beside.
            $styles = \wp_json_encode(\WP_Theme_JSON_Resolver::get_merged_data()->get_raw_data());
            $edged = strpos((string) $styles, '--scallop-h') !== false;
            \wp_add_inline_style(self::HANDLE, self::CSS . ($edged ? self::BESIDE_CSS : ''));
        }

        \wp_enqueue_style(self::HANDLE);
    }
}
