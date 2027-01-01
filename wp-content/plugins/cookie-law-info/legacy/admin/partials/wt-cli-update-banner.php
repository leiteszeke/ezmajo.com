<?php
// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}
// Moving the site to the new plugin version is administrator-only (start_migration() checks
// manage_options), so users granted manage_cookieyes do not see the banner. Several legacy
// screens include this partial directly, so the check lives here rather than in each caller.
if ( ! current_user_can( 'manage_options' ) ) {
	return;
}
$cli_uf_img = CLI_PLUGIN_URL . 'admin/images/upgrade-flow/';
?>
<div class="wt-cli-update-banner">
	<div class="wt-cli-update-banner-icon">
		<img src="<?php echo esc_url( $cli_uf_img . 'icon-warning-circle.svg' ); ?>" width="32" height="32" alt="">
	</div>
	<div class="wt-cli-update-banner-content">
		<p class="wt-cli-update-banner-title"><?php echo esc_html__( 'Your cookie banner is outdated, a new version is available!', 'cookie-law-info' ); ?></p>
		<p class="wt-cli-update-banner-desc">
			<?php echo esc_html__( 'Upgrade now for better performance, easier customisations, and continued compliance support. Revert anytime within 14 days.', 'cookie-law-info' ); ?>
		</p>
	</div>
	<button type="button" class="wt-cli-update-banner-btn" data-cli-open-modal="cli-modal-1">
		<?php echo esc_html__( 'Review & update', 'cookie-law-info' ); ?>
	</button>
</div>
