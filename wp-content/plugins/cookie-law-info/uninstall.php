<?php
/**
 * Fired when the plugin is uninstalled.
 *
 * When populating this file, consider the following flow
 * of control:
 *
 * - This method should be static
 * - Check if the $_REQUEST content actually is the plugin name
 * - Run an admin referrer check to make sure it goes through authentication
 * - Verify the output of $_GET makes sense
 * - Repeat with other user roles. Best directly by using the links/query string parameters.
 * - Repeat things for multisite. Once for a single site in the network, once sitewide.
 *
 * This file may be updated more in future version of the Boilerplate; however, this is the
 * general skeleton and outline for how the file should work.
 *
 * For more information, see the following discussion:
 * https://github.com/tommcfarlin/WordPress-Plugin-Boilerplate/pull/123#issuecomment-28541913
 *
 * @link       https://www.webtoffee.com/
 * @since      3.0.0
 *
 * @package    CookieYes
 */

// If uninstall not called from WordPress, then exit.
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'cky_connect_notice' );

if ( ! function_exists( 'cky_uninstall_remove_manage_capability' ) ) {
	/**
	 * Remove the `manage_cookieyes` capability from every role and every user, on every site.
	 *
	 * Site owners grant it with add_cap(), which stores it in the database, and it would
	 * otherwise stay there after the plugin is deleted. Administrators never have it stored:
	 * the plugin grants it to them at runtime.
	 *
	 * Built to stay cheap on large multisite networks: users are found with one query across
	 * the network, and a site is only switched to when its roles actually hold the capability.
	 *
	 * @return void
	 */
	function cky_uninstall_remove_manage_capability() {
		global $wpdb;
		$capability = 'manage_cookieyes';
		$needle     = '"' . $capability . '"';

		// Users granted the capability directly, on any site. Every site keeps them in the shared
		// usermeta table under its own `<blog prefix>capabilities` key, so one query finds them all.
		$rows = $wpdb->get_results( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->prepare(
				"SELECT user_id, meta_key FROM {$wpdb->usermeta} WHERE meta_key LIKE %s AND meta_value LIKE %s",
				$wpdb->esc_like( $wpdb->base_prefix ) . '%capabilities',
				'%' . $wpdb->esc_like( $needle ) . '%'
			)
		);
		foreach ( (array) $rows as $row ) {
			$caps = get_user_meta( (int) $row->user_id, $row->meta_key, true );
			if ( is_array( $caps ) && isset( $caps[ $capability ] ) ) {
				unset( $caps[ $capability ] );
				update_user_meta( (int) $row->user_id, $row->meta_key, $caps );
			}
		}

		// Roles are stored per site, in the `<blog prefix>user_roles` option. Read it with one
		// indexed query per site and switch only to the sites whose roles hold the capability.
		$site_ids = is_multisite() ? get_sites( array( 'fields' => 'ids', 'number' => 0 ) ) : array( get_current_blog_id() );
		foreach ( $site_ids as $site_id ) {
			$prefix = $wpdb->get_blog_prefix( $site_id );
			$roles  = $wpdb->get_var( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
				// The table name comes from $wpdb->get_blog_prefix(), not from input; %i needs WordPress 6.2.
				$wpdb->prepare( "SELECT option_value FROM {$prefix}options WHERE option_name = %s", $prefix . 'user_roles' ) // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
			);
			if ( ! is_string( $roles ) || false === strpos( $roles, $needle ) ) {
				continue;
			}
			if ( is_multisite() ) {
				switch_to_blog( $site_id );
			}
			foreach ( wp_roles()->role_objects as $role ) {
				if ( $role->has_cap( $capability ) ) {
					$role->remove_cap( $capability );
				}
			}
			if ( is_multisite() ) {
				restore_current_blog();
			}
		}
	}
}

cky_uninstall_remove_manage_capability();

if ( defined( 'CKY_REMOVE_ALL_DATA' ) && true === CKY_REMOVE_ALL_DATA ) {
	try {
		global $wpdb;
		$wpdb->query( 'DROP TABLE IF EXISTS ' . $wpdb->prefix . 'cky_banners' ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$wpdb->query( 'DROP TABLE IF EXISTS ' . $wpdb->prefix . 'cky_cookie_categories' ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$wpdb->query( 'DROP TABLE IF EXISTS ' . $wpdb->prefix . 'cky_cookies' ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery

		$prefix = $wpdb->esc_like( '_transient_cky' ) . '%';
		$keys   = $wpdb->get_results( $wpdb->prepare( "SELECT option_name FROM $wpdb->options WHERE option_name LIKE %s", $prefix ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		if ( ! is_wp_error( $keys ) ) {
			$transients = array_map(
				function( $key ) {
					return ltrim( $key['option_name'], '_transient_' );
				},
				$keys
			);
			foreach ( $transients as $key ) {
				delete_transient( $key );
			}
		}
		$options = array(
			'cky_banners_table_version',
			'cky_cookie_category_table_version',
			'cky_cookie_table_version',
			'cky_consent_table_version',
			'cky_scan_details',
			'cky_settings',
			'cky_admin_notices',
			'wt_cli_version',
			'CookieLawInfo-0.9',
			'cky_cookie_consent_lite_db_version',
			'cky_missing_tables',
			'cky_migration_options',
			// Install reporting, added in 3.5.6. These must be removed here or a
			// reinstall inherits them: add_option() keeps the first value, so the
			// activation context of the *previous* install is never overwritten and
			// a stale install_source is reported to the platform for an install that
			// never declared one.
			'cky_activation_context',
			'cky_install_source',
			'cky_wpgmza_cookie_added',
		);
		foreach ( $options as $option_name ) {
			delete_option( $option_name );
		}
	} catch ( Exception $e ) {
		error_log( __( 'Failed to delete CookieYes plugin data!', 'cookie-law-info' ) ); //phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log
	}
}
