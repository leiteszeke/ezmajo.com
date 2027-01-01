<?php

/**
 * Course controller.
 */

namespace Extendify\AgentX\Controllers;

defined('ABSPATH') || die('No direct access.');

use Extendify\AgentX\CoursePrice;

/**
 * Loads and saves a Masteriyo course's parts for Quick Edit, through Masteriyo's own model.
 */
class CourseController
{
    public static function show(\WP_REST_Request $request)
    {
        $course = self::course((int) $request->get_param('id'));
        return \is_wp_error($course) ? $course : new \WP_REST_Response(self::shaped($course));
    }

    public static function update(\WP_REST_Request $request)
    {
        $params = $request->get_json_params() ?: [];
        $course = self::course((int) ($params['id'] ?? 0));
        if (\is_wp_error($course)) {
            return $course;
        }

        if (array_key_exists('name', $params)) {
            $name = \sanitize_text_field((string) $params['name']);
            if ($name === '') {
                // translators: An error shown when the user clears an online course's name on their website and saves.
                $message = \__('A course needs a name.', 'extendify-local');
                return new \WP_Error('extendify_course_name', $message, ['status' => 400]);
            }

            $course->set_name($name);
        }

        if (array_key_exists('price', $params)) {
            $price = $params['price'];
            if (!is_array($price)) {
                return new \WP_Error('extendify_course_price', 'price expects {regular, sale}', ['status' => 400]);
            }

            // Masteriyo's save sets the price from the two, ignoring a sale not below the regular price.
            $course->set_regular_price((string) ($price['regular'] ?? ''));
            $course->set_sale_price((string) ($price['sale'] ?? ''));
            CoursePrice::matchPrice($course, $price['regular'] ?? '');
        }

        if (array_key_exists('description', $params)) {
            if (!is_string($params['description'])) {
                return new \WP_Error('extendify_course_description', 'description expects HTML', ['status' => 400]);
            }

            $course->set_description(\wpautop(\wp_kses_post($params['description'])));
        }

        if (array_key_exists('image', $params)) {
            $image = (int) $params['image'];
            if (!\wp_attachment_is_image($image)) {
                $message = 'image expects an image attachment id';
                return new \WP_Error('extendify_course_image', $message, ['status' => 400]);
            }

            $course->set_featured_image($image);
        }

        $course->save();
        return new \WP_REST_Response(self::shaped($course));
    }

    private static function course($id)
    {
        if (!function_exists('masteriyo_get_course') || \get_post_type($id) !== 'mto-course') {
            return self::missing();
        }

        // Blocks an admin-capable user from changing a course WordPress won't let them edit.
        if (!\current_user_can('edit_post', $id)) {
            // translators: An error when the user's account may not change this online course on their website.
            $message = \__('You can’t edit this course.', 'extendify-local');
            return new \WP_Error('extendify_course_forbidden', $message, ['status' => 403]);
        }

        return \masteriyo_get_course($id) ?: self::missing();
    }

    private static function missing()
    {
        // translators: An error shown when the user edits an online course on their website that was deleted meanwhile.
        $message = \__('That course no longer exists.', 'extendify-local');
        return new \WP_Error('extendify_no_course', $message, ['status' => 404]);
    }

    private static function shaped($course)
    {
        return [
            'id' => (int) $course->get_id(),
            'name' => $course->get_name('edit'),
            'regular_price' => (string) $course->get_regular_price('edit'),
            'sale_price' => (string) $course->get_sale_price('edit'),
            'image' => (int) $course->get_featured_image('edit'),
            // The bar shows it as text, so entities are decoded.
            'currency_symbol' => html_entity_decode(
                \masteriyo_get_currency_symbol($course->get_currency()),
                ENT_QUOTES,
                'UTF-8'
            ),
            'currency_position' => (string) \masteriyo_get_setting('payments.currency.currency_position'),
        ];
    }
}
