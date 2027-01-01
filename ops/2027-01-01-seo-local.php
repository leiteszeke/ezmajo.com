<?php
/**
 * Local SEO content: search titles/descriptions of Inicio and Servicios, Servicios copy + FAQ, real image alt texts.
 * No prices, turnaround times or services that the site did not already mention.
 *
 * Dry run:  wpe --url=https://ezmajo.com eval-file - < ops/2027-01-01-seo-local.php
 * Apply:    wpe --url=https://ezmajo.com eval-file - apply < ops/2027-01-01-seo-local.php
 * Idempotent. Clear the page cache afterwards: wpe cache-enabler clear
 */

$apply    = in_array( 'apply', $args, true );
$home     = 15;
$services = 31;

$ez_replace_once = function ( $content, $from, $to ) {
	if ( false !== strpos( $content, $to ) ) {
		return $content; // already applied
	}
	if ( 1 !== substr_count( $content, $from ) ) {
		WP_CLI::error( 'Anchor not found exactly once: ' . substr( $from, 0, 70 ) );
	}
	return str_replace( $from, $to, $content );
};

// Alt texts that describe the photo, for the <img> tags written by hand (no wp-image-ID class).
$alts = array(
	'jersey.webp'                           => 'Jersey marrón transformado con parches de tela estampada',
	'Rebeca-con-detalles-de-Flores.webp'    => 'Rebeca blanca con detalles de flores bordadas',
	'Blusa-Manga-Japonesa.webp'             => 'Blusa verde de manga japonesa con estampado de hojas',
	'Jersey-Gris-y-Blanco.webp'             => 'Chaqueta de punto gris y blanca con botones',
	'Estola-de-pie-sintetica.webp'          => 'Estola de pelo sintético marrón',
	'Jersey-con-bordado-de-flores.webp'     => 'Jersey negro con flores bordadas en las mangas',
);
$ez_alts = function ( $content ) use ( $alts ) {
	return preg_replace_callback( '/<img\b[^>]*>/', function ( $m ) use ( $alts ) {
		foreach ( $alts as $file => $alt ) {
			if ( false !== strpos( $m[0], '/' . $file . '"' ) ) {
				return preg_replace( '/\balt="[^"]*"/', 'alt="' . esc_attr( $alt ) . '"', $m[0] );
			}
		}
		return $m[0];
	}, $content );
};

$contents = array(
	$home     => $ez_alts( get_post_field( 'post_content', $home ) ),
	$services => $ez_alts( get_post_field( 'post_content', $services ) ),
);

$s = $contents[ $services ];
foreach ( array(
	'Arreglos de ropa, ajustes y transformaciones para tus prendas</h1>' =>
		'Arreglos de ropa en el Eixample, Barcelona</h1>',
	'Soluciones textiles pensadas para que tu ropa vuelva a quedarte bien, se adapte a ti o tenga un aspecto completamente renovado.' =>
		'Bajos, ajustes, transformaciones y bordados en nuestra tienda del Carrer del Rosselló, 64. Trae tu prenda y vemos contigo cómo dejarla a tu medida.',
	'<h3>Arreglos de ropa</h3>'  => '<h3>Bajos y costuras</h3>',
	'<h3>Personalización</h3>'   => '<h3>Bordados y detalles</h3>',
	'Detalles decorativos, aplicaciones, acabados especiales y pequeños trabajos de confección.' =>
		'Bordados, aplicaciones, detalles decorativos y pequeños trabajos de confección para personalizar tu ropa.',
) as $from => $to ) {
	$s = $ez_replace_once( $s, $from, $to );
}

if ( false === strpos( $s, 'Preguntas frecuentes' ) ) {
	$faq = array(
		'¿Qué arreglos de ropa hacéis?' =>
			'Bajos de pantalones, vestidos y faldas, reparación de costuras, entallados y ajustes de cintura, mangas y hombros. También transformamos prendas y hacemos bordados personalizados. Si no ves tu arreglo en la lista, pregúntanos.',
		'¿Cuánto cuesta un arreglo?' =>
			'Depende de la prenda, del tejido y del trabajo que necesite. Revisamos la prenda contigo y te orientamos antes de empezar.',
		'¿Cómo os consulto por una prenda?' =>
			'Puedes venir directamente a la tienda con la prenda, llamarnos o <a href="https://wa.me/34604930764?text=' . rawurlencode( 'Hola, quería consultar por un arreglo.' ) . '">escribirnos por WhatsApp</a> al 604 93 07 64.',
		'¿Dónde está la tienda?' =>
			'En el Carrer del Rosselló, 64, en la Esquerra de l’Eixample (08029 Barcelona), cerca de las estaciones de metro Entença y Hospital Clínic. En <a href="https://ezmajo.com/contacto/">Contacto</a> tienes el horario y cómo llegar.',
	);
	$html = '';
	foreach ( $faq as $q => $a ) {
		$html .= "<!-- wp:heading {\"level\":3} -->\n<h3 class=\"wp-block-heading\">$q</h3>\n<!-- /wp:heading -->\n\n<!-- wp:paragraph -->\n<p>$a</p>\n<!-- /wp:paragraph -->\n\n";
	}
	$section = "<!-- wp:group {\"layout\":{\"type\":\"constrained\"}} -->\n<div class=\"wp-block-group\"><!-- wp:heading -->\n<h2 class=\"wp-block-heading\">Preguntas frecuentes</h2>\n<!-- /wp:heading -->\n\n" . rtrim( $html ) . "</div>\n<!-- /wp:group -->\n\n";
	$anchor  = '<!-- wp:buttons {"align":"wide"';
	$s       = $ez_replace_once( $s, $anchor, $section . $anchor );
}
$contents[ $services ] = $s;

foreach ( $contents as $id => $new ) {
	$old = get_post_field( 'post_content', $id );
	WP_CLI::log( sprintf( '#%d content: %s (%d -> %d bytes)', $id, $old === $new ? 'no change' : 'changes', strlen( $old ), strlen( $new ) ) );
	if ( ! $apply || $old === $new ) {
		continue;
	}
	$r = wp_update_post( array( 'ID' => $id, 'post_content' => wp_slash( $new ) ), true );
	clean_post_cache( $id );
	if ( is_wp_error( $r ) || get_post_field( 'post_content', $id ) !== $new ) {
		WP_CLI::error( "#$id was not stored as sent: restore it from the backup" );
	}
}

$meta = array(
	$home     => array(
		'_yoast_wpseo_title' => 'Arreglos de ropa en el Eixample, Barcelona | Ezmajo',
	),
	$services => array(
		'_yoast_wpseo_title'    => 'Arreglos de ropa: bajos, ajustes y bordados en Barcelona | Ezmajo',
		'_yoast_wpseo_metadesc' => 'Bajos, entallados, ajustes de cintura y mangas, transformaciones y bordados en el Eixample. Trae tu prenda a Carrer del Rosselló, 64 o escríbenos por WhatsApp.',
	),
);
foreach ( $meta as $id => $rows ) {
	foreach ( $rows as $key => $value ) {
		WP_CLI::log( sprintf( '#%d %s (%d chars): "%s" -> "%s"', $id, $key, mb_strlen( $value ), get_post_meta( $id, $key, true ), $value ) );
		if ( $apply ) {
			update_post_meta( $id, $key, $value );
		}
	}
}
if ( $apply ) {
	// Yoast rebuilds its indexable from the post on save
	foreach ( array_keys( $meta ) as $id ) {
		wp_update_post( array( 'ID' => $id ) );
	}
}
WP_CLI::success( $apply ? 'Applied' : 'Dry run, nothing saved' );
