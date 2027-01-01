<?php

/**
 * The SimplyBook bookings setup guide's progress.
 */

namespace Extendify\AgentX;

defined('ABSPATH') || die('No direct access.');

use SimplyBook\Bootstrap\App;
use SimplyBook\Features\TaskManagement\TaskManagementService;
use SimplyBook\Http\Endpoints\ServicesEndpoint;
use SimplyBook\Http\Endpoints\ServicesProvidersEndpoint;
use SimplyBook\Services\Entities\CompanyInfoService;

/**
 * Says whether the bookings guide can run, what SimplyBook already has, and which steps the user finished.
 */
class BookingsGuide
{
    // phpcs:disable PSR12.Properties.ConstantVisibility.NotFound -- 7.0 floor: no const visibility
    const OPTION = 'extendify_agentx_bookings_guide';
    const STEPS = ['services', 'team', 'details', 'hours'];
    const TASKS = [
        'services' => ['add_mandatory_service', 'add_all_services'],
        'team' => ['add_mandatory_provider', 'add_all_providers'],
        'details' => ['add_company_info'],
    ];
    // phpcs:enable PSR12.Properties.ConstantVisibility.NotFound

    /**
     * Blocks users without SimplyBook's capability from changing its services and staff.
     * Unconnected, every SimplyBook list reads empty, so the guide stays hidden.
     *
     * @return boolean
     */
    public static function available()
    {
        return SimplyBookSetup::connected() && \current_user_can(SimplyBookSetup::CAPABILITY);
    }

    /**
     * The steps done and what SimplyBook already has.
     *
     * @param boolean $fresh - Ask simplybook.me instead of SimplyBook's day-long cache.
     * @return array|null
     */
    public static function current($fresh = false)
    {
        if (!self::available()) {
            return null;
        }

        return [
            'steps' => self::saved(),
            'has' => ['details' => self::hasDetails($fresh)],
            // SimplyBook's own routes refuse a write without it.
            'nonce' => \wp_create_nonce('simplybook_nonce'),
        ];
    }

    /**
     * Records a step as done.
     *
     * @param string $step - One of STEPS.
     * @return array|\WP_Error
     */
    public static function markDone($step)
    {
        if (!self::available()) {
            return self::unconnected();
        }

        if (!in_array($step, self::STEPS, true)) {
            return self::refused('The bookings guide has no such step.', 400);
        }

        \update_option(self::OPTION, array_merge(self::saved(), [$step => 'done']), false);
        self::completeTasks($step);
        return self::current();
    }

    /**
     * Adds a service, or changes one when an id is given.
     *
     * @param array $fields - The id, name, duration and visible flag.
     * @return array|\WP_Error
     */
    public static function saveService(array $fields)
    {
        if (!self::available()) {
            return self::unconnected();
        }

        $id = (int) ($fields['id'] ?? 0);
        $service = [
            'name' => (string) ($fields['name'] ?? ''),
            'duration' => (int) ($fields['duration'] ?? 0),
            'is_visible' => $id ? (bool) ($fields['visible'] ?? true) : true,
        ];

        return $id
            ? SimplyBookSetup::send(ServicesEndpoint::class, 'PUT', $service, $id)
            : SimplyBookSetup::send(ServicesEndpoint::class, 'POST', $service);
    }

    /**
     * @param integer $id - The service's id.
     * @return array|\WP_Error
     */
    public static function removeService($id)
    {
        return self::remove(ServicesEndpoint::class, $id);
    }

    /**
     * Adds a staff member, or changes one when an id is given.
     *
     * @param array $fields - The id, name, email, phone, qty and visible flag.
     * @return array|\WP_Error
     */
    public static function saveProvider(array $fields)
    {
        if (!self::available()) {
            return self::unconnected();
        }

        $email = trim((string) ($fields['email'] ?? ''));
        // SimplyBook empties a malformed email instead of refusing it.
        if ($email !== '' && !\is_email($email)) {
            // translators: Shown under the email field of a staff member in the AI Agent's bookings setup guide.
            $why = \__('That email address doesn’t look right.', 'extendify-local');
            return new \WP_Error('simplybook_refused', $why, ['status' => 400, 'errors' => ['email' => [$why]]]);
        }

        $id = (int) ($fields['id'] ?? 0);
        $provider = [
            'name' => (string) ($fields['name'] ?? ''),
            'email' => $email,
            'phone' => (string) ($fields['phone'] ?? ''),
            'qty' => $id ? max(1, (int) ($fields['qty'] ?? 1)) : 1,
            'is_visible' => $id ? (bool) ($fields['visible'] ?? true) : true,
        ];

        return $id
            ? SimplyBookSetup::send(ServicesProvidersEndpoint::class, 'PUT', $provider, $id)
            : SimplyBookSetup::send(ServicesProvidersEndpoint::class, 'POST', $provider);
    }

    /**
     * @param integer $id - The staff member's id.
     * @return array|\WP_Error
     */
    public static function removeProvider($id)
    {
        return self::remove(ServicesProvidersEndpoint::class, $id);
    }

    /**
     * @param string  $why    - What the user can't do.
     * @param integer $status - The HTTP status.
     * @return \WP_Error
     */
    public static function refused($why, $status)
    {
        return new \WP_Error('extendify_agentx_bookings_guide', $why, ['status' => $status]);
    }

    /**
     * @return \WP_Error
     */
    public static function unconnected()
    {
        return self::refused('SimplyBook is not connected for this user.', 403);
    }

    private static function remove($endpoint, $id)
    {
        if (!self::available()) {
            return self::unconnected();
        }

        $removed = SimplyBookSetup::send($endpoint, 'DELETE', [], (int) $id);
        return \is_wp_error($removed) ? $removed : ['deleted' => (int) $id];
    }

    private static function completeTasks($step)
    {
        try {
            $tasks = App::getInstance()->get(TaskManagementService::class);
            foreach (self::TASKS[$step] ?? [] as $task) {
                $tasks->completeTask($task);
            }
        } catch (\Throwable $e) {
            // SimplyBook's own checklist is a nicety; the step is saved.
        }
    }

    private static function saved()
    {
        $saved = \get_option(self::OPTION, []);
        return is_array($saved) ? array_intersect_key($saved, array_flip(self::STEPS)) : [];
    }

    private static function hasDetails($fresh)
    {
        try {
            $service = App::getInstance()->get(CompanyInfoService::class);
            // A failed read answers empty, and restore() would cache that over the real info.
            $info = $fresh ? $service->fetch() : [];
            $info = $info ? $service->save($info) : $service->all();
            return $service->hasRequiredInfo($info);
        } catch (\Throwable $e) {
            return false;
        }
    }
}
