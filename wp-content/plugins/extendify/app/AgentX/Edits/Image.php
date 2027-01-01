<?php

/**
 * Replace an image.
 */

namespace Extendify\AgentX\Edits;

defined('ABSPATH') || die('No direct access.');

/**
 * Swaps the picture an image, cover or media and text block shows for one in the media library.
 */
class Image extends Edit
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const REPORT = 'image';
    const METHODS = ['core/image' => 'image', 'core/cover' => 'cover', 'core/media-text' => 'mediaText'];
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static function apply(array $blocks, array $path, array $args, array $context)
    {
        $block = Tree::blockAt($blocks, $path);
        if (!isset(self::METHODS[$block['blockName']]) || !self::hasMarkup($block)) {
            return self::refuse('no_image', 'This block shows no picture to replace.');
        }

        $image = self::imageOf($args['image'] ?? null, $block);
        if (\is_wp_error($image)) {
            return $image;
        }

        $changed = self::{self::METHODS[$block['blockName']]}($block, $image);
        if (\is_wp_error($changed)) {
            return $changed;
        }

        return ['blocks' => Tree::setAt($blocks, $path, $changed), 'at' => $path, 'block' => $path];
    }

    // Only an image already in the media library, so a model can't point the page at any address.
    private static function imageOf($image, array $block)
    {
        $id = is_array($image) ? (int) ($image['id'] ?? 0) : 0;
        if (!$id || !\wp_attachment_is_image($id)) {
            return self::refuse('not_an_image', 'Pick an image from the media library.');
        }

        $size = $block['attrs']['sizeSlug'] ?? $block['attrs']['mediaSizeSlug'] ?? 'full';
        $url = \wp_get_attachment_image_url($id, $size) ?: \wp_get_attachment_url($id);
        $given = is_array($image) && isset($image['alt']) && is_string($image['alt']) ? $image['alt'] : null;
        $alt = $given ?? (string) \get_post_meta($id, '_wp_attachment_image_alt', true);
        // Before WordPress 7.1 markup keeps entities unescaped, so cover attrs and markup would differ.
        $alt = html_entity_decode(\sanitize_text_field($alt), ENT_QUOTES, 'UTF-8');
        return ['id' => $id, 'url' => $url, 'alt' => $alt];
    }

    private static function image(array $block, array $image)
    {
        $attrs = array_merge($block['attrs'], ['id' => $image['id']]);
        $toMedia = ($attrs['linkDestination'] ?? '') === 'media';
        $changed = self::withOpening($block, function ($opening) use ($image, $toMedia) {
            $tags = new \WP_HTML_Tag_Processor($opening);
            // A link to the media file follows the new picture.
            if ($toMedia && $tags->next_tag('a')) {
                $tags->set_attribute('href', \wp_get_attachment_url($image['id']));
            }

            if (!$tags->next_tag('img')) {
                return $opening;
            }

            self::pictured($tags, $image);
            return $tags->get_updated_html();
        });
        return array_merge($changed, ['attrs' => $attrs]);
    }

    private static function cover(array $block, array $image)
    {
        $attrs = $block['attrs'];
        if (($attrs['backgroundType'] ?? 'image') !== 'image' || !empty($attrs['useFeaturedImage'])) {
            return self::refuse('not_an_image', 'This cover shows a video or the featured image.');
        }

        // The editor rebuilds the img alt from attrs and rejects a cover where they differ.
        $attrs = array_merge($attrs, ['id' => $image['id'], 'url' => $image['url']]);
        if ($image['alt'] === '') {
            unset($attrs['alt']);
        } else {
            $attrs['alt'] = $image['alt'];
        }

        $changed = self::withOpening($block, function ($opening) use ($image, $attrs) {
            $tags = new \WP_HTML_Tag_Processor($opening);
            if (!$tags->next_tag(['class_name' => 'wp-block-cover__image-background'])) {
                return self::withPicture($opening, $image, $attrs);
            }

            self::coverPictured($tags, $image, $attrs);
            return $tags->get_updated_html();
        });
        // A full overlay, as a cover drawn only in color has, would hide the picture.
        if (($attrs['dimRatio'] ?? 100) >= 100 && $changed['innerContent'] !== $block['innerContent']) {
            $attrs['dimRatio'] = 50;
            $changed = self::withOpening($changed, function ($opening) {
                return preg_replace('/ ?\bhas-background-dim-100\b/', '', $opening, 1);
            });
        }
        return array_merge($changed, ['attrs' => $attrs]);
    }

    // A cover drawn only in color has no picture to swap, so it goes first, as core's save writes it.
    private static function withPicture($opening, array $image, array $attrs)
    {
        $end = strpos($opening, '>');
        if ($end === false) {
            return $opening;
        }

        $fixed = array_keys(array_filter([
            'has-parallax' => !empty($attrs['hasParallax']),
            'is-repeated' => !empty($attrs['isRepeated']),
        ]));
        $tags = new \WP_HTML_Tag_Processor($fixed
            ? '<div class="wp-block-cover__image-background"></div>'
            : '<img class="wp-block-cover__image-background" data-object-fit="cover"/>');
        $tags->next_tag();
        foreach ($fixed as $class) {
            $tags->add_class($class);
        }

        if (!$fixed && isset($attrs['focalPoint'])) {
            $tags->set_attribute('style', 'object-position:' . self::focalPosition($attrs));
            $tags->set_attribute('data-object-position', self::focalPosition($attrs));
        }

        self::coverPictured($tags, $image, $attrs);
        return substr($opening, 0, $end + 1) . $tags->get_updated_html() . substr($opening, $end + 1);
    }

    // Core draws a fixed or repeated background as a labelled div, not an img.
    private static function coverPictured(\WP_HTML_Tag_Processor $tags, array $image, array $attrs)
    {
        if ($tags->get_tag() === 'IMG') {
            self::pictured($tags, $image);
            return;
        }

        $position = self::focalPosition($attrs);
        // Raw, as core writes it: esc_url's &#038; makes the editor reject the cover.
        $tags->set_attribute('style', "background-position:{$position};background-image:url({$image['url']})");
        self::identified($tags, $image['id']);
        if ($image['alt'] === '') {
            $tags->remove_attribute('role');
            $tags->remove_attribute('aria-label');
            return;
        }

        $tags->set_attribute('role', 'img');
        $tags->set_attribute('aria-label', $image['alt']);
    }

    private static function focalPosition(array $attrs)
    {
        $focal = $attrs['focalPoint'] ?? [];
        return round((float) ($focal['x'] ?? 0.5) * 100) . '% ' . round((float) ($focal['y'] ?? 0.5) * 100) . '%';
    }

    private static function mediaText(array $block, array $image)
    {
        if (($block['attrs']['mediaType'] ?? 'image') !== 'image') {
            return self::refuse('not_an_image', 'This block shows a video.');
        }

        // With the media on the right, its figure follows the inner blocks, in a later piece of the markup.
        $content = $block['innerContent'];
        foreach ($content as $index => $piece) {
            if (!is_string($piece)) {
                continue;
            }

            $tags = new \WP_HTML_Tag_Processor($piece);
            if (!$tags->next_tag(['class_name' => 'wp-block-media-text__media']) || !$tags->next_tag('img')) {
                continue;
            }

            self::pictured($tags, $image);
            $content[$index] = $tags->get_updated_html();
            return array_merge($block, [
                'attrs' => array_merge($block['attrs'], ['mediaId' => $image['id']]),
                'innerContent' => $content,
                'innerHTML' => implode('', array_filter($content, 'is_string')),
            ]);
        }

        // Changing only mediaId left the old photo drawn while the edit reported success.
        return self::refuse('no_image', 'This block shows no picture to replace.');
    }

    private static function pictured(\WP_HTML_Tag_Processor $tags, array $image)
    {
        $tags->set_attribute('src', $image['url']);
        $tags->set_attribute('alt', $image['alt']);
        self::identified($tags, $image['id']);
    }

    private static function identified(\WP_HTML_Tag_Processor $tags, $id)
    {
        foreach (preg_split('/\s+/', (string) $tags->get_attribute('class'), -1, PREG_SPLIT_NO_EMPTY) as $class) {
            if (preg_match('/^wp-image-\d+$/', $class)) {
                $tags->remove_class($class);
            }
        }

        $tags->add_class('wp-image-' . $id);
    }
}
