<?php

namespace Extendify\Notifications;

defined('ABSPATH') || die('No direct access.');

use Extendify\Config;
use Extendify\Mcp\Availability as Mcp;
use Extendify\Mcp\Connections;
use Extendify\Mcp\Profile;
use Extendify\PartnerData;
use Extendify\SiteVisibility;
use Extendify\SiteSettings;

/**
 * The site or user conditions a notification can ask to be gated on, each mapped to the
 * predicate that answers it. A notification without a trigger is unconditional.
 */
class Triggers
{
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const PREDICATES = [
        'trial-domain' => 'onTrialDomain',
        'unpublished' => 'siteUnpublished',
        'trial-block' => 'onExpiredTrialDomain',
        'search-engine-block' => 'searchEnginesBlocked',
        'mcp-not-connected' => 'mcpNotConnected',
    ];

    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const TRIAL_WINDOW_DAYS = 16;

    public static function passes($trigger)
    {
        if ($trigger === null || $trigger === '') {
            return true;
        }

        if (!is_string($trigger)) {
            return false;
        }

        if (str_starts_with($trigger, 'launch-month-')) {
            $month = substr($trigger, strlen('launch-month-'));
            return (string) (int) $month === $month && self::launchedInMonth((int) $month);
        }

        if (!isset(self::PREDICATES[$trigger])) {
            return false;
        }

        return call_user_func([self::class, self::PREDICATES[$trigger]]);
    }

    private static function siteUnpublished()
    {
        return !SiteVisibility::isPublished();
    }

    private static function searchEnginesBlocked()
    {
        return PartnerData::setting('useSearchEngineBlock')
            && SiteVisibility::searchEnginesBlocked()
            && (PartnerData::setting('showAIAgents') || Config::preview('ai-agent'));
    }

    private static function mcpNotConnected()
    {
        return Profile::mayList()
            && !Mcp::turnedOff()
            && !Connections::everConnected(\get_current_user_id());
    }

    // Substring match, mirroring the domain-suggestion matcher in src/Assist/lib/domains.js.
    private static function onTrialDomain()
    {
        $host = strtolower((string) \wp_parse_url(\home_url(), PHP_URL_HOST));
        $sites = (array) PartnerData::setting('trialDomains');

        foreach (array_filter($sites, 'is_string') as $site) {
            $site = strtolower(trim($site));
            if ($site !== '' && str_contains($host, $site)) {
                return true;
            }
        }

        return false;
    }

    private static function onExpiredTrialDomain()
    {
        return self::onTrialDomain() && self::olderThanTrialWindow();
    }

    private static function olderThanTrialWindow()
    {
        $age = self::secondsSince(SiteSettings::getSiteCreatedAt());

        return $age !== null && $age >= self::TRIAL_WINDOW_DAYS * DAY_IN_SECONDS;
    }

    private static function launchedInMonth(int $month): bool
    {
        $age = self::secondsSince(SiteSettings::getLaunchCompletedAt());

        return $month >= 1
            && $age !== null
            && $age >= ($month - 1) * 30 * DAY_IN_SECONDS
            && $age < $month * 30 * DAY_IN_SECONDS;
    }

    private static function secondsSince($date)
    {
        $timestamp = $date === null ? false : strtotime($date);

        // A zero MySQL date parses negative, not false.
        return $timestamp > 0 ? time() - $timestamp : null;
    }
}
