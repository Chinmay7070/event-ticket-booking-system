# API reference

The contract of the backend in `backend/`. Every path starts with `/api`.
In development the server listens on `http://localhost:4000` (`PORT`).

## Conventions

### Requests

- Send bodies as UTF-8 JSON with `Content-Type: application/json`. A body sent with another content type is not read,
  so it fails validation. The largest accepted body is 100 KB.
- Unknown body fields and query parameters are ignored, unless an endpoint says otherwise.
- Numbers in a body must be JSON numbers. `"5"` is rejected.
- Browsers can call the API only from an origin listed in `CORS_ORIGINS`. No cookies are used.

### Authentication

Protected endpoints need the token returned by register or login:

```
Authorization: Bearer <token>
```

- The token expires after `JWT_EXPIRES_IN` (1 hour by default). There is no refresh or logout endpoint: to log out,
  discard the token; after it expires, log in again.
- Roles are `USER` and `ADMIN`. Registration always creates a `USER`. Admin accounts are created by the database seed.

### Data formats

| Kind | Format |
| --- | --- |
| Ids | UUID strings |
| Money | Integer paise in `*Paise` fields. `150000` means 1,500.00 rupees. |
| Times in responses | ISO 8601 in UTC, e.g. `2027-03-01T14:00:00.000Z` |
| Times in requests | ISO 8601 **with an offset**, e.g. `2027-03-01T19:30:00+05:30` or `2027-03-01T14:00:00Z` |
| Categories | `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE` |

An event has **started** when its `startsAt` is now or in the past. The server decides this with its own clock.

### Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "email", "message": "Enter a valid email address" }]
  }
}
```

`details` is present only for `VALIDATION_ERROR`. `path` is the field name, or `""` when the problem is with the
body as a whole. Branch on `code`; `message` is text for people.

These can come from any endpoint, so the endpoint sections do not repeat them:

| Status | Code | When |
| --- | --- | --- |
| 400 | `INVALID_JSON` | The body is not valid JSON |
| 400 | `BAD_REQUEST` | The body could not be read, e.g. it does not match its `Content-Encoding` |
| 404 | `NOT_FOUND` | No such route |
| 413 | `PAYLOAD_TOO_LARGE` | The body is over 100 KB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | The body declares a charset or content encoding the server cannot read |
| 500 | `INTERNAL_ERROR` | Unexpected server error. No internal detail is sent. |

These can come from any **protected** endpoint:

| Status | Code | When |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | No `Authorization` header, or it is not `Bearer <token>` |
| 401 | `INVALID_TOKEN` | The token is malformed, expired or not signed by this server |
| 403 | `FORBIDDEN` | Admin endpoints only: the signed-in user is not an admin |

The server checks in this order: token (401), role (403), input (400), then the state of the data (404, 409).

### Pagination

List endpoints take these query parameters:

| Parameter | Default | Allowed |
| --- | --- | --- |
| `page` | 1 | 1 to 1,000,000 |
| `pageSize` | 20 | 1 to 100 |

A blank value such as `page=` counts as not given. The response includes:

```json
{ "pagination": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 } }
```

With no results, `total` and `totalPages` are 0. A page past the end returns an empty list.

## Endpoints

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /api/health` | Anyone | Liveness check |
| `POST /api/auth/register` | Anyone | Create an account |
| `POST /api/auth/login` | Anyone | Get a token |
| `GET /api/auth/me` | Signed in | The current user |
| `GET /api/events` | Signed in | Upcoming events |
| `GET /api/events/search` | Signed in | Filter upcoming events |
| `POST /api/events` | Admin | Create an event |
| `PUT /api/events/:id` | Admin | Change an event |
| `DELETE /api/events/:id` | Admin | Delete an event |
| `POST /api/events/:id/add-seats` | Admin | Add seats |
| `POST /api/events/:id/book` | Signed in | Book tickets |
| `GET /api/bookings/me` | Signed in | Your bookings |
| `POST /api/bookings/:id/cancel` | Signed in, owner | Cancel a booking |

