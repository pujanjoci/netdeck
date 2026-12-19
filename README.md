# NetDeck — Local Router Console

A session-isolated local network management and diagnostics web application built with **Next.js**, **TypeScript**, and **Tailwind CSS**.

## Security & Privacy Model

- **Separate Console Login**: Sign in using `DASHBOARD_ADMIN_USER` and `DASHBOARD_ADMIN_PASSWORD` from `.env.local` (independent of your router's admin password).
- **Zero Preconfigured Router Data**: No router IP, SSID, MAC, or credentials are stored in the repository or `.env.local`.
- **Per-Session Encrypted Vault**: When you connect a router inside a session, its address and credentials are encrypted in server RAM using **AES-256-GCM** keyed to your session ID and `SESSION_SECRET`. Signing out or clicking **Disconnect** wipes them immediately.
- **Session Isolation**: Two separate login sessions cannot view, locate, or access each other's connected router or diagnostic history.
- **Default Privacy Masking**: IP addresses, MAC addresses, BSSID, and SSID are masked by default until you click **Reveal IDs**.
- **Private LAN Only**: Router targets are validated against RFC1918 private IPv4 ranges (`192.168.x.x`, `10.x.x.x`, `172.16–31.x.x`).

## Setup

1. Copy `.env.example` to `.env.local` and set your own console password and a 64-character hex `SESSION_SECRET`:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies and build:
   ```bash
   npm install
   npm run build
   ```
3. Run locally on your Windows PC, Linux host, or Android (Termux):
   ```bash
   npm run start
   ```
4. Open `http://localhost:3000` (or `http://<your-host-lan-ip>:3000` from another device on the same LAN), sign in with your console credentials, and connect your router inside the session.

> **Note on Hosting**: GitHub hosts the source code only. Because browsers and cloud hosts cannot reach private `192.168.x.x` gateways directly without exposing your router to the internet, run `npm run start` on a device inside your local network (PC, mini-PC, or Android Termux).
