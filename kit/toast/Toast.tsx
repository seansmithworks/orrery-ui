"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  createToaster,
  Toast as SdkToast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion as SdkRegion,
  ToastTitle,
  type ToastData,
  type Toaster,
} from "@ui-sdk/react/toast";
import { Button, IconButton } from "../button/Button";
import { cx } from "../cx";
import { Icon, type IconName } from "../icon/Icon";
import { keepClear } from "./place";

// The kit has no @types/node; the consumer's bundler replaces process.env.NODE_ENV (as Iris does).
declare const process: { env: { NODE_ENV?: string } };

/** The status role of the sign: neutral no judgment, positive done, caution needs a look, negative failed. */
export type ToastTone = "neutral" | "positive" | "caution" | "negative";

/** What Toast.show takes first: plain words. (The catalog names it, so show is not taken for UI SDK's own toast.) */
export type ToastText = string;

export type ToastOptions = {
  /** One more line, when the message needs it. */
  description?: string;
  /** The sign and its color. The words still say what happened. negative stays until dismissed. */
  tone?: ToastTone;
  /**
   * One thing to do about it, such as Undo. A returned promise keeps the toast open, busy, until it settles; if it
   * fails, the toast says so and stays.
   */
  action?: { label: string; onAction: () => unknown };
  /** A name of your own: showing the same one again replaces the toast in place of adding another. */
  id?: string;
};

/** What a promise's toast says at one stage: the message alone, or with a line and an action. */
export type ToastMessage =
  | string
  | ({ message: string } & Pick<ToastOptions, "description" | "action">);

// How long a toast stays, by what it asks for: reading takes less time than deciding, and a failure is never missed.
const READ_MS = 5_000;
const ACT_MS = 10_000;

const TYPE = {
  neutral: "default",
  positive: "success",
  caution: "warning",
  negative: "error",
} as const;
type ToastType = ToastData["type"];
const SIGN: Record<ToastType, IconName | null> = {
  default: "info",
  info: "info",
  success: "check",
  warning: "warning",
  error: "alert",
  loading: null,
};
const TONE: Record<ToastType, ToastTone> = {
  default: "neutral",
  info: "neutral",
  success: "positive",
  warning: "caution",
  error: "negative",
  loading: "neutral",
};

/** Every field is said, set or not: an update keeps whatever the toast held before for a field left out. */
const contents = (
  message: string,
  { description, action, tone = "neutral" }: ToastOptions,
) => ({
  title: message,
  description,
  action,
  type: TYPE[tone],
  duration: tone === "negative" ? Infinity : action ? ACT_MS : READ_MS,
});

const stage = (said: ToastMessage, tone: ToastTone) =>
  typeof said === "string"
    ? contents(said, { tone })
    : contents(said.message, { ...said, tone });