There is no endpoint that returns a single event or a single booking by id.

## Health

### `GET /api/health`

Auth: none.

`200`:

```json
{ "status": "ok" }
```

## Auth

Register and login share one rate limit per client IP: 10 requests per 15 minutes by default
(`AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`). Successful and invalid requests both count.
Past the limit the answer is `429 RATE_LIMITED`. The response carries `Retry-After`, but browser code on another
origin cannot read that header, so show a general "try again later" message.

The response to both is:

```json
{
  "token": "<jwt>",
  "user": {
    "id": "fef71b65-f956-4526-9f93-21659e42d99c",
    "name": "Asha Rao",
    "email": "asha@example.com",
    "role": "USER"
  }
}
```

### `POST /api/auth/register`

Auth: none.

| Field | Type | Rules |
| --- | --- | --- |
| `name` | string | Required. 2 to 80 characters after trimming. |
| `email` | string | Required. A valid address, at most 254 characters. Trimmed and lower-cased. |
| `password` | string | Required. At least 8 characters and at most 72 bytes. Not trimmed. |

A `role` field is ignored.

```json
{ "name": "Asha Rao", "email": "asha@example.com", "password": "<password>" }
```

`201`: the token and user shown above.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | A field breaks a rule |
| 409 | `EMAIL_TAKEN` | An account with this email exists |
| 429 | `RATE_LIMITED` | Too many register and login requests |

### `POST /api/auth/login`

Auth: none.

| Field | Type | Rules |
| --- | --- | --- |
| `email` | string | Required. A valid address. Trimmed and lower-cased. |
| `password` | string | Required. At most 72 bytes. |

```json
{ "email": "asha@example.com", "password": "<password>" }
```

`200`: the token and user shown above.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | A field is missing or malformed |
| 401 | `INVALID_CREDENTIALS` | Unknown email or wrong password. Both give the same message. |
| 429 | `RATE_LIMITED` | Too many register and login requests |

### `GET /api/auth/me`

Auth: any signed-in user.

`200`:

```json
{
  "user": {
    "id": "fef71b65-f956-4526-9f93-21659e42d99c",
    "name": "Asha Rao",
    "email": "asha@example.com",
    "role": "USER"
  }
}
```

A token whose account no longer exists gets `401 INVALID_TOKEN`.

## Events

The event object, returned by every endpoint in this section except delete:

```json
{
  "id": "56d2e29e-643c-4c83-b954-6720c959ae6f",
  "code": "ROCK-2027",
  "name": "Rock Night",
  "venue": "City Arena",
  "category": "CONCERT",
  "startsAt": "2027-03-01T14:00:00.000Z",
  "ticketPricePaise": 150000,
  "seatsAvailable": 200,
  "createdAt": "2026-12-13T09:07:45.020Z",
  "updatedAt": "2026-12-13T09:07:45.020Z"
}
```

Field rules for create and update:

| Field | Type | Rules |
| --- | --- | --- |
| `code` | string | 3 to 20 letters, digits or hyphens. Upper-cased. Unique. |
| `name` | string | 2 to 120 characters after trimming |
| `venue` | string | 2 to 120 characters after trimming |
| `category` | string | One of the categories. Any letter case is accepted. |
| `startsAt` | string | ISO 8601 with an offset, in the future |
| `ticketPricePaise` | number | Whole number, 0 to 10,000,000 |
| `seatsAvailable` | number | Whole number, 0 to 100,000. Create only. |

### `GET /api/events`

