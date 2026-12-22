"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  Suspense,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getApi } from "@/lib/api";
import { tokenStore } from "@/lib/api/token";
import { ApiError, MESSAGES } from "@/lib/api/errors";
import type { PreviewOrder, Profile } from "@/lib/api/types";
import { chatReducer, initialChatState, type ChatState } from "@/lib/chat/reducer";
import { pickLatestActive } from "@/lib/timeline";
import { useSpeech, type Speech } from "@/lib/useSpeech";
import { liveOrders } from "./liveOrders";
import { applyCartEdit, applyCartView, initialCartState, type CartState } from "./cartState";

export const COMPOSER_ID = "genie-composer";

export type { CartState };

const CHANGED_MS = 900;

export interface GenieContextValue {
  chat: ChatState;
  /** `spoken`: the message was dictated, so the reply is read aloud too. */
  send(text: string, spoken?: boolean): void;
  speech: Speech;
  stop(): void;
  /** Resolves to the server's error code when refused, otherwise null. The message goes to `cart.notice`. */
  editCart(dish_id: string, quantity: number, mode: "increment" | "set", clearFirst?: boolean): Promise<string | null>;
  /** Previews the cart. Throws ApiError. */
  previewOrder(): Promise<PreviewOrder>;
  /** Places a previewed order and shows its receipt. Throws ApiError. */
  placeOrder(confirmationId: string, confirmedTotal: number | null): Promise<void>;
  cart: CartState;
  latestOrderId: string | null;
  /** Whether the user has ever ordered; null until known. */
  hasOrdered: boolean | null;
  profile: Profile | null;
  setProfile(p: Profile): void;
  draft: string;
  setDraft(s: string): void;
  focusComposer(): void;
  signOut(): void;
}

const GenieContext = createContext<GenieContextValue | null>(null);

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

/** Copies `?draft=` into the Composer, then clears the URL. Renders nothing. */
function DraftFromUrl({ setDraft, focus }: { setDraft(s: string): void; focus(): void }) {
  const params = useSearchParams();
  const router = useRouter();
  const draftParam = params.get("draft");
  useEffect(() => {
    if (draftParam === null) return;
    setDraft(draftParam);
    router.replace("/");
    const t = setTimeout(focus, 0);
    return () => clearTimeout(t);
  }, [draftParam, setDraft, focus, router]);
  return null;
}

