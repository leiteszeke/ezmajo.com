<?php
/**
 * Política de cookies: describe the Google Analytics cookies (mu-plugins/ezmajo-analytics.php).
 * wpe --url=https://ezmajo.com --user=2 eval-file ...
 */
$id      = 11;
$content = get_post_field( 'post_content', $id );
if ( false !== strpos( $content, '_ga_*' ) ) {
	WP_CLI::success( 'Already applied' );
	return;
}
$anchor = '<!-- wp:paragraph -->' . "\n" . '<p>El mapa de la página de Contacto';
if ( 1 !== substr_count( $content, $anchor ) ) {
	WP_CLI::error( 'Not found: Google Maps paragraph' );
}
$text    = '<strong>Google Analytics</strong> (Google Ireland Limited; <a href="https://policies.google.com/privacy?hl=es" target="_blank" rel="noreferrer noopener">política de privacidad</a>): solo si usted acepta las <em>cookies</em> analíticas, usamos <strong>_ga</strong> y <strong>_ga_*</strong> para contar las visitas y saber cómo se usa la web. Duración: hasta 2 años. Si no las acepta, o si retira su consentimiento, no se instalan ni se envían datos a Google Analytics.';
$content = str_replace( $anchor, "<!-- wp:paragraph -->\n<p>$text</p>\n<!-- /wp:paragraph -->\n\n" . $anchor, $content );
wp_update_post( array( 'ID' => $id, 'post_content' => wp_slash( $content ) ) );
WP_CLI::success( 'Política de cookies: Google Analytics described' );
