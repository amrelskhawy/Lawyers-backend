/**
 * How long every link generated for a client (contract signing, file upload)
 * stays valid. One value so the expiry stated in messages and on the pages
 * always matches what the backend enforces.
 */
export const PUBLIC_LINK_TTL_HOURS = 48;
export const PUBLIC_LINK_TTL_MS = PUBLIC_LINK_TTL_HOURS * 60 * 60 * 1000;
