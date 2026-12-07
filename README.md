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

RS.ge test account (for `RS_SERVICE_USER` / `RS_SERVICE_PASSWORD`):

| Username | Password |
|---|---|
| `YVELAM GAMOIYENET:12345678910` | `123456` |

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

### Report a real weight (testing the scale)

When a truck has been weighed, the scale reports its real weight to our backend, which corrects the
RS.ge waybill to it and marks the shipment **აწონილია**. To do it by hand, with the scale API and
`npm run dev` both running:

1. Open the scale's Swagger, **http://localhost:5080/swagger**.
2. **`POST /auth/token`** → *Try it out* → *Execute*. Copy the token it returns.
3. Press **Authorize** (top right), paste the token, *Authorize*.
4. **`POST /WeighingProcess/SAP_FinishWeighingProcess`** → *Try it out*, with this body:

   ```json
   { "docEntry": "1026231035", "weight": 15870 }
   ```

   | Field | What to put |
   |---|---|
   | `docEntry` | The waybill number (shown on the shipment page). The waybill must be active or completed and not weighed yet. |
   | `weight` | The real weight in **kg**, a whole number (15870 → 15.87 t). A decimal is refused by the scale. |
   | `signature` | Leave it out: it isn't checked. |

5. *Execute*. The scale forwards it to our `POST /api/weight` and shows our answer:
   - `"success": true`: RS.ge's waybill now has 15.87 t, and the shipment's history says so.
   - `"success": false`: `error` says why, e.g. `ზედნადები №… ვერ მოიძებნა` (no such waybill) or
     `… უკვე აწონილია` (weighed already: only an admin can change it, from the shipment page).

Our endpoint needs no login, so the same thing works without the scale:

```bash
curl -X POST http://localhost:8787/api/weight -H "Content-Type: application/json" \
  -d '{"DocEntry": "1026231035", "Weight": 15870}'
```

The local scale posts to `http://host.docker.internal:8787/api/weight`;
set `SCALE_OUTPUT_URL` before `docker compose up` to send it elsewhere. Details:
[docs/scale-api.md](docs/scale-api.md#3-the-real-weight-sap_finishweighingprocess-then-our-post-apiweight).

## More

- [DEPLOY.md](DEPLOY.md): hosting on Vercel or Docker
- [docs/scale-api.md](docs/scale-api.md): the scale integration in detail
- Android APK: `npm run android:apk` (needs JDK 21 and the Android SDK)
