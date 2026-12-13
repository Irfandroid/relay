# Relay

A local-first messaging demo. Messages persist in the browser and sync live across open tabs with `BroadcastChannel`.

Live demo: https://irfandroid.github.io/demos/relay/

## Stack

React 19, TypeScript, Vite, Phosphor icons.

## Run

```bash
npm install
npm run dev
npm run build
```

## What works

- Conversation list with search, last message, and unread counts.
- Thread view with Enter to send and Shift+Enter for a new line.
- Messages sync across open tabs through `BroadcastChannel("relay-v1")`.
- Everything persists in `localStorage` under `relay-v1`.
- Mobile switches from list to thread with a back action.

## Limits

Local demo only. No server, no network, no bots, no accounts. Clearing site storage starts fresh.
