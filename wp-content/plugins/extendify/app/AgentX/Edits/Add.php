<?php

/**
 * Add a block.
 */

namespace Extendify\AgentX\Edits;

defined('ABSPATH') || die('No direct access.');

/**
 * Adds a paragraph, heading, button, list, image, gallery, separator, spacer, menu link,
 * social icon, form, accordion or a section of these next to or inside a block.
 */
class Add extends Edit
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const REPORT = 'add';
    const POSITIONS = ['before', 'after', 'start', 'end'];
    // Blocks whose inner blocks may be anything.
    const HOLDERS = ['core/group', 'core/column', 'core/cover', 'core/media-text', 'core/quote', 'core/buttons'];
    // Parents that hold only one kind of block the agent doesn't add.
    const CLOSED = [
        'core/list',
        'core/columns',
        'core/navigation',
        'core/navigation-submenu',
        'core/social-links',
        'core/gallery',
    ];
    const MENUS = ['core/navigation', 'core/navigation-submenu'];
    const ICONS = ['core/social-links'];
    const SPACER = '/^\d{1,4}(px|em|rem|vh)$/';
    const MOST_QUESTIONS = 10;
    // A new section takes these from the page's section beside it, never its colors or one-off classes.
    const SECTION_CLASSES = '/^(is-style-\S+|ext-section)$/';
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    // Without this a map reads as "Added a Custom HTML" in the list of changes.
    public static function reportFor(array $before, $after = null)
    {
        $map = is_array($after) && $after['blockName'] === 'core/html' && Maps::drawn($after['innerHTML']);
        return $map ? 'add-map' : self::REPORT;
    }

    public static function apply(array $blocks, array $path, array $args, array $context)
    {
        $anchor = Tree::blockAt($blocks, $path);
        $position = (string) ($args['position'] ?? 'after');
        if (!in_array($position, self::POSITIONS, true)) {
            return self::refuse('bad_args', 'Say where the new block goes.');
        }

        $new = $args['new'] ?? null;
        // A gallery holds only pictures, so other blocks placed by one of its pictures go by the gallery.
        $beside = in_array($position, ['before', 'after'], true) && count($path) > 1;
        $holder = $beside ? Tree::blockAt($blocks, array_slice($path, 0, -1)) : null;
        if (($holder['blockName'] ?? '') === 'core/gallery' && ($new['type'] ?? '') !== 'core/image') {
            $path = array_slice($path, 0, -1);
            $anchor = $holder;
        }

        $section = is_array($new) && ($new['type'] ?? '') === 'core/group';
        $outside = !in_array($position, ['start', 'end'], true) && count($path) === 1;
        $made = $section ? self::sectionOf($new, $outside ? $anchor : null) : self::made($new);
        if (\is_wp_error($made)) {
            return $made;
        }

        $link = $made['blockName'] === 'core/navigation-link';
        $icon = $made['blockName'] === 'core/social-link';
        $holds = in_array($anchor['blockName'], $link ? self::MENUS : ($icon ? self::ICONS : self::HOLDERS), true);
        $inside = in_array($position, ['start', 'end'], true);
        $opens = in_array($anchor['blockName'], ['core/column', 'core/group', 'core/cover', 'core/media-text'], true);
        if ($inside && (!$holds || (!$opens && !Tree::named($anchor['innerBlocks'])))) {
            return self::refuse('wrong_place', 'A new block can only go inside a section or column that holds blocks.');
        }

        $parent = $inside ? $path : array_slice($path, 0, -1);
        $holder = $parent ? Tree::blockAt($blocks, $parent)['blockName'] : '';
        $children = Tree::children($blocks, $parent);
        $index = $inside
            ? ($position === 'start' ? 0 : count($children))
            : (int) end($path) + ($position === 'after' ? 1 : 0);
        // A menu's own post holds its links at the top, with no navigation block around them.
        $menu = in_array($holder, self::MENUS, true) || ($holder === '' && self::isMenu($context['source'] ?? ''));
        if ($link !== $menu) {
            $why = $link ? 'A menu link goes only in a menu.' : 'Only a menu link goes in a menu.';
            return self::refuse('wrong_place', $why);
        }

        $row = in_array($holder, self::ICONS, true);
        if ($icon !== $row) {
            $why = $icon
                ? 'A social icon goes only in a row of social icons.'
                : 'Only a social icon goes in a row of social icons.';
            return self::refuse('wrong_place', $why);
        }

        $button = $made['blockName'] === 'core/button';
        if (!$menu && !$row && (in_array($holder, self::CLOSED, true) || ($holder === 'core/buttons' && !$button))) {
            return self::refuse('wrong_place', 'That kind of block can\'t go there.');
        }

        // A button stands in a button group.
        $wrapped = $button && $holder !== 'core/buttons';
        if ($wrapped) {
            $made = self::parsed(
                "<!-- wp:buttons -->\n<div class=\"wp-block-buttons\">"
                    . \serialize_block($made)
                    . "</div>\n<!-- /wp:buttons -->"
            );
        }

        array_splice($children, $index, 0, [$made]);
        $page = $link ? (int) ($made['attrs']['id'] ?? 0) : 0;
        return [
            'blocks' => Tree::withChildren($blocks, $parent, $children),
            'at' => $parent,
            'block' => array_merge($parent, [$index], $wrapped ? [0] : []),
            // WordPress leaves a link to an unpublished page out of the menu until the page is published.
        ] + ($page && \get_post_status($page) !== 'publish' ? ['note' => 'unpublished'] : []);
    }

    private static $pageStatuses = ['publish', 'draft', 'pending', 'future', 'private'];

    /**
     * The page a request names, which rarely matches a title character for character.
     */
    private static function pageTitled($title)
    {
        $exact = \get_posts([
            'post_type' => 'page',
            'title' => $title,
            'post_status' => self::$pageStatuses,
            'numberposts' => 1,
        ]);
        if ($exact) {
            return $exact[0];
        }

        $wanted = self::plainTitle($title);
        if ($wanted === '') {
            return null;
        }
        $pages = \get_posts([
            'post_type' => 'page',
            'post_status' => self::$pageStatuses,
            'numberposts' => 200,
            'orderby' => 'title',
            'order' => 'ASC',
        ]);
        $plain = [];
        foreach ($pages as $page) {
            $plain[$page->ID] = self::plainTitle($page->post_title);
            if ($plain[$page->ID] === $wanted) {
                return $page;
            }
        }

        // "my blog posts" names the Blog page, so the shortest matching title wins.
        $found = null;
        foreach ($pages as $page) {
            $name = $plain[$page->ID];
            if ($name === '' || !self::holdsWords($wanted, $name)) {
                continue;
            }
            if ($found === null || strlen($name) < strlen($plain[$found->ID])) {
                $found = $page;
            }
        }

        return $found;
    }

    /**
     * Whole words only, or "shop" would name the Workshop page.
     */
    private static function holdsWords($one, $two)
    {
        $padded = [" {$one} ", " {$two} "];

        return strpos($padded[0], $padded[1]) !== false
            || strpos($padded[1], $padded[0]) !== false;
    }

    /**
     * Case, accents and punctuation are not what the words were meant to name.
     */
    private static function plainTitle($title)
    {
        $plain = strtolower(\remove_accents(\wp_strip_all_tags((string) $title)));
        $plain = preg_replace('/&(?:amp|#038);|&/', ' and ', $plain);
        $plain = preg_replace('/[^a-z0-9]+/', ' ', (string) $plain);

        return trim((string) $plain);
    }

    private static function isMenu($source)
    {
        return preg_match('/^post:(\d+)$/', (string) $source, $match) === 1
            && \get_post_type((int) $match[1]) === 'wp_navigation';
    }

    public static function menuLink(array $new, $label)
    {
        $label = \sanitize_text_field(\wp_strip_all_tags($label));
        $title = isset($new['page']) && is_string($new['page']) ? trim($new['page']) : '';
        if ($title !== '') {
            $page = self::pageTitled($title);
            if (!$page) {
                return self::refuse('no_page', 'The site has no page with that title.');
            }

            $attrs = [
                'label' => $label !== '' ? $label : $page->post_title,
                'type' => 'page',
                'id' => $page->ID,
                'url' => \get_permalink($page),
                'kind' => 'post-type',
            ];
        } else {
            $url = isset($new['url']) && is_string($new['url']) ? \esc_url_raw($new['url'], Link::PROTOCOLS) : '';
            $plain = ($new['plain'] ?? false) === true;
            if ($label === '' || ($url === '' && !$plain)) {
                return self::refuse('bad_args', 'Send the link\'s words and the page or address it goes to.');
            }

            // Core draws a link with no url as its words alone, with no href to follow.
            $attrs = $url === ''
                ? ['label' => $label, 'kind' => 'custom']
                : ['label' => $label, 'url' => $url, 'kind' => 'custom'];
        }

        return self::parsed(\serialize_block([
            'blockName' => 'core/navigation-link',
            'attrs' => $attrs,
            'innerBlocks' => [],
            'innerHTML' => '',
            'innerContent' => [],
        ]));
    }

    /**
     * A map, drawn only from the address Maps builds out of what the user gave.
     *
     * @param array $new The new block, with its embed code, link or place.
     * @return array|\WP_Error
     */
    private static function mapOf(array $new)
    {
        $src = Maps::srcOf($new);
        return \is_wp_error($src) ? $src : Maps::blockOf($src, $new['height'] ?? null);
    }

    private static function made($new)
    {
        $type = is_array($new) ? (string) ($new['type'] ?? '') : '';
        $text = is_array($new) && isset($new['text']) && is_string($new['text']) ? Format::sanitized($new['text']) : '';
        $wordy = in_array($type, ['core/paragraph', 'core/heading', 'core/button'], true);
        if ($wordy && trim(\wp_strip_all_tags($text)) === '') {
            return self::refuse('bad_args', 'Send the new block\'s text.');
        }

        switch ($type) {
            case 'core/paragraph':
                return self::parsed("<!-- wp:paragraph -->\n<p>{$text}</p>\n<!-- /wp:paragraph -->");
            case 'core/heading':
                $level = (int) ($new['level'] ?? 2);
                if ($level < 1 || $level > 6) {
                    return self::refuse('bad_args', 'A heading level is 1 to 6.');
                }

                $attrs = $level === 2 ? '' : ' {"level":' . $level . '}';
                $class = self::classOf('core/heading');
                return self::parsed(
                    "<!-- wp:heading{$attrs} -->\n<h{$level}{$class}>{$text}</h{$level}>\n<!-- /wp:heading -->"
                );
            case 'core/button':
                $url = isset($new['url']) && is_string($new['url']) ? \esc_url($new['url'], Link::PROTOCOLS) : '';
                $href = $url === '' ? '' : ' href="' . $url . '"';
                return self::parsed(
                    "<!-- wp:button -->\n<div class=\"wp-block-button\">"
                        . "<a class=\"wp-block-button__link wp-element-button\"{$href}>{$text}</a>"
                        . "</div>\n<!-- /wp:button -->"
                );
            case 'core/navigation-link':
                return self::menuLink($new, (string) ($new['text'] ?? ''));
            case 'core/social-link':
                return self::iconOf($new);
            case 'core/list':
                return self::listOf($new['items'] ?? null);
            case 'core/image':
                return self::imageOf($new['image'] ?? null);
            case 'core/gallery':
                return self::galleryOf($new['images'] ?? null);
            case 'core/navigation':
                return Menu::navigationOf($new['links'] ?? null);
            case 'core/site-logo':
                $width = (int) ($new['width'] ?? 0);
                $attrs = $width > 0 ? \wp_json_encode(['width' => $width]) . ' ' : '';
                return self::parsed("<!-- wp:site-logo {$attrs}/-->");
            case 'core/separator':
                return self::parsed(
                    "<!-- wp:separator -->\n<hr class=\"wp-block-separator has-alpha-channel-opacity\"/>"
                        . "\n<!-- /wp:separator -->"
                );
            case 'wpforms/form-selector':
                return self::formOf($new['form'] ?? null);
            case 'core/html':
                return self::mapOf($new);
            case 'core/accordion':
                $blocks = self::questionsOf($new['questions'] ?? null);
                if (\is_wp_error($blocks)) {
                    return $blocks;
                }

                return count($blocks) === 1
                    ? $blocks[0]
                    : self::refuse('bad_args', 'This WordPress has no accordion block.');
            case 'core/spacer':
                $given = $new['height'] ?? null;
                $height = is_string($given) && preg_match(self::SPACER, $given) ? $given : '100px';
                $attrs = $height === '100px' ? '' : ' {"height":"' . $height . '"}';
                return self::parsed(
                    "<!-- wp:spacer{$attrs} -->\n<div style=\"height:{$height}\" aria-hidden=\"true\""
                        . " class=\"wp-block-spacer\"></div>\n<!-- /wp:spacer -->"
                );
        }

        return self::refuse(
            'bad_args',
            'A new block is a paragraph, heading, button, list, image, gallery, divider,'
                . ' spacer, menu link, social icon, form, map, accordion or section.'
        );
    }

    /**
     * WordPress renders nothing for a social icon without an address.
     *
     * @param array $new The icon's service and address.
     * @return array|\WP_Error
     */
    private static function iconOf(array $new)
    {
        $service = isset($new['service']) && is_string($new['service']) ? $new['service'] : '';
        $services = \function_exists('block_core_social_link_services') ? \block_core_social_link_services() : [];
        if (!isset($services[$service])) {
            return self::refuse('bad_args', 'WordPress has no icon for that site.');
        }

        $url = isset($new['url']) && is_string($new['url']) ? \esc_url_raw($new['url'], Link::PROTOCOLS) : '';
        if ($url === '') {
            return self::refuse('bad_args', 'Send the address the icon links to.');
        }

        return self::parsed(\serialize_block([
            'blockName' => 'core/social-link',
            'attrs' => ['url' => $url, 'service' => $service],
            'innerBlocks' => [],
            'innerHTML' => '',
            'innerContent' => [],
        ]));
    }

    /**
     * A group holding a heading and the blocks under it, as wide as the page's sections at the top of a page.
     *
     * @param array      $new    The section, with its blocks in order.
     * @param array|null $beside The top-level block it goes beside, whose section look it takes.
     * @return array|\WP_Error
     */
    private static function sectionOf(array $new, $beside)
    {
        $inner = [];
        foreach (is_array($new['blocks'] ?? null) ? $new['blocks'] : [] as $child) {
            $type = is_array($child) ? (string) ($child['type'] ?? '') : '';
            if ($type === 'core/group') {
                return self::refuse('bad_args', 'A section holds no section of its own.');
            }

            $made = $type === 'core/accordion' ? self::questionsOf($child['questions'] ?? null) : self::made($child);
            if (\is_wp_error($made)) {
                return $made;
            }

            foreach ($type === 'core/accordion' ? $made : [$made] as $block) {
                $inner[] = $block['blockName'] === 'core/button'
                    ? self::parsed(
                        "<!-- wp:buttons -->\n<div class=\"wp-block-buttons\">"
                            . \serialize_block($block)
                            . "</div>\n<!-- /wp:buttons -->"
                    )
                    : $block;
            }
        }

        if (count($inner) < 2 || $inner[0]['blockName'] !== 'core/heading') {
            return self::refuse('bad_args', 'Send the section\'s heading and what goes under it.');
        }

        $attrs = self::sectionAttrs($beside);
        $classes = array_merge(
            ['wp-block-group'],
            isset($attrs['align']) ? ['align' . $attrs['align']] : [],
            isset($attrs['className']) ? [$attrs['className']] : []
        );
        $css = isset($attrs['style']) ? (\wp_style_engine_get_styles($attrs['style'])['css'] ?? '') : '';
        $open = '<div class="' . \esc_attr(implode(' ', $classes)) . '"'
            . ($css !== '' ? ' style="' . \esc_attr($css) . '"' : '') . '>';
        $content = [$open];
        foreach ($inner as $index => $block) {
            if ($index) {
                $content[] = "\n\n";
            }

            $content[] = null;
        }

        $content[] = '</div>';
        return self::parsed(\serialize_block([
            'blockName' => 'core/group',
            'attrs' => $attrs,
            'innerBlocks' => $inner,
            'innerHTML' => '',
            'innerContent' => $content,
        ]));
    }

    private static function sectionAttrs($beside)
    {
        $layout = ['layout' => ['type' => 'constrained']];
        if (!$beside) {
            return $layout;
        }

        $own = $beside['blockName'] === 'core/group' ? $beside['attrs'] : [];
        $classes = preg_grep(self::SECTION_CLASSES, preg_split('/\s+/', (string) ($own['className'] ?? '')));
        // The gap between its sections' own groups would spread a heading and its questions apart.
        $spacing = array_intersect_key($own['style']['spacing'] ?? [], array_flip(['padding', 'margin']));
        if (!$classes) {
            $spacing = ['padding' => ['top' => 'var:preset|spacing|70', 'bottom' => 'var:preset|spacing|70']];
        }

        return array_filter([
            'align' => 'full',
            'className' => implode(' ', $classes),
            'style' => $spacing ? ['spacing' => $spacing] : [],
            'layout' => $own['layout'] ?? $layout['layout'],
        ]);
    }

    /**
     * An FAQ's questions, each opening to its answer: one accordion, or a details block each where
     * WordPress predates the accordion.
     *
     * @param mixed $questions Each a question and its answer.
     * @return array|\WP_Error The blocks.
     */
    private static function questionsOf($questions)
    {
        $pairs = [];
        $words = function ($pair, $key) {
            return is_array($pair) && is_string($pair[$key] ?? null) ? Format::sanitized($pair[$key]) : '';
        };
        foreach (is_array($questions) ? array_slice($questions, 0, self::MOST_QUESTIONS) : [] as $pair) {
            $question = $words($pair, 'question');
            $answer = $words($pair, 'answer');
            if (trim(\wp_strip_all_tags($question)) !== '' && trim(\wp_strip_all_tags($answer)) !== '') {
                $pairs[] = [$question, $answer];
            }
        }

        if (!$pairs) {
            return self::refuse('bad_args', 'Send the questions, each with its answer.');
        }

        $answered = function ($answer) {
            return "<!-- wp:paragraph -->\n<p>{$answer}</p>\n<!-- /wp:paragraph -->";
        };
        if (!\WP_Block_Type_Registry::get_instance()->is_registered('core/accordion')) {
            return array_map(function ($pair) use ($answered) {
                return self::parsed(
                    "<!-- wp:details -->\n<details class=\"wp-block-details\"><summary>{$pair[0]}</summary>"
                        . $answered($pair[1]) . "</details>\n<!-- /wp:details -->"
                );
            }, $pairs);
        }

        $items = array_map(function ($pair) use ($answered) {
            // The size the theme's own FAQs give a question; at full heading size it outsized the section's heading.
            return "<!-- wp:accordion-item -->\n<div class=\"wp-block-accordion-item\">"
                . '<!-- wp:accordion-heading {"style":{"typography":{"fontSize":"1.5rem"}}} -->' . "\n"
                . '<h3 class="wp-block-accordion-heading" style="font-size:1.5rem">'
                . '<button type="button" class="wp-block-accordion-heading__toggle">'
                . "<span class=\"wp-block-accordion-heading__toggle-title\">{$pair[0]}</span>"
                . '<span class="wp-block-accordion-heading__toggle-icon" aria-hidden="true">+</span></button></h3>'
                . "\n<!-- /wp:accordion-heading -->\n\n<!-- wp:accordion-panel -->\n"
                . '<div role="region" class="wp-block-accordion-panel">' . $answered($pair[1])
                . "</div>\n<!-- /wp:accordion-panel --></div>\n<!-- /wp:accordion-item -->";
        }, $pairs);
        return [self::parsed(
            "<!-- wp:accordion -->\n<div role=\"group\" class=\"wp-block-accordion\">"
                . implode("\n\n", $items) . "</div>\n<!-- /wp:accordion -->"
        )];
    }

    private static function formOf($id)
    {
        $form = is_numeric($id) ? \get_post((int) $id) : null;
        $published = $form && $form->post_type === 'wpforms' && $form->post_status === 'publish';
        if (!\function_exists('wpforms') || !$published) {
            return self::refuse('no_form', 'The site has no form with that id.');
        }

        return self::parsed('<!-- wp:wpforms/form-selector {"formId":"' . $form->ID . '"} /-->');
    }

    private static function listOf($items)
    {
        $items = is_array($items) ? array_values(array_filter(array_map(function ($item) {
            return is_string($item) ? Format::sanitized($item) : '';
        }, $items), function ($item) {
            return trim(\wp_strip_all_tags($item)) !== '';
        })) : [];
        if (!$items) {
            return self::refuse('bad_args', 'Send the list\'s items.');
        }

        $class = self::classOf('core/list');
        $lis = array_map(function ($item) {
            return "<!-- wp:list-item -->\n<li>{$item}</li>\n<!-- /wp:list-item -->";
        }, $items);
        return self::parsed("<!-- wp:list -->\n<ul{$class}>" . implode("\n\n", $lis) . "</ul>\n<!-- /wp:list -->");
    }

    // A gallery holds image blocks of its own, one per photo.
    private static function galleryOf($images)
    {
        $pictures = [];
        foreach (is_array($images) ? $images : [] as $image) {
            $markup = self::imageMarkup($image);
            if (is_string($markup)) {
                $pictures[] = $markup;
            }
        }

        if (!$pictures) {
            return self::refuse('not_an_image', 'Pick the photos from the media library.');
        }

        return self::parsed(
            '<!-- wp:gallery {"linkTo":"none"} -->' . "\n"
                . '<figure class="wp-block-gallery has-nested-images columns-default is-cropped">'
                . implode('', $pictures)
                . '</figure>' . "\n" . '<!-- /wp:gallery -->'
        );
    }

    private static function imageMarkup($image)
    {
        $id = is_array($image) ? (int) ($image['id'] ?? 0) : 0;
        if (!$id || !\wp_attachment_is_image($id)) {
            return self::refuse('not_an_image', 'Pick an image from the media library.');
        }

        $url = \wp_get_attachment_image_url($id, 'large') ?: \wp_get_attachment_url($id);
        $given = $image['alt'] ?? null;
        $alt = is_string($given) ? $given : (string) \get_post_meta($id, '_wp_attachment_image_alt', true);
        return '<!-- wp:image {"id":' . $id . ',"sizeSlug":"large","linkDestination":"none"} -->' . "\n"
            . '<figure class="wp-block-image size-large"><img src="' . \esc_url($url) . '" alt="' . \esc_attr($alt)
            . '" class="wp-image-' . $id . '"/></figure>' . "\n" . '<!-- /wp:image -->';
    }

    private static function imageOf($image)
    {
        $markup = self::imageMarkup($image);
        return is_string($markup) ? self::parsed($markup) : $markup;
    }

    // The class every block gets from its name, which older WordPress left off some blocks.
    private static function classOf($name)
    {
        $type = \WP_Block_Type_Registry::get_instance()->get_registered($name);
        $on = $type && \block_has_support($type, 'className', true);
        return $on ? ' class="' . \wp_get_block_default_classname($name) . '"' : '';
    }

    private static function parsed($markup)
    {
        return array_values(Tree::named(\parse_blocks($markup)))[0];
    }
}
