/** The server asks the same of an address (ADDRESS in api-python/traderboard/contact.py). Here it is noticed before anything leaves. */
export const isEmail = (text: string): boolean => text.length <= 254 && /^[\w!#$%&'*+/=?^`{|}~-]+(\.[\w!#$%&'*+/=?^`{|}~-]+)*@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(text);