export function GenieProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [draft, setDraft] = useState("");
  const [chat, dispatch] = useReducer(chatReducer, initialChatState);
  const [cart, setCart] = useState<CartState>(initialCartState);
  const [latestOrderId, setLatestOrderId] = useState<string | null>(null);

  const [hasOrdered, setHasOrdered] = useState<boolean | null>(null);

  const speech = useSpeech();
  const { speak, stop: stopSpeech, prime } = speech;

  const router = useRouter();
  const controllerRef = useRef<AbortController | null>(null);
  const conversationRef = useRef<string | null>(null);
  const streamingRef = useRef(false);
  conversationRef.current = chat.conversationId;

  useEffect(() => {
    let live = true;
    getApi()
      .getMe()
      .then((p) => {
        if (live) setProfile(p);
      })
      .catch(() => {
        /* 401 is handled by the unauthorized handler; other errors leave the summary empty */
      });
    return () => {
      live = false;
    };
  }, []);

  const loadCartAndOrder = useCallback((isLive: () => boolean) => {
    const api = getApi();
    return Promise.allSettled([api.getCart(), api.listOrders()]).then(([c, o]) => {
      if (!isLive()) return;
      if (c.status === "fulfilled") {
        const view = c.value;
        setCart((prev) => ({ ...prev, view, loading: false }));
      } else {
        setCart((prev) => ({ ...prev, loading: false }));
      }
      setHasOrdered(o.status === "fulfilled" && o.value.some((x) => x.status !== "CANCELLED"));
      if (o.status === "fulfilled") setLatestOrderId(pickLatestActive(o.value)?.order_id ?? null);
    });
  }, []);

  useEffect(() => {
    let live = true;
    void loadCartAndOrder(() => live);
    return () => {
      live = false;
    };
  }, [loadCartAndOrder]);

  // Clear the "changed" highlight shortly after it is set.
  useEffect(() => {
    if (cart.changed.length === 0) return;
    const t = setTimeout(() => setCart((prev) => ({ ...prev, changed: [] })), CHANGED_MS);
    return () => clearTimeout(t);
  }, [cart.changed, cart.view]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const focusComposer = useCallback(() => {
    document.getElementById(COMPOSER_ID)?.focus();
  }, []);

  const send = useCallback((text: string, spoken = false) => {
    const message = text.trim();
    if (!message || streamingRef.current) return;
    streamingRef.current = true;
    stopSpeech();
    if (spoken) prime();
    const controller = new AbortController();
    controllerRef.current = controller;
    dispatch({ type: "USER_SENT", id: nextId("u"), genieId: nextId("g"), text: message });

    void (async () => {
      let reason: "done" | "stopped" | "error" = "done";
      let error: string | undefined;
      let failed = false; // Genie reported an error: there is no new reply to read
      try {
        const stream = getApi().chat(
          { conversation_id: conversationRef.current, message },
          controller.signal,
        );
        for await (const event of stream) {
          if (controller.signal.aborted) break;
          dispatch({ type: "STREAM_EVENT", event });
          if (event.event === "conversation") {
            conversationRef.current = event.data.conversation_id;
          } else if (event.event === "error") {
            failed = true;
          } else if (event.event === "cart") {
            setCart((prev) => applyCartView(prev, event.data));
          } else if (event.event === "order") {
            liveOrders.seed(event.data);
            setHasOrdered(true);
            setLatestOrderId(event.data.order_id);
          }
        }
        if (controller.signal.aborted) reason = "stopped";
      } catch (err) {
        if (controller.signal.aborted || (err instanceof ApiError && err.kind === "aborted")) {
          reason = "stopped";
        } else {
          reason = "error";
          error = err instanceof ApiError && err.kind !== "unauthorized" ? err.message : MESSAGES.generic;
        }
      } finally {
        streamingRef.current = false;
        if (controllerRef.current === controller) controllerRef.current = null;
        dispatch({ type: "TURN_FINISHED", reason, error });
      }
      if (spoken && reason === "done" && !failed && conversationRef.current) void speak(conversationRef.current);
    })();
  }, [speak, stopSpeech, prime]);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  const editCart = useCallback(async (dish_id: string, quantity: number, mode: "increment" | "set", clearFirst = false) => {
    try {
      const res = await getApi().updateCartItem({ dish_id, quantity, mode, clear_cart_first: clearFirst });
      setCart((prev) => applyCartEdit(prev, { ok: true, message: res.message, cart: res.cart }));
      return null;
    } catch (err) {
      const message = err instanceof ApiError && err.kind !== "unauthorized" ? err.message : MESSAGES.generic;
      setCart((prev) => applyCartEdit(prev, { ok: false, message }));
      return (err instanceof ApiError && err.code) || "FAILED";
    }
  }, []);

  const previewOrder = useCallback(async () => {
    const preview = await getApi().previewOrder();
    setCart((prev) => ({ ...applyCartView(prev, preview.cart), notice: null })); // another tab may have changed it
    return preview;
  }, []);

  const placeOrder = useCallback(
    async (confirmationId: string, confirmedTotal: number | null) => {
      try {
        const { order } = await getApi().placeOrder({
          confirmation_id: confirmationId,
          confirmed_total_inr: confirmedTotal,
        });
        liveOrders.seed(order);
        setHasOrdered(true);
        setLatestOrderId(order.order_id);
        setCart((prev) => ({
          ...prev,
          notice: null,
          changed: [],
          view: prev.view && {
            ...prev.view, restaurant_id: null, restaurant_name: null, items: [], total_inr: 0, eta_min: null, violations: [],
          },
        }));
      } catch (err) {
        // Refused: show the cart and orders as they really are (a retry may find the first try went through).
        if (err instanceof ApiError && err.kind === "http") await loadCartAndOrder(() => true);
        throw err;
      }
    },
    [loadCartAndOrder],
  );

  const signOut = useCallback(() => {
    stopSpeech();
    controllerRef.current?.abort();
    controllerRef.current = null;
    streamingRef.current = false;
    conversationRef.current = null;
    tokenStore.clear();
    getApi().signOut();
    liveOrders.reset();
    dispatch({ type: "RESET" });
    setCart(initialCartState);
    setProfile(null);
    setDraft("");
    setLatestOrderId(null);
    setHasOrdered(null);
    router.replace("/login");
  }, [router, stopSpeech]);

  const value = useMemo(
    () => ({
      chat,
      send,
      speech,
      stop,
      editCart,
      previewOrder,
      placeOrder,
      cart,
      latestOrderId,
      hasOrdered,
      profile,
      setProfile,
      draft,
      setDraft,
      focusComposer,
      signOut,
    }),
    [chat, send, speech, stop, editCart, previewOrder, placeOrder, cart, latestOrderId, hasOrdered, profile, draft, focusComposer, signOut],
  );
  return (
    <GenieContext.Provider value={value}>
      <Suspense fallback={null}>
        <DraftFromUrl setDraft={setDraft} focus={focusComposer} />
      </Suspense>
      {children}
    </GenieContext.Provider>
  );
}

export function useGenie(): GenieContextValue {
  const ctx = useContext(GenieContext);
  if (!ctx) throw new Error("useGenie must be used inside GenieProvider");
  return ctx;
}
