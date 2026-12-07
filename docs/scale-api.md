# Scale API (სასწორი)

How the app talks to the weighing service, what each request sends and gets back, and which tables of the
scale's database each one changes.

This was worked out by decompiling the service in `Service/` (`Web.API.dll`, `Core.dll`,
`Infrastructure.dll`, `Integration.dll`: an ASP.NET 6 app, issuer `HBC-WEIGHING-API`, over the SQL
Server database `HCG-SCALES`). Our side is `server/scale.ts` (the client) and the scale section of
`server/logic.ts` (when to send, and the weight callback).

## The flow

```mermaid
sequenceDiagram
    participant App as HC Portal
    participant RS as RS.ge
    participant API as Scale Web API
    participant DB as HCG-SCALES (SQL Server)
    participant Op as Scale operator (weighing app)

    App->>RS: Save + activate waybill
    RS-->>App: Waybill number
    App->>API: POST /auth/token
    API-->>App: JWT
    App->>API: POST /WeighingProcess/SAP_StartWeighingProcess (I, estimated weight)
    API->>DB: InputFiles + InputFileData, WeighingProcesses, Companies/Transports/Drivers
    API-->>App: { success, body, error }
    Op->>DB: Truck weighed (WeighingProcessFacts, status changes)
    Op->>API: POST /WeighingProcess/SAP_FinishWeighingProcess { DocEntry, Weight }
    API->>App: POST /api/weight { DocEntry, Weight, Signature } (not checked)
    App->>RS: Correct the waybill to the real weight
    App-->>API: 200 { ok: true, … }
```

Scales are a reference list in the app (**ცნობარები → სასწორი**): each has its **ID** (the factory code
the scale knows, sent as `whsCode`) and the **address of its API**. There can be several, each with its
own address. Every route picks its scale from a dropdown, and a shipment goes to its route's scale.

1. RS.ge gives the waybill its number. When the user presses **სასწორზე გაგზავნა**, the app sends the order to the route's scale with `actionFlag: "I"` and
   the **estimated weight** (the waybill's quantity). The waybill number becomes the scale's order number
   (`DocEntry`).
2. If the waybill is corrected while the truck hasn't been weighed yet, the app sends the order again
   with `"U"`. If the correction moved it to a route with another scale, the old scale gets `"D"` and
   the new one `"I"`. If it's cancelled (from the app or on the rs.ge portal), the scale that has the
   order gets `"D"`.
3. The scale's operator weighs the truck. The weighing app calls `SAP_FinishWeighingProcess`, and the
   API forwards the **real weight** to the address in its `SAP:API:URL:Output` setting. That address
   is our `POST /api/weight`, which **corrects the waybill on RS.ge** to that weight, like the აწონვა
   button (see section 3).
4. The shipment page shows the estimated weight, the real weight and when it was weighed. Each call is
   listed on the API calls page as "სასწორი".
5. The edit form (კორექტირება) only takes the **estimated weight** (სავარაუდო წონა). The real weight is
   entered with the separate **აწონვა** button on the shipment page (`POST /api/shipments/:id/weigh`,
   `{ "quantities": [t, …] }`, one per goods line), on an active or completed waybill not yet weighed.
   RS.ge is corrected to it. The scale gets `"U"` with it only while the truck hasn't been weighed
   (no real weight has arrived). After that, the scale is left alone and the history says so (see below
   for why). From then on the weight is locked: the edit form shows it but can't change it. Only an admin, or the
   scale reporting the truck weighed again (section 3), can still override it (**წონის შეცვლა**, the same `POST /api/shipments/:id/weigh`): RS.ge is corrected, and the scale
   gets nothing. The shipment
   records which kind its quantity is (`weightMode`), and `scale.sentMode` says
   which kind of weight the scale last got.
   The list and the shipment page mark a shipment **აწონილია** when the scale reported its weight or its
   waybill was corrected with the real weight (აწონვა).

Nothing goes to the scale by itself. Once RS.ge has numbered the waybill, the shipment page shows a
**სასწორზე გაგზავნა** button on the scale step, and the order is sent (`I`) only when the user presses it
(`POST /api/shipments/:id/send-scale`). A shipment with several goods lines can't go to the scale (it
weighs one product per truck), so its button is disabled. Until it's sent the step shows as skipped. After
that, corrections (`U`) and cancellations (`D`) reach the scale on their own as below.

