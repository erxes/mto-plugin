// The remote has no page of its own: web loads ./config and ./mto.
// Module Federation needs an async boundary before shared modules load.
void import('./config.tsx');
