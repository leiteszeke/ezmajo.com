<?php

/**
 * A Masteriyo course's own parts.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

/**
 * Marks what Quick Edit can change of a course, which Masteriyo renders from PHP templates, not blocks.
 */
class CourseParts
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const ATTRIBUTE = 'data-extendify-course-part';
    const COURSE = 'data-course-id';
    // A card cuts the description short, so editing starts from all of it.
    const FULL = 'data-extendify-course-full';
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    // Templates printing a part with no hooks around it, so they're buffered whole.
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const BUFFERED = [
        'content-course.php',
        'content-course-1.php',
        'content-course-2.php',
        'price-and-enroll-button.php',
        'featured-image.php',
        'content-single-course-immersive.php',
        'overview.php',
    ];

    // An element must have every class in a key.
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const PART_BY_CLASS = [
        'masteriyo-course-price' => 'price',
        'masteriyo-feature-img' => 'photo',
        // The immersive hero paints the image as its background, and has this class only with one.
        'masteriyo-immersive-hero--has-image' => 'photo',
        'masteriyo-immersive-description__content' => 'description',
        'tab-content course-overview' => 'description',
        'masteriyo-course-highlights--description' => 'description',
    ];

    // Whether each open title got a mark, so its close knows whether to end one.
    private static $opened = [];

    // Each open buffered template's course, or 0 when it isn't buffering.
    private static $buffered = [];

    public static function mark()
    {
        foreach (['course_archive_title_link', 'single_course_title_text'] as $title) {
            \add_action("masteriyo_before_{$title}", [self::class, 'openName']);
            \add_action("masteriyo_after_{$title}", [self::class, 'closeName']);
        }

        // Cards load through load_template(), the course page's parts through Masteriyo's own loader.
        \add_action('wp_before_load_template', [self::class, 'openTemplate']);
        \add_action('wp_after_load_template', [self::class, 'closeTemplate']);
        \add_action('masteriyo_before_template_part', [self::class, 'openPart'], 10, 4);
        \add_action('masteriyo_after_template_part', [self::class, 'closeTemplate']);
    }

    public static function openTemplate($file)
    {
        self::buffer($file, $GLOBALS['course'] ?? null);
    }

    public static function openPart($name, $path = '', $located = '', $args = [])
    {
        self::buffer($name, $args['course'] ?? $GLOBALS['course'] ?? null);
    }

    public static function closeTemplate($file)
    {
        if (!self::buffered($file) || !self::$buffered) {
            return;
        }

        $id = array_pop(self::$buffered);
        if (!$id) {
            return;
        }

        $raw = (string) ob_get_clean();
        $html = new \WP_HTML_Tag_Processor($raw);
        while ($html->next_tag()) {
            foreach (self::PART_BY_CLASS as $classes => $part) {
                if (!self::hasClasses($html, $classes)) {
                    continue;
                }

                $full = $part === 'description' ? self::description($html, $id, $raw) : null;
                if ($full !== false) {
                    $html->set_attribute(self::ATTRIBUTE, $part);
                    $html->set_attribute(self::COURSE, (string) $id);
                }

                if (is_string($full)) {
                    $html->set_attribute(self::FULL, $full);
                }

                break;
            }
        }

        // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Masteriyo's own template output.
        echo $html->get_updated_html();
    }

    // False when the description can't be marked, or all of it when the element shows only some.
    private static function description(\WP_HTML_Tag_Processor $html, $id, $raw)
    {
        $description = (string) \get_post_field('post_content', $id);
        if (!SavableContent::check($description)) {
            return false;
        }

        // The overview also prints custom fields, which saving its copy would write into the description.
        if ($html->has_class('tab-content') && strpos($raw, 'id="masteriyo-custom-fields"') !== false) {
            return false;
        }

        if (!$html->has_class('masteriyo-course-highlights--description')) {
            return null;
        }

        // A card shows a hand-written excerpt in the description's place.
        return \has_excerpt($id) ? false : \wp_kses_post(\wpautop($description));
    }

    private static function hasClasses(\WP_HTML_Tag_Processor $html, $classes)
    {
        foreach (explode(' ', $classes) as $class) {
            if (!$html->has_class($class)) {
                return false;
            }
        }

        return true;
    }

    private static function buffer($file, $course)
    {
        if (!self::buffered($file)) {
            return;
        }

        $id = self::editable($course);
        self::$buffered[] = $id;
        if ($id) {
            ob_start();
        }
    }

    private static function buffered($file)
    {
        return in_array(basename((string) $file), self::BUFFERED, true);
    }

    public static function openName($course)
    {
        $id = self::editable($course);
        self::$opened[] = (bool) $id;
        if ($id) {
            printf('<span %s="name" %s="%d">', \esc_attr(self::ATTRIBUTE), \esc_attr(self::COURSE), (int) $id);
        }
    }

    public static function closeName()
    {
        if (array_pop(self::$opened)) {
            echo '</span>';
        }
    }

    private static function editable($course)
    {
        $id = is_object($course) && method_exists($course, 'get_id') ? (int) $course->get_id() : 0;
        // Blocks marks for users who can't edit the course, whose saves the route refuses.
        return $id && \current_user_can('edit_post', $id) ? $id : 0;
    }
}