A failure doesn't hold anything else up: the error shows on
the shipment, and **ხელახლა გაგზავნა** sends it again.

## Setup

**In the app:** ცნობარები → სასწორი, add each scale with its ID (e.g. `GE11`, at most 20 characters,
unique) and API address (e.g. `http://kc00001:5000`), then pick it on each route. A scale used by a route
can't be deleted. A scale without an address (the ones made from routes' old typed scale IDs when the
database was upgraded to v31) fails the send with a message saying so, until its address is filled in.

**Our `.env`**:

| Variable | Value |
|---|---|
| `SCALE_TRUCK_CODE` | Optional. The scale's transport code for our trucks. Default `T00002`, the scale's `SAP:StaticData:CarCode`. |

**On the scale (`Integration.dll.config`)**, point the output at our server:

```xml
<add key="SAP:API:URL:Output" value="https://<our server>/api/weight" />
```

> The copy in `Service/Integration.dll.config` has this line broken (`<add key="SAP:API:URL:Output" http://…/>`,
> with no `value=`). .NET can't read a config file like that, so `SAP_FinishWeighingProcess` fails until
> the line is fixed. The local Docker setup (`docker/scale-api`) fixes it in its own copy and points it at
> `http://host.docker.internal:8787/api/weight` (override with `SCALE_OUTPUT_URL`).

The servers must be able to reach each other. Our server needs to reach every scale's API address (on
Vercel, that means each scale API has to be reachable from the internet). The scale needs to reach our
`/api/weight`.

**Reference data the scale has to have**, or it refuses the order:

| Scale table | Must contain |
|---|---|
| `Factories.Code` | The scale's **ID** from ცნობარები → სასწორი (sent as `whsCode`), e.g. `GE11` |
| `Goods.Code` | Every product bar code used on routes (sent as `itemCode`), e.g. `132744` |
| `Companies` (TypeID 2) | The seller code from the scale's `appsettings.json`, `SAP:StaticData:SellerCompanyCode` (`000010`) |
| `LogisticsTransports.PlateNumber` | **Must not** contain our trucks' plates while they're sent as `T00002` |

## 1. `POST /auth/token`: get a token

| | |
|---|---|
| Auth | None (anonymous) |
| Request | Empty body |
| Response | `200`, `text/plain`: a JWT (HS512, issuer `HBC-WEIGHING-API`, audience `ADM`, signed with `Jwt:Key`) |
| Tables | None |

The token has no expiry, and the API doesn't check lifetimes. The app keeps one per scale address in memory. If the API ever
answers `401`, the app gets a new token once and tries again.

## 2. `POST /WeighingProcess/SAP_StartWeighingProcess`: send an order

`Authorization: Bearer <JWT>`, `Content-Type: application/json`.

### What we send

This example is a real call shape: the client's example, filled from our data.

```json
{
  "actionFlag": "I",
  "processType": "S",
  "docEntry": "276170",
  "docDate": "2026-11-26T00:00:00",
  "cardCode": "204567890",
  "cardName": "შპს …",
  "u_ShipToCodeS": "r_ab12cd",
  "shipToCode": "რუსთავი მშენებელთა 70",
  "u_DriverName": "სანდრო სამხთოშვილი",
  "u_TruckNum": "RL129LR",
  "u_TruckNum2": null,
  "u_Truck": "T00002",
  "itemCode": "132744",
  "description": "CEM II A-L 42.5 R / შ/პალეტით",
  "quantity": 16.0,
  "whsCode": "GE11"
}
```