/** The kit's rules over one queue of toasts. The kit has one queue; the specimen page makes its own. */
export function createShow(queue: Toaster<string>) {
  // Which promise each id waits for: the last one started, until something else is shown under that id.
  const waits = new Map<string, object>();
  const show = (message: ToastText, options: ToastOptions = {}) => {
    if (options.id) waits.delete(options.id);
    return queue({ ...contents(message, options), id: options.id });
  };
  type Rest = Omit<ToastOptions, "tone">;
  return Object.assign(show, {
    /** It worked: the check sign. */
    success: (message: string, options?: Rest) =>
      show(message, { ...options, tone: "positive" }),
    /** It failed: the alert sign. Announced at once, and it stays until dismissed. */
    error: (message: string, options?: Rest) =>
      show(message, { ...options, tone: "negative" }),
    /**
     * One toast that waits for a promise, then says how it went. Dismissed while it waits, a success stays closed.
     * With the same id twice, the toast is the last promise's. A failure is always shown, that of an earlier promise
     * in a toast of its own.
     */
    promise: <T,>(
      promise: Promise<T> | (() => Promise<T>),
      said: {
        id?: string;
        loading: string;
        success: ToastMessage | ((value: T) => ToastMessage);
        error: ToastMessage | ((error: unknown) => ToastMessage);
      },
    ) => {
      const run = {};
      // A toast that waits has no time of its own, so it stays until the promise settles.
      const id = queue({
        ...contents(said.loading, {}),
        type: "loading",
        duration: Infinity,
        id: said.id,
      });
      waits.set(id, run);
      const isLast = () => waits.get(id) === run && waits.delete(id);
      new Promise<T>((settle) =>
        settle(typeof promise === "function" ? promise() : promise),
      ).then(
        (value) => {
          if (!isLast()) return;
          const message =
            typeof said.success === "function"
              ? said.success(value)
              : said.success;
          queue.update(id, stage(message, "positive"));
        },
        (error: unknown) => {
          const failure = stage(
            typeof said.error === "function" ? said.error(error) : said.error,
            "negative",
          );
          const last = isLast();
          // Two failures that say the same are one.
          const same = queue
            .toasts()
            .find(
              (t) =>
                t.type === "error" &&
                t.title === failure.title &&
                t.description === failure.description,
            );
          if (!last) return void (same ?? queue(failure));
          if (same && same.id !== id) queue.dismiss(same.id);
          queue({ ...failure, id });
        },
      );
      return id;
    },
    /** Closes the toast with this id, or every toast. */
    dismiss: (id?: string) => queue.dismiss(id),
  });
}

export type ToastRegionProps = {
  /** What a screen reader calls the place toasts show. */
  label?: string;
  /** The close button's name. */
  closeLabel?: string;
  /** What a screen reader hears when an action takes over a second. */
  busyLabel?: string;
  /** What the toast says when its action fails. */
  failedLabel?: string;
  className?: string;
};

// A press that moved this far is a swipe (UI SDK's own slop), and this fast, in px a millisecond, is a flick.
const SLOP = 8;
const FLICK = 0.11;

/**
 * UI SDK follows the finger, holds the pointer, resists the wrong way and lets go of a toast swiped 40px. A shorter
 * flick it only takes at nearly three times this speed, so a quick one is finished here, once it has let go.
 */
function flick(event: PointerEvent<HTMLElement>, dismiss: () => void) {
  const el = event.currentTarget;
  const doc = el.ownerDocument;
  const { pointerId, clientX, clientY, timeStamp } = event;
  const over = new AbortController();
  const { signal } = over;
  let swiped = false;
  doc.addEventListener(
    "pointerup",
    (up) => {
      if (up.pointerId === pointerId) swiped = el.hasAttribute("data-swiping");
    },
    { capture: true, signal },
  );
  // On the window: UI SDK lets go on the document, and goes first.
  doc.defaultView!.addEventListener(
    "pointerup",
    (up) => {
      if (up.pointerId !== pointerId) return;
      over.abort();
      // Already on its way, or never a swipe: a press, or a mouse selecting the words.
      if (!swiped || el.hasAttribute("data-swipe-direction")) return;
      const x = up.clientX - clientX;
      const y = up.clientY - clientY;
      const across = Math.abs(x) > Math.abs(y);
      const end = getComputedStyle(el).direction === "rtl" ? "left" : "right";
      const direction = across ? end : "down";
      const distance = across ? (end === "left" ? -x : x) : y;
      if (distance <= SLOP || distance / (up.timeStamp - timeStamp) <= FLICK)
        return;
      el.setAttribute("data-swipe-direction", direction);
      dismiss();
    },
    { signal },
  );
  doc.addEventListener(
    "pointercancel",
    (gone) => {
      if (gone.pointerId === pointerId) over.abort();
    },
    { signal },
  );
}

/**
 * What a key does to a toast shows at once: no motion in the region until the frame after, when all is in place.
 * Space presses a button on its way up, so both ways count.
 */
