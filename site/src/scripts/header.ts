import { itemCount, onBasketChange, readBasket } from '../lib/basket.ts';
import { byId } from '../lib/dom.ts';

const show = () => {
  byId('basket-count').textContent = String(itemCount(readBasket()));
};
show();
onBasketChange(show);