| Field | Required by the scale | Stored there as (`InputFileData`) | We send |
|---|---|---|---|
| `actionFlag` | yes, 1 char | `Command` | `I` when the waybill gets its number; `U` after a correction; `D` when it's cancelled |
| `processType` | yes, 1 char | `Operation` | `S` (only stored; the client's example uses `S`) |
| `docEntry` | yes | `OrderNumber` (max 20) | Waybill number |
| `docDate` | yes | `Date` | Day the waybill was activated, midnight Tbilisi time, no time zone |
| `cardCode` | yes | `BuyerCompanyCode` (max 20) | The waybill's buyer tax code. On შიდა გადაზიდვა (internal transfer) that's the seller. |
| `cardName` | yes | `BuyerCompanyName` (max 150) | The waybill's buyer name |
| `u_ShipToCodeS` | no | not stored (only in the raw JSON) | Our route ID |
| `shipToCode` | no | not stored (only in the raw JSON) | End address |
| `u_DriverName` | yes | `DriverName` (max 100) | Driver's first and last name |
| `u_TruckNum` | yes | `CarNumber` = `plate` or `plate/trailer` (max 20) | Plate, letters and digits only |
| `u_TruckNum2` | no | joined into `CarNumber` | Trailer number, or `null` |
| `u_Truck` | yes | `CarCode` (max 20) | `SCALE_TRUCK_CODE` (`T00002`) |
| `itemCode` | yes | `ProductCode` (max 20) | Bar code of the first goods line |
| `description` | yes | `ProductName` (max 150) | Name of the first goods line |
| `quantity` | yes | `Weight` decimal(18,4) | **Estimated weight**: the whole waybill's quantity, in tonnes (the scale's unit is `TO`) |
| `whsCode` | yes | `FactoryCode` (max 20) | The ID of the route's scale (ცნობარები → სასწორი) |

The scale also adds `SellerCompanyCode` = `SAP:StaticData:SellerCompanyCode` and `Unit` = `SAP:StaticData:Unit`
(`TO`) from its own settings.

One truck is weighed once, so a shipment is one order. With several goods lines, the first line names
the product and `quantity` is the total.

A shipment isn't sent at all when it has no transport or its route has no scale. The step then shows
as "skipped".

### What comes back

**`200`, order accepted:**

```json
{ "success": true, "body": { …the order as sent… }, "error": "" }
```

**`200`, order refused.** `error` lists every reason, each ending with `;`:

```json
{ "success": false, "body": { … }, "error": "პროდუქცია ვერ მოიძებნა;ქარხნის კოდი ვერ მოიძებნა;" }
```

| Reason | Meaning |
|---|---|
| `ოპერაციის სიმბოლო არასწორია;` | `actionFlag` isn't I, U or D |
| `გამყიდველი კომპანიის კოდი ვერ მოიძებნა;` | The scale's own seller code isn't in `Companies` with TypeID 2 |
| `ქარხნის კოდი ვერ მოიძებნა;` | `whsCode` isn't in `Factories.Code` |
| `პროდუქცია ვერ მოიძებნა;` | `itemCode` isn't in `Goods.Code` |
| `ტრანსპორტის კოდი ეკუთვნის კლიენტს, ხოლო ნომერი ფიქსირდება ლოჯისტიკის ცხრილში;` | Code is `T00002`, but the plate is in `LogisticsTransports` |
| `ტრანსპორტის კოდის და ნომრის კომბინაცია არ იძებნება ლოჯისტიკის ცხრილში;` | Another code, and that code/plate pair isn't in `LogisticsTransports` |

The app shows these on the shipment as `სასწორმა არ მიიღო: …`.

**`400`, a required field is missing or malformed.** ASP.NET answers this itself, before the API's own
code runs:
`{ "title": "One or more validation errors occurred.", "status": 400, "errors": { "DocEntry": ["The DocEntry field is required."] } }`.

**`401`**: no token, or a bad one.

### Tables changed

`I` or `U` for an order number the scale doesn't have yet:

