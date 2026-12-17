# the [io](https://io.klarstrup.dk/) app

<table><tbody><tr><td>
<img alt="The diary on a desktop" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/diary-desktop.png" />
</td><td>
<img alt="The diary on a tablet" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/diary-tablet.png" />
</td><td>
<img alt="The diary on a phone" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/diary-phone.png" />
</td><td>
<img alt="An exercise's history" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/exercise.png" />
</td><td>
<img alt="A location's workouts" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/location.png" />
</td></tr></tbody></table>

hi im io and [io.klarstrup.dk](https://io.klarstrup.dk/) is my attempt to make a personal system for consolidating my life/fitness data from a ton of different apps and planning & for journaling and planning my life and fitness goals

this system and app is developed principally to suit my needs, but anyone with a GitHub account can sign in and start using it

## first party features

- **workout tracking**, from basic sets of exercises of various weights and reps to more climbing-specific augmentations such as the ability to associate "circuits" of predefined colors/grades with the climbing gym "locations" of workouts
- **exercise development programming**, enabling linear progressive overload style strength and skill development
- **calendar agenda aggregation** with any provided **iCal/`.ical`/`.ics` source**

| <img alt="Workout entry" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/workout.png" /> | <img alt="Exercise agenda" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/next-sets.png" /> | <img alt="Data sources" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/sources.png" /> | <img alt="Locations" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/locations.png" /> |
| :------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------: |
|                                           <i>workout entry</i>                                           |                                            <i>exercise agenda</i>                                            |                                  <i>calendar aggregation via iCal</i>                                   |                                <i>locations of workouts and events</i>                                 |

| <img alt="Exercise goals" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/workout-schedules.png" /> | <img alt="Todo goals" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/todo-goals.png" /> | <img alt="Sleep goal" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/sleep-goal.png" /> |
| :-----------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------: |
|                                             <i>training programming</i>                                             |                                     <i>goals for repeating todos</i>                                     |                              <i>a sleep goal, and how well it’s kept to</i>                              |

| <img alt="An event and its invitation" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/entry-event.png" /> | <img alt="Making a new event" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/entry-new-event.png" /> |
| :------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------: |
|                                         <i>an event, with its guests and notes</i>                                         |                                     <i>making a new event in Google Calendar</i>                                      |

## third party features

- **workout tracking** via ~~[Fitocracy](https://www.fitocracy.com/)~~, [TopLogger](https://toplogger.nu/en), [RunDouble](https://www.rundouble.com/home), [Kilter Board](https://play.google.com/store/apps/details?id=com.auroraclimbing.kilterboard), [MoonBoard](https://moonclimbing.com/moonboard), [Grippy](https://griptonite.io/grippy/), [Crimpd](https://www.crimpd.com/)
- **competition journaling** via [Sportstiming](https://www.sportstiming.dk/), [TopLogger](https://toplogger.nu/en), [Onsight](https://onsight.one/), [ClimbAlong](https://climbalong.com/)
- **food diary** via [MyFitnessPal](https://www.myfitnesspal.com/)
- **weather forecast** via [tomorrow.io](https://www.tomorrow.io/)

|                                                      <h1>**API<br/>404**</h1>                                                      |                             <img alt="A data source's token" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/source-token.png" />                             | <img alt="A weather data source's geohash" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/source-geohash.png" /> |
| :--------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------: |
| <i>most of these data sources currently don't use official 3rd party APIs, as most of these service providers do not have one.</i> | <i>generally they require the user to manually extract authentication/session data from an existing sign-on, and inputting them in the settings for the given data source</i> |                               <i>weather forecasts are fetched based on a simple geohash input</i>                                |

| <img alt="A train trip" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/entry-trip.png" /> | <img alt="A night's sleep" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/entry-sleep.png" /> | <img alt="A Steam achievement" src="https://raw.githubusercontent.com/klarstrup/io/screenshots/entry-achievement.png" /> |
| :--------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------: |
|                                           <i>a trip via DSB</i>                                            |                                      <i>a night’s sleep via Withings</i>                                       |                                             <i>an achievement via Steam</i>                                              |

# development

## getting Started

0. have bun installed and a mongodb instance running

1. populate .env.local

<!-- TODO: write how to do this -->

3. install dependencies and run the development server:

```bash
bun install
bun run dev
```

3. open the local URL provided in the Next.js console output

4. ❓❔❓❔

5. profit!
