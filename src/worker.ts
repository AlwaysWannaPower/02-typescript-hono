import { createApp } from './app';

// workerd expects the default export to have a fetch(request, env, ctx) method.
// Hono's application object already implements this contract.
export default createApp();