| Step | Table | Change |
|---|---|---|
| Checks | `Companies`, `Factories`, `Goods`, `LogisticsTransports` | Read only |
| Upsert buyer | `Companies` | Insert (`Code` = cardCode, `Name`, `TypeID` 1). If the code already exists, its `Name` is updated. |
| Upsert truck | `Transports` | Insert (`Code` = u_Truck, `PlateNumber`). If the code already exists, its `PlateNumber` is overwritten. Every `T00002` order rewrites that one row's plate. |
| Upsert driver | `Drivers` | Insert, looked up by `FullName` (`IDNumber` and `LicenseNumber` = `-`) |
| The order | `InputFiles` | Insert (`Name` = `SAP:API:<docEntry>`, `ContentRaw` = the JSON as received, `UserID` = the scale's `UserID` setting) |
| | `InputFileData` | Insert: the fields in the table above, plus `HasError` and `DataErrorText` |
| GPS | `WeighingProcessGPSControlPairs` | Insert, only when `LogisticsTransports` has the `u_Truck` code and the GPS Control API accepts the order. This doesn't happen for `T00002`. |
| Start weighing | `WeighingProcesses` | Insert, only when the order has no error. `StatusID` is 1 (ქარხანაში შესვლის მოლოდინში), or 3 when the factory is a quarry (`Factories.IsQuarry`). `Barcode` is a random 8 digits. |
| | `InputFiles` | Update: `WeighingProcessID` is set |
| | `WeighingProcessFacts` | Insert, for a quarry only, when `Transports.FactoryWeight` > 0: the truck's tare (`IsCarWeigh` = 1) |

The buyer, truck and driver upserts run even when the order is refused. A refused order is still stored
(`InputFileData.HasError` = 1, with the reasons in `DataErrorText`), but no weighing starts for it.

`I` or `U` for an order number the scale has, whose weighing hasn't reached status 5 yet:

| Table | Change |
|---|---|
| `Companies`, `Transports`, `Drivers` | Upserts, as above |
| `InputFileData` | Replaced with the new data. `InputFiles.Name` and `ContentRaw` keep the first version. |
| `WeighingProcessGPSControlPairs` | GPS edit, or create when there's no pair yet |
| `WeighingProcesses` | Insert only if the order had none (it was refused before); otherwise unchanged |

If the order's weighing has reached status 5 or later, the scale treats a second `I` or `U` as a new
order: it inserts another `InputFiles` row and starts another weighing. **That's why the app never sends
`U` once the real weight has arrived.**

Tested on 2026-11-28 against the service, at every status: with status 1–4 a `U` changes the weight in
place and a `D` removes the order. With status 5–7 a `U` adds a second order (with a new weighing in status 1),
the first keeps its weight, and a `D` afterwards removes nothing. The API has no other call that changes an
order, so a weighed order's weight can't be changed from our side.

`D`. No checks or upserts run.

| Table | Change |
|---|---|
| `InputFiles` (and its `InputFileData`) | Deleted |
| `WeighingProcesses` | Deleted, if the order had one |
| (GPS Control API) | Delete, when `LogisticsTransports` has the `u_Truck` code |

A `D` for an order number the scale doesn't have changes nothing and still answers `success: true`.

Weighing statuses (`WeighingProcessStatuses`):

| ID | Status |
|---|---|
| 1 | ქარხანაში შესვლის მოლოდინში |
| 2 | აწონვის დაწყების მოლოდინში |
| 3 | მიმდინარეობს აწონვის პროცესი |
| 4 | მიმდინარეობს დატვირთვა |
| 5 | რეალიზაციის მოლოდინში |
| 6 | რეალიზებული |
| 7 | დასრულებული |

## 3. The real weight: `SAP_FinishWeighingProcess`, then our `POST /api/weight`

The scale's weighing app (or, for testing, a person in the scale's Swagger) calls the API when the truck
has been weighed:

`POST /WeighingProcess/SAP_FinishWeighingProcess` (Bearer JWT):

```json
{ "DocEntry": "1026231035", "Weight": 15870 }
```

`DocEntry` is the waybill number. `Weight` is a whole number (`int`) in kilograms; a decimal is refused by
the scale itself (`400`, "could not be converted to System.Int32"). The API changes **no tables**: it
forwards the data to `SAP:API:URL:Output` (`Integration.SAP.SapAPI.SendOutput`):

