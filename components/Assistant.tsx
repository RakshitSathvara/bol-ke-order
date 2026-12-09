"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Screen } from "@/domain/assistant";
import type { AssistantResult, Confirm, DeskAction } from "@/lib/assistant/actions";
import { VOICE, type SayLang } from "@/lib/assistant/say";
import { send, useResource } from "@/lib/client/api";
import { isOffline } from "@/lib/client/online";
import { sendUtterance } from "@/lib/client/sendUtterance";
import { SpeechPlayer } from "@/lib/client/speech";
import { ORDERS_CHANGED, pendingChanged } from "@/lib/client/statusWatch";
import { UtteranceRecorder, type RecorderError } from "@/lib/client/utteranceRecorder";
import { useT } from "@/lib/i18n";
import { toLatin } from "@/lib/i18n/latin";
import type { ShopInfo } from "@/lib/shop/types";
import type { SpokenLanguage } from "@/lib/stt/language";
import { MicIcon, StopIcon, XIcon } from "./icons";
import { Button, IconButton } from "./ui";

/**
 * One voice for every screen. On the order page the page itself listens, and
 * hands over what is not about its order; on any other screen the mic is here.
 * He says what he wants in his own words: the server works out what he meant
 * (POST /api/store/assistant) and this says the answer, opens the screen it is
 * about, and waits for his yes where one is needed.
 */

/** Something said on another screen that is about the agency order: the order page does it as it opens. */
export type DeskJob = { utteranceId: string; heard: string; actions: DeskAction[]; listen: boolean };

export type AskInput = {
  utteranceId: string;
  screen: Screen;
  asked?: { question: string; options: string[] } | null;
  waiting?: string | null;
  confirm?: Confirm[];
};

type AssistantApi = {
  /** Keeps the last few things said, so a short phrase is understood by what came before. */
  remember: (who: "he" | "app", text: string) => void;
  /** What his words mean, done where the server does it. Null when it cannot be understood now. */
  ask: (input: AskInput) => Promise<AssistantResult | null>;
  /** Says and shows an answer, and opens its screen. */
  take: (result: AssistantResult, listen: boolean) => void;
  takeDeskJob: () => DeskJob | null;
  speak: (text: string[], language?: SpokenLanguage) => void;
  listening: boolean;
  voiceOff: boolean;
  toggle: () => void;
};

const Context = createContext<AssistantApi | null>(null);

export function useAssistant(): AssistantApi {
  const api = useContext(Context);
  if (!api) throw new Error("useAssistant outside the store's frame");
  return api;
}

const SCREEN_OF: Record<string, Screen> = {
  "/store": "order",
  "/store/customer": "customer",
  "/store/stock": "stock",
  "/store/accounts": "accounts",
  "/store/monthly": "monthly",
  "/store/pending": "pending",
  "/store/orders": "orders",
  "/store/payments": "payments",
};

/** What the mic's panel says when something is wrong, or what to do. */
export const ASSISTANT_TEXT = {
  ready: "Say it in your own words",
  listening: "Listening…",
  thinking: "Understanding…",
  voiceOff: "Voice is off on this server: the speech key is not set.",
  noAi: "I can't understand speech right now. The buttons on the screen still work.",
  notHeard: "Say it again.",
  offline: "No internet connection.",
  noMic: "No mic was found.",
  micDenied: "The mic was not allowed. Allow it in the site settings.",
  unsupported: "This browser has no mic. Open the page in Chrome.",
  failed: "Something went wrong. Try again.",
} as const;

const MIC_TEXT: Record<RecorderError, string> = {
  unsupported: ASSISTANT_TEXT.unsupported,
  permission_denied: ASSISTANT_TEXT.micDenied,
  no_microphone: ASSISTANT_TEXT.noMic,
};

