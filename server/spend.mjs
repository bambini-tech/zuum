/* Who a CoinGecko call is spent for. A visitor's request runs inside
   asVisitor(): every upstream call it causes, however deep, is charged to
   that visitor's share (limit.mjs CreditLedger). Work every visitor shares
   (the city, the lists) runs inside asShared() and is charged to nobody.
   A call that joins one already in flight costs nothing more. */
import { AsyncLocalStorage } from 'node:async_hooks';

const spender = new AsyncLocalStorage();

export const asVisitor = (who, fn) => spender.run({ who }, fn);
export const asShared = fn => spender.exit(fn);
/** The visitor key of the request this call was made for, or null for shared work. */
export const visitorOf = () => spender.getStore()?.who || null;
