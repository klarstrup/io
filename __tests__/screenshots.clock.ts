// Stops the server's clock at the time the screenshots are taken
const now = Date.parse(process.env.SCREENSHOTS_TIME!);
globalThis.Date = new Proxy(Date, {
  construct: (target, args, newTarget) =>
    Reflect.construct(target, args.length ? args : [now], newTarget) as Date,
  get: (target, key) =>
    key === "now" ? () => now : (Reflect.get(target, key) as unknown),
});
