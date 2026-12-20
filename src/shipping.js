/**
 * 配送口径唯一来源：全站免运，无门槛、无配送费。
 * 改口径只改这里，页面文案全部引用它。
 */
export const SHIPPING = {
  free: true,
  headline: 'Free delivery on every order',
  short: 'Free delivery',
  perk: 'FREE delivery',
  perkSub: 'Every order · no minimum',
  slotNote: 'No minimum spend. Delivery is free on every order.',
  feeLabel: 'FREE',
  policyCode: 'delivery-policy',
  policyUrl: '/terms/delivery-policy',
  pdpFact: 'Free · every order',
  pdpLine: 'Free delivery on every order — no minimum spend.',
  cartLine: 'Free delivery on this order',
  orderLine: 'Delivery was free — no minimum spend',
};

export const DELIVERY_METHODS = [
  {
    id: 'standard',
    label: 'Free delivery',
    sub: 'Next-day delivery — free on every order, no minimum spend',
    price: 'R0.00',
  },
  {
    id: 'sameday',
    label: 'Same-day delivery',
    sub: 'Order before 12:00 — delivered today, free',
    price: 'R0.00',
  },
  {
    id: 'collect',
    label: 'Click & Collect',
    sub: 'Ready in 2 hours at your nearest store — free',
    price: 'R0.00',
  },
];
