# Hooklane

## Configuration

The frontend reads the backend URL from the environment variable `NEXT_PUBLIC_API_URL`. Create an `.env` file at `apps/.env` (or `apps/app/.env` if you prefer a more specific location) with the following content:

```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

You can change this URL to point the UI at any backend instance without modifying the source code. The `.env` files are ignored by Git as defined in the `.gitignore` files.

---
A developer-first WhatsApp API compatibility platform. Build, test, and debug WhatsApp chatbots using a unified messaging gateway, webhook infrastructure, and sandbox environment — then switch to the official Meta WhatsApp Cloud API with minimal configuration changes.
