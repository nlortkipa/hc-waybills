# HC — Carrier & Waybill Portal

A web (and Android) app for carrier operators. An operator picks a route, a driver and a truck. The app
uploads the waybill to **RS.ge**, texts the driver by **SMS** and sends the order to the **scale**
(სასწორი). Once the truck is weighed, the real weight comes back to the app.

```mermaid
flowchart LR
    OP[Operator] --> FE[Frontend<br/>React, :5173]
    FE --> BE[Backend<br/>Node, :8787]
    BE --> DB[(SQLite / Postgres)]
    BE -->|waybill| RS[RS.ge]
    BE -->|driver SMS| SMS[smsoffice.ge]
    BE -->|order + estimated weight| SC[Scale API<br/>:5080]
    SC --> SDB[(Scale DB<br/>SQL Server)]
    SC -->|real weight| BE
```

## How to run

You need **Node.js 22+** and **Docker**. Install the packages once:

```bash
npm install
cp .env.example .env      # fill in RS_SERVICE_USER / RS_SERVICE_PASSWORD
```

For testing without SMS, put `LOGIN_CODES=console` in `.env`: login codes and the drivers' SMS are then
printed in the backend console. The first user is the admin, phone **575780323**.

### Backend

```bash
npm run server            # http://localhost:8787
```

Data goes to `server/data/hc.db` (SQLite), or to Postgres when `DATABASE_URL` is set.

### Frontend

```bash
npm run dev               # http://localhost:5173 (also starts the backend; /api is proxied to it)
```

`npm run build` makes the production build in `dist/`, which `npm run server` then serves.

### Scale API

The scale is the vendor's .NET service. Its files aren't in git: put the vendor's `Service/` folder at
the repo root (it holds the compiled API and the database in `Service/DBi/`). Then:

```bash
cd docker/scale-api
docker compose up -d      # Scale API on http://localhost:5080 (Swagger: /swagger)
```

In the app, add the scale under **ცნობარები → სასწორი** with the address `http://localhost:5080` and
pick it on a route. How the app and the scale talk: [docs/scale-api.md](docs/scale-api.md).

### Inspect the scale DB

Open **http://localhost:8081** (Adminer, started with the Scale API) and log in:

| System | Server | Username | Password | Database |
|---|---|---|---|---|
| MS SQL | `mssql` | `sa` | `Scale_test_1` | `HCG-SCALES` |

Tables to watch after a send: `InputFiles`, `InputFileData`, `WeighingProcesses`,
`WeighingProcessFacts`. SQL Server is also on `localhost,1433` for DBeaver. To start the database again
from the vendor's files, run `docker compose down -v`.

### Update the real weight

When a truck has been weighed, post its real weight to the backend. RS.ge's waybill is corrected to it
and the shipment shows as **აწონილია**:

```bash
curl -X POST http://localhost:8787/api/weight \
  -H "Content-Type: application/json" \
  -d '{"waybillNumber": "0912345678", "weight": 16240}'
```

`weight` is in kg; it is converted to tonnes automatically (16240 → 16.24 t). You can send `waybillId` (RS.ge's internal ID)
instead of `waybillNumber`. The reply is `{"ok":true,...}`, or `{"error":"..."}` with status 400 (invalid
or can't be corrected), 404 (no such waybill), 409 (several goods lines, or already weighed) or 502
(RS.ge refused).

## More

- [DEPLOY.md](DEPLOY.md): hosting on Vercel or Docker
- [docs/scale-api.md](docs/scale-api.md): the scale integration in detail
- Android APK: `npm run android:apk` (needs JDK 21 and the Android SDK)
