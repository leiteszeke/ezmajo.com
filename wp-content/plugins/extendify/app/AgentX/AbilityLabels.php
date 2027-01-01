<?php

/**
 * Our translations for other plugins' ability labels.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

/**
 * Translates the labels other plugins register, keyed by the exact English they register them in.
 *
 * A plugin shipping its own translation returns it from get_label(), which no longer
 * matches the key here, so theirs wins and ours goes unused.
 */
class AbilityLabels
{
    /**
     * Our translation for a label, or the label as it came.
     *
     * @param string $label The label the plugin registered.
     * @return string
     */
    public static function of($label)
    {
        $ours = self::all();
        return isset($ours[$label]) ? $ours[$label] : $label;
    }

    /**
     * Every label we translate, by the English the plugin registers.
     *
     * @return array
     */
    public static function all()
    {
        return [
            // translators: WooCommerce AI Agent ability — searches the store's products.
            'Query products' => __('Query products', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — searches the store's orders.
            'Query orders' => __('Query orders', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — creates a product.
            'Create product' => __('Create product', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — updates a product.
            'Update product' => __('Update product', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — deletes a product.
            'Delete product' => __('Delete product', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — adds a note to an order.
            'Add order note' => __('Add order note', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes an order's status.
            'Update order status' => __('Update order status', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — lists every note on an order.
            'Query order notes' => __('Query order notes', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — finds the store's discount coupons.
            'Query coupons' => __('Query coupons', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — creates a discount coupon.
            'Create coupon' => __('Create coupon', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes a discount coupon, like its amount or expiry date.
            'Update coupon' => __('Update coupon', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — creates a customer order.
            'Create order' => __('Create order', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes an order's addresses, products or shipping.
            'Update order' => __('Update order', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — trashes or permanently deletes an order.
            'Delete order' => __('Delete order', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — lists the refunds made on an order.
            'Query order refunds' => __('Query order refunds', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — refunds all or part of an order.
            'Refund order' => __('Refund order', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — sends an order email to the customer again.
            'Send order email' => __('Send order email', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — lists the store's payment methods.
            'Query payment gateways' => __('Query payment gateways', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — turns a payment method on or off, or renames it.
            'Update payment gateway' => __('Update payment gateway', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — finds product categories, tags, brands and attribute values.
            'Query product terms' => __('Query product terms', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — creates a product category, tag, brand or attribute value.
            'Create product term' => __('Create product term', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes a product category, tag, brand or attribute value.
            'Update product term' => __('Update product term', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — reads customers' product reviews.
            'Query product reviews' => __('Query product reviews', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — approves, holds, trashes or marks a product review as spam.
            'Update product review' => __('Update product review', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — publishes the store's reply to a review.
            'Reply to product review' => __('Reply to product review', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — finds product attributes, like Color or Size.
            'Query product attributes' => __('Query product attributes', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — creates a product attribute, like Color or Size.
            'Create product attribute' => __('Create product attribute', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — reads how ready the store is for AI shopping agents.
            'Get agent readiness' => __('Get agent readiness', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — checks how ready the store is for AI shopping agents.
            'Run agent readiness check' => __('Run agent readiness check', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — lists the regions the store ships to and their methods.
            'Query shipping zones' => __('Query shipping zones', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — creates a group of regions the store ships to.
            'Create shipping zone' => __('Create shipping zone', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — adds flat rate, free shipping or local pickup to a region.
            'Add shipping method to zone' => __('Add shipping method to zone', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes a shipping method, like its cost.
            'Update shipping method' => __('Update shipping method', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — lists the store's tax rates.
            'Query tax rates' => __('Query tax rates', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — adds a tax rate.
            'Create tax rate' => __('Create tax rate', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes a tax rate.
            'Update tax rate' => __('Update tax rate', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — permanently deletes a tax rate.
            'Delete tax rate' => __('Delete tax rate', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — finds the store's customers.
            'Query customers' => __('Query customers', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes a customer's name or addresses.
            'Update customer' => __('Update customer', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — reads the store's technical status report.
            'Get system status' => __('Get system status', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — lists WooCommerce's maintenance tools.
            'Query status tools' => __('Query status tools', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — runs one of WooCommerce's maintenance tools.
            'Run status tool' => __('Run status tool', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — reads the store's location, currency, tax and checkout setup.
            'Get store settings' => __('Get store settings', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — reads the settings in one WooCommerce settings group.
            'Query settings' => __('Query settings', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — changes settings in one WooCommerce settings group.
            'Update settings' => __('Update settings', 'extendify-local'),
            // translators: WooCommerce AI Agent ability — lists the groups WooCommerce's settings are sorted into.
            'Query settings groups' => __('Query settings groups', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — adds a translation language.
            'Add a translation language' => __('Add a translation language', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — sets the license key.
            'Set TranslatePress license key' => __('Set TranslatePress license key', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — turns on automatic translation.
            'Enable Automatic Translation' => __('Enable Automatic Translation', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — lists the site's configured languages.
            'List configured languages' => __('List configured languages', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — lists selectable language codes.
            'List available language codes' => __('List available language codes', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — removes a translation language.
            'Remove a translation language' => __('Remove a translation language', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — updates a translation language.
            'Update a translation language' => __('Update a translation language', 'extendify-local'),
            // translators: TranslatePress AI Agent ability — sets the site's default language.
            'Set the default language' => __('Set the default language', 'extendify-local'),
            // translators: WPForms AI Agent ability — lists the site's forms.
            'List Forms' => __('List Forms', 'extendify-local'),
            // translators: WPForms AI Agent ability — fetches a form's details.
            'Get Form' => __('Get Form', 'extendify-local'),
            // translators: WPForms AI Agent ability — describes which form fields and settings can be edited.
            'Describe Editing Schema' => __('Describe Editing Schema', 'extendify-local'),
            // translators: WPForms AI Agent ability — creates a form.
            'Create Form' => __('Create Form', 'extendify-local'),
            // translators: WPForms AI Agent ability — updates a form's settings.
            'Update Form Settings' => __('Update Form Settings', 'extendify-local'),
            // translators: WPForms AI Agent ability — adds a field to a form.
            'Add Field' => __('Add Field', 'extendify-local'),
            // translators: WPForms AI Agent ability — updates a form field.
            'Update Field' => __('Update Field', 'extendify-local'),
            // translators: WPForms AI Agent ability — gets a form's entry statistics.
            'Get Form Stats' => __('Get Form Stats', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — gets booking statistics.
            'Get Statistics' => __('Get Statistics', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — counts bookings from the last 30 days.
            'Count Recent Bookings' => __('Count Recent Bookings', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — updates the booking widget's design settings.
            'Update Design Settings' => __('Update Design Settings', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — lists the booking widget's design settings.
            'List Design Settings' => __('List Design Settings', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — lists the plugin's setup tasks.
            'List Tasks' => __('List Tasks', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — updates a setup task's status.
            'Update Task Status' => __('Update Task Status', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — lists service providers (staff).
            'List Providers' => __('List Providers', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — updates a service provider (staff member).
            'Update Service Provider' => __('Update Service Provider', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — updates a bookable service.
            'Update Service' => __('Update Service', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — lists the bookable services.
            'List Services' => __('List Services', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — lists the times a service can still be booked.
            'Get Available Booking Slots' => __('Get Available Booking Slots', 'extendify-local'),
            // translators: SimplyBook AI Agent ability — gets the hours the business takes bookings in.
            'Get Working Hours' => __('Get Working Hours', 'extendify-local'),
            // translators: Name of the SimplyBook.me group in the AI Agent's list of what it can do.
            'SimplyBook.me General Abilities' => __('SimplyBook.me General Abilities', 'extendify-local'),
            // translators: Name of the SimplyBook.me booking group in the AI Agent's list of what it can do.
            'SimplyBook.me Schedule Abilities' => __('SimplyBook.me Schedule Abilities', 'extendify-local'),
            // translators: Imagify AI Agent ability — optimizes an image in the media library.
            'Optimize media' => __('Optimize media', 'extendify-local'),
            // translators: Imagify AI Agent ability — optimizes every unoptimized image in the media library.
            'Bulk optimize' => __('Bulk optimize', 'extendify-local'),
            // translators: Imagify AI Agent ability — puts an image back to the original file it was optimized from.
            'Restore media' => __('Restore media', 'extendify-local'),
            // translators: Imagify AI Agent ability — gets an image's optimization status.
            'Get Media Status' => __('Get Media Status', 'extendify-local'),
            // translators: Imagify AI Agent ability — gets the site's image optimization statistics.
            'Get Imagify optimization stats' => __('Get Imagify optimization stats', 'extendify-local'),
            // translators: Imagify AI Agent ability — reports how many images have next-gen formats (WebP/AVIF).
            'Get next-gen coverage' => __('Get next-gen coverage', 'extendify-local'),
            // translators: Imagify AI Agent ability — makes the WebP/AVIF copies of images that have none.
            'Generate missing next-gen versions' => __('Generate missing next-gen versions', 'extendify-local'),
            // translators: Imagify AI Agent ability — gets the plugin's settings.
            'Get Imagify settings' => __('Get Imagify settings', 'extendify-local'),
            // translators: Imagify AI Agent ability — updates the plugin's settings.
            'Update Imagify settings' => __('Update Imagify settings', 'extendify-local'),
            // translators: Imagify AI Agent ability — gets the Imagify account status and quota.
            'Get Imagify account status' => __('Get Imagify account status', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets a post's SEO title, description and other SEO data.
            'Get Post SEO Data' => __('Get Post SEO Data', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — updates a post's SEO title, description and other SEO data.
            'Update Post SEO Data' => __('Update Post SEO Data', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets the SEO scores of the most recently edited posts.
            'Get SEO Scores' => __('Get SEO Scores', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets the readability scores of the most recently edited posts.
            'Get Readability Scores' => __('Get Readability Scores', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — sets whether the site represents an organization or a person.
            'Update Site Representation' => __('Update Site Representation', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — turns the generated llms.txt file on or off.
            'Set llms.txt Status' => __('Set llms.txt Status', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — turns social media link preview tags on or off.
            'Set Open Graph Data Status' => __('Set Open Graph Data Status', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — turns the X (formerly Twitter) link preview tags on or off.
            'Set X Card Data Status' => __('Set X Card Data Status', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — turns the site's XML sitemap on or off.
            'Set XML Sitemap Status' => __('Set XML Sitemap Status', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — turns the site's structured data (Schema) on or off.
            'Set Schema Framework Status' => __('Set Schema Framework Status', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — turns the structured data feed for AI tools on or off.
            'Set Schema Aggregation Endpoint Status' => __('Set Schema Aggregation Endpoint Status', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets the SEO title and description of a category or tag.
            'Get Term SEO Data' => __('Get Term SEO Data', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — updates the SEO title and description of a category or tag.
            'Update Term SEO Data' => __('Update Term SEO Data', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets SEO settings of archive pages and search results.
            'Get SEO Settings for Archives and Special Pages' => __(
                'Get SEO Settings for Archives and Special Pages',
                'extendify-local'
            ),
            // translators: Yoast SEO AI Agent ability — updates SEO settings of archive pages and search results.
            'Update SEO Settings for Archives and Special Pages' => __(
                'Update SEO Settings for Archives and Special Pages',
                'extendify-local'
            ),
            // translators: Yoast SEO AI Agent ability — updates a user's author details (pronouns, social profiles).
            'Update Author Schema' => __('Update Author Schema', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets a user's author details (pronouns, social profiles).
            'Get Author Schema' => __('Get Author Schema', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets the SEO title and description of an author's page.
            'Get Author SEO Data' => __('Get Author SEO Data', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — checks which Yoast SEO features, like the XML sitemap, are on.
            'Get Feature Statuses' => __('Get Feature Statuses', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — updates the SEO title and description of an author's page.
            'Update Author SEO Data' => __('Update Author SEO Data', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — gets whether the site represents an organization or a person.
            'Get Site Representation' => __('Get Site Representation', 'extendify-local'),
            // translators: Yoast SEO AI Agent ability — checks whether Yoast SEO finished indexing the site.
            'Get SEO Data Optimization Status' => __('Get SEO Data Optimization Status', 'extendify-local'),
            // translators: Masteriyo AI Agent ability — lists the online courses on the user's website.
            'List Courses' => __('List Courses', 'extendify-local'),
            // translators: Masteriyo AI Agent ability — gets one online course's details, like its name and price.
            'Get Course' => __('Get Course', 'extendify-local'),
            // translators: Masteriyo AI Agent ability — creates a new online course on the user's website.
            'Create Course' => __('Create Course', 'extendify-local'),
            // translators: Masteriyo AI Agent ability — changes an online course, like its name, description or price.
            'Update Course' => __('Update Course', 'extendify-local'),
            // translators: Masteriyo AI Agent ability — deletes an online course from the user's website.
            'Delete Course' => __('Delete Course', 'extendify-local'),
            // translators: Masteriyo AI Agent ability — lists the categories online courses are filed under.
            'List Course Categories' => __('List Course Categories', 'extendify-local'),
            // translators: Weglot AI Agent ability — adds a language the site is translated into.
            'Add a target language' => __('Add a target language', 'extendify-local'),
            // translators: Weglot AI Agent ability — turns sending visitors to their browser's language on or off.
            'Set the automatic language redirection' => __('Set the automatic language redirection', 'extendify-local'),
            // translators: Weglot AI Agent ability — adds the menu visitors pick a language from.
            'Add a language switcher' => __('Add a language switcher', 'extendify-local'),
            // translators: Weglot AI Agent ability — lists the site's language menus.
            'List the language switchers' => __('List the language switchers', 'extendify-local'),
            // translators: Weglot AI Agent ability — moves a language menu to another place on the site.
            'Move a language switcher' => __('Move a language switcher', 'extendify-local'),
            // translators: Weglot AI Agent ability — removes a language menu from the site.
            'Remove a language switcher' => __('Remove a language switcher', 'extendify-local'),
            // translators: Weglot AI Agent ability — adds CSS rules to the ones Weglot puts on the site.
            'Add custom CSS' => __('Add custom CSS', 'extendify-local'),
            // translators: Weglot AI Agent ability — reads the CSS rules Weglot puts on the site.
            'Get the custom CSS' => __('Get the custom CSS', 'extendify-local'),
            // translators: Weglot AI Agent ability — overwrites the CSS rules Weglot puts on the site.
            'Replace the custom CSS' => __('Replace the custom CSS', 'extendify-local'),
            // translators: Weglot AI Agent ability — deletes the CSS rules Weglot puts on the site.
            'Remove the custom CSS' => __('Remove the custom CSS', 'extendify-local'),
            // translators: Weglot AI Agent ability — lists the site's languages and what is left untranslated.
            'Get the languages and exclusions' => __('Get the languages and exclusions', 'extendify-local'),
            // translators: Weglot AI Agent ability — shows or hides a translated language on the site.
            'Show or hide a target language' => __('Show or hide a target language', 'extendify-local'),
            // translators: Weglot AI Agent ability — removes a language the site is translated into.
            'Remove a target language' => __('Remove a target language', 'extendify-local'),
            // translators: Weglot AI Agent ability — keeps a part of the page, like the footer, untranslated.
            'Exclude a block from translation' => __('Exclude a block from translation', 'extendify-local'),
            // translators: Weglot AI Agent ability — changes which part of the page stays untranslated.
            'Change an excluded block' => __('Change an excluded block', 'extendify-local'),
            // translators: Weglot AI Agent ability — lets a part of the page be translated again.
            'Remove an excluded block' => __('Remove an excluded block', 'extendify-local'),
            // translators: Weglot AI Agent ability — keeps pages untranslated, by their URL path.
            'Exclude pages from translation' => __('Exclude pages from translation', 'extendify-local'),
            // translators: Weglot AI Agent ability — changes a URL path whose pages stay untranslated.
            'Change an excluded path' => __('Change an excluded path', 'extendify-local'),
            // translators: Weglot AI Agent ability — lets the pages under a URL path be translated again.
            'Remove an excluded path' => __('Remove an excluded path', 'extendify-local'),
            // translators: Duplicator AI Agent ability — lists the backups made of the user's website.
            'List Backups' => __('List Backups', 'extendify-local'),
            // translators: Duplicator AI Agent ability — checks whether a website backup finished or failed.
            'Get Backup Status' => __('Get Backup Status', 'extendify-local'),
            // translators: Duplicator AI Agent ability — checks if the site has a recent backup stored off the server.
            'Get Protection Status' => __('Get Protection Status', 'extendify-local'),
            // translators: Duplicator AI Agent ability — reads the log kept while a backup was made.
            'Get Backup Log' => __('Get Backup Log', 'extendify-local'),
            // translators: Duplicator AI Agent ability — explains how to install a backup of the website.
            'Get Backup Install Guide' => __('Get Backup Install Guide', 'extendify-local'),
            // translators: Duplicator AI Agent ability — lists the places where backups are saved.
            'List Storages' => __('List Storages', 'extendify-local'),
            // translators: Duplicator AI Agent ability — gets site details, like its WordPress version and last backup.
            'Site Info' => __('Site Info', 'extendify-local'),
            // translators: Duplicator AI Agent ability — starts a new backup of the user's website.
            'Create Backup' => __('Create Backup', 'extendify-local'),
            // translators: Duplicator AI Agent ability — stops a backup that is still running.
            'Cancel Backup' => __('Cancel Backup', 'extendify-local'),
            // translators: Duplicator AI Agent ability — permanently deletes a backup of the user's website.
            'Delete Backup' => __('Delete Backup', 'extendify-local'),
        ];
    }
}