function still(event: KeyboardEvent<HTMLElement>) {
  const region = event.currentTarget.closest<HTMLElement>(".orr-toasts");
  if (!region) return;
  region.dataset.byKey = "";
  requestAnimationFrame(() =>
    requestAnimationFrame(() => delete region.dataset.byKey),
  );
}

/** Which way a toast let go of flies, whatever the script: on past its own width or height. */
const FLIES = `translate(var(--orr-toast-fly-x, var(--toast-swipe-x, 0px)), var(--orr-toast-fly-y, var(--toast-swipe-y, 0px)))`;

function Item({
  toast,
  queue,
  closeLabel,
  failedLabel,
}: {
  toast: ToastData<string>;
  queue: Toaster<string>;
  closeLabel: string;
  failedLabel: string;
}) {
  const { type } = toast;
  const sign = SIGN[type];
  const ref = useRef<HTMLLIElement>(null);
  // Shown again, by its id, while it was flying off: it comes back to its place.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.hasAttribute("data-swipe-direction")) return;
    el.removeAttribute("data-swipe-direction");
    el.style.removeProperty("--toast-swipe-x");
    el.style.removeProperty("--toast-swipe-y");
  }, [toast]);

  /** Runs the action, then closes the toast it was pressed in: not one shown since under the same id. */
  const act = (): unknown => {
    const isSame = () => queue.toasts().find((t) => t.id === toast.id) === toast;
    const done = () => {
      if (isSame()) queue.dismiss(toast.id);
    };
    const failed = (error: unknown): never => {
      const { title, action } = toast;
      const said = {
        title,
        description: failedLabel,
        action,
        type: "error" as const,
        duration: Infinity,
      };
      if (isSame()) queue.update(toast.id, said);
      else queue(said);
      throw error;
    };
    try {
      const result: unknown = (toast.action as ToastOptions["action"])?.onAction();
      if (result instanceof Object && "then" in result)
        return Promise.resolve(result).then(done, failed);
      return done();
    } catch (error) {
      return failed(error);
    }
  };
  return (
    <SdkToast
      ref={ref}
      data-tone={TONE[type]}
      // Component class first, orr-floating second: the kit baseline keys an element by its first orr- class.
      className="orr-toast orr-floating"
      style={{ transform: FLIES }}
      onPointerDown={(event) => {
        // A second finger does not start over.
        if (event.isPrimary) flick(event, () => queue.dismiss(toast.id));
      }}
      onKeyDownCapture={still}
      onKeyUpCapture={still}
    >
      <span className="orr-toast__sign" aria-hidden="true">
        {sign ? (
          <Icon name={sign} size={20} />
        ) : (
          <span className="orr-toast__spinner" />
        )}
      </span>
      <div className="orr-toast__body">
        <div className="orr-toast__text">
          <ToastTitle className="orr-toast__title" />
          <ToastDescription className="orr-toast__description" />
        </div>
        {toast.action && (
          <ToastAction
            onAction={act}
            // act closes it.
            dismiss={false}
            render={(props, { pending }) => (
              <Button
                {...(props as ComponentProps<typeof Button>)}
                size="s"
                loading={pending}
              />
            )}
          />
        )}
      </div>
      <ToastClose
        render={
          <IconButton
            icon="close"
            variant="quiet"
            size="s"
            aria-label={closeLabel}
          />
        }
      />
    </SdkToast>
  );
}

/**
 * Focus that came from nowhere, a press on a button in an unfocused page, goes back to nowhere. UI SDK would send it
 * to whatever F6 last left, so it is given a place that is not on the page, which it skips.
 */
function useCameFrom() {
  const away = useRef(false);
  return {
    onFocusCapture: (event: FocusEvent<HTMLElement>) => {
      const region = event.currentTarget;
      const back = away.current;
      away.current = false;
      if (event.relatedTarget || back) return;
      const nowhere = region.ownerDocument.createElement("span");
      region.dispatchEvent(
        new window.FocusEvent("focusin", { relatedTarget: nowhere }),
      );
    },
    // The window went away with focus in here: coming back to it is not coming in.
    onBlurCapture: (event: FocusEvent<HTMLElement>) => {
      away.current =
        !event.relatedTarget && !event.currentTarget.ownerDocument.hasFocus();
    },
  };
}

