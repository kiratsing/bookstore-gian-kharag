import { saveBasket } from '../lib/basket.ts';

// Stripe adds session_id to the success URL, so opening this page by hand keeps the basket.
if (new URLSearchParams(location.search).has('session_id')) saveBasket({});
