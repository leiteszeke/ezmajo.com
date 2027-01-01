<?php

/**
 * Course price.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

use Masteriyo\Enums\CourseAccessMode;

/**
 * Makes a free Masteriyo course paid when it is given a price, and a paid one free when its price goes.
 */
class CoursePrice
{
    public static function register()
    {
        \add_filter('masteriyo_rest_pre_insert_course_object', [self::class, 'fromRequest'], 10, 2);
    }

    public static function fromRequest($course, $request)
    {
        if (\is_wp_error($course) || !isset($request['regular_price']) || self::sent($request, 'access_mode')) {
            return $course;
        }

        self::matchPrice($course, $request['regular_price']);
        return $course;
    }

    // The create route fills in an unsent access_mode as open.
    private static function sent($request, $key)
    {
        return array_key_exists($key, array_merge(
            $request->get_url_params(),
            $request->get_query_params(),
            (array) $request->get_body_params(),
            (array) $request->get_json_params()
        ));
    }

    public static function matchPrice($course, $price)
    {
        $mode = $course->get_access_mode('edit');
        $free = [CourseAccessMode::OPEN, CourseAccessMode::NEED_REGISTRATION];
        // Masteriyo's save zeroes the price of an open or registration-only course.
        if ((float) $price > 0 && in_array($mode, $free, true)) {
            $course->set_access_mode(CourseAccessMode::ONE_TIME);
            return;
        }

        // A paid course without a price shows no enroll button, or a checkout for nothing.
        if ((float) $price <= 0 && in_array($mode, [CourseAccessMode::ONE_TIME, CourseAccessMode::RECURRING], true)) {
            $course->set_access_mode(CourseAccessMode::OPEN);
        }
    }
}
