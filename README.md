# Karamel-hub

Karamel-hub is a web app for studying, alone or together with friends. It tracks your
study time, shows your progress, and keeps you going with goals and a daily streak.
For now it is open only to a small group of invited friends.

## Try it

https://karamel-hub.gozdekcr.workers.dev

Sign-ups are currently closed; the app is used by invitation.

![Home: timer, goal rings, streak and study calendar](docs/screenshots/home.png)

![Statistics: weekly chart and time per course](docs/screenshots/statistics.png)

## What you can do

- Study with a timer: Pomodoro (25 + 5 min) or a free timer, pause and continue
- Organise courses and tasks, and pick what you are working on
- Set daily and weekly goals and watch them fill up on Home
- Keep a streak: study at least 25 minutes a day
- See a monthly study calendar and today's tasks at a glance
- Check weekly and monthly statistics, per day and per course
- Use the app in English or Turkish

## Coming next

- Edit past sessions and see your session history
- Study rooms: join friends with an invite link and see each other's study time live
- Karamel: earn coins by studying, unlock cats and dress them up with accessories
- Achievements
- Opening the app to everyone

The full plan is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Built with

React · TypeScript · Vite · Supabase (PostgreSQL, Auth, Realtime) · Cloudflare Workers

## Run locally

You need Node.js 26 and Docker Desktop.

```sh
npm install
npm run db:start             # local database in Docker
npx supabase status -o env   # copy the values into .env.local (see .env.example)
npm run dev                  # open http://localhost:5173
```

More detail:

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): all commands, tests and checks
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): putting the app online
- [docs/WORKFLOW.md](docs/WORKFLOW.md): how the project is built, step by step
- [docs/README.md](docs/README.md): every project document

## License

The code is under the [MIT License](LICENSE). The images in [`public/art/`](public/art/)
are **not**: Copyright (c) 2026 Gözde Kacar, all rights reserved (generated with Google
Gemini; see [docs/assets/README.md](docs/assets/README.md)).
