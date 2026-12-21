/**
 * Calendar — client half.
 *
 * Planned events from the user's ICS calendars. Never created by hand
 * (`noCheckIn`) and outside the unified timeline (manifest `timeline: false`):
 * they show as Home's Upcoming strip (`homeTop`), on their own detail page,
 * on Day Summary, and in Profile › My Future.
 */

import type { CheckinTypeClientPlugin, CheckInDetailProps, PluginHomeTopProps, PluginProfileTabProps, PluginSharedDetailProps } from 'wwp-shared';
import { CalendarDays } from 'lucide-react';
import { manifest } from './manifest';
import CalendarEventDetail, { SharedCalendarEventDetail } from './ui/CalendarEventDetail';
import { CalendarSettings } from './ui/CalendarSettings';
import { calendarApi } from './ui/api';
import { CalendarTab } from './ui/CalendarTab';
import { UpcomingStrip } from './ui/UpcomingStrip';

export const client: CheckinTypeClientPlugin = {
  icon: CalendarDays,
  iconColor: 'text-sky-500',
  fabOrder: 200,
  // Required by the contract; with noCheckIn no route is registered for it.
  checkInPath: '/calendar',
  noCheckIn: true,
  detailPath: '/calendar/events/:id',

  detailPage: (props: CheckInDetailProps) => <CalendarEventDetail {...props} />,
  sharedDetailPage: (props: PluginSharedDetailProps) => <SharedCalendarEventDetail {...props} />,
  profileTab: (props: PluginProfileTabProps) => <CalendarTab {...props} />,
  connections: [
    {
      id: 'calendars',
      title: 'Calendars',
      icon: CalendarDays,
      keywords: ['ICS', 'iCal', 'webcal', 'Google Calendar', 'Outlook', 'iCloud', 'Secret address', 'Upcoming', 'My Future'],
      component: CalendarSettings,
      status: async () => {
        const sources = await calendarApi.sources();
        if (sources.length === 0) return 'off';
        return sources.some((s) => s.last_error) ? 'error' : 'connected';
      },
    },
  ],
  homeTop: (props: PluginHomeTopProps) => <UpcomingStrip {...props} />,
};

export { manifest };
