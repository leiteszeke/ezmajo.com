<?php

/**
 * SimplyBook's services and staff.
 */

namespace Extendify\AgentX\PluginAbilities;

defined('ABSPATH') || die('No direct access.');

use Extendify\AgentX\BookingsGuide;
use Extendify\AgentX\SimplyBookSetup;
use SimplyBook\Http\Endpoints\ServicesEndpoint;
use SimplyBook\Http\Endpoints\ServicesProvidersEndpoint;

/**
 * Lists, adds and removes services and staff, so a partner allowing none of SimplyBook's own abilities still can.
 */
class SimplyBook extends Plugin
{
    public static function active()
    {
        return SimplyBookSetup::connected();
    }

    public static function category()
    {
        return [
            SimplyBookSetup::CATEGORY,
            'SimplyBook.me',
            'The services customers book online and the staff who provide them.',
        ];
    }

    public static function abilities()
    {
        $id = function ($what) {
            return ['type' => 'integer', 'description' => "The {$what}'s id, from SimplyBook's own list."];
        };
        return [
            'simplybook-list-services' => self::ability(
                // translators: Name of a SimplyBook action the AI Agent can run. A service is what customers book.
                \__('List services', 'extendify-local'),
                'Lists the services customers can book, each with its id, name, minutes and whether it shows.',
                [],
                [],
                'read',
                [self::class, 'listServices'],
                self::can(SimplyBookSetup::CAPABILITY)
            ),
            'simplybook-create-service' => self::ability(
                // translators: Name of a SimplyBook action the AI Agent can run. A service is what customers book.
                \__('Add a service', 'extendify-local'),
                'Adds a service customers can book. Its price is set on simplybook.me, not here.',
                [
                    'name' => ['type' => 'string', 'description' => 'The service\'s name.'],
                    'duration' => [
                        'type' => 'integer',
                        'description' => 'Minutes it takes: 5 to 1435, a multiple of the booking interval.',
                    ],
                ],
                ['name', 'duration'],
                'create',
                [self::class, 'createService'],
                self::can(SimplyBookSetup::CAPABILITY)
            ),
            'simplybook-delete-service' => self::ability(
                // translators: Name of a SimplyBook action the AI Agent can run. A service is what customers book.
                \__('Delete a service', 'extendify-local'),
                'Deletes a bookable service.',
                ['service_id' => $id('service')],
                ['service_id'],
                'delete',
                [self::class, 'deleteService'],
                self::can(SimplyBookSetup::CAPABILITY)
            ),
            'simplybook-list-providers' => self::ability(
                // translators: Name of a SimplyBook action the AI Agent can run. Staff are the people customers book.
                \__('List staff', 'extendify-local'),
                'Lists the staff (service providers) customers can book, each with its id, name and whether it shows.',
                [],
                [],
                'read',
                [self::class, 'listProviders'],
                self::can(SimplyBookSetup::CAPABILITY)
            ),
            'simplybook-create-provider' => self::ability(
                // translators: Name of a SimplyBook action the AI Agent can run. Staff are the people customers book.
                \__('Add a staff member', 'extendify-local'),
                'Adds a staff member (service provider) customers can book. The plan may cap how many there are.',
                [
                    'name' => ['type' => 'string', 'description' => 'Their name.'],
                    'email' => ['type' => 'string', 'description' => 'Their email address.'],
                    'phone' => ['type' => 'string', 'description' => 'Their phone number, with country code.'],
                ],
                ['name'],
                'create',
                [self::class, 'createProvider'],
                self::can(SimplyBookSetup::CAPABILITY)
            ),
            'simplybook-delete-provider' => self::ability(
                // translators: Name of a SimplyBook action the AI Agent can run. Staff are the people customers book.
                \__('Delete a staff member', 'extendify-local'),
                'Deletes a staff member (service provider). SimplyBook keeps at least one.',
                ['provider_id' => $id('staff member')],
                ['provider_id'],
                'delete',
                [self::class, 'deleteProvider'],
                self::can(SimplyBookSetup::CAPABILITY)
            ),
        ];
    }

    public static function listServices()
    {
        return self::listed(ServicesEndpoint::class, function ($service) {
            return [
                'id' => (int) $service['id'],
                'name' => (string) $service['name'],
                'duration' => (int) $service['duration'],
                'visible' => (bool) ($service['is_visible'] ?? true),
            ];
        });
    }

    // Leaves out their email and phone, which the agent's backend must never receive.
    public static function listProviders()
    {
        return self::listed(ServicesProvidersEndpoint::class, function ($provider) {
            return [
                'id' => (int) $provider['id'],
                'name' => (string) $provider['name'],
                'visible' => (bool) ($provider['is_visible'] ?? true),
            ];
        });
    }

    public static function createService($input)
    {
        return BookingsGuide::saveService(['id' => 0] + $input);
    }

    public static function deleteService($input)
    {
        return BookingsGuide::removeService($input['service_id']);
    }

    public static function createProvider($input)
    {
        return BookingsGuide::saveProvider(['id' => 0] + $input);
    }

    public static function deleteProvider($input)
    {
        return BookingsGuide::removeProvider($input['provider_id']);
    }

    private static function listed($endpoint, callable $shape)
    {
        if (!BookingsGuide::available()) {
            return BookingsGuide::unconnected();
        }

        $items = SimplyBookSetup::send($endpoint, 'GET');
        return \is_wp_error($items) ? $items : array_map($shape, $items);
    }
}
