"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CheckIcon,
  MicIcon,
  MinusIcon,
  PlusIcon,
  QuestionIcon,
  SpeakerIcon,
  StopIcon,
  XIcon,
} from "@/components/icons";
import {
  Button,
  Card,
  DeltaPill,
  EmptyState,
  IconButton,
  PageHeader,
  Pill,
  Skeleton,
  StatusPill,
  inputClass,
} from "@/components/ui";
import type { Distributor, DraftLine, OrderView, SavedLine } from "@/domain/schema";
import type { ShopInfo } from "@/lib/shop/types";
import {
  isConfirmPhrase,
  isDonePhrase,
  isReadAllPhrase,
  isSendPhrase,
  isUndoPhrase,
  moveCommandOf,
  sendTargetOf,
  type MoveCommand,
} from "@/domain/speech";
import { send, useResource } from "@/lib/client/api";
import { rupees } from "@/lib/client/format";
import {
  askQuestion,
  fetchSummary,
  resolveByTap,
  resolveByVoice,
  saveOrderLines,
} from "@/lib/client/orderApi";
import { parseUtterance } from "@/lib/client/parseUtterance";
import { sendUtterance } from "@/lib/client/sendUtterance";
import { SpeechPlayer } from "@/lib/client/speech";
import { UtteranceRecorder, type RecorderError } from "@/lib/client/utteranceRecorder";
import { Waveform, type Playback } from "@/components/Waveform";
import { applyParsed } from "@/lib/orders/compute";
import { questionKind } from "@/lib/orders/price";
import { linesSpeech, removalSpeech, spokenName } from "@/lib/orders/summary";
import { useT } from "@/lib/i18n";

const RECORDER_ERRORS: Record<RecorderError, string> = {
  unsupported: "इस browser में mic नहीं चलता। Chrome में खोलिये।",
  permission_denied: "Mic की अनुमति नहीं मिली। Site settings में mic allow कीजिये।",
  no_microphone: "कोई mic नहीं मिला।",
};

const EXAMPLES = [
  { say: "Parle-G छोटा 2 carton", does: "Order में जुड़ेगा" },
  { say: "Maggi 5 नहीं 8 carton", does: "सुधार" },
  { say: "1 carton के कितने रुपये?", does: "दाम पूछिये" },
  { say: "Maggi हटा दो", does: "Line हटाइये" },
  { say: "Maggi Gupta से मंगाओ", does: "दूसरे distributor से मंगाइये" },
  { say: "वापस", does: "पिछला बदलाव हटाइये" },
  { say: "पूरा सुनाओ", does: "हर item सुनिये" },
  { say: "बस", does: "पूरा order सुनिये" },
  { say: "हाँ, भेज दो", does: "Distributors को भेजिये" },
  { say: "सिर्फ Sharma को भेज दो", does: "एक distributor को भेजिये" },
];

type Banner = { tone: "info" | "done"; text: string; link?: { href: string; label: string } };
type FeedKind = "added" | "removed" | "asked" | "answered" | "summary" | "done" | "missed";
type FeedItem = { id: number; kind: FeedKind; text: string; heard: string | null };

/** What is sent back when saving: a saved line without its computed fields. */
function toDraft(line: SavedLine): DraftLine {
  return {
    raw_phrase: line.raw_phrase,
    brand: line.brand,
    item: line.item,
    variant: line.variant,
    pack_size: line.pack_size,
    quantity: line.quantity,
    unit: line.unit,
    catalogue_item_id: line.catalogue_item_id,
    confidence: line.confidence,
    clarification: line.clarification,
    resolved_by: line.resolved_by,
    distributor_id: line.distributor_id,
  };
}

const lineName = (line: SavedLine) =>
  line.label ?? [line.item, line.variant, line.pack_size].filter(Boolean).join(" · ");

/** One colour per distributor, in the shop's order. */
const TAG_STYLES = ["bg-brand-soft text-brand-strong", "bg-info-soft text-info", "bg-warn-soft text-warn"];

type DistributorTag = { name: string; slot: number };

