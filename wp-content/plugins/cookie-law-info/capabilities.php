<?php
/**
 * The capability that controls access to CookieYes, shared by the current and the legacy screens.
 *
 * Loaded by cookie-law-info.php before it picks the legacy or the current plugin, so both use
 * the same check and administrators keep access in either.
 *
 * @package CookieYes
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'cky_manage_capability' ) ) {
	/**
	 * Capability the current user needs to manage CookieYes (admin menus, screens, settings and
	 * REST API).
	 *
	 * Administrators get `manage_cookieyes` automatically. Grant it to other roles or users with
	 * `get_role( 'editor' )->add_cap( 'manage_cookieyes' )`, or change the capability they need
	 * with the `cky_manage_capability` filter.
	 *
	 * The filter does not apply to administrators (users who can `manage_options`). They are
	 * always checked against `manage_cookieyes`, so renaming the capability cannot lock them out
	 * of CookieYes. They are never given the renamed capability itself: it may be one that other
	 * code on the site relies on, such as a network capability on multisite.
	 *
	 * Site code may call this function, or check a capability, from inside the filter. A call made
	 * while the filter runs gets `manage_cookieyes`, the value the filter is asked to change.
	 *
	 * @return string
	 */
	function cky_manage_capability() {
		static $filtering = false;
		static $checking  = false;

		// Site code asked for the capability from inside its own cky_manage_capability filter.
		// Asking the filter again would never end.
		if ( $filtering ) {
			return 'manage_cookieyes';
		}

		// Both flags are reset in `finally`: site code that throws must not change what this
		// function answers for the rest of the request.
		$filtering = true;
		try {
			$capability = apply_filters( 'cky_manage_capability', 'manage_cookieyes' );
		} finally {
			$filtering = false;
		}

		// Nothing to work out when the capability is not renamed, before WordPress can tell who
		// the user is, or when site code asks for the capability from inside the check below.
		if ( 'manage_cookieyes' === $capability || $checking || ! function_exists( 'wp_get_current_user' ) ) {
			return $capability;
		}

		$checking = true;
		try {
			$is_administrator = current_user_can( 'manage_options' );
		} finally {
			$checking = false;
		}

		return $is_administrator ? 'manage_cookieyes' : $capability;
	}
}
if ( ! function_exists( 'cky_current_user_can_manage' ) ) {
	/**
	 * Whether the current user can manage CookieYes.
	 *
	 * @return boolean
	 */
	function cky_current_user_can_manage() {
		return current_user_can( cky_manage_capability() );
	}
}
if ( ! function_exists( 'cky_grant_manage_capability' ) ) {
	/**
	 * Give `manage_cookieyes` to every user who can `manage_options`, so
	 * administrators keep access without storing the capability in the database.
	 *
	 * @param array $allcaps All capabilities of the user.
	 * @return array
	 */
	function cky_grant_manage_capability( $allcaps ) {
		if ( ! empty( $allcaps['manage_options'] ) ) {
			$allcaps['manage_cookieyes'] = true;
		}
		return $allcaps;
	}
}

add_filter( 'user_has_cap', 'cky_grant_manage_capability' );
