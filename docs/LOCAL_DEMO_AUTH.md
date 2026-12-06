# Local Demo Authentication

The default configuration keeps `DEMO_AUTH_ENABLED=false`.

To make the local dashboard easier to exercise after seeding the demo workspace, set this **only in `python/.env`**:

```dotenv
ENVIRONMENT=development
DEMO_AUTH_ENABLED=true
```

Restart FastAPI. The demo dependency uses the server-configured `DEMO_WORKSPACE_ID` and `DEMO_USER_ID`; it does not accept a caller-supplied workspace ID as proof of access. The frontend token is optional for this local stub.

The settings validator refuses to start if demo authentication is enabled while `ENVIRONMENT` is not `development`. Never deploy this mode, share it over a public tunnel, or use it with real customer data.
