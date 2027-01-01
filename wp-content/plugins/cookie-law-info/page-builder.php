<?php
/**
 * Page builder detection shared by the lite and legacy modes.
 *
 * @package CookieYes
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'cky_user_can_use_page_builder' ) ) {
	/**
	 * Check whether the request comes from a user who can be in an editor: a
	 * logged-in user who can edit posts or pages or use the Customizer. A
	 * logged-in customer or subscriber cannot, and is a visitor here.
	 *
	 * It decides where the request does not tell which post is edited: in the
	 * Customizer, and in a page builder until WordPress knows the page and on
	 * a request that is not for a single post or page. Where the request does
	 * tell, the user needs the right to edit that post, see
	 * cky_is_page_builder_request().
	 *
	 * WordPress knows the user from `init`. Before that, while plugins and the
	 * theme load, neither the login nor what the user can do can be verified,
	 * so a login cookie on the request counts and a request without one is a
	 * visitor's. So is every request while the cookie has no name yet:
	 * WordPress names it only after it has loaded must-use and
	 * network-activated plugins. The answer before `init` is a first guess.
	 * CookieYes itself asks from `init` on, when the answer is final.
	 *
	 * Filter: `cky_page_builder_capabilities` (string[]). The user needs one
	 * of them. Add the capability of a role that works where this decides
	 * without any of the default three.
	 *
	 * @since 3.6.0
	 *
	 * @return boolean
	 */
	function cky_user_can_use_page_builder() {
		if ( ! did_action( 'init' ) ) {
			return defined( 'LOGGED_IN_COOKIE' ) && ! empty( $_COOKIE[ LOGGED_IN_COOKIE ] );
		}
		// Asked first, so that no capability on the list can let a visitor in.
		if ( ! is_user_logged_in() ) {
			return false;
		}
		/**
		 * Filters the capabilities that make a logged-in user one who can be in a page builder editor.
		 *
		 * @since 3.6.0
		 * @param string[] $capabilities The user needs one of them. Default edit_posts, edit_pages and customize.
		 */
		$capabilities = (array) apply_filters( 'cky_page_builder_capabilities', array( 'edit_posts', 'edit_pages', 'customize' ) );
		foreach ( $capabilities as $capability ) {
			if ( is_string( $capability ) && current_user_can( $capability ) ) {
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'cky_is_customizer_request' ) ) {
	/**
	 * Check whether the request loads the Customizer or its preview.
	 *
	 * WordPress sets $wp_customize on `plugins_loaded`, after every plugin file
	 * has run, so the global alone gives one answer while plugins load and
	 * another later in the same request. Until WordPress has decided, this goes
	 * by the request values it decides on, see _wp_customize_include(). After
	 * that, and on a site that has unhooked the Customizer, only the global
	 * counts: the request values alone never switch CookieYes off.
	 *
	 * @since 3.6.0
	 *
	 * @return boolean
	 */
	function cky_is_customizer_request() {
		global $wp_customize;
		if ( isset( $wp_customize ) ) {
			return true;
		}
		// WordPress has decided by `setup_theme`, and never loads the Customizer once a plugin
		// has unhooked it. From then on the request values say nothing.
		if ( did_action( 'setup_theme' ) || false === has_action( 'plugins_loaded', '_wp_customize_include' ) ) {
			return false;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Recommended, WordPress.Security.NonceVerification.Missing
		if (
			( isset( $_REQUEST['wp_customize'] ) && 'on' === $_REQUEST['wp_customize'] )
			|| ! empty( $_GET['customize_changeset_uuid'] )
			|| ! empty( $_POST['customize_changeset_uuid'] )
		) {
			return true;
		}
		// phpcs:enable
		return is_admin() && isset( $_SERVER['PHP_SELF'] ) && 'customize.php' === basename( sanitize_text_field( wp_unslash( $_SERVER['PHP_SELF'] ) ) );
	}
}

if ( ! function_exists( 'cky_page_builder_queried_post_id' ) ) {
	/**
	 * The single post or page the request is for, once WordPress knows it.
	 *
	 * Divi, Elementor, Cornerstone, Beaver Builder and Bricks open their editor
	 * and its preview on the URL of the post or page they edit, so the page
	 * WordPress finds for the request is the one being edited. It knows it once the
	 * main query has run, on `wp`. This goes by the main query, not the current
	 * one: a theme or the builder may run its own before the page is printed.
	 *
	 * @since 3.6.0
	 *
	 * @return integer The post ID. 0 before `wp`, and on a request that is not for a single post or page: an archive, the blog page, a search, a 404.
	 */
	function cky_page_builder_queried_post_id() {
		global $wp_the_query;
		if ( ! did_action( 'wp' ) || ! $wp_the_query instanceof WP_Query || ! $wp_the_query->is_singular() ) {
			return 0;
		}
		return (int) $wp_the_query->get_queried_object_id();
	}
}

if ( ! function_exists( 'cky_user_can_edit_page_builder_post' ) ) {
	/**
	 * Check whether the user can edit the post or page a page builder request
	 * edits. It follows the capabilities of the post type, so a role with
	 * capabilities of its own needs no filter.
	 *
	 * WordPress knows the user from `init`. Before that the answer is no.
	 *
	 * @since 3.6.0
	 *
	 * @param integer $post_id The post ID.
	 * @return boolean
	 */
	function cky_user_can_edit_page_builder_post( $post_id ) {
		$post_id = absint( $post_id );
		if ( 0 === $post_id || ! did_action( 'init' ) ) {
			return false;
		}
		// Asked first, so that no filter on the capability can let a visitor in.
		return is_user_logged_in() && current_user_can( 'edit_post', $post_id );
	}
}

if ( ! function_exists( 'cky_is_page_builder_request' ) ) {
	/**
	 * Check whether the request is a page builder's editor or its preview canvas,
	 * or the Customizer, where the banner and script blocking would cover the
	 * editor or block the scripts it needs. Shared by the lite and legacy modes.
	 *
	 * Only a user who can edit can be in an editor. A visitor who opens an editor
	 * URL gets CookieYes like on any other page, and so does a logged-in user
	 * who cannot edit, like a customer or a subscriber.
	 *
	 * Who can edit depends on what the request says about the post:
	 * - Divi, Elementor, Cornerstone, Beaver Builder and Bricks open on the URL
	 *   of the post or page they edit. Bricks goes by the `bricks` parameter with
	 *   any value, in the builder window and in its canvas (`brickspreview`). On
	 *   a request for a single post or page the user needs the right to edit
	 *   that post. A user who can edit posts but not
	 *   this one gets CookieYes here, and a role with capabilities of its own
	 *   is in the editor of what it can edit. On any other request (an archive,
	 *   the blog page, a search, a 404) cky_user_can_use_page_builder() decides.
	 * - Breakdance opens its builder on the home URL and names the post in `id`,
	 *   so the page WordPress finds is not the one edited. The right to edit the
	 *   post in `id` counts, and so does cky_user_can_use_page_builder(). Its
	 *   editor canvas, its browse mode (`breakdance_browser`) and the preview of
	 *   a Global Block in the block editor (`breakdance_gutenberg_iframe`) name
	 *   no post in `id`, and cky_user_can_use_page_builder() decides.
	 * - The Customizer previews a page, it does not edit one, and
	 *   cky_user_can_use_page_builder() decides.
	 *
	 * It goes by the request and answers the same at any point of it, also
	 * while plugins load, before the theme. There are three exceptions.
	 * Divi's ET_FB_ENABLED constant: the theme defines it later, so it can only
	 * add to the `et_fb` check once the theme has loaded. The user, who is
	 * a first guess until `init`, see cky_user_can_use_page_builder(). And the
	 * page, which WordPress knows from `wp`: until then
	 * cky_user_can_use_page_builder() answers for it, so the answer on `init`
	 * can differ from the one when the page is printed. CookieYes prints, and
	 * the legacy script blocker starts, after `wp`.
	 *
	 * Lite mode passes the result through the `cky_disable_banner` filter.
	 * Legacy mode hides the bar and skips the script blocker on these requests
	 * unless `wt_cli_hide_bar_on_page_editor` returns false.
	 *
	 * @since 3.6.0
	 *
	 * @return boolean
	 */
	function cky_is_page_builder_request() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended, WordPress.Security.NonceVerification.Missing
		// Customizer and its preview. Asked first: in the Customizer nothing else decides.
		if ( cky_is_customizer_request() ) {
			return cky_user_can_use_page_builder();
		}
		// Breakdance: the builder window, its editor canvas, its browse mode and the preview of
		// a Global Block in the block editor. The builder window names the post it edits in `id`.
		if (
			isset( $_GET['breakdance_iframe'] )
			|| isset( $_GET['breakdance_browser'] )
			|| isset( $_GET['breakdance_gutenberg_iframe'] )
			|| ( isset( $_GET['breakdance'] ) && 'builder' === sanitize_text_field( wp_unslash( $_GET['breakdance'] ) ) )
		) {
			$post_id = isset( $_GET['id'] ) && is_scalar( $_GET['id'] ) ? absint( $_GET['id'] ) : 0;
			return cky_user_can_use_page_builder() || cky_user_can_edit_page_builder_post( $post_id );
		}
		if (
			isset( $_GET['et_fb'] ) || ( defined( 'ET_FB_ENABLED' ) && ET_FB_ENABLED ) // Divi.
			|| isset( $_GET['elementor-preview'] ) // Elementor.
			|| isset( $_POST['cs_preview_state'] ) // Cornerstone.
			|| isset( $_GET['fl_builder'] ) // Beaver Builder.
			|| isset( $_GET['bricks'] ) // Bricks: the builder window and its canvas.
		) {
			// These open on the URL of the post or page they edit.
			$post_id = cky_page_builder_queried_post_id();
			return $post_id > 0 ? cky_user_can_edit_page_builder_post( $post_id ) : cky_user_can_use_page_builder();
		}
		// phpcs:enable
		return false;
	}
}