/** A region over a queue of its own: Toast.Region is this over the kit's. */
export function ToastRegion({
  queue,
  label,
  closeLabel = "Dismiss",
  busyLabel,
  failedLabel = "That did not work.",
  className,
}: ToastRegionProps & { queue: Toaster<string> }) {
  const [region, setRegion] = useState<HTMLElement | null>(null);
  const showing = useSyncExternalStore(
    queue.subscribe,
    () => queue.toasts().length > 0,
    () => false,
  );
  useEffect(
    () => (region && showing ? keepClear(region) : undefined),
    [region, showing],
  );
  // The last one closed with focus on it and nowhere to send it: it lets go while it is still on the page. Taken away
  // with focus on it, no event tells UI SDK that focus left, and the next toast's time would never run.
  useEffect(
    () =>
      region
        ? queue.subscribe(() => {
            const at = region.ownerDocument.activeElement;
            if (!queue.toasts().length && region.contains(at))
              (at as HTMLElement).blur();
          })
        : undefined,
    [region, queue],
  );
  return (
    <SdkRegion
      ref={setRegion}
      toaster={queue as Toaster}
      aria-label={label}
      pendingAnnouncement={busyLabel}
      // All of them open, always: a stack that opens on hover hides its words on a phone.
      expanded
      className={cx("orr-toasts", className)}
      {...useCameFrom()}
    >
      {(toast) => (
        <Item
          toast={toast as ToastData<string>}
          queue={queue}
          closeLabel={closeLabel}
          failedLabel={failedLabel}
        />
      )}
    </SdkRegion>
  );
}

const queue = createToaster<string>({ duration: READ_MS });

// The regions on the page, in the order they came. Only the first draws, or every toast would be there twice.
let regions: object[] = [];
const watchers = new Set<() => void>();
const setRegions = (next: object[]) => {
  regions = next;
  watchers.forEach((watch) => watch());
};
const watchRegions = (watch: () => void) => {
  watchers.add(watch);
  return () => void watchers.delete(watch);
};

/**
 * Where toasts show: place it once, near the app's root. It sits at the bottom end of the window, above a TabBar and
 * an open Dialog, and on a phone runs the width of the screen.
 */
function Region({
  label = "Notifications",
  closeLabel = "Dismiss",
  busyLabel = "Working",
  failedLabel = "That did not work.",
  className,
}: ToastRegionProps) {
  const [self] = useState(() => ({}));
  useLayoutEffect(() => {
    if (regions.length && process.env.NODE_ENV !== "production")
      console.warn(
        "Toast.Region is on the page twice. Only the first draws toasts: place it once, near the app's root.",
      );
    setRegions([...regions, self]);
    return () => setRegions(regions.filter((region) => region !== self));
  }, [self]);
  const draws = useSyncExternalStore(
    watchRegions,
    () => regions[0] === self,
    () => false,
  );
  if (!draws) return null;
  return (
    <ToastRegion
      queue={queue}
      label={label}
      closeLabel={closeLabel}
      busyLabel={busyLabel}
      failedLabel={failedLabel}
      className={className}
    />
  );
}

/**
 * Toast on UI SDK: says that something happened, then goes. It is announced once and never takes focus; F6 goes to
 * the newest and back, Escape dismisses it. It stays 5 seconds, 10 with an action, and until dismissed when it says
 * something failed; the time stops under the pointer, with focus inside, and while the window is away.
 * Styles: kit.css (.orr-toast).
 *
 * ```tsx
 * <Toast.Region />   // once, near the app's root
 * Toast.show("Message archived", { action: { label: "Undo", onAction: restore } });
 * Toast.show.promise(save(), { loading: "Saving", success: "Changes saved", error: "Changes were not saved" });
 * ```
 */
export const Toast = { Region, show: createShow(queue) };
