<?php

/**
 * Masteriyo Importer class.
 */

namespace Extendify\AutoLaunch\Services;

defined('ABSPATH') || die('No direct access.');

use Extendify\Config;
use Extendify\Constants;
use Extendify\PartnerData;
use Extendify\Shared\Services\Import\ImageUploader;

/**
 * Creates sample Masteriyo courses written for the site.
 */

class MasteriyoImporter
{
    /**
     * Fetches the courses and creates each one with its section and lessons.
     *
     * @return array|\WP_Error IDs of the created courses, or WP_Error when nothing could be fetched.
     */
    public static function import()
    {
        if (!function_exists('masteriyo')) {
            return new \WP_Error('masteriyo_inactive', 'Masteriyo is not active');
        }

        $response = wp_remote_post(Constants::AI_HOST . '/api/plugins/masteriyo/content', [
            'headers' => [
                'Content-Type' => 'application/json',
                'referer' => get_bloginfo('url'),
            ],
            'timeout' => 30,
            'body' => wp_json_encode([
                'wpLanguage' => get_locale(),
                'siteProfile' => get_option('extendify_site_profile', []),
                'siteId' => get_option('extendify_site_id'),
                'version' => Config::$version,
                'title' => get_bloginfo('name'),
                'wpVersion' => get_bloginfo('version'),
                'partnerId' => PartnerData::$id,
                'devbuild' => constant('EXTENDIFY_DEVMODE'),
                'currency' => masteriyo_get_currency(),
            ]),
        ]);

        if (is_wp_error($response)) {
            return $response;
        }

        $data = json_decode(trim(wp_remote_retrieve_body($response)), true);
        if (!is_array($data['courses'] ?? null)) {
            return new \WP_Error('invalid_data', 'Invalid course data structure');
        }

        $ids = [];
        foreach ($data['courses'] as $course) {
            try {
                $id = is_array($course) ? self::createCourse($course) : 0;
            } catch (\Throwable $e) {
                $id = 0;
            }
            if ($id) {
                $ids[] = $id;
            }
        }

        return $ids;
    }

    /**
     * Creates one published course with its section and lessons.
     *
     * @param array $data Course data from the backend.
     * @return int Course ID, or 0 when the course has no title.
     */
    private static function createCourse(array $data)
    {
        $title = wp_strip_all_tags((string) ($data['title'] ?? ''));
        if (!$title) {
            return 0;
        }

        $price = (float) ($data['price'] ?? 0);

        /** @var \Masteriyo\Models\Course $course */
        $course = masteriyo('course');
        $course->set_name($title);
        $course->set_description(self::paragraphs($data['description'] ?? ''));
        $course->set_status('publish');
        $course->set_access_mode($price > 0 ? 'one_time' : 'open');
        $course->set_regular_price($price > 0 ? (string) $price : '0');

        $categoryId = self::categoryId((string) ($data['category'] ?? ''));
        if ($categoryId) {
            $course->set_category_ids([$categoryId]);
        }

        $imageId = self::uploadImage((string) ($data['image'] ?? ''));
        if ($imageId) {
            $course->set_featured_image($imageId);
        }

        $course->save();
        if (!$course->get_id()) {
            return 0;
        }

        self::createSection($course, $data['section'] ?? []);

        return $course->get_id();
    }

    /**
     * Creates the course's section and its published lessons.
     *
     * @param \Masteriyo\Models\Course $course  The saved course.
     * @param mixed                    $data    Section data with a title and lessons.
     * @return void
     */
    private static function createSection($course, $data)
    {
        $title = wp_strip_all_tags((string) ($data['title'] ?? ''));
        if (!$title) {
            return;
        }

        /** @var \Masteriyo\Models\Section $section */
        $section = masteriyo('section');
        $section->set_name($title);
        $section->set_parent_id($course->get_id());
        $section->set_course_id($course->get_id());
        $section->save();

        if (!$section->get_id()) {
            return;
        }

        foreach (array_values((array) ($data['lessons'] ?? [])) as $order => $lessonData) {
            $lessonTitle = wp_strip_all_tags((string) ($lessonData['title'] ?? ''));
            if (!$lessonTitle) {
                continue;
            }

            /** @var \Masteriyo\Models\Lesson $lesson */
            $lesson = masteriyo('lesson');
            $lesson->set_name($lessonTitle);
            $lesson->set_description(self::paragraphs($lessonData['content'] ?? ''));
            $lesson->set_parent_id($section->get_id());
            $lesson->set_course_id($course->get_id());
            $lesson->set_menu_order($order);
            $lesson->set_status('publish');
            $lesson->set_author_id($course->get_author_id());
            $lesson->save();
        }
    }

    /**
     * Turns plain text with blank-line breaks into HTML paragraphs.
     *
     * @param mixed $text Plain text.
     * @return string
     */
    private static function paragraphs($text)
    {
        return wpautop(esc_html((string) $text));
    }

    /**
     * Finds or creates the course category.
     *
     * @param string $name Category name.
     * @return int Term ID, or 0 when it can't be resolved.
     */
    private static function categoryId(string $name)
    {
        $name = sanitize_text_field($name);
        if (!$name) {
            return 0;
        }

        $term = term_exists($name, 'course_cat') ?: wp_insert_term($name, 'course_cat');

        return is_wp_error($term) ? 0 : (int) $term['term_id'];
    }

    /**
     * Uploads the course image to the media library.
     *
     * @param string $url Image URL.
     * @return int Attachment ID, or 0 on failure.
     */
    private static function uploadImage(string $url)
    {
        if (!$url) {
            return 0;
        }

        $uploaded = (new ImageUploader())->uploadImage($url);

        return is_wp_error($uploaded) ? 0 : (int) $uploaded['attachment_id'];
    }
}
