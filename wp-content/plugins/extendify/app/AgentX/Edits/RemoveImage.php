<?php

/**
 * Take a cover's picture off.
 */

namespace Extendify\AgentX\Edits;

defined('ABSPATH') || die('No direct access.');

/**
 * Takes the photo or video off a cover, which then shows only its tint color.
 */
class RemoveImage extends Edit
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const REPORT = 'no-image';
    const MEDIA = ['url', 'id', 'alt', 'backgroundType', 'focalPoint', 'hasParallax', 'isRepeated', 'useFeaturedImage'];
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    public static function apply(array $blocks, array $path, array $args, array $context)
    {
        $block = Tree::blockAt($blocks, $path);
        if ($block['blockName'] !== 'core/cover') {
            return self::refuse('unsupported', 'Only a cover has a picture to take off; delete an image block.');
        }

        $attrs = $block['attrs'];
        if (empty($attrs['url']) && empty($attrs['useFeaturedImage'])) {
            return self::refuse('no_image', 'This cover shows no picture.');
        }

        $bare = array_diff_key($attrs, array_flip(self::MEDIA));
        $changed = self::withOpening(array_merge($block, ['attrs' => $bare]), function ($opening) {
            $opening = preg_replace(
                [
                    '#<img\b[^>]*\bwp-block-cover__image-background\b[^>]*/?>#',
                    '#<div\b[^>]*\bwp-block-cover__image-background\b[^>]*>\s*</div>#',
                    '#<video\b[^>]*\bwp-block-cover__video-background\b[^>]*>\s*(</video>)?#',
                ],
                '',
                $opening
            );
            $tags = new \WP_HTML_Tag_Processor($opening);
            if ($tags->next_tag()) {
                $tags->remove_class('has-parallax');
                $tags->remove_class('is-repeated');
            }

            // Core's save marks a gradient tint this way only over a picture.
            if ($tags->next_tag(['tag_name' => 'span', 'class_name' => 'wp-block-cover__background'])) {
                $tags->remove_class('wp-block-cover__gradient-background');
            }

            return $tags->get_updated_html();
        });
        // Under a tint short of full, the section would show the page behind it instead of one color.
        $changed = Style::reattributed($changed, array_merge($bare, ['dimRatio' => 100]));
        return ['blocks' => Tree::setAt($blocks, $path, $changed), 'at' => $path, 'block' => $path];
    }
}