export function AssistantProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const services = useResource<ShopInfo>("/api/store/shop").data?.services;
  const voiceOff = services?.speech === false || services?.parsing === false;
  const [listening, setListening] = useState(false);
  const [working, setWorking] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [replies, setReplies] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm[]>([]);
  const [language, setLanguage] = useState<SayLang>("hi");

  const recentRef = useRef<string[]>([]);
  const jobRef = useRef<DeskJob | null>(null);
  const recorderRef = useRef<UtteranceRecorder | null>(null);
  const playerRef = useRef<SpeechPlayer | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const remember = useCallback((who: "he" | "app", text: string) => {
    recentRef.current = [...recentRef.current, `${who}: ${text}`].slice(-8);
  }, []);

  const speak = useCallback((text: string[], voice?: SpokenLanguage) => {
    playerRef.current ??= new SpeechPlayer({
      onStart: () => recorderRef.current?.mute(),
      onEnd: () => recorderRef.current?.unmute(),
    });
    void playerRef.current.say(text, voice);
  }, []);

  const ask = useCallback(
    async ({ utteranceId, screen, asked, waiting, confirm: waitingFor }: AskInput) => {
      const result = await send<AssistantResult>("POST", "/api/store/assistant", {
        utterance_id: utteranceId,
        screen,
        // What he just said is sent as the transcript, so it is not repeated here.
        recent: recentRef.current.slice(0, -1),
        asked: asked ?? null,
        waiting: waiting ?? null,
        confirm: waitingFor ?? [],
      });
      return result.ok ? result.data : null;
    },
    [],
  );

  const stop = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setListening(false);
  }, []);

  // The recorder keeps the handler it was started with; each clip goes to the latest one.
  const handleRef = useRef<(audio: Blob, ms: number) => Promise<void>>(async () => {});

  const start = useCallback(async () => {
    if (recorderRef.current) return;
    if (isOffline()) {
      setNotice(ASSISTANT_TEXT.offline);
      return;
    }
    const recorder = new UtteranceRecorder({
      onUtterance: (audio, ms) => {
        setWorking((count) => count + 1);
        queueRef.current = queueRef.current
          .then(() => handleRef.current(audio, ms))
          .catch(() => setNotice(ASSISTANT_TEXT.failed))
          .finally(() => setWorking((count) => count - 1));
      },
    });
    try {
      await recorder.start();
    } catch (error) {
      setNotice(MIC_TEXT[error as RecorderError] ?? ASSISTANT_TEXT.noMic);
      return;
    }
    recorderRef.current = recorder;
    setNotice(null);
    setListening(true);
  }, []);

  const take = useCallback(
    (result: AssistantResult, listen: boolean) => {
      setLanguage(result.language);
      setReplies(result.replies);
      setConfirm(result.confirm);
      setNotice(null);
      if (result.changed) {
        window.dispatchEvent(new Event(ORDERS_CHANGED));
        pendingChanged();
      }
      const tell = () => {
        if (result.replies.length === 0) return;
        remember("app", result.replies.join(" "));
        speak(result.replies, VOICE[result.language]);
      };
      if (listen) void start().then(tell);
      else tell();
      if (result.go) router.push(result.go);
    },
    [remember, router, speak, start],
  );

  const takeDeskJob = useCallback(() => {
    const job = jobRef.current;
    jobRef.current = null;
    return job;
  }, []);

  useEffect(() => {
    handleRef.current = async (audio, ms) => {
      setNotice(null);
      // Every clip is kept with the open order, which is also where its words would go.
      const draft = await send<{ order: { id: string } }>("POST", "/api/store/orders");
      const stt = draft.ok ? await sendUtterance(audio, draft.data.order.id, ms) : null;
      if (!stt?.ok) {
        setNotice(
          stt?.reason === "not_configured" || stt?.reason === "key_rejected" || stt?.reason === "no_credit"
            ? ASSISTANT_TEXT.voiceOff
            : stt?.reason === "offline"
              ? ASSISTANT_TEXT.offline
              : ASSISTANT_TEXT.notHeard,
        );
        return;
      }
      const { transcript, utterance_id: utteranceId } = stt.data;
      setHeard(transcript);
      remember("he", transcript);
      const waiting = confirm.length > 0 ? replies.join(" ") : null;
      const result = await ask({ utteranceId, screen: SCREEN_OF[pathname] ?? "other", waiting, confirm });
      if (!result) {
        setNotice(ASSISTANT_TEXT.noAi);
        return;
      }
      if (result.desk.length > 0) {
        jobRef.current = { utteranceId, heard: transcript, actions: result.desk, listen: true };
        stop();
        take({ ...result, go: "/store" }, false);
      } else take(result, false);
    };
  });

  // The order page has its own mic; leaving the store closes this one too.
  const onDesk = pathname === "/store";
  useEffect(() => (onDesk ? undefined : stop), [onDesk, stop]);
  useEffect(
    () => () => {
      recorderRef.current?.stop();
      recorderRef.current = null;
      playerRef.current?.stop();
    },
    [],
  );

  const toggle = useCallback(() => {
    if (recorderRef.current) {
      playerRef.current?.stop();
      stop();
    } else void start();
  }, [start, stop]);

  async function answer(said: "yes" | "no") {
    const waitingFor = confirm;
    setConfirm([]);
    setWorking((count) => count + 1);
    const result = await send<AssistantResult>("POST", "/api/store/assistant", { answer: said, confirm: waitingFor, language });
    setWorking((count) => count - 1);
    if (result.ok) take(result.data, false);
    else setNotice(ASSISTANT_TEXT.failed);
  }

  const api = useMemo<AssistantApi>(
    () => ({ remember, ask, take, takeDeskJob, speak, listening, voiceOff, toggle }),
    [remember, ask, take, takeDeskJob, speak, listening, voiceOff, toggle],
  );
  const open = listening || heard !== null || replies.length > 0 || notice !== null;

  return (
    <Context.Provider value={api}>
      {children}
      {!onDesk && (
        <div className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-end gap-3 p-4 pb-[max(env(safe-area-inset-bottom),16px)] lg:px-10">
          {open && (
            <section
              aria-live="polite"
              className="rise pointer-events-auto w-full max-w-md rounded-2xl border border-line bg-surface p-4 shadow-pop"
            >
              <div className="flex items-start justify-between gap-2">
                <p className={`text-[15px] font-semibold ${notice ? "text-danger" : "text-brand"}`}>
                  {t(notice ?? (working > 0 ? ASSISTANT_TEXT.thinking : listening ? ASSISTANT_TEXT.listening : ASSISTANT_TEXT.ready))}
                </p>
                <IconButton
                  label={t("बंद कीजिये")}
                  className="-mr-2 -mt-2"
                  onClick={() => {
                    stop();
                    playerRef.current?.stop();
                    setHeard(null);
                    setReplies([]);
                    setNotice(null);
                    setConfirm([]);
                  }}
                >
                  <XIcon size={18} />
                </IconButton>
              </div>
              {heard && <p className="text-[15px] text-ink-2">“{toLatin(heard)}”</p>}
              {replies.length > 0 && (
                <p className="mt-2 max-h-60 overflow-y-auto text-[17px] font-medium leading-snug">{toLatin(replies.join(" "))}</p>
              )}
              {confirm.length > 0 && (
                <div className="mt-3 flex gap-2">
                  <Button className="flex-1" disabled={working > 0} onClick={() => answer("yes")}>
                    {t("Yes")}
                  </Button>
                  <Button className="flex-1" variant="secondary" disabled={working > 0} onClick={() => answer("no")}>
                    {t("No")}
                  </Button>
                </div>
              )}
            </section>
          )}
          <button
            type="button"
            onClick={() => (voiceOff ? setNotice(ASSISTANT_TEXT.voiceOff) : toggle())}
            aria-pressed={listening}
            aria-label={listening ? t("Stop the mic") : t("Start the mic")}
            className={`pointer-events-auto grid h-16 w-16 place-items-center rounded-full shadow-pop transition-transform active:scale-95 ${
              listening ? "bg-brand-strong text-on-brand" : "bg-brand-vivid text-on-brand-vivid"
            } ${voiceOff ? "opacity-50" : ""}`}
          >
            {listening ? <StopIcon size={26} /> : <MicIcon size={28} strokeWidth={2} />}
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
