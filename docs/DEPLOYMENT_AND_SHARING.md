# Deployment and sharing

Current public URL: https://pk-mp14l7at.tail2023f0.ts.net/

Run npm ci and npm start on the host. Confirm port 3000. Install Tailscale, authenticate locally, enable Funnel and run `tailscale funnel --bg 3000`. On Windows use unattended mode and a Task Scheduler startup task running start-server.bat. Keep the host awake and connected. Use normal mode, not demo mode. The team reports successful restart and external device testing. Cloudflare quick tunnel was tested earlier and discontinued; Vercel is not the active deployment. Free Funnel has no guaranteed uptime.
