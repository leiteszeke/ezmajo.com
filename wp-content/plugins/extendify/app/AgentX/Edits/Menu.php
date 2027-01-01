<?php

/**
 * Set a menu's links.
 */

namespace Extendify\AgentX\Edits;

use Extendify\AgentX\BlockIds;

defined('ABSPATH') || die('No direct access.');

/**
 * Sets a menu's whole list of links, so a menu with no link to add beside still takes one.
 */
class Menu extends Edit
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const REPORT = 'menu';
    const MOST_LINKS = 20;
    const KEEP = ['start', 'end'];
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static function apply(array $blocks, array $path, array $args, array $context)
    {
        $block = Tree::blockAt($blocks, $path);
        if ($block['blockName'] !== 'core/navigation') {
            return self::refuse('not_a_menu', 'Send the menu block whose links change.');
        }

        $keep = $args['keep'] ?? null;
        if ($keep !== null && !in_array($keep, self::KEEP, true)) {
            return self::refuse('bad_args', 'Send keep as start or end, or leave it out.');
        }

        $links = self::linksOf($args['links'] ?? null);
        if (\is_wp_error($links)) {
            return $links;
        }

        if ($keep !== null) {
            $shown = self::shownIn($block);
            $links = $keep === 'start' ? array_merge($links, $shown) : array_merge($shown, $links);
        }

        // Core renders a ref's menu post over the block's own links.
        $attrs = $block['attrs'] ?? [];
        unset($attrs['ref'], $attrs['navigationMenuId']);
        $block['attrs'] = $attrs;
        $block['innerBlocks'] = $links;
        $block['innerHTML'] = '';
        $block['innerContent'] = array_fill(0, count($links), null);
        return ['blocks' => Tree::setAt($blocks, $path, $block), 'at' => $path, 'block' => $path];
    }

    public static function navigationOf($wanted)
    {
        $links = self::linksOf($wanted);
        if (\is_wp_error($links)) {
            return $links;
        }

        return [
            'blockName' => 'core/navigation',
            'attrs' => [],
            'innerBlocks' => $links,
            'innerHTML' => '',
            'innerContent' => array_fill(0, count($links), null),
        ];
    }

    private static function linksOf($wanted)
    {
        if (!is_array($wanted) || !$wanted || count($wanted) > self::MOST_LINKS) {
            return self::refuse('bad_args', 'Send the menu\'s links, one to twenty.');
        }

        $links = [];
        foreach (array_values($wanted) as $link) {
            $made = Add::menuLink(is_array($link) ? $link : [], (string) ($link['label'] ?? ''));
            if (\is_wp_error($made)) {
                return $made;
            }

            $links[] = $made;
        }

        return $links;
    }

    // With no links of its own, a menu shows its ref's post, or core's fallback menu.
    private static function shownIn(array $navigation)
    {
        $inner = Tree::named($navigation['innerBlocks'] ?? []);
        if (!$inner) {
            $ref = BlockIds::menuOf($navigation);
            $content = $ref ? (BlockIds::content('post:' . (int) $ref) ?? '') : '';
            $inner = Tree::named(\parse_blocks($content));
        }

        $shown = [];
        foreach (array_values($inner) as $block) {
            $listed = $block['blockName'] === 'core/page-list' ? self::pageLinks(0) : [$block];
            $shown = array_merge($shown, $listed);
        }

        return $shown;
    }

    // A page list shows every published page, children under their parent.
    private static function pageLinks($parent)
    {
        $pages = \get_pages(['parent' => $parent, 'sort_column' => 'menu_order,post_title']);
        return array_map(function ($page) {
            $children = $page->post_parent === 0 ? self::pageLinks($page->ID) : [];
            $attrs = [
                'label' => $page->post_title,
                'type' => 'page',
                'id' => $page->ID,
                'url' => \get_permalink($page),
                'kind' => 'post-type',
            ];
            return [
                'blockName' => $children ? 'core/navigation-submenu' : 'core/navigation-link',
                'attrs' => $attrs,
                'innerBlocks' => $children,
                'innerHTML' => '',
                'innerContent' => array_fill(0, count($children), null),
            ];
        }, $pages);
    }
}
