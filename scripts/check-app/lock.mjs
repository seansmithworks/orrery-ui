/* One visit to a page, and the lock on it. Until `shut()` it is a visit like any other. From then on nothing is sent: no request
 * but GET and HEAD, and no socket message, from the page, its frames or its workers, and no new worker starts: one that
 * began then could send before anything here reached it. Pictures, styles and code are GETs and still load. */

/** Run in the page and in each worker before their own scripts: once shut, a worker asked for is one that does nothing. */
const NO_NEW_WORKERS = `if (self.Worker) self.Worker = new Proxy(self.Worker, {
  construct(Real, args, as) {
    if (!self.checkAppShut) return Reflect.construct(Real, args, as);
    self.checkAppStopped = (self.checkAppStopped || 0) + 1;
    return Object.assign(new EventTarget(), { postMessage() {}, terminate() {} });
  },
});`;

/** Run before the page's own scripts: a form is never sent and no window is opened, whatever the page does. */
function holdBack() {
  addEventListener("submit", (e) => e.preventDefault(), true);
  HTMLFormElement.prototype.submit = () => {};
  window.open = () => null;
  window.print = () => {};
  // What can't be held back once the page is there is not there at all.
  window.SharedWorker = window.WebTransport = window.WebSocketStream = undefined;
  // Which things the page listens for a click on: a link with a listener may well do something.
  const listens = (globalThis.checkAppListens = new WeakSet());
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (type === "click" && this) listens.add(this);
    return add.call(this || window, type, ...rest);
  };
}

/** Run in a worker before its own script, so that it has no way to send that this does not know of. */
const WORKER = `(() => {
  ${NO_NEW_WORKERS}
  self.WebTransport = self.WebSocketStream = undefined;
  const send = self.WebSocket?.prototype.send;
  if (send) WebSocket.prototype.send = function (data) { return self.checkAppShut ? void (self.checkAppStopped = (self.checkAppStopped || 0) + 1) : send.call(this, data); };
})()`;
const SHUT = "self.checkAppShut = true";
const STOPPED = "self.checkAppStopped || 0";
const AUTO = { autoAttach: true, waitForDebuggerOnStart: true, flatten: false };

/**
 * Every worker of the page, over the browser's debugging protocol: each one, and each one inside one, is held before its
 * first line runs, and given the lock there.
 */
async function workers(cdp) {
  let shut = false;
  let last = 0;
  const waiting = new Map();
  const all = new Set();
  // A worker inside a worker is spoken to through the one it is inside: its path is each session on the way.
  const tell = ([first, ...rest], method, params = {}) =>
    new Promise((done) => {
      const id = ++last;
      let message = { id, method, params };
      for (const sessionId of rest.reverse()) message = { id: ++last, method: "Target.sendMessageToTarget", params: { sessionId, message: JSON.stringify(message) } };
      waiting.set(id, done);
      // A worker that has ended never answers.
      setTimeout(done, 2000).unref();
      cdp.send("Target.sendMessageToTarget", { sessionId: first, message: JSON.stringify(message) }).catch(() => done());
    });
  const run = (path, expression) => tell(path, "Runtime.evaluate", { expression, returnByValue: true });
  const attached = (path, type) => {
    if (type === "worker") {
      all.add(path);
      // In this order, and not waited for between: a held worker answers none of them until it runs.
      run(path, WORKER);
      if (shut) run(path, SHUT);
    }
    tell(path, "Target.setAutoAttach", AUTO);
    tell(path, "Runtime.runIfWaitingForDebugger");
  };
  const heard = (path, message) => {
    const { method, params, id, result } = JSON.parse(message);
    if (id) return void waiting.get(id)?.(result);
    if (method === "Target.attachedToTarget") attached([...path, params.sessionId], params.targetInfo.type);
    if (method === "Target.receivedMessageFromTarget") heard([...path, params.sessionId], params.message);
  };
  cdp.on("Target.attachedToTarget", ({ sessionId, targetInfo }) => attached([sessionId], targetInfo.type));
  cdp.on("Target.receivedMessageFromTarget", ({ sessionId, message }) => heard([sessionId], message));
  await cdp.send("Target.setAutoAttach", AUTO);
  return {
    async shut() {
      shut = true;
      await Promise.all([...all].map((path) => run(path, SHUT)));
    },
    stopped: async () => (await Promise.all([...all].map((path) => run(path, STOPPED)))).reduce((n, r) => n + (r?.result?.value ?? 0), 0),
  };
}

export async function visit(browser, options) {
  const context = await browser.newContext(options);
  // `pressed`: something on the page has been pressed, and a read by a script can act too.
  const lock = { on: false, pressed: false, stopped: 0 };
  const crashes = [];
  try {
    await context.addInitScript(holdBack);
    await context.addInitScript(NO_NEW_WORKERS);
    await context.route("**/*", (route) => {
      const request = route.request();
      // Going elsewhere is stopped too. A frame inside the page may still load what it shows, until something is pressed.
      let goes = request.isNavigationRequest();
      try {
        goes &&= lock.pressed || !request.frame().parentFrame();
      } catch {
        /* a new window's first load has no frame yet: it is going elsewhere */
      }
      const acts = !/^(GET|HEAD)$/.test(request.method()) || goes || (lock.pressed && /^(fetch|xhr|eventsource)$/.test(request.resourceType()));
      if (lock.on && acts) lock.stopped++;
      return (lock.on && acts ? route.abort("aborted") : route.continue()).catch(() => {});
    });
    await context.routeWebSocket(/.*/, (socket) => {
      const server = socket.connectToServer();
      socket.onMessage((message) => (lock.on ? lock.stopped++ : server.send(message)));
    });
    const page = await context.newPage();
    // A window the page opens for itself is closed: it is not the screen.
    context.on("page", (other) => other.close().catch(() => {}));
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    page.on("pageerror", (e) => crashes.push({ message: e.message.split("\n")[0].slice(0, 200), held: lock.stopped > 0 }));
    const inside = await workers(await context.newCDPSession(page));
    const frames = (expression) => Promise.all(page.frames().map((f) => f.evaluate(expression).catch(() => 0)));
    const shut = async () => {
      lock.on = true;
      // For a frame added from now on, then for those there are.
      await context.addInitScript(SHUT);
      await frames(SHUT);
      await inside.shut();
    };
    const counted = async () => (await frames(STOPPED)).reduce((n, stopped) => n + stopped, lock.stopped + (await inside.stopped()));
    return { context, page, lock, crashes, shut, counted };
  } catch (e) {
    await context.close();
    throw e;
  }
}