```http
POST /api/weight
Authorization: Basic base64(SAP:API:Auth:User + ":" + SAP:API:Auth:Pass)
Content-Type: application/json

{ "DocEntry": "1026231035", "Weight": 15870, "Signature": "<Base64(SHA-256(ASCII(DocEntry + Weight + SAP:API:Secret)))>" }
```

**We don't check the `Authorization` header or the `Signature`**: the endpoint takes a weight from
anyone (a decision of 2026-12-03), so it can also be called directly, e.g.

```bash
curl -X POST http://localhost:8787/api/weight -H "Content-Type: application/json" \
  -d '{"DocEntry": "1026231035", "Weight": 15870}'
```

What our server checks, in order. Every refusal has a Georgian message:

| Check | When it fails we answer |
|---|---|
| `DocEntry` and a numeric `Weight` are present | `400` |
| `Weight` is above 0 | `400` |
| A shipment has this waybill number | `404` |
| It has one goods line | `409` |
| The waybill is active or completed, and RS.ge accepts the correction | `400` or `502`, with the reason |

When every check passes, the waybill is **corrected on RS.ge** to the weight in tonnes (15870 → 15.87 t),
exactly as the აწონვა button does, and the shipment counts as weighed (`weightMode: "real"`). The scale's
reading is also kept (`scale.weight` in kg and `scale.weighedAt`), and the history gets
`სასწორმა დააბრუნა რეალური წონა: 15870 კგ — ზედნადები დაკორექტირდა 15.87 ტ-ზე`. Nothing goes back to
the scale's order: it is already weighed there, and a `U` would start a second order. We answer
`200 { "ok": true, "waybillNumber": "…", "quantity": 15.87 }`.

The scale's API then answers its caller:

- Our `2xx`: `{ "success": true, "body": { "docEntry", "weight", "signature" }, "error": "" }`.
- Anything else: `success: false`, with our reply's body, as text, in `error`, for example
  `"{\"error\":\"ზედნადები №999999 ვერ მოიძებნა\"}"`. It also writes it to its log. (The scale treats an
  error with an empty body as success, which is why each of our refusals carries a message.)

Tested on 2026-12-02 against the local scale (`docker/scale-api`) and RS.ge's test account: a Swagger
call corrected waybill №1026231035 from 12 to 15.87 t.

**The scale may report the same waybill again** (the truck was weighed again): every report overrides
the weight, the same way an admin's **წონის შეცვლა** does. RS.ge is corrected to the new weight, the
scale's reading and time are replaced, and the history says `სასწორმა ხელახლა დააბრუნა რეალური წონა: …`.
This also holds when the waybill was weighed by hand (აწონვა) first. Nothing goes back to the scale.

## Other endpoints of the scale API (not used by us)

| Endpoint | What it does | Tables |
|---|---|---|
| `GET /WeighingProcess/GetTruckNumber?admid=&barcode=` | For the silo loading devices (ADM): the plate and silo for a weighing barcode | Reads `WeighingProcesses`, `InputFiles`, `InputFileData`, `Silos` |
| `POST /WeighingProcess/FinishProcess?admid=&barcode=` | Moves a weighing in status 3 or 4, whose ADM matches, to status 3 | Updates `WeighingProcesses.StatusID` |

## Where this lives in our code

| | |
|---|---|
| `server/scale.ts` | The client: token, `SAP_StartWeighingProcess`, logging |
| `server/logic.ts` (section "Scale") | `scaleOrder` (the field mapping), `sendToScale` (I/U/D, which scale, the outcome), `receiveRealWeight` (the callback); `refs.save`/`remove` for scales |
| `server/config.ts` | `SCALE_TRUCK_CODE` |
| `src/pages/ReferenceData.tsx` | The სასწორი tab and the route's scale dropdown |
| `src/types.ts` | `Scale` (a scale record) and `ScaleState` (the `scale` field on a shipment) |
| `src/pages/ShipmentDetail.tsx` | The "სასწორზე გაგზავნა" step and the real weight |
