<?php

/**
 * Copy a block's look.
 */

namespace Extendify\AgentX\Edits;

defined('ABSPATH') || die('No direct access.');

/**
 * Gives a block the look another block keeps, all of it or the settings named, as that block has them.
 */
class CopyStyle extends Edit
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const REPORT = 'style';
    // Where a block's style supports keep each part of its look, by the name a step asks for it by.
    const PARTS = [
        'text_color' => [['textColor'], ['style', 'color', 'text']],
        'background_color' => [
            ['backgroundColor'],
            ['gradient'],
            ['style', 'color', 'background'],
            ['style', 'color', 'gradient'],
        ],
        'link_color' => [['style', 'elements', 'link']],
        'type' => [['fontSize'], ['fontFamily'], ['textShadow'], ['style', 'typography']],
        'spacing' => [['style', 'spacing']],
        'border' => [['borderColor'], ['style', 'border']],
        'shadow' => [['style', 'shadow']],
        'size' => [['width'], ['height'], ['aspectRatio'], ['scale'], ['sizeSlug']],
    ];
    // A column's or spacer's width places it in the layout, so only a picture's size is copied.
    const SIZED = 'core/image';
    // The block's own CSS, like aspect-ratio: 4 / 3 !important on its img, outranks a copied size.
    const SIZE_CSS = '/^(?:(?:max|min)-)?(?:width|height|aspect-ratio|object-fit)\s*:/i';
    // A look's style variant, like a button's outline, is a class that no setting holds.
    const STYLE = 'style';
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static function apply(array $blocks, array $path, array $args, array $context)
    {
        $from = self::pathOf($blocks, (string) ($args['from'] ?? ''), $context['source']);
        $source = $from === null ? ($context['from'] ?? null) : Tree::blockAt($blocks, $from);
        if (!$source) {
            return self::refuse('not_found', 'No block on this page or part has the id in from.');
        }

        $only = array_values(array_intersect((array) ($args['only'] ?? []), self::parts()));
        $block = Tree::blockAt($blocks, $path);
        $pictures = $source['blockName'] === self::SIZED && $block['blockName'] === self::SIZED;
        if ($only === ['size'] && !$pictures) {
            return self::refuse('unsupported', 'Only a picture takes another picture\'s size this way.');
        }

        // A whole look pairs inner blocks by place, which only blocks of one kind share.
        if (!$only && $source['blockName'] !== $block['blockName']) {
            return self::refuse('other_kind', 'A whole look comes from a block of its own kind; name settings.');
        }

        $copied = $only ? self::withParts($source, $block, $only) : self::copied($source, $block);
        // Twins pair by place, so a card rebuilt into columns took nothing and read as done.
        if (!$only && $copied === $block && self::shapeOf($source) !== self::shapeOf($block)) {
            $why = 'The two are built differently inside, so their looks do not pair up.';
            return self::refuse('built_differently', $why);
        }

        return ['blocks' => Tree::setAt($blocks, $path, $copied), 'at' => $path, 'block' => $path];
    }

    private static function shapeOf(array $block)
    {
        return [$block['blockName'], array_map([self::class, 'shapeOf'], $block['innerBlocks'] ?? [])];
    }

    private static function copied(array $source, array $block)
    {
        $copied = self::withParts($source, $block, self::parts());
        $twins = $source['innerBlocks'] ?? [];
        $copied['innerBlocks'] = array_map(function ($inner, $index) use ($twins) {
            $twin = $twins[$index] ?? null;
            return $twin && $twin['blockName'] === $inner['blockName'] ? self::copied($twin, $inner) : $inner;
        }, $copied['innerBlocks'] ?? [], array_keys($copied['innerBlocks'] ?? []));
        return $copied;
    }

    // What the source doesn't set comes off the block too, so the two look the same.
    private static function withParts(array $source, array $block, array $parts)
    {
        $attrs = $block['attrs'];
        foreach ($parts as $part) {
            if ($part === self::STYLE) {
                $attrs = $source['blockName'] === $block['blockName']
                    ? self::withVariant($attrs, $source['attrs'], $block['blockName'])
                    : $attrs;
                continue;
            }

            if ($part === 'size' && ($source['blockName'] !== self::SIZED || $block['blockName'] !== self::SIZED)) {
                continue;
            }

            if ($part === 'size' && is_string($attrs['style']['css'] ?? null)) {
                $left = Css::without($attrs['style']['css'], self::SIZE_CSS);
                $attrs = self::put($attrs, ['style', 'css'], $left === '' ? null : $left);
            }

            foreach (self::PARTS[$part] as $keys) {
                $attrs = self::put($attrs, $keys, self::read($source['attrs'], $keys));
            }
        }

        $changed = Style::reattributed($block, $attrs);
        return $block['blockName'] === self::SIZED ? self::withFile($changed, $block) : $changed;
    }

    // Each size slug names another file of the picture, and the save writes it as the figure's size class.
    private static function withFile(array $changed, array $before)
    {
        $slug = $changed['attrs']['sizeSlug'] ?? null;
        $was = $before['attrs']['sizeSlug'] ?? null;
        // The editor's save adds this class only while the block has CSS of its own.
        $unstyled = isset($before['attrs']['style']['css']) && !isset($changed['attrs']['style']['css']);
        if ($slug === $was && !$unstyled) {
            return $changed;
        }

        $id = (int) ($changed['attrs']['id'] ?? 0);
        $url = $id && $slug && $slug !== $was ? \wp_get_attachment_image_url($id, $slug) : false;
        return self::withOpening($changed, function ($opening) use ($slug, $was, $url, $unstyled) {
            $tags = new \WP_HTML_Tag_Processor($opening);
            if (!$tags->next_tag('figure')) {
                return $opening;
            }

            if ($unstyled) {
                $tags->remove_class('has-custom-css');
            }

            if ($was && $was !== $slug) {
                $tags->remove_class('size-' . $was);
            }

            if ($slug) {
                $tags->add_class('size-' . $slug);
            }

            if ($url && $tags->next_tag('img')) {
                $tags->set_attribute('src', $url);
            }

            return $tags->get_updated_html();
        });
    }

    private static function parts()
    {
        return array_merge(array_keys(self::PARTS), [self::STYLE]);
    }

    // Only the classes WordPress lists as this kind's styles move; the rest place the block in its pattern.
    private static function withVariant(array $attrs, array $from, $name)
    {
        $variants = array_map(function ($style) {
            return 'is-style-' . $style;
        }, self::variants($name));
        $classesOf = function (array $attrs) {
            return preg_split('/\s+/', (string) ($attrs['className'] ?? ''), -1, PREG_SPLIT_NO_EMPTY);
        };
        $kept = array_filter($classesOf($attrs), function ($class) use ($variants) {
            return !in_array($class, $variants, true);
        });
        $taken = array_filter($classesOf($from), function ($class) use ($variants) {
            return in_array($class, $variants, true);
        });
        $classes = array_values(array_unique(array_merge($kept, $taken)));
        if (!$classes) {
            unset($attrs['className']);
            return $attrs;
        }

        $attrs['className'] = implode(' ', $classes);
        return $attrs;
    }

    // WordPress keeps a kind's own styles, like a button's outline, apart from those a theme registers.
    private static function variants($name)
    {
        $type = \WP_Block_Type_Registry::get_instance()->get_registered($name);
        $own = $type && is_array($type->styles) ? array_column($type->styles, 'name') : [];
        $added = array_keys(\WP_Block_Styles_Registry::get_instance()->get_registered_styles_for_block($name));
        return array_merge($own, $added);
    }

    private static function read(array $attrs, array $keys)
    {
        foreach ($keys as $key) {
            if (!is_array($attrs) || !array_key_exists($key, $attrs)) {
                return null;
            }

            $attrs = $attrs[$key];
        }

        return $attrs;
    }

    private static function put(array $attrs, array $keys, $value)
    {
        $key = array_shift($keys);
        if (!$keys) {
            if ($value === null) {
                unset($attrs[$key]);
            } else {
                $attrs[$key] = $value;
            }

            return $attrs;
        }

        $inner = is_array($attrs[$key] ?? null) ? $attrs[$key] : [];
        $attrs[$key] = self::put($inner, $keys, $value);
        return $attrs;
    }
}
