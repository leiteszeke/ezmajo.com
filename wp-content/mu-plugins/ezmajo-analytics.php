<?php
/**
 * Plugin Name: Ezmajo - Analytics
 * Description: Google Analytics 4, loaded only after the visitor accepts CookieYes' "analytics" category (GDPR/LSSI).
 */

defined( 'ABSPATH' ) || exit;

const EZMAJO_GA4_ID = 'G-ESM8VQ2MH1'; // Public: it is visible in every page that uses it.

/*
 * Nothing is requested from Google before consent. Staff (logged-in users who can edit) are not measured.
 * Pages with a private key in the URL (order received, order payment, password reset) are skipped. The same parameters are
 * also redacted in Analytics (Flujo web > Ocultar datos), which covers the referrer sent by the next page.
 */
add_action( 'wp_footer', function () {
	if ( 'ezmajo.com' !== wp_parse_url( home_url(), PHP_URL_HOST ) || current_user_can( 'edit_posts' ) ) {
		return;
	}
	?>
<script id="ezmajo-analytics-js">
(function () {
	if (/[?&]key=/.test(location.search)) return;
	var id = <?php echo wp_json_encode( EZMAJO_GA4_ID ); ?>, loaded = false;
	window.dataLayer = window.dataLayer || [];
	function gtag() { dataLayer.push(arguments); }
	function start() {
		window['ga-disable-' + id] = false;
		if (loaded) return;
		loaded = true;
		gtag('js', new Date());
		gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
		var s = document.createElement('script');
		s.async = true;
		s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
		document.head.appendChild(s);
	}
	function stop() {
		window['ga-disable-' + id] = true;
		document.cookie.split('; ').forEach(function (c) {
			var name = c.split('=')[0];
			if (!/^_ga(_|$)/.test(name)) return;
			['', '; domain=.' + location.hostname].forEach(function (d) { document.cookie = name + '=; path=/; max-age=0' + d; });
		});
	}
	function accepted() {
		try { return !!(window.getCkyConsent && getCkyConsent().categories.analytics); } catch (e) { return false; }
	}
	document.addEventListener('cookieyes_consent_update', function (e) {
		if (e.detail && e.detail.accepted && e.detail.accepted.indexOf('analytics') !== -1) start(); else stop();
	});
	document.addEventListener('cookieyes_banner_load', function () { if (accepted()) start(); });
	if (accepted()) start();
})();
</script>
	<?php
}, 20 );
