import { DataSource } from "./dataSource";
import type { UserDataSource } from "./utils";

const getGoogleCalendarUrl = (calendarId: string) =>
  `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(calendarId)}`;

/** Where a feed's events can be seen, as opening the feed only downloads it */
const getICalUrl = (feedUrl: string) => {
  const url = URL.parse(feedUrl.replace(/^webcal:/, "https:"));
  if (!url || !/^https?:$/.test(url.protocol)) return null;

  const googleCalendarId = /^\/calendar\/ical\/([^/]+)\//.exec(url.pathname);
  if (url.hostname === "calendar.google.com" && googleCalendarId) {
    return getGoogleCalendarUrl(decodeURIComponent(googleCalendarId[1]!));
  }
  // Outlook publishes calendars as both
  if (/^outlook\.(office365|office|live)\.com$/.test(url.hostname)) {
    return url.href.replace(/\.ics$/, ".html");
  }
  if (url.hostname.endsWith(".icloud.com")) {
    return "https://www.icloud.com/calendar/";
  }
  if (url.hostname === "www.facebook.com") return `${url.origin}/events/`;
  if (url.hostname === "www.meetup.com") return `${url.origin}/your-events/`;

  return url.origin;
};

/** The user's own page at the source, or its closest when it has none */
export const getSourceUrl = ({
  source,
  config,
}: UserDataSource): string | null => {
  switch (source) {
    case DataSource.Fitocracy:
      // Shut down
      return null;
    case DataSource.MyFitnessPal:
      return `https://www.myfitnesspal.com/food/diary/${config.userName}`;
    case DataSource.SnapCalorie:
      return "https://app.snapcalorie.com/";
    case DataSource.Meyers:
      return "https://meyers.dk/frokost/almanak";
    case DataSource.RunDouble:
      return "https://www.rundouble.com/home";
    case DataSource.TopLogger:
      return config.graphQLId
        ? `https://app.toplogger.nu/en-us/users/${config.graphQLId}`
        : "https://app.toplogger.nu/";
    case DataSource.ICal:
      return getICalUrl(config.url);
    case DataSource.GoogleCalendar:
      return config.calendarId
        ? getGoogleCalendarUrl(config.calendarId)
        : "https://calendar.google.com/";
    case DataSource.KilterBoard:
      return "https://kilterboardapp.com/";
    case DataSource.MoonBoard:
      return config.user_id
        ? `https://www.moonboard.com/Account/Profile/${config.user_id}`
        : "https://www.moonboard.com/";
    case DataSource.Tomorrow:
      return "https://weather.tomorrow.io/";
    case DataSource.Grippy:
      return "https://griptonite.io/grippy/";
    case DataSource.Crimpd:
      return "https://www.crimpd.com/";
    case DataSource.ClimbAlong:
      return "https://climbalong.com/competitions";
    case DataSource.Onsight:
      return "https://onsight.one/app/Onsight.html";
    case DataSource.Sportstiming:
      return "https://www.sportstiming.dk/results";
    case DataSource.Songkick:
      return config.artistId
        ? `https://www.songkick.com/artists/${config.artistId}`
        : "https://www.songkick.com/";
    case DataSource.Withings:
      return config.accessTokenResponse.userid
        ? `https://healthmate.withings.com/${config.accessTokenResponse.userid}/timeline`
        : "https://healthmate.withings.com/";
    case DataSource.Spiir:
      return "https://mine.spiir.dk/";
    case DataSource.OpenBanking:
      return "https://open-banking.io/app/accounts";
    case DataSource.DSB:
      return "https://www.dsb.dk/profil/dine-rejser";
    case DataSource.PostNord:
      return "https://tracking.postnord.com/";
    case DataSource.Steam:
      return config.profile_url
        ? `https://steamcommunity.com/id/${config.profile_url}`
        : "https://steamcommunity.com/";
  }
};