Auth: any signed-in user. Query: [pagination](#pagination) only. Filters are ignored here; use search.

Returns events that have not started, ordered by `startsAt`, then `code`. Sold-out events are included.

`200`:

```json
{
  "events": [
    {
      "id": "56d2e29e-643c-4c83-b954-6720c959ae6f",
      "code": "ROCK-2027",
      "name": "Rock Night",
      "venue": "City Arena",
      "category": "CONCERT",
      "startsAt": "2027-03-01T14:00:00.000Z",
      "ticketPricePaise": 150000,
      "seatsAvailable": 200,
      "createdAt": "2026-12-13T09:07:45.020Z",
      "updatedAt": "2026-12-13T09:07:45.020Z"
    }
  ],
  "pagination": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
}
```

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | `page` or `pageSize` is out of range |

### `GET /api/events/search`

Auth: any signed-in user. Every filter is optional, filters combine with AND, and blank values are ignored.

| Parameter | Matches |
| --- | --- |
| `name` | Name contains the text, any letter case. At most 120 characters. |
| `venue` | Venue contains the text, any letter case. At most 120 characters. |
| `category` | Exactly this category |
| `from` | `startsAt` at or after this time |
| `to` | `startsAt` at or before this time |
| `minPricePaise` | Price at least this |
| `maxPricePaise` | Price at most this |
| `page`, `pageSize` | [Pagination](#pagination) |

`from` and `to` must be URL-encoded: a raw `+` in `+05:30` arrives as a space and is rejected. `URLSearchParams`
does this for you. Past events are never returned, whatever `from` says.

```
GET /api/events/search?name=rock&category=CONCERT&from=2027-01-01T00%3A00%3A00%2B05%3A30&maxPricePaise=200000
```

`200`: the same shape as `GET /api/events`.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | A parameter is invalid, `from` is later than `to`, or the minimum price is above the maximum |

### `POST /api/events`

Auth: admin. Body: all the fields in the table above are required.

```json
{
  "code": "rock-2027",
  "name": "Rock Night",
  "venue": "City Arena",
  "category": "concert",
  "startsAt": "2027-03-01T19:30:00+05:30",
  "ticketPricePaise": 150000,
  "seatsAvailable": 200
}
```

`201`: the event object.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | A field breaks a rule, or `startsAt` is not in the future |
| 409 | `EVENT_CODE_TAKEN` | Another event has this code |

### `PUT /api/events/:id`

Auth: admin. Body: any of the create fields except `seatsAvailable`, at least one. Fields you leave out keep their
value. Sending `seatsAvailable` is an error, not ignored. Changing the price does not change existing bookings.

```json
{ "ticketPricePaise": 175000 }
```

`200`: the updated event object.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Bad id, no fields, `seatsAvailable` sent, or a field breaks a rule |
| 404 | `EVENT_NOT_FOUND` | No event with this id |
| 409 | `EVENT_ALREADY_STARTED` | The event has started, so it is locked |
| 409 | `EVENT_CODE_TAKEN` | Another event has this code |

### `DELETE /api/events/:id`

Auth: admin. No body.

`204`: empty body.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | The id is not a UUID |
| 404 | `EVENT_NOT_FOUND` | No event with this id |
| 409 | `EVENT_HAS_BOOKINGS` | The event has bookings, including cancelled ones |

### `POST /api/events/:id/add-seats`

Auth: admin.

| Field | Type | Rules |
| --- | --- | --- |
| `seats` | number | Required. Whole number, 1 to 10,000. Added to `seatsAvailable`. |

```json
{ "seats": 50 }
```

`200`: the event object with the new `seatsAvailable`.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Bad id or `seats` |
| 404 | `EVENT_NOT_FOUND` | No event with this id |
| 409 | `EVENT_ALREADY_STARTED` | The event has started |

## Bookings

The booking object, returned by all three booking endpoints:

```json
{
  "id": "8eb4be8c-088d-4bab-b72b-70b4331c3178",
  "tickets": 2,
  "unitPricePaise": 150000,
  "totalPricePaise": 300000,
  "status": "CONFIRMED",
  "bookedAt": "2026-12-13T09:07:45.092Z",
  "cancelledAt": null,
  "event": {
    "id": "56d2e29e-643c-4c83-b954-6720c959ae6f",
    "code": "ROCK-2027",
    "name": "Rock Night",
    "venue": "City Arena",
    "category": "CONCERT",
    "startsAt": "2027-03-01T14:00:00.000Z"
  },
  "canCancel": true
}
```

- `status` is `CONFIRMED` or `CANCELLED`. `cancelledAt` is `null` until the booking is cancelled.
- `unitPricePaise` and `totalPricePaise` are fixed at the moment of booking. Show these, not the event's current price.
- `event` holds the event's current details (it has no price or seat count).
- `canCancel` is true when the booking is confirmed and the event has not started. It is true as of the response, so
  still handle `EVENT_ALREADY_STARTED` when cancelling.

### `POST /api/events/:id/book`

Auth: any signed-in user. `:id` is the event id.

| Field | Type | Rules |
| --- | --- | --- |
| `tickets` | number | Required. Whole number, 1 to 10,000. |

The price is taken from the event on the server. A price or total sent by the client is ignored.

```json
{ "tickets": 2 }
```

`201`: the booking object.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Bad id or `tickets` |
| 401 | `INVALID_TOKEN` | The token's account no longer exists |
| 404 | `EVENT_NOT_FOUND` | No event with this id |
| 409 | `EVENT_ALREADY_STARTED` | The event has started |
| 409 | `NOT_ENOUGH_SEATS` | More tickets than seats left, including sold out |

The `NOT_ENOUGH_SEATS` message gives the number left:

```json
{ "error": { "code": "NOT_ENOUGH_SEATS", "message": "Not enough seats: 3 available" } }
```

A rejected request changes nothing.

### `GET /api/bookings/me`

Auth: any signed-in user. Query: [pagination](#pagination).

The caller's own bookings, newest first, cancelled ones included. An admin also sees only their own.

`200`:

```json
{
  "bookings": [
    {
      "id": "8eb4be8c-088d-4bab-b72b-70b4331c3178",
      "tickets": 2,
      "unitPricePaise": 150000,
      "totalPricePaise": 300000,
      "status": "CONFIRMED",
      "bookedAt": "2026-12-13T09:07:45.092Z",
      "cancelledAt": null,
      "event": {
        "id": "56d2e29e-643c-4c83-b954-6720c959ae6f",
        "code": "ROCK-2027",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "CONCERT",
        "startsAt": "2027-03-01T14:00:00.000Z"
      },
      "canCancel": true
    }
  ],
  "pagination": { "page": 1, "pageSize": 20, "total": 1, "totalPages": 1 }
}
```

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | `page` or `pageSize` is out of range |

### `POST /api/bookings/:id/cancel`

Auth: the user who made the booking. No body. The tickets go back to the event's `seatsAvailable`.

`200`: the booking object, now cancelled:

```json
{
  "id": "8eb4be8c-088d-4bab-b72b-70b4331c3178",
  "tickets": 2,
  "unitPricePaise": 150000,
  "totalPricePaise": 300000,
  "status": "CANCELLED",
  "bookedAt": "2026-12-13T09:07:45.092Z",
  "cancelledAt": "2026-12-13T09:07:45.212Z",
  "event": {
    "id": "56d2e29e-643c-4c83-b954-6720c959ae6f",
    "code": "ROCK-2027",
    "name": "Rock Night",
    "venue": "City Arena",
    "category": "CONCERT",
    "startsAt": "2027-03-01T14:00:00.000Z"
  },
  "canCancel": false
}
```

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | The id is not a UUID |
| 404 | `BOOKING_NOT_FOUND` | No such booking, or it belongs to someone else (admins included) |
| 409 | `BOOKING_ALREADY_CANCELLED` | It is already cancelled |
| 409 | `EVENT_ALREADY_STARTED` | The event has started |

A cancelled booking for a started event answers `BOOKING_ALREADY_CANCELLED`.
