import { E2E_APP_ENV } from "../../tests/e2e/support/config";

// Imported for its side effect, before anything that reads the environment.
Object.assign(process.env, E2E_APP_ENV);
