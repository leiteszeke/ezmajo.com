<?php

/**
 * Other plugins' abilities.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

use Extendify\Mcp\Surface;
use Extendify\PartnerData;

/**
 * Lists the abilities the partner lets the agent run.
 */
class Abilities
{
    // Too many for one chat workflow; MCP picks its own via Mcp\Allowed.
    // phpcs:ignore PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const ONLY = [
        'masteriyo' => [
            'masteriyo/course-list',
            'masteriyo/course-get',
            'masteriyo/course-create',
            'masteriyo/course-update',
            'masteriyo/course-delete',
            'masteriyo/course-category-list',
        ],
        'weglot' => [
            'weglot/get-translation-rules',
            'weglot/add-language',
            'weglot/update-language',
            'weglot/remove-language',
            'weglot/add-excluded-block',
            'weglot/update-excluded-block',
            'weglot/remove-excluded-block',
            'weglot/add-excluded-path',
            'weglot/update-excluded-path',
            'weglot/remove-excluded-path',
            'weglot/add-custom-css',
            'weglot/get-custom-css',
            'weglot/set-custom-css',
            'weglot/clear-custom-css',
            'weglot/add-switcher',
            'weglot/get-switchers',
            'weglot/move-switcher',
            'weglot/remove-switcher',
            'weglot/set-auto-switch',
        ],
        'duplicator' => [
            'duplicator/backup-list',
            'duplicator/backup-get',
            'duplicator/backup-protection-status',
            'duplicator/backup-log',
            'duplicator/backup-install-guide',
            'duplicator/storage-list',
            'duplicator/info',
            'duplicator/backup-queue',
            'duplicator/backup-cancel',
            'duplicator/backup-delete',
        ],
    ];

    /**
     * The allowlisted abilities shown in REST, grouped by their category.
     *
     * @return array
     */
    public static function discover()
    {
        if (!function_exists('wp_get_abilities')) {
            return [];
        }

        $allowlist = PartnerData::setting('agentAbilitiesAllowlist');
        // Ours exist only for a plugin the site has, and the partner allows the plugin by installing it.
        $allowlist = array_merge(is_array($allowlist) ? $allowlist : [], [PluginAbilities::PREFIX]);
        $grouped = [];
        // No permission check: core's run route checks each one against its real input.
        foreach (\wp_get_abilities() as $ability) {
            $namespace = explode('/', $ability->get_name())[0];
            if (!$ability->get_meta_item('show_in_rest') || !in_array($namespace, $allowlist, true)) {
                continue;
            }

            if (isset(self::ONLY[$namespace]) && !in_array($ability->get_name(), self::ONLY[$namespace], true)) {
                continue;
            }

            $grouped[$ability->get_category()][] = self::shape($ability);
        }

        $categories = [];
        foreach ($grouped as $slug => $abilities) {
            $category = \wp_get_ability_category($slug);
            $listed = [
                'category' => $slug,
                'label' => AbilityLabels::of($category ? $category->get_label() : $slug),
                'description' => $category ? $category->get_description() : '',
                'abilities' => $abilities,
            ];
            $setup = $slug === SimplyBookSetup::CATEGORY ? SimplyBookSetup::setupPage() : null;
            $categories[] = $setup ? array_merge($listed, ['setup' => $setup]) : $listed;
        }

        return $categories;
    }

    private static function shape($ability)
    {
        $schema = $ability->get_input_schema();
        if ($schema && function_exists('wp_prepare_json_schema_for_client')) {
            $schema = \wp_prepare_json_schema_for_client($schema);
        }

        $annotations = (array) $ability->get_meta_item('annotations');
        // Some plugins annotate only in MCP's spelling.
        $flag = function ($key, $hint) use ($annotations) {
            $value = $annotations[$key] ?? $annotations[$hint] ?? null;
            return $value === null ? null : (bool) $value;
        };
        return [
            'name' => $ability->get_name(),
            'label' => AbilityLabels::of($ability->get_label()),
            'description' => $ability->get_description(),
            'inputSchema' => $schema ?: null,
            'annotations' => [
                'readonly' => $flag('readonly', 'readOnlyHint'),
                'destructive' => $flag('destructive', 'destructiveHint'),
                'idempotent' => $flag('idempotent', 'idempotentHint'),
            ],
            // Core's run route ignores the hints when it picks the verb.
            'method' => Surface::method($annotations),
        ];
    }
}