function LineRow({
  line,
  index,
  distributor,
  busy,
  onOption,
  onQuantity,
  onRemove,
}: {
  line: SavedLine;
  index: number;
  /** Whose order the line goes on; null while that is being asked. */
  distributor: DistributorTag | null;
  busy: boolean;
  onOption: (optionIndex: number) => void;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const question = line.clarification;
  const name = lineName(line);
  const [typed, setTyped] = useState("");

  function submitQuantity(event: FormEvent) {
    event.preventDefault();
    const value = Number(typed);
    if (Number.isFinite(value) && value > 0) onQuantity(value);
  }

  return (
    // One row when the card is wide enough, two rows when it is not. This follows
    // the card's own width (a container query), not the screen's, because the
    // card shares the screen with the voice panel.
    <li className="@container rise border-b border-line px-4 py-4 last:border-b-0 lg:px-6">
      <div className="grid grid-cols-[28px_minmax(0,1fr)_40px] items-start gap-x-3 gap-y-2.5 @2xl:grid-cols-[28px_minmax(0,1fr)_auto_auto_40px] @2xl:items-center">
        <span className="col-start-1 row-start-1 grid h-7 w-7 place-items-center rounded-full bg-line/70 text-xs font-bold tabular-nums text-ink-2">
          {index + 1}
        </span>

        <div className="col-start-2 row-start-1 min-w-0">
          <p className="text-[17px] font-semibold leading-snug">{name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {distributor && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TAG_STYLES[distributor.slot % TAG_STYLES.length]}`}
              >
                {distributor.name}
              </span>
            )}
            <DeltaPill delta={line.delta_vs_last} />
            {line.label === null && !question && <Pill tone="warn">{t("Catalogue में नहीं मिला")}</Pill>}
            {/* Below 0.8 the app asks (Plan 03); 0.8 to 0.9 is accepted but highlighted. */}
            {!question && line.confidence < 0.9 && line.label !== null && (
              <Pill tone="warn">{t("एक बार देख लीजिये")}</Pill>
            )}
          </div>
        </div>

        <IconButton
          label={t("{name} हटाइये", { name })}
          onClick={onRemove}
          disabled={busy}
          className="col-start-3 row-start-1 @2xl:col-start-5"
        >
          <XIcon size={18} />
        </IconButton>

        <div className="col-span-2 col-start-2 row-start-2 flex items-center justify-between gap-4 @2xl:col-span-2 @2xl:col-start-3 @2xl:row-start-1 @2xl:justify-end">
          <div className="flex items-center rounded-xl border border-line-strong bg-surface">
            <button
              type="button"
              aria-label={t("एक कम")}
              disabled={busy || line.quantity === null || line.quantity <= 1}
              onClick={() => onQuantity((line.quantity ?? 1) - 1)}
              className="grid h-10 w-10 place-items-center rounded-l-xl text-ink-2 hover:bg-line/50 disabled:opacity-35"
            >
              <MinusIcon size={16} />
            </button>
            <span className="min-w-[5.5rem] px-1 text-center text-[15px] font-semibold tabular-nums">
              {line.quantity === null ? "?" : line.quantity} {line.unit}
            </span>
            <button
              type="button"
              aria-label={t("एक ज़्यादा")}
              disabled={busy || line.quantity === null}
              onClick={() => onQuantity((line.quantity ?? 0) + 1)}
              className="grid h-10 w-10 place-items-center rounded-r-xl text-ink-2 hover:bg-line/50 disabled:opacity-35"
            >
              <PlusIcon size={16} />
            </button>
          </div>
          <span className="w-20 text-right text-[15px] font-semibold tabular-nums">
            {line.line_total === null ? <span className="text-ink-3">—</span> : rupees(line.line_total)}
          </span>
        </div>
      </div>

      {question && (
        <div className="mt-3 rounded-xl border border-warn-line bg-warn-soft px-4 py-3 @2xl:ml-10">
          <p className="flex items-start gap-2 text-[17px] font-semibold text-warn">
            <QuestionIcon size={20} className="mt-0.5 shrink-0" />
            {question.question_hi}
          </p>
          {question.options.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {question.options.map((option, optionIndex) => (
                <button
                  key={option}
                  type="button"
                  disabled={busy}
                  onClick={() => onOption(optionIndex)}
                  className="min-h-11 rounded-full border border-warn-line bg-surface px-5 text-[15px] font-semibold text-ink transition-colors hover:border-warn disabled:opacity-50"
                >
                  {option}
                </button>
              ))}
            </div>
          ) : (
            line.quantity === null && (
              <form onSubmit={submitQuantity} className="mt-3 flex max-w-xs gap-2">
                <input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value.replace(/\D/g, ""))}
                  placeholder={t("कितने {unit}", { unit: line.unit })}
                  aria-label={`${name}: ${t("कितने {unit}", { unit: line.unit })}`}
                  className={inputClass}
                />
                <Button type="submit" variant="secondary" disabled={busy || typed === ""}>
                  {t("ठीक")}
                </Button>
              </form>
            )
          )}
          <p className="mt-2 text-sm text-ink-2">{t("बोल कर या दबा कर जवाब दीजिये")}</p>
        </div>
      )}
    </li>
  );
}

const FEED_STYLE: Record<FeedKind, string> = {
  added: "bg-brand-soft text-brand",
  removed: "bg-line/70 text-ink-2",
  asked: "bg-warn-soft text-warn",
  answered: "bg-info-soft text-info",
  summary: "bg-info-soft text-info",
  done: "bg-brand-soft text-brand",
  missed: "bg-danger-soft text-danger",
};

export function OrderDesk() {
  const t = useT();
  const [order, setOrder] = useState<OrderView | null>(null);
  // Which keys this server has. Without them voice is off, and the screen says
  // so up front (the Docker setup runs with no keys at all).
  const services = useResource<ShopInfo>("/api/store/shop").data?.services;
  const speechOff = services?.speech === false;
  const parsingOff = services?.parsing === false;
  const [loadFailed, setLoadFailed] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [working, setWorking] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  // The sentence being spoken, for the playback waveform.
  const [playback, setPlayback] = useState<Playback | null>(null);

  const recorderRef = useRef<UtteranceRecorder | null>(null);
  const ringRef = useRef<HTMLSpanElement | null>(null);
  // The order as last saved, for work that runs after an await.
  const orderRef = useRef<OrderView | null>(null);
  // Utterances and taps are applied one at a time, in the order they happened.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const speechRef = useRef<SpeechPlayer | null>(null);
  // The question last spoken aloud, so the same one is not repeated.
  const spokenRef = useRef<string | null>(null);
  // True right after the readback: only then does "हाँ" confirm the order.
  const awaitingConfirmRef = useRef(false);
  const feedIdRef = useRef(1);
  // The draft before each change, for "वापस". Cleared once anything is sent.
  const historyRef = useRef<DraftLine[][]>([]);

  function remember(order: OrderView) {
    historyRef.current = [...historyRef.current, order.lines.map(toDraft)].slice(-20);
  }

  function log(kind: FeedKind, text: string, heardText: string | null = null) {
    const id = feedIdRef.current++;
    setFeed((current) => [{ id, kind, text, heard: heardText }, ...current].slice(0, 5));
  }

  /**
   * Speaks without waiting; the mic pauses for exactly as long as audio plays.
   * A list is spoken one sentence after another.
   */
  function say(text: string | string[]) {
    speechRef.current ??= new SpeechPlayer({
      onStart: (playing) => {
        recorderRef.current?.mute();
        setPlayback(playing);
        setSpeaking(true);
      },
      onEnd: () => {
        recorderRef.current?.unmute();
        setSpeaking(false);
        setPlayback(null);
      },
    });
    void speechRef.current.say(text);
  }

  /** Shows the saved order. Returns true if it asked a new question aloud. */
  function show(next: OrderView): boolean {
    orderRef.current = next;
    setOrder(next);

    // Ask the first open question aloud, once. It is always on screen as well.
    const question = next.lines.find((line) => line.clarification)?.clarification;
    if (!question) spokenRef.current = null;
    else if (question.question_hi !== spokenRef.current) {
      spokenRef.current = question.question_hi;
      say(question.question_hi);
      return true;
    }
    return false;
  }

  /** Shows the failure notice when a call fails; returns the value only on success. */
  function unwrap<T>(result: T | "unauthorized" | null, failure: string): T | null {
    if (result === null || result === "unauthorized") {
      setNotice(failure);
      return null;
    }
    return result;
  }

  function enqueue(task: () => Promise<void>) {
    setWorking((count) => count + 1);
    queueRef.current = queueRef.current
      .then(task)
      .catch(() => setNotice("कुछ गड़बड़ हुई, फिर कोशिश कीजिये"))
      .finally(() => setWorking((count) => count - 1));
  }

  useEffect(() => {
    let cancelled = false;
    void send<{ order: OrderView }>("POST", "/api/store/orders").then((result) => {
      if (cancelled) return;
      if (result.ok) {
        orderRef.current = result.data.order;
        setOrder(result.data.order);
      } else setLoadFailed(true);
    });
    return () => {
      cancelled = true;
      speechRef.current?.stop();
      recorderRef.current?.stop();
      recorderRef.current = null;
    };
  }, []);

  /** Reads the order back: item count, new items, approximate total. */
  async function readBack(heardText: string | null = null) {
    const current = orderRef.current;
    if (!current) return;
    const result = await fetchSummary(current.id);
    if (result.ok) {
      awaitingConfirmRef.current = true;
      setBanner({ tone: "info", text: result.summary_hi });
      say(result.speech_text);
      log("summary", result.summary_hi, heardText);
      return;
    }
    if (result.reason === "empty") setNotice("अभी order खाली है");
    else if (result.reason === "open_questions") {
      setNotice("पहले सवाल का जवाब दीजिये");
      const open = current.lines.find((line) => line.clarification)?.clarification;
      if (open) say(open.question_hi);
    } else setNotice("Summary नहीं बन पाया");
  }

  /** "पूरा सुनाओ": every line aloud, then the summary and "भेज दूं?". */
  async function readAll(heardText: string) {
    const current = orderRef.current;
    if (!current) return;
    if (current.lines.length === 0) {
      setNotice("अभी order खाली है");
      return;
    }
    const lines = linesSpeech(current.lines);
    const result = await fetchSummary(current.id);
    log("summary", t("पूरा order सुनाया · {n} items", { n: current.lines.length }), heardText);
    if (result.ok) {
      // The summary closes the reading, and a yes after it sends the order.
      awaitingConfirmRef.current = true;
      setBanner({ tone: "info", text: result.summary_hi });
      say([...lines, result.speech_text]);
      return;
    }
    // A question is still open, or the summary failed: read the lines, then ask again.
    const open = current.lines.find((line) => line.clarification)?.clarification;
    say(open ? [...lines, open.question_hi] : lines);
  }

  /**
   * Places the draft with its distributors, one order each, or with one only
   * ("सिर्फ Sharma को भेज दो"). Whatever is not sent stays on the draft.
   */
  async function sendOrder(heardText: string | null = null, onlyDistributorId: string | null = null) {
    const current = orderRef.current;
    if (!current) return;
    const result = await send<{ sent: OrderView[]; draft: OrderView }>(
      "POST",
      `/api/store/orders/${current.id}/send`,
      onlyDistributorId ? { distributor_id: onlyDistributorId } : {},
    );
    if (!result.ok) {
      if (result.error === "not_ready") setNotice("पहले सवाल का जवाब दीजिये");
      else setNotice("Order नहीं भेजा जा सका");
      return;
    }
    const { sent, draft } = result.data;
    // What went out cannot be taken back with "वापस".
    historyRef.current = [];
    const nameOf = (id: string | null) =>
      current.distributors.find((distributor) => distributor.id === id)?.name ?? "Distributor";
    const text = sent
      .map((order) =>
        t("{name}: {n} items, {amount}", {
          name: nameOf(order.distributor_id),
          n: order.lines.length,
          amount: rupees(order.estimated_total),
        }),
      )
      .join(" · ");
    show(draft);
    setBanner({ tone: "done", text, link: { href: "/store/orders", label: "Orders में देखिये" } });
    if (sent.length === 1) say(`${nameOf(sent[0].distributor_id)} को order भेज दिया।`);
    else if (sent.length === 2) say("दोनों order भेज दिए।");
    else say("सब order भेज दिए।");
    log("done", text, heardText);
  }

  async function processUtterance(audio: Blob, durationMs: number) {
    const current = orderRef.current;
    if (!current) return;
    const stt = await sendUtterance(audio, current.id, durationMs);
    if (!stt.ok) {
      if (stt.reason === "not_configured") setNotice("इस server पर आवाज़ बंद है: speech key set नहीं है");
      else setNotice("फिर से बोलिये");
      return;
    }
    const said = stt.data.transcript;
    setHeard(said);
    setBanner(null); // an earlier answer no longer applies to these words

    // "भेज दो" right after the readback sends the order; "सिर्फ Sharma को भेज दो"
    // sends one distributor's. Matched in code: the model never decides to send,
    // and a bare "हाँ" does not send either.
    const distributors = current.distributors;
    const wasAwaiting = awaitingConfirmRef.current;
    awaitingConfirmRef.current = false;
    const sendTo = sendTargetOf(said, distributors);
    if (wasAwaiting && (sendTo || isSendPhrase(said))) {
      await sendOrder(said, sendTo?.id ?? null);
      return;
    }
    if (wasAwaiting && isConfirmPhrase(said)) {
      awaitingConfirmRef.current = true;
      setNotice("भेजने के लिए “भेज दो” बोलिये");
      say("भेजने के लिए भेज दो बोलिये।");
      return;
    }

    // "Maggi Gupta से मंगाओ": the line goes to another distributor.
    const move = moveCommandOf(said, distributors);
    if (move) {
      await moveLine(move, said);
      return;
    }

    // "वापस": the order as it was before the last change.
    if (isUndoPhrase(said)) {
      await undo(said);
      return;
    }

    // "पूरा सुनाओ": he wants to hear every line. Checked before "बस", so
    // "बस, पूरा सुनाओ" reads everything and not only the summary.
    if (isReadAllPhrase(said)) {
      await readAll(said);
      return;
    }

    // "बस", "हो गया": he has finished, so read the order back. "Send it" said
    // before he has heard the order does the same: the summary comes first,
    // and a yes (or "send it" again) after it sends.
    if (isDonePhrase(said) || isSendPhrase(said) || sendTo) {
      await readBack(said);
      return;
    }

    // "1 carton के कितने रुपये हैं?", "1 carton में कितने आते हैं?": answer it,
    // and leave the order as it is.
    if (questionKind(said)) {
      const answer = await askQuestion(current.id, stt.data.utterance_id);
      if (answer.ok) {
        setBanner({ tone: "info", text: answer.answer_hi });
        say(answer.speech_text);
        log("answered", answer.answer_hi, said);
      } else if (answer.reason === "unknown_product") {
        setNotice("किस item के बारे में? नाम बताइये");
        say("किस item के बारे में? नाम बताइये।");
        log("missed", "Item पहचान नहीं पाया", said);
      } else setNotice("जवाब नहीं मिल पाया");
      return;
    }

    // If a question is open, these words may be its answer.
    const openIndex = current.lines.findIndex((line) => line.clarification);
    if (openIndex !== -1) {
      remember(current);
      const answer = unwrap(
        await resolveByVoice(current.id, openIndex, stt.data.utterance_id),
        "जवाब save नहीं हुआ",
      );
      if (!answer?.resolved) historyRef.current.pop();
      if (answer?.resolved) {
        show(answer.order);
        log("answered", t("जवाब मिला: {name}", { name: lineName(answer.order.lines[openIndex]) }), said);
        return;
      }
      // Not an answer: carry on and treat it as more of the order.
    }

    const parsed = await parseUtterance(current.id, stt.data.utterance_id);
    if (!parsed.ok) {
      if (parsed.reason === "not_configured") setNotice("Order समझने की service जुड़ी नहीं है");
      else setNotice("समझ नहीं पाया, फिर से बोलिये");
      return;
    }
    // "Maggi हटा दो": the lines he asked to take off, as they are on the order now.
    const removed = (parsed.data.removes_line_indexes ?? [])
      .map((index) => current.lines[index])
      .filter((line): line is SavedLine => line !== undefined);
    if (parsed.data.lines.length === 0 && removed.length === 0) {
      // Heard, but neither an order line nor a question we can answer.
      setNotice("समझ नहीं आया। Item और कितना चाहिए, बोलिये");
      log("missed", "समझ नहीं आया", said);
      return;
    }

    const lines = applyParsed(current.lines.map(toDraft), parsed.data);
    remember(current);
    const saved = unwrap(await saveOrderLines(current.id, lines), "Order save नहीं हुआ");
    if (!saved) {
      historyRef.current.pop();
      return;
    }
    const askedAloud = show(saved.order);

    if (removed.length > 0) {
      log(
        "removed",
        removed.length === 1
          ? t("हटा दिया: {name}", { name: lineName(removed[0]) })
          : t("{n} items हटा दीं", { n: removed.length }),
        said,
      );
      // Said aloud as well, so it works hands-free. A new question goes first.
      if (!askedAloud) say(removalSpeech(removed.map(spokenName)));
    }
    if (parsed.data.lines.length === 0) return;

    const asked = parsed.data.clarifications.length;
    const only = parsed.data.lines.length === 1 ? parsed.data.lines[0] : null;
    log(
      asked > 0 ? "asked" : "added",
      asked > 0
        ? t("{n} item, {q} सवाल", { n: parsed.data.lines.length, q: asked })
        : only && only.replaces_line_index !== null
          ? // He corrected or re-said a line that was already there.
            t("सुधार: {name}", { name: spokenName({ ...only, label: null }) })
          : t("{n} item order में", { n: parsed.data.lines.length }),
      said,
    );
    // A corrected line is said back, so the change is heard hands-free.
    if (only && only.replaces_line_index !== null && !askedAloud) {
      const changed = saved.order.lines[only.replaces_line_index];
      if (changed) say(linesSpeech([changed]));
    }
  }

  /** "Maggi Gupta से मंगाओ": the line goes on that distributor's order, if it stocks it. */
  async function moveLine(move: MoveCommand<Distributor>, heardText: string) {
    const current = orderRef.current;
    if (!current) return;
    const words = move.productWords;
    const all = current.lines.map((line, index) => ({ line, index }));
    // With no product named: the line asking "किससे मंगाएं?", else the last one.
    const asking = all.filter(({ line }) => line.clarification?.kind === "distributor");
    const found =
      words.length === 0
        ? (asking.length > 0 ? asking : all).slice(-1)
        : all.filter(({ line }) => {
            // As written in the catalogue, and as he said it ("मैगी").
            const name = `${line.label ?? ""} ${line.brand ?? ""} ${line.item} ${line.raw_phrase}`.toLowerCase();
            return words.every((word) => name.includes(word));
          });
    if (found.length !== 1) {
      setNotice("कौन सा item? नाम के साथ बोलिये");
      say("कौन सा item? नाम के साथ बोलिये।");
      log("missed", t("कौन सा item? नाम के साथ बोलिये"), heardText);
      return;
    }
    const { line, index } = found[0];
    const name = spokenName(line);
    const distributor = move.distributor.name;
    if (line.distributor_id === move.distributor.id) {
      say(`${name} पहले से ${distributor} से है।`);
      log("answered", t("{name} पहले से {distributor} से है", { name, distributor }), heardText);
      return;
    }
    remember(current);
    const lines = current.lines.map(toDraft).map((draft, i) =>
      i !== index
        ? draft
        : {
            ...draft,
            distributor_id: move.distributor.id,
            // Naming the distributor answers "किससे मंगाएं?".
            ...(draft.clarification?.kind === "distributor"
              ? { clarification: null, resolved_by: "voice" as const }
              : {}),
          },
    );
    const saved = unwrap(await saveOrderLines(current.id, lines), "Order save नहीं हुआ");
    if (!saved) {
      historyRef.current.pop();
      return;
    }
    show(saved.order);
    if (saved.order.lines[index]?.distributor_id === move.distributor.id) {
      say(`${name} अब ${distributor} से।`);
      log("answered", t("{name} अब {distributor} से", { name, distributor }), heardText);
    } else {
      // That distributor does not stock it, so the line stayed where it was.
      historyRef.current.pop();
      const text = t("{distributor} के पास {name} नहीं है", { name, distributor });
      setNotice(text);
      say(`${distributor} के पास ${name} नहीं है।`);
      log("missed", text, heardText);
    }
  }

  /** "वापस": the order as it was before the last change. */
  async function undo(heardText: string) {
    const current = orderRef.current;
    if (!current) return;
    const previous = historyRef.current.pop();
    if (!previous) {
      setNotice("वापस करने को कुछ नहीं है");
      say("वापस करने को कुछ नहीं है।");
      return;
    }
    const saved = unwrap(await saveOrderLines(current.id, previous), "Order save नहीं हुआ");
    if (!saved) return;
    show(saved.order);
    say("पिछला बदलाव हटा दिया।");
    log("removed", t("पिछला बदलाव हटा दिया"), heardText);
  }

  function handleUtterance(audio: Blob, durationMs: number) {
    setNotice(null);
    enqueue(() => processUtterance(audio, durationMs));
  }

  function chooseOption(lineIndex: number, optionIndex: number) {
    setNotice(null);
    enqueue(async () => {
      const current = orderRef.current;
      if (!current) return;
      remember(current);
      const answer = unwrap(
        await resolveByTap(current.id, lineIndex, optionIndex),
        "जवाब save नहीं हुआ",
      );
      if (!answer?.resolved) historyRef.current.pop();
      if (!answer) return;
      show(answer.order);
      if (!answer.resolved) setNotice("यह जवाब काफ़ी नहीं था, फिर बताइये");
    });
  }

  function replaceLines(change: (lines: DraftLine[]) => DraftLine[]) {
    setNotice(null);
    setBanner(null);
    awaitingConfirmRef.current = false;
    enqueue(async () => {
      const current = orderRef.current;
      if (!current) return;
      remember(current);
      const saved = unwrap(
        await saveOrderLines(current.id, change(current.lines.map(toDraft))),
        "Order save नहीं हुआ",
      );
      if (saved) show(saved.order);
      else historyRef.current.pop();
    });
  }

  /** A quantity set by hand also answers a "how many?" question on that line. */
  function setQuantity(lineIndex: number, quantity: number) {
    replaceLines((lines) =>
      lines.map((line, index) =>
        index === lineIndex
          ? {
              ...line,
              quantity,
              clarification:
                line.clarification && line.quantity === null ? null : line.clarification,
              resolved_by: "tap",
              confidence: 1,
            }
          : line,
      ),
    );
  }

  async function toggle() {
    if (recorderRef.current) {
      speechRef.current?.stop();
      recorderRef.current.stop();
      recorderRef.current = null;
      setListening(false);
      return;
    }
    if (speechOff) {
      setNotice("इस server पर आवाज़ बंद है: speech key set नहीं है");
      return;
    }
    const recorder = new UtteranceRecorder({
      onUtterance: handleUtterance,
      onLevel: (level) => {
        // Written straight to the DOM: 20 updates a second should not re-render.
        ringRef.current?.style.setProperty("--level", level.toFixed(2));
      },
    });
    try {
      await recorder.start();
    } catch (error) {
      setNotice(RECORDER_ERRORS[error as RecorderError] ?? RECORDER_ERRORS.unsupported);
      return;
    }
    recorderRef.current = recorder;
    setNotice(null);
    setListening(true);
  }

  const lines = order?.lines ?? [];
  const busy = working > 0;
  const openQuestions = lines.filter((line) => line.clarification).length;
  // Every line needs a distributor before anything can be sent.
  const canFinish =
    lines.length > 0 && openQuestions === 0 && lines.every((line) => line.distributor_id) && !busy;
  const tagFor = (line: SavedLine): DistributorTag | null => {
    const slot = order ? order.distributors.findIndex((distributor) => distributor.id === line.distributor_id) : -1;
    return order && slot !== -1 ? { name: order.distributors[slot].name, slot } : null;
  };

  const status = notice
    ? { text: notice, className: "text-danger" }
    : speaking
      ? { text: "बोल रहा हूँ", className: "text-info" }
      : busy
        ? { text: "समझ रहा हूँ…", className: "text-ink-2" }
        : listening
          ? { text: "सुन रहा हूँ…", className: "text-brand" }
          : { text: "Mic दबाइये और बोलिये", className: "text-ink-2" };

  return (
    <>
      <PageHeader title={t("Order बोलिये")} subtitle={t("बोलते जाइये, order अपने आप बनता जाएगा।")} />

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
        <Card as="section" className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 lg:px-6">
            <div className="flex items-center gap-2.5">
              <h2 className="whitespace-nowrap text-lg font-bold">{t("आज का order")}</h2>
              <span className="whitespace-nowrap">
                {openQuestions > 0 ? (
                  <Pill tone="warn">{openQuestions} {t("सवाल बाकी")}</Pill>
                ) : (
                  <StatusPill status="draft" />
                )}
              </span>
            </div>
            {lines.length > 0 && (
              <Button
                variant="danger"
                size="sm"
                className="shrink-0"
                disabled={busy}
                onClick={() => replaceLines(() => [])}
              >
                {t("सब हटाइये")}
              </Button>
            )}
          </div>

          {loadFailed ? (
            <p className="px-6 py-10 text-center font-medium text-danger">
              {t("Order नहीं खुला। Network देखिये और page दोबारा खोलिये।")}
            </p>
          ) : !order ? (
            <div className="space-y-3 px-4 py-5 lg:px-6">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : lines.length === 0 ? (
            <EmptyState
              icon={<MicIcon size={26} />}
              title={t("Order अभी खाली है")}
              body={t("Mic दबाइये और जैसे रोज़ बोलते हैं वैसे बोलिये। कुछ समझ न आए तो app पूछ लेगा।")}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {EXAMPLES.slice(0, 3).map((example) => (
                    <span
                      key={example.say}
                      className="rounded-full border border-line bg-surface-2 px-3.5 py-1.5 text-sm text-ink-2"
                    >
                      “{example.say}”
                    </span>
                  ))}
                </div>
              }
            />
          ) : (
            <ol aria-live="polite">
              {lines.map((line, index) => (
                <LineRow
                  key={`${index}-${line.raw_phrase}-${line.catalogue_item_id}`}
                  line={line}
                  index={index}
                  distributor={tagFor(line)}
                  busy={busy}
                  onOption={(optionIndex) => chooseOption(index, optionIndex)}
                  onQuantity={(quantity) => setQuantity(index, quantity)}
                  onRemove={() => replaceLines((all) => all.filter((_, i) => i !== index))}
                />
              ))}
            </ol>
          )}

          {lines.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-line bg-surface-2 px-4 py-4 lg:px-6">
              <div>
                <p className="text-sm text-ink-2">{t("{n} items · MRP पर अंदाज़ा", { n: lines.length })}</p>
                <p className="text-[26px] font-bold leading-tight tabular-nums tracking-tight">
                  {rupees(order?.estimated_total ?? 0)}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setNotice(null);
                    enqueue(() => readBack());
                  }}
                >
                  <SpeakerIcon size={18} />
                  {t("सुनाइये")}
                </Button>
                <Button
                  disabled={!canFinish}
                  onClick={() => {
                    setNotice(null);
                    enqueue(() => sendOrder());
                  }}
                >
                  <CheckIcon size={18} />
                  {t("भेज दीजिये")}
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Voice panel: a dock above the tab bar on phones, a side card on desktop. */}
        <aside className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-surface/95 px-4 pb-11 pt-3 text-center backdrop-blur lg:sticky lg:inset-auto lg:top-9 lg:z-auto lg:rounded-2xl lg:border lg:bg-surface lg:p-6 lg:shadow-card">
          {banner && (
            <div
              role="status"
              className={`mb-3 rounded-xl px-4 py-3 text-[15px] font-semibold lg:mb-5 lg:text-base ${
                banner.tone === "done" ? "bg-brand-soft text-brand-strong" : "bg-info-soft text-info"
              }`}
            >
              {banner.text}
              {banner.link && (
                <Link href={banner.link.href} className="ml-2 underline underline-offset-2">
                  {t(banner.link.label)}
                </Link>
              )}
            </div>
          )}

          {(speechOff || parsingOff) && (
            <div
              role="status"
              className="mb-3 rounded-xl border border-warn-line bg-warn-soft px-4 py-3 text-left text-sm text-warn lg:mb-5"
            >
              <p className="font-semibold">
                {speechOff ? t("इस server पर आवाज़ बंद है") : t("बोला हुआ order समझा नहीं जाएगा")}
              </p>
              <p className="mt-1">
                {speechOff
                  ? t("Speech key (SARVAM_API_KEY) set नहीं है, इसलिए mic नहीं चलेगा।")
                  : t("Claude key (ANTHROPIC_API_KEY) set नहीं है, इसलिए बोली गई बातें order में नहीं जुड़ेंगी।")}{" "}
                {t("बाकी सब चलता है: पिछला order दोहराइये, गिनती बदलिये और भेजिये।")}{" "}
                <Link href="/store/orders" className="font-semibold underline underline-offset-2">
                  {t("पुराने orders खोलिये")}
                </Link>
              </p>
            </div>
          )}

          <div className="flex flex-col-reverse items-center lg:flex-col lg:gap-5">
            <button
              type="button"
              onClick={toggle}
              disabled={!order || speechOff}
              aria-pressed={listening}
              aria-label={listening ? t("Mic बंद कीजिये") : t("Mic चालू कीजिये")}
              // Phones: the mic sits in the tab bar's middle slot, half above it.
              className={`absolute -bottom-9 left-1/2 grid h-[72px] w-[72px] -translate-x-1/2 place-items-center rounded-full text-on-brand shadow-pop ring-4 ring-bg transition-transform active:scale-95 disabled:opacity-50 lg:relative lg:bottom-auto lg:left-auto lg:h-28 lg:w-28 lg:translate-x-0 lg:ring-0 ${
                listening ? "bg-brand-strong" : "bg-brand"
              }`}
            >
              {listening && (
                <span
                  ref={ringRef}
                  aria-hidden
                  className="listening-ring absolute inset-0 rounded-full border-4 border-brand"
                />
              )}
              {listening ? (
                <StopIcon size={30} className="lg:h-10 lg:w-10" />
              ) : (
                <MicIcon size={30} strokeWidth={2} className="lg:h-11 lg:w-11" />
              )}
            </button>

            <div className="w-full min-w-0">
              <Waveform
                mode={speaking ? "playback" : listening ? "live" : "idle"}
                getAnalyser={() => recorderRef.current?.getAnalyser() ?? null}
                playback={playback}
                label={
                  speaking ? t("App की आवाज़ की waveform") : listening ? t("आपकी आवाज़ की waveform") : t("Waveform")
                }
                className="mb-2 h-9 lg:mb-3 lg:h-16"
              />
              <p
                role="status"
                className={`flex items-center justify-center gap-2 text-[17px] font-semibold ${status.className}`}
              >
                {speaking && !notice && (
                  <span className="speaking-bars" aria-hidden>
                    <span />
                    <span />
                    <span />
                  </span>
                )}
                {t(status.text)}
              </p>
              <p className="truncate text-sm text-ink-3 lg:mt-1 lg:whitespace-normal">
                {heard ? `“${heard}”` : t("जो बोलेंगे वह यहाँ दिखेगा")}
              </p>
            </div>
          </div>

          <div className="hidden lg:block">
            <div className="mt-6 border-t border-line pt-5">
              <p className="text-[13px] font-bold uppercase tracking-wider text-ink-3">
                {feed.length > 0 ? t("अभी-अभी") : t("बोल के देखिये")}
              </p>
              {feed.length > 0 ? (
                <ul className="mt-3 space-y-2.5">
                  {feed.map((item) => (
                    <li key={item.id} className="rise flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${FEED_STYLE[item.kind]}`}
                      >
                        {item.kind === "missed" ? (
                          <XIcon size={13} />
                        ) : item.kind === "asked" ? (
                          <QuestionIcon size={14} />
                        ) : (
                          <CheckIcon size={13} />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-medium leading-snug">{t(item.text)}</span>
                        {item.heard && (
                          <span className="block truncate text-sm text-ink-3">“{item.heard}”</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="mt-3 space-y-2">
                  {EXAMPLES.map((example) => (
                    <li key={example.say} className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-medium">“{example.say}”</span>
                      <span className="shrink-0 text-sm text-ink-3">{t(example.does)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Room for the voice dock above the tab bar on phones; more when it shows the notice. */}
      <div className={`${speechOff || parsingOff ? "h-72" : "h-32"} lg:hidden`} />
    </>
  );
}
